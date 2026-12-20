import {
  BadRequestException,
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { createHash, randomBytes } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';
import { RabbitMqService } from '../messaging/rabbitmq.service';
import { hashPassword, verifyPassword } from './passwords';
import { ResetMailService } from './reset-mail';
import {
  AddEmployeeDto,
  ForgotPasswordDto,
  LoginDto,
  RegisterDto,
  ResetPasswordDto,
} from './dto/auth.dto';
import type { JwtUserPayload } from './roles.decorator';

export const hashToken = (value: string): string =>
  createHash('sha256').update(value).digest('hex');

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly rabbitmq: RabbitMqService,
    private readonly resetMail: ResetMailService,
  ) {}

  private signAccessToken(user: {
    id: string;
    companyId: string;
    companyName: string;
    name: string;
    email: string;
    role: 'ADMIN' | 'EMPLOYEE';
    tokenVersion: number;
  }): string {
    const payload: JwtUserPayload = {
      sub: user.id,
      companyId: user.companyId,
      companyName: user.companyName,
      name: user.name,
      email: user.email,
      role: user.role,
      tokenVersion: user.tokenVersion,
    };
    return this.jwtService.sign(payload, {
      secret: process.env.JWT_SECRET || 'dev-insecure-jwt-secret-change-me',
      issuer: process.env.JWT_ISSUER || 'fwf-auth-service',
      audience: process.env.JWT_AUDIENCE || 'fwf-platform',
      expiresIn: (process.env.JWT_EXPIRES_IN || '8h') as any,
    });
  }

  async register(dto: RegisterDto, correlationId?: string) {
    if (dto.password !== dto.confirmPassword) {
      throw new BadRequestException('Las contraseñas no coinciden.');
    }

    const passwordHash = await hashPassword(dto.password);
    try {
      const result = await this.prisma.$transaction(async (tx) => {
        const company = await tx.company.create({
          data: { name: dto.companyName },
        });
        const user = await tx.user.create({
          data: {
            name: dto.name,
            email: dto.email,
            passwordHash,
            companyId: company.id,
            role: 'ADMIN',
          },
        });
        return { company, user };
      });

      const userView = {
        id: result.user.id,
        name: result.user.name,
        email: result.user.email,
        role: result.user.role,
        companyId: result.company.id,
        companyName: result.company.name,
        tokenVersion: result.user.tokenVersion,
      };

      const accessToken = this.signAccessToken(userView);

      await this.rabbitmq.publish(
        'auth.user.registered',
        result.company.id,
        {
          userId: result.user.id,
          companyId: result.company.id,
          companyName: result.company.name,
          name: result.user.name,
          email: result.user.email,
          role: result.user.role,
          tokenVersion: result.user.tokenVersion,
        },
        correlationId,
      );

      return { accessToken, user: userView };
    } catch (error: any) {
      if (error?.code === 'P2002') {
        throw new ConflictException(
          'No se puede registrar ese correo. Prueba a iniciar sesión o recuperar tu contraseña.',
        );
      }
      throw error;
    }
  }

  async login(dto: LoginDto) {
    const user = await this.prisma.user.findUnique({
      where: { email: dto.email },
      include: { company: { select: { name: true } } },
    });
    const valid = await verifyPassword(user?.passwordHash, dto.password);
    if (!user || !valid) {
      throw new UnauthorizedException('El correo o la contraseña no son correctos.');
    }

    const userView = {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      companyId: user.companyId,
      companyName: user.company.name,
      tokenVersion: user.tokenVersion,
    };

    return {
      accessToken: this.signAccessToken(userView),
      user: userView,
    };
  }

  async logout(userId: string, companyId: string, correlationId?: string) {
    const updated = await this.prisma.user.update({
      where: { id: userId },
      data: { tokenVersion: { increment: 1 } },
      select: { id: true, tokenVersion: true },
    });
    await this.rabbitmq.publish(
      'auth.password_reset.completed',
      companyId,
      { userId: updated.id, tokenVersion: updated.tokenVersion, reason: 'logout' },
      correlationId,
    );
    return { ok: true, message: 'Sesión cerrada correctamente.' };
  }

  async requestReset(dto: ForgotPasswordDto, correlationId?: string) {
    const user = await this.prisma.user.findUnique({
      where: { email: dto.email },
      select: { id: true, email: true, companyId: true },
    });

    if (user) {
      const rawToken = randomBytes(32).toString('hex');
      const expiresAt = new Date(Date.now() + 30 * 60 * 1000);
      await this.prisma.passwordResetToken.upsert({
        where: { userId: user.id },
        create: {
          userId: user.id,
          tokenHash: hashToken(rawToken),
          expiresAt,
        },
        update: {
          tokenHash: hashToken(rawToken),
          expiresAt,
          consumedAt: null,
        },
      });

      const frontendOrigin = process.env.FRONTEND_ORIGIN || 'http://localhost:3000';
      const link = new URL('/reset', frontendOrigin);
      link.searchParams.set('token', rawToken);

      await this.resetMail.deliver({ email: user.email, link: link.href });

      // Never publish raw token or link to the message broker.
      await this.rabbitmq.publish(
        'auth.password_reset.requested',
        user.companyId,
        {
          userId: user.id,
          expiresAt: expiresAt.toISOString(),
        },
        correlationId,
      );
    }

    return {
      message:
        'Si existe una cuenta con ese correo, se enviará un enlace para recuperar la contraseña.',
    };
  }

  async resetPassword(dto: ResetPasswordDto, correlationId?: string) {
    if (dto.password !== dto.confirmPassword) {
      throw new BadRequestException('Las contraseñas no coinciden.');
    }

    const passwordHash = await hashPassword(dto.password);
    const updated = await this.prisma.$transaction(async (tx) => {
      const now = new Date();
      const where = {
        tokenHash: hashToken(dto.token),
        consumedAt: null,
        expiresAt: { gt: now },
      };
      const record = await tx.passwordResetToken.findFirst({ where });
      if (!record) {
        throw new BadRequestException('El enlace no es válido o ha caducado.');
      }
      // Conditional atomic UPDATE prevents concurrent double-consumption.
      const consumed = await tx.passwordResetToken.updateMany({
        where,
        data: { consumedAt: now },
      });
      if (consumed.count !== 1) {
        throw new BadRequestException('El enlace no es válido o ha caducado.');
      }
      return tx.user.update({
        where: { id: record.userId },
        data: { passwordHash, tokenVersion: { increment: 1 } },
        select: { id: true, companyId: true, tokenVersion: true },
      });
    });

    await this.rabbitmq.publish(
      'auth.password_reset.completed',
      updated.companyId,
      {
        userId: updated.id,
        tokenVersion: updated.tokenVersion,
        reason: 'password_reset',
      },
      correlationId,
    );

    return { ok: true, message: 'Contraseña actualizada correctamente.' };
  }

  async listTeam(companyId: string) {
    const users = await this.prisma.user.findMany({
      where: { companyId },
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
      select: { id: true, name: true, email: true, role: true, createdAt: true },
    });
    return { users };
  }

  async teamSummary(companyId: string) {
    const [company, users] = await Promise.all([
      this.prisma.company.findUnique({
        where: { id: companyId },
        select: { id: true, name: true, description: true },
      }),
      this.prisma.user.findMany({
        where: { companyId },
        orderBy: [{ role: 'asc' }, { name: 'asc' }],
        select: { id: true, name: true, email: true, role: true },
      }),
    ]);
    return {
      company,
      totalMembers: users.length,
      adminsCount: users.filter((u) => u.role === 'ADMIN').length,
      employeesCount: users.filter((u) => u.role === 'EMPLOYEE').length,
      members: users,
    };
  }

  async addEmployee(companyId: string, dto: AddEmployeeDto, correlationId?: string) {
    if (dto.password !== dto.confirmPassword) {
      throw new BadRequestException('Las contraseñas no coinciden.');
    }

    const passwordHash = await hashPassword(dto.password);
    try {
      const created = await this.prisma.user.create({
        data: {
          name: dto.name,
          email: dto.email,
          passwordHash,
          companyId,
          role: 'EMPLOYEE',
        },
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          companyId: true,
          tokenVersion: true,
          createdAt: true,
        },
      });

      await this.rabbitmq.publish(
        'auth.team.member_added',
        companyId,
        {
          userId: created.id,
          companyId: created.companyId,
          name: created.name,
          email: created.email,
          role: created.role,
          tokenVersion: created.tokenVersion,
        },
        correlationId,
      );

      return { user: created };
    } catch (error: any) {
      if (error?.code === 'P2002') {
        throw new ConflictException('Ese correo no está disponible.');
      }
      throw error;
    }
  }
}
