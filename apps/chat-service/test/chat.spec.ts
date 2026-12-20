import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { io as createClient, Socket } from 'socket.io-client';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';
import { RabbitMqService } from '../src/messaging/rabbitmq.service';

function createInMemoryChatPrisma() {
  const rooms = new Map<string, any>();
  const messages: any[] = [];
  const directory = new Map<string, any>();
  let seq = 1;

  return {
    isHealthy: jest.fn(async () => true),
    $connect: jest.fn(async () => undefined),
    $disconnect: jest.fn(async () => undefined),
    chatRoom: {
      upsert: jest.fn(async ({ where, create }: any) => {
        const key = `${where.companyId_name.companyId}:${where.companyId_name.name}`;
        if (rooms.has(key)) return rooms.get(key);
        const rec = { id: `room-${seq++}`, ...create };
        rooms.set(key, rec);
        return rec;
      }),
    },
    chatMessage: {
      findFirst: jest.fn(async ({ where }: any) =>
        messages.find((m) => m.id === where.id && m.companyId === where.companyId && m.roomId === where.roomId) || null,
      ),
      findMany: jest.fn(async ({ where, take = 51 }: any) => {
        const filtered = messages
          .filter((m) => m.companyId === where.companyId && m.roomId === where.roomId)
          .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime() || b.id.localeCompare(a.id));
        return filtered.slice(0, take);
      }),
      create: jest.fn(async ({ data }: any) => {
        const rec = { id: `msg-${seq++}`, createdAt: new Date(), ...data };
        messages.push(rec);
        return rec;
      }),
    },
    userDirectory: {
      findUnique: jest.fn(async ({ where }: any) => directory.get(where.userId) || null),
      upsert: jest.fn(async ({ where, create, update }: any) => {
        const existing = directory.get(where.userId);
        const rec = existing ? { ...existing, ...update } : { ...create };
        directory.set(where.userId, rec);
        return rec;
      }),
      updateMany: jest.fn(async ({ where, data }: any) => {
        const existing = directory.get(where.userId);
        if (!existing) return { count: 0 };
        Object.assign(existing, data);
        return { count: 1 };
      }),
    },
  };
}

