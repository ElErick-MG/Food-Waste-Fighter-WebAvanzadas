import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

const ID_REGEX = /^[a-zA-Z0-9_-]{1,30}$/;
// Reject non-printable control characters while allowing standard whitespace/newlines and Unicode
const CONTROL_CHARS_REGEX = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u;

export interface PublicChatMessage {
  id: string;
  roomId: string;
  content: string;
  createdAt: string;
  sender: { id: string; name: string };
}

export function sanitizeMessageContent(raw: unknown): string {
  if (typeof raw !== 'string') {
    throw new BadRequestException('Revisa la sala y el mensaje (1–2000 caracteres).');
  }
  const trimmed = raw.trim();
  if (trimmed.length < 1 || trimmed.length > 2000 || CONTROL_CHARS_REGEX.test(trimmed)) {
    throw new BadRequestException('Revisa la sala y el mensaje (1–2000 caracteres).');
  }
  return trimmed;
}

export function validateIdentifier(raw: unknown): string {
  if (typeof raw !== 'string' || !ID_REGEX.test(raw)) {
    throw new BadRequestException('Identificador inválido.');
  }
  return raw;
}

@Injectable()
export class ChatService {
  constructor(private readonly prisma: PrismaService) {}

  private toPublicMessage(row: {
    id: string;
    roomId: string;
    content: string;
    createdAt: Date;
    userId: string;
    senderName: string;
  }): PublicChatMessage {
    return {
      id: row.id,
      roomId: row.roomId,
      content: row.content,
      createdAt: row.createdAt.toISOString(),
      sender: { id: row.userId, name: row.senderName },
    };
  }

  async ensureGeneralRoom(companyId: string) {
    return this.prisma.chatRoom.upsert({
      where: { companyId_name: { companyId, name: 'General' } },
      update: {},
      create: { companyId, name: 'General' },
      select: { id: true, name: true },
    });
  }

  async authorizeRoom(companyId: string, roomId: string) {
    validateIdentifier(roomId);
    const room = await this.ensureGeneralRoom(companyId);
    if (room.id !== roomId) {
      throw new NotFoundException('La sala no existe o no pertenece a tu empresa.');
    }
    return room;
  }

  async history(companyId: string, roomId: string, before?: string, limit = 50) {
    await this.authorizeRoom(companyId, roomId);
    const take = Math.min(Math.max(limit, 1), 50);
    const where: any = { companyId, roomId };

    if (before) {
      validateIdentifier(before);
      const cursor = await this.prisma.chatMessage.findFirst({
        where: { companyId, roomId, id: before },
        select: { createdAt: true, id: true },
      });
      if (!cursor) {
        throw new NotFoundException('El cursor de historial no pertenece a tu empresa.');
      }
      where.OR = [
        { createdAt: { lt: cursor.createdAt } },
        { createdAt: cursor.createdAt, id: { lt: cursor.id } },
      ];
    }

    const rows = await this.prisma.chatMessage.findMany({
      where,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: take + 1,
    });

    return {
      messages: rows.slice(0, take).reverse().map((r) => this.toPublicMessage(r)),
      hasMore: rows.length > take,
    };
  }

  async sendMessage(
    user: { id: string; companyId: string; name: string },
    roomId: string,
    rawContent: unknown,
  ): Promise<PublicChatMessage> {
    await this.authorizeRoom(user.companyId, roomId);
    const content = sanitizeMessageContent(rawContent);
    const created = await this.prisma.chatMessage.create({
      data: {
        companyId: user.companyId,
        roomId,
        userId: user.id,
        senderName: user.name,
        content,
      },
    });
    return this.toPublicMessage(created);
  }

  async upsertUserProjection(data: {
    userId: string;
    companyId: string;
    name: string;
    role: string;
    tokenVersion?: number;
  }) {
    await this.prisma.userDirectory.upsert({
      where: { userId: data.userId },
      update: {
        name: data.name,
        role: data.role,
        tokenVersion: data.tokenVersion ?? 0,
      },
      create: {
        userId: data.userId,
        companyId: data.companyId,
        name: data.name,
        role: data.role,
        tokenVersion: data.tokenVersion ?? 0,
      },
    });
  }

  async updateTokenVersion(userId: string, companyId: string, tokenVersion: number) {
    await this.prisma.userDirectory.upsert({
      where: { userId },
      update: { tokenVersion },
      create: {
        userId,
        companyId,
        name: 'Usuario',
        role: 'EMPLOYEE',
        tokenVersion,
      },
    });
  }
}
