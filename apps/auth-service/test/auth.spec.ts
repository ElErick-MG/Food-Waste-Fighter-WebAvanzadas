import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';
import { RabbitMqService } from '../src/messaging/rabbitmq.service';
import { ResetMailService } from '../src/auth/reset-mail';

function createInMemoryAuthPrisma() {
  const companies = new Map<string, any>();
  const users = new Map<string, any>();
  const resetTokens = new Map<string, any>();
  let seq = 1;

  const prisma: any = {
    isHealthy: jest.fn(async () => true),
    $connect: jest.fn(async () => undefined),
    $disconnect: jest.fn(async () => undefined),
    $transaction: jest.fn(async (cb: any) => cb(prisma)),
    company: {
      create: jest.fn(async ({ data }: any) => {
        const record = { id: `comp-${seq++}`, createdAt: new Date(), description: null, ...data };
        companies.set(record.id, record);
        return record;
      }),
      findUnique: jest.fn(async ({ where }: any) => companies.get(where.id) || null),
    },
    user: {
      create: jest.fn(async ({ data }: any) => {
        for (const existing of users.values()) {
          if (existing.email === data.email) {
            const err: any = new Error('Unique constraint failed');
            err.code = 'P2002';
            throw err;
          }
        }
        const record = {
          id: `usr-${seq++}`,
          tokenVersion: 0,
          createdAt: new Date(),
          ...data,
        };
        users.set(record.id, record);
        return record;
      }),
      findUnique: jest.fn(async ({ where, include, select }: any) => {
        let found: any = null;
        if (where.id) found = users.get(where.id) || null;
        else if (where.email) {
          found = [...users.values()].find((u) => u.email === where.email) || null;
        }
        if (!found) return null;
        const company = companies.get(found.companyId);
        if (include?.company || select?.company) {
          return { ...found, company: { name: company?.name || '' } };
        }
        return { ...found };
      }),
      findMany: jest.fn(async ({ where }: any) => {
        return [...users.values()].filter((u) => u.companyId === where.companyId);
      }),
      update: jest.fn(async ({ where, data }: any) => {
        const user = users.get(where.id);
        if (!user) throw new Error('Not found');
        if (data.passwordHash) user.passwordHash = data.passwordHash;
        if (data.tokenVersion?.increment) user.tokenVersion += data.tokenVersion.increment;
        return { ...user };
      }),
    },
    passwordResetToken: {
      upsert: jest.fn(async ({ where, create, update }: any) => {
        const existing = resetTokens.get(where.userId);
        const record = existing
          ? { ...existing, ...update }
          : { id: `rst-${seq++}`, consumedAt: null, ...create };
        resetTokens.set(where.userId, record);
        return record;
      }),
      findFirst: jest.fn(async ({ where }: any) => {
        for (const rec of resetTokens.values()) {
          if (
            rec.tokenHash === where.tokenHash &&
            rec.consumedAt === null &&
            rec.expiresAt > where.expiresAt.gt
          ) {
            return { ...rec };
          }
        }
        return null;
      }),
      updateMany: jest.fn(async ({ where, data }: any) => {
        let count = 0;
        for (const rec of resetTokens.values()) {
          if (
            rec.tokenHash === where.tokenHash &&
            rec.consumedAt === null &&
            rec.expiresAt > where.expiresAt.gt
          ) {
            rec.consumedAt = data.consumedAt;
            count += 1;
          }
        }
        return { count };
      }),
    },
  };

  return { prisma, users };
}