describe('chat-service (REST + Socket.IO JWT Handshake + Presence + RabbitMQ Events)', () => {
  let app: INestApplication;
  let baseUrl: string;
  let jwtService: JwtService;
  let rabbitService: RabbitMqService;
  let tokenA1: string;
  let tokenA2: string;
  let tokenB: string;

  const sign = (payload: any) =>
    jwtService.sign(payload, {
      secret: process.env.JWT_SECRET,
      issuer: process.env.JWT_ISSUER,
      audience: process.env.JWT_AUDIENCE,
    });

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    process.env.JWT_SECRET = 'test-jwt-secret-key-at-least-32-chars-long';
    process.env.JWT_ISSUER = 'fwf-auth-service';
    process.env.JWT_AUDIENCE = 'fwf-platform';

    const prisma = createInMemoryChatPrisma();
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue(prisma)
      .compile();

    app = moduleRef.createNestApplication();
    await app.listen(0, '127.0.0.1');
    const addr = app.getHttpServer().address();
    baseUrl = `http://127.0.0.1:${addr.port}`;

    jwtService = moduleRef.get(JwtService);
    rabbitService = moduleRef.get(RabbitMqService);

    tokenA1 = sign({
      sub: 'user-a1',
      companyId: 'comp-a',
      companyName: 'Café A',
      name: 'Ana',
      email: 'ana@a.example',
      role: 'ADMIN',
      tokenVersion: 0,
    });
    tokenA2 = sign({
      sub: 'user-a2',
      companyId: 'comp-a',
      companyName: 'Café A',
      name: 'Carlos',
      email: 'carlos@a.example',
      role: 'EMPLOYEE',
      tokenVersion: 0,
    });
    tokenB = sign({
      sub: 'user-b1',
      companyId: 'comp-b',
      companyName: 'Café B',
      name: 'Sofía',
      email: 'sofia@b.example',
      role: 'ADMIN',
      tokenVersion: 0,
    });
  });

  afterAll(async () => {
    await app.close();
  });

  it('rejects unauthenticated Socket.IO handshakes with AUTH_REQUIRED', async () => {
    const err = await new Promise<Error>((resolve) => {
      const client = createClient(baseUrl, { reconnection: false });
      client.on('connect_error', (e) => {
        client.close();
        resolve(e);
      });
    });
    expect(err.message).toBe('AUTH_REQUIRED');
  });

  it('delivers real-time messages between two users in same company, isolates other companies, and broadcasts RabbitMQ events', async () => {
    const connect = (token: string) =>
      new Promise<{ socket: Socket; ready: { roomId: string; userId: string } }>((resolve, reject) => {
        const socket = createClient(baseUrl, {
          auth: { token },
          reconnection: false,
          transports: ['websocket'],
        });
        socket.once('chat:ready', (ready) => resolve({ socket, ready }));
        socket.once('connect_error', reject);
      });

    const a1 = await connect(tokenA1);
    const a2 = await connect(tokenA2);
    const b1 = await connect(tokenB);

    const bMessages: any[] = [];
    b1.socket.on('chat:message', (m) => bMessages.push(m));

    // Send message from a1 -> received by a2
    const receivedByA2 = new Promise<any>((resolve) => a2.socket.once('chat:message', resolve));
    const ack = await new Promise<any>((resolve) =>
      a1.socket.emit('chat:send', { roomId: a1.ready.roomId, content: 'Hola equipo, revisen la leche.' }, resolve),
    );
    expect(ack.ok).toBe(true);
    expect(ack.message.sender.name).toBe('Ana');

    const msg = await receivedByA2;
    expect(msg.content).toBe('Hola equipo, revisen la leche.');
    expect(bMessages).toHaveLength(0);

    // Reject control chars in chat message
    const badAck = await new Promise<any>((resolve) =>
      a1.socket.emit('chat:send', { roomId: a1.ready.roomId, content: 'bad\u0000text' }, resolve),
    );
    expect(badAck.ok).toBe(false);
    expect(badAck.code).toBe('INVALID_INPUT');

    // RabbitMQ inventory.item.created event emits inventory:changed to company A only
    const invNotif = new Promise<any>((resolve) => a2.socket.once('inventory:changed', resolve));
    await rabbitService.handleDomainEvent({
      eventType: 'inventory.item.created',
      companyId: 'comp-a',
      payload: { itemId: 'food-1', action: 'created', name: 'Leche', expiration: 'critical', nearExpiry: true },
    });
    const receivedNotif = await invNotif;
    expect(receivedNotif).toMatchObject({ itemId: 'food-1', action: 'created', name: 'Leche', nearExpiry: true });

    // REST overview & history endpoints
    const overview = await request(app.getHttpServer())
      .get('/chat/overview')
      .set('Authorization', `Bearer ${tokenA1}`)
      .expect(200);
    expect(overview.body.onlineCount).toBe(2);
    expect(overview.body.recentMessages).toHaveLength(1);

    a1.socket.close();
    a2.socket.close();
    b1.socket.close();
  });

  it('revokes connected sockets immediately when auth.password_reset.completed arrives from RabbitMQ', async () => {
    const socket = createClient(baseUrl, {
      auth: { token: tokenA2 },
      reconnection: false,
      transports: ['websocket'],
    });
    await new Promise<void>((resolve, reject) => {
      socket.once('chat:ready', () => resolve());
      socket.once('connect_error', reject);
    });

    const disconnected = new Promise<string>((resolve) => socket.once('disconnect', resolve));
    await rabbitService.handleDomainEvent({
      eventType: 'auth.password_reset.completed',
      companyId: 'comp-a',
      payload: { userId: 'user-a2', tokenVersion: 1, reason: 'password_reset' },
    });

    const reason = await disconnected;
    expect(reason).toBe('io server disconnect');

    // Reconnecting with the revoked token (tokenVersion 0 < 1) is rejected
    const err = await new Promise<Error>((resolve) => {
      const retry = createClient(baseUrl, {
        auth: { token: tokenA2 },
        reconnection: false,
        transports: ['websocket'],
      });
      retry.on('connect_error', (e) => {
        retry.close();
        resolve(e);
      });
    });
    expect(err.message).toBe('AUTH_REQUIRED');
  });

  it('exposes /health and Prometheus /metrics including WS metrics', async () => {
    const health = await request(app.getHttpServer()).get('/health').expect(200);
    expect(health.body).toMatchObject({ service: 'chat-service', database: 'up' });
    expect(['ok', 'degraded']).toContain(health.body.status);

    const metrics = await request(app.getHttpServer()).get('/metrics').expect(200);
    expect(metrics.text).toContain('fwf_http_requests_total');
    expect(metrics.text).toContain('fwf_ws_connected_clients');
    expect(metrics.text).toContain('fwf_ws_errors_total');
  });
});
