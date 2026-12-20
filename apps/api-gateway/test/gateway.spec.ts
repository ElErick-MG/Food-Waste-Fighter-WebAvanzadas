import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { createServer, Server } from 'node:http';
import request from 'supertest';
import { AppModule } from '../src/app.module';

function startStubServer(handler: (req: any, res: any) => void): Promise<{ server: Server; url: string }> {
  return new Promise((resolve) => {
    const server = createServer(handler);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address() as any;
      resolve({ server, url: `http://127.0.0.1:${addr.port}` });
    });
  });
}

describe('api-gateway (JWT, RBAC, Composition, Circuit Breaker, Metrics)', () => {
  let app: INestApplication;
  let jwtService: JwtService;
  let authStub: Server;
  let coreStub: Server;
  let chatStub: Server;
  let chatShouldFail = false;
  let adminToken: string;
  let empToken: string;
  let lastAuthCorrelationId = '';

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
    process.env.CB_VOLUME_THRESHOLD = '2';
    process.env.CB_ERROR_THRESHOLD = '50';
    process.env.CB_RESET_TIMEOUT_MS = '30000';

    const auth = await startStubServer((req, res) => {
      lastAuthCorrelationId = String(req.headers['x-correlation-id'] || '');
      res.setHeader('Content-Type', 'application/json');
      if (req.url === '/users/summary') {
        return res.end(
          JSON.stringify({
            company: { id: 'comp-1', name: 'Café Demo' },
            totalMembers: 3,
            adminsCount: 1,
            employeesCount: 2,
            members: [{ id: 'u1', name: 'Ana', role: 'ADMIN' }],
          }),
        );
      }
      if (req.url === '/users/team') {
        return res.end(JSON.stringify({ users: [{ id: 'u1', name: 'Ana', role: 'ADMIN' }] }));
      }
      res.statusCode = 404;
      res.end(JSON.stringify({ message: 'Not found' }));
    });
    authStub = auth.server;

    const core = await startStubServer((req, res) => {
      res.setHeader('Content-Type', 'application/json');
      if (req.url === '/dashboard/summary') {
        return res.end(
          JSON.stringify({
            metrics: { total: 5, soon: 2, expired: 0, low: 1 },
            alerts: [{ id: 'f1', name: 'Leche' }],
            suggested: [{ id: 'r1', name: 'Flan' }],
            today: '2026-12-20',
            businessTimezone: 'America/Guayaquil',
          }),
        );
      }
      res.statusCode = 200;
      res.end(JSON.stringify({ categories: [] }));
    });
    coreStub = core.server;

    const chat = await startStubServer((req, res) => {
      res.setHeader('Content-Type', 'application/json');
      if (chatShouldFail) {
        res.statusCode = 500;
        return res.end(JSON.stringify({ message: 'Internal Chat Error' }));
      }
      if (req.url === '/chat/overview') {
        return res.end(
          JSON.stringify({
            roomId: 'room-1',
            roomName: 'General',
            onlineCount: 2,
            onlineUsers: [{ id: 'u1', name: 'Ana' }],
            recentMessages: [{ id: 'm1', content: 'Hola' }],
          }),
        );
      }
      res.end(JSON.stringify({ ok: true }));
    });
    chatStub = chat.server;

    process.env.AUTH_SERVICE_URL = auth.url;
    process.env.CORE_SERVICE_URL = core.url;
    process.env.CHAT_SERVICE_URL = chat.url;

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication();
    await app.init();

    jwtService = moduleRef.get(JwtService);
    adminToken = sign({
      sub: 'u1',
      companyId: 'comp-1',
      companyName: 'Café Demo',
      name: 'Ana',
      email: 'ana@demo.example',
      role: 'ADMIN',
      tokenVersion: 0,
    });
    empToken = sign({
      sub: 'u2',
      companyId: 'comp-1',
      companyName: 'Café Demo',
      name: 'Carlos',
      email: 'carlos@demo.example',
      role: 'EMPLOYEE',
      tokenVersion: 0,
    });
  });

  afterAll(async () => {
    await app.close();
    await Promise.all([
      new Promise<void>((r) => authStub.close(() => r())),
      new Promise<void>((r) => coreStub.close(() => r())),
      new Promise<void>((r) => chatStub.close(() => r())),
    ]);
  });

  it('rejects unauthenticated requests (401) and enforces ADMIN RBAC (403) at the gateway', async () => {
    await request(app.getHttpServer()).get('/api/dashboard/overview').expect(401);

    await request(app.getHttpServer())
      .get('/api/users/team')
      .set('Authorization', `Bearer ${empToken}`)
      .expect(403);

    const team = await request(app.getHttpServer())
      .get('/api/users/team')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(team.body.users).toHaveLength(1);
  });

  it('composes GET /api/dashboard/overview from core-service, auth-service and chat-service', async () => {
    chatShouldFail = false;
    const res = await request(app.getHttpServer())
      .get('/api/dashboard/overview')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(res.body.inventory.metrics.total).toBe(5);
    expect(res.body.team.totalMembers).toBe(3);
    expect(res.body.chat.onlineCount).toBe(2);
    expect(res.body.degradedServices).toEqual([]);
  });

  it('trips Opossum Circuit Breaker on chat-service failures and returns controlled fallback in composition', async () => {
    chatShouldFail = true;

    // Trigger enough failures to trip the circuit breaker (volumeThreshold=2)
    await request(app.getHttpServer())
      .get('/api/dashboard/overview')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    const res = await request(app.getHttpServer())
      .get('/api/dashboard/overview')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    // Composition still succeeds with inventory & team intact, while chat falls back gracefully
    expect(res.body.inventory.metrics.total).toBe(5);
    expect(res.body.team.totalMembers).toBe(3);
    expect(res.body.chat.onlineCount).toBe(0);
    expect(res.body.degradedServices).toContain('chat-service');

    const health = await request(app.getHttpServer()).get('/health').expect(200);
    expect(health.body.circuitBreakers['chat-service']).toBe('open');
    expect(health.body.status).toBe('degraded');
  });

  it('exposes Prometheus /metrics including HTTP latency, errors and circuit breaker state', async () => {
    const metrics = await request(app.getHttpServer()).get('/metrics').expect(200);
    expect(metrics.text).toContain('fwf_http_requests_total');
    expect(metrics.text).toContain('fwf_http_request_duration_seconds');
    expect(metrics.text).toContain('fwf_circuit_breaker_state');
  });
});