describe('auth-service (HTTP + JWT + Argon2id + RBAC + RabbitMQ)', () => {
  let app: INestApplication;
  let publishedEvents: Array<{ routingKey: string; companyId: string; payload: any }> = [];
  let deliveredMails: Array<{ email: string; link: string }> = [];

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    process.env.JWT_SECRET = 'test-jwt-secret-key-at-least-32-chars-long';
    process.env.JWT_ISSUER = 'fwf-auth-service';
    process.env.JWT_AUDIENCE = 'fwf-platform';

    const { prisma } = createInMemoryAuthPrisma();
    const rabbitmqMock = {
      isConnected: () => true,
      publish: jest.fn(async (routingKey: string, companyId: string, payload: any) => {
        publishedEvents.push({ routingKey, companyId, payload });
      }),
    };
    const mailMock = {
      deliver: jest.fn(async (mail: { email: string; link: string }) => {
        deliveredMails.push(mail);
      }),
    };

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue(prisma)
      .overrideProvider(RabbitMqService)
      .useValue(rabbitmqMock)
      .overrideProvider(ResetMailService)
      .useValue(mailMock)
      .compile();

    app = moduleRef.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }),
    );
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    publishedEvents = [];
    deliveredMails = [];
  });

  it('registers a company + ADMIN, emits JWT and publishes auth.user.registered', async () => {
    const res = await request(app.getHttpServer())
      .post('/auth/register')
      .send({
        name: 'Ana Gómez',
        email: 'ANA@Cafe.Example',
        password: 'ClaveMuySegura2026!',
        confirmPassword: 'ClaveMuySegura2026!',
        companyName: 'Café Central',
      })
      .expect(201);

    expect(res.body.accessToken).toBeDefined();
    expect(res.body.user.email).toBe('ana@cafe.example');
    expect(res.body.user.role).toBe('ADMIN');
    expect(publishedEvents).toHaveLength(1);
    expect(publishedEvents[0].routingKey).toBe('auth.user.registered');
  });

  it('rejects duplicate email (409), password mismatch (400) and unknown fields (400)', async () => {
    await request(app.getHttpServer())
      .post('/auth/register')
      .send({
        name: 'Otra Ana',
        email: 'ana@cafe.example',
        password: 'ClaveMuySegura2026!',
        confirmPassword: 'ClaveMuySegura2026!',
        companyName: 'Otro Café',
      })
      .expect(409);

    await request(app.getHttpServer())
      .post('/auth/register')
      .send({
        name: 'Luis',
        email: 'luis@cafe.example',
        password: 'ClaveMuySegura2026!',
        confirmPassword: 'OtraClaveDistinta2026!',
        companyName: 'Café Sur',
      })
      .expect(400);

    await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email: 'ana@cafe.example', password: 'ClaveMuySegura2026!', role: 'ADMIN' })
      .expect(400);
  });

  it('authenticates with Argon2id, enforces RBAC on /users/team and publishes member_added', async () => {
    await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email: 'ana@cafe.example', password: 'WrongPassword123!' })
      .expect(401);

    const loginAdmin = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email: 'ana@cafe.example', password: 'ClaveMuySegura2026!' })
      .expect(200);

    const adminToken = loginAdmin.body.accessToken;

    await request(app.getHttpServer())
      .post('/users/team')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Carlos Ruiz',
        email: 'carlos@cafe.example',
        password: 'EmpleadoSeguro2026!',
        confirmPassword: 'EmpleadoSeguro2026!',
      })
      .expect(201);

    expect(publishedEvents.some((e) => e.routingKey === 'auth.team.member_added')).toBe(true);

    const loginEmp = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email: 'carlos@cafe.example', password: 'EmpleadoSeguro2026!' })
      .expect(200);

    const empToken = loginEmp.body.accessToken;

    // EMPLOYEE cannot access /users/team (ADMIN only)
    await request(app.getHttpServer())
      .get('/users/team')
      .set('Authorization', `Bearer ${empToken}`)
      .expect(403);

    // ADMIN can list team
    const teamRes = await request(app.getHttpServer())
      .get('/users/team')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(teamRes.body.users).toHaveLength(2);
  });

  it('handles one-time password recovery, consumes token once and revokes previous JWTs', async () => {
    const loginBefore = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email: 'ana@cafe.example', password: 'ClaveMuySegura2026!' })
      .expect(200);
    const oldToken = loginBefore.body.accessToken;

    await request(app.getHttpServer())
      .post('/auth/forgot')
      .send({ email: 'ana@cafe.example' })
      .expect(200);

    expect(deliveredMails).toHaveLength(1);
    expect(publishedEvents.some((e) => e.routingKey === 'auth.password_reset.requested')).toBe(true);

    const token = new URL(deliveredMails[0].link).searchParams.get('token');
    expect(token).toMatch(/^[a-f0-9]{64}$/);

    // Reset password succeeds once
    await request(app.getHttpServer())
      .post('/auth/reset')
      .send({
        token,
        password: 'NuevaClaveSegura2026!',
        confirmPassword: 'NuevaClaveSegura2026!',
      })
      .expect(200);

    expect(publishedEvents.some((e) => e.routingKey === 'auth.password_reset.completed')).toBe(true);

    // Reusing the same token fails
    await request(app.getHttpServer())
      .post('/auth/reset')
      .send({
        token,
        password: 'OtraClaveSegura2026!',
        confirmPassword: 'OtraClaveSegura2026!',
      })
      .expect(400);

    // Old JWT is immediately revoked via tokenVersion check
    await request(app.getHttpServer())
      .get('/auth/me')
      .set('Authorization', `Bearer ${oldToken}`)
      .expect(401);

    // New password logs in successfully
    await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email: 'ana@cafe.example', password: 'NuevaClaveSegura2026!' })
      .expect(200);
  });

  it('exposes /health and Prometheus /metrics', async () => {
    const health = await request(app.getHttpServer()).get('/health').expect(200);
    expect(health.body).toMatchObject({ status: 'ok', service: 'auth-service', database: 'up' });

    const metrics = await request(app.getHttpServer()).get('/metrics').expect(200);
    expect(metrics.text).toContain('fwf_http_requests_total');
    expect(metrics.text).toContain('fwf_http_request_duration_seconds');
  });
});
