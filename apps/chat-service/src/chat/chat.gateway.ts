import { OnModuleDestroy } from '@nestjs/common';
import {
  OnGatewayConnection,
  OnGatewayDisconnect,
  OnGatewayInit,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import type { Server, Socket } from 'socket.io';
import { ChatAuthUser, JwtAuthGuard } from '../auth/jwt-auth.guard';
import { logger } from '../observability/logger';
import { MetricsService } from '../observability/metrics.service';
import { ChatService } from './chat.service';

@WebSocketGateway({
  cors: {
    origin: process.env.FRONTEND_ORIGIN ? [process.env.FRONTEND_ORIGIN, 'http://localhost:3000'] : true,
    credentials: true,
  },
  maxHttpBufferSize: 16 * 1024,
  connectTimeout: 10_000,
})
export class ChatGateway
  implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect, OnModuleDestroy
{
  @WebSocketServer()
  server!: Server;

  private readonly sockets = new Map<string, Socket>();
  private readonly rates = new Map<string, { count: number; until: number }>();
  private sweepTimer: NodeJS.Timeout | null = null;
  private closing = false;

  constructor(
    private readonly jwtGuard: JwtAuthGuard,
    private readonly chatService: ChatService,
    private readonly metrics: MetricsService,
  ) {}

  afterInit(server: Server) {
    server.use(async (socket: Socket, next) => {
      try {
        const authHeader = socket.handshake.headers?.authorization;
        const token =
          (typeof socket.handshake.auth?.token === 'string' && socket.handshake.auth.token) ||
          (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')
            ? authHeader.slice(7).trim()
            : '');

        if (!token) {
          this.metrics.recordWsError('AUTH_REQUIRED');
          return next(new Error('AUTH_REQUIRED'));
        }

        const user = await this.jwtGuard.verifyToken(token);
        const room = await this.chatService.ensureGeneralRoom(user.companyId);

        const connected = [...this.sockets.values()];
        if (
          connected.filter((s) => s.data.user?.id === user.id).length >= 5 ||
          connected.filter((s) => s.data.user?.companyId === user.companyId).length >= 100
        ) {
          this.metrics.recordWsError('CONNECTION_LIMIT');
          return next(new Error('CONNECTION_LIMIT'));
        }

        socket.data.user = user;
        socket.data.roomId = room.id;
        return next();
      } catch {
        this.metrics.recordWsError('AUTH_REQUIRED');
        return next(new Error('AUTH_REQUIRED'));
      }
    });

    this.sweepTimer = setInterval(() => {
      const now = Date.now();
      for (const [id, rate] of this.rates) {
        if (now >= rate.until) this.rates.delete(id);
      }
    }, 15_000);
    this.sweepTimer.unref();
  }

  onModuleDestroy() {
    this.closing = true;
    if (this.sweepTimer) clearInterval(this.sweepTimer);
  }

  private consumeRate(userId: string): boolean {
    const now = Date.now();
    let rate = this.rates.get(userId);
    if (!rate || now >= rate.until) {
      rate = { count: 0, until: now + 60_000 };
      this.rates.set(userId, rate);
    }
    rate.count += 1;
    return rate.count <= 60;
  }

  getOnlineUsers(companyId: string): Array<{ id: string; name: string }> {
    const unique = new Map<string, { id: string; name: string }>();
    for (const socket of this.sockets.values()) {
      const user: ChatAuthUser | undefined = socket.data.user;
      if (user && user.companyId === companyId) {
        unique.set(user.id, { id: user.id, name: user.name });
      }
    }
    return [...unique.values()].sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
  }

  private emitPresence(companyId: string) {
    if (!this.server) return;
    const users = this.getOnlineUsers(companyId);
    this.server.to(`company:${companyId}`).emit('chat:presence', { users });
  }

  broadcastToCompany(companyId: string, event: string, payload: unknown) {
    if (!this.server) return;
    this.server.to(`company:${companyId}`).emit(event, payload);
  }

  revokeUserSockets(userId: string, minTokenVersion: number) {
    const affectedCompanies = new Set<string>();
    for (const socket of this.sockets.values()) {
      const user: ChatAuthUser | undefined = socket.data.user;
      if (user && user.id === userId && (user.tokenVersion ?? 0) < minTokenVersion) {
        affectedCompanies.add(user.companyId);
        socket.disconnect(true);
      }
    }
    for (const companyId of affectedCompanies) {
      this.emitPresence(companyId);
    }
  }

  handleConnection(socket: Socket) {
    const user: ChatAuthUser | undefined = socket.data.user;
    if (!user) {
      socket.disconnect(true);
      return;
    }

    this.sockets.set(socket.id, socket);
    this.metrics.setWsClients(this.sockets.size);
    socket.join(`company:${user.companyId}`);

    socket.emit('chat:ready', {
      roomId: socket.data.roomId,
      userId: user.id,
    });
    this.emitPresence(user.companyId);

    socket.on('chat:history', async (input: any, ack?: (res: any) => void) => {
      if (typeof ack !== 'function') return;
      if (!this.consumeRate(user.id)) {
        this.metrics.recordWsError('RATE_LIMIT');
        return ack({ ok: false, code: 'RATE_LIMIT', message: 'Espera un minuto antes de continuar.' });
      }
      try {
        const result = await this.chatService.history(
          user.companyId,
          input?.roomId,
          input?.before,
        );
        return ack({ ok: true, ...result });
      } catch (err: any) {
        const code = err?.status === 400 ? 'INVALID_INPUT' : err?.status === 404 ? 'FORBIDDEN' : 'CHAT_UNAVAILABLE';
        this.metrics.recordWsError(code);
        return ack({ ok: false, code, message: err?.message || 'No se pudo cargar el historial.' });
      }
    });

    socket.on('chat:send', async (input: any, ack?: (res: any) => void) => {
      if (typeof ack !== 'function') return;
      if (!this.consumeRate(user.id)) {
        this.metrics.recordWsError('RATE_LIMIT');
        return ack({ ok: false, code: 'RATE_LIMIT', message: 'Espera un minuto antes de continuar.' });
      }
      try {
        const message = await this.chatService.sendMessage(user, input?.roomId, input?.content);
        this.broadcastToCompany(user.companyId, 'chat:message', message);
        return ack({ ok: true, message });
      } catch (err: any) {
        const code = err?.status === 400 ? 'INVALID_INPUT' : err?.status === 404 ? 'FORBIDDEN' : 'CHAT_UNAVAILABLE';
        this.metrics.recordWsError(code);
        return ack({ ok: false, code, message: err?.message || 'No se pudo enviar el mensaje.' });
      }
    });

    logger.info({ userId: user.id, companyId: user.companyId }, 'WebSocket client connected');
  }

  handleDisconnect(socket: Socket) {
    this.sockets.delete(socket.id);
    this.metrics.setWsClients(this.sockets.size);
    const user: ChatAuthUser | undefined = socket.data.user;
    if (!this.closing && user) {
      this.emitPresence(user.companyId);
    }
  }
}
