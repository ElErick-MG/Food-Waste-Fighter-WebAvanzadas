import { INestApplication, ValidationPipe } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';
import { RabbitMqService } from '../src/messaging/rabbitmq.service';
import { addDays, businessToday, computeExpiration, dateInput } from '../src/expiration/expiration';
import { ingredientMatches } from '../src/recipes/recipes.service';

function createInMemoryCorePrisma() {
  const inventories = new Map<string, any>();
  const categories = new Map<string, any>();
  const items = new Map<string, any>();
  const recipes = new Map<string, any>();
  let seq = 1;

  const prisma: any = {
    isHealthy: jest.fn(async () => true),
    $connect: jest.fn(async () => undefined),
    $disconnect: jest.fn(async () => undefined),
    $transaction: jest.fn(async (ops: any[]) => Promise.all(ops)),
    inventory: {
      upsert: jest.fn(async ({ where, create }: any) => {
        for (const inv of inventories.values()) {
          if (inv.companyId === where.companyId) return inv;
        }
        const record = { id: `inv-${seq++}`, ...create };
        inventories.set(record.id, record);
        return record;
      }),
    },
    category: {
      count: jest.fn(async ({ where }: any) =>
        [...categories.values()].filter((c) => c.companyId === where.companyId).length,
      ),
      findMany: jest.fn(async ({ where }: any) =>
        [...categories.values()]
          .filter((c) => c.companyId === where.companyId)
          .map((c) => ({
            ...c,
            _count: {
              items: [...items.values()].filter((i) => i.categoryId === c.id && i.companyId === c.companyId).length,
            },
          })),
      ),
      findFirst: jest.fn(async ({ where }: any) =>
        [...categories.values()].find((c) => c.companyId === where.companyId && c.id === where.id) || null,
      ),
      create: jest.fn(async ({ data }: any) => {
        for (const c of categories.values()) {
          if (c.companyId === data.companyId && c.name === data.name) {
            const err: any = new Error('Unique');
            err.code = 'P2002';
            throw err;
          }
        }
        const rec = { id: `cat-${seq++}`, ...data };
        categories.set(rec.id, rec);
        return rec;
      }),
      updateMany: jest.fn(async ({ where, data }: any) => {
        const c = categories.get(where.id);
        if (!c || c.companyId !== where.companyId) return { count: 0 };
        Object.assign(c, data);
        return { count: 1 };
      }),
      deleteMany: jest.fn(async ({ where }: any) => {
        const c = categories.get(where.id);
        if (!c || c.companyId !== where.companyId) return { count: 0 };
        const inUse = [...items.values()].some((i) => i.categoryId === c.id);
        if (inUse) {
          const err: any = new Error('FK Restrict');
          err.code = 'P2003';
          throw err;
        }
        categories.delete(c.id);
        return { count: 1 };
      }),
    },
    foodItem: {
      count: jest.fn(async ({ where }: any) =>
        [...items.values()].filter((i) => i.companyId === where.companyId).length,
      ),
      findMany: jest.fn(async ({ where, skip = 0, take }: any) => {
        let arr = [...items.values()].filter((i) => i.companyId === where.companyId);
        if (where.categoryId) arr = arr.filter((i) => i.categoryId === where.categoryId);
        if (where.OR) {
          const q = where.OR[0].name.contains.toLowerCase();
          arr = arr.filter(
            (i) =>
              i.name.toLowerCase().includes(q) ||
              (categories.get(i.categoryId)?.name || '').toLowerCase().includes(q),
          );
        }
        arr.sort((a, b) => a.expiresDate.getTime() - b.expiresDate.getTime());
        const sliced = take ? arr.slice(skip, skip + take) : arr.slice(skip);
        return sliced.map((i) => ({ ...i, category: categories.get(i.categoryId) }));
      }),
      findFirst: jest.fn(async ({ where }: any) => {
        const found = items.get(where.id);
        if (!found || found.companyId !== where.companyId) return null;
        return { ...found, category: categories.get(found.categoryId) };
      }),
      create: jest.fn(async ({ data }: any) => {
        const rec = { id: `food-${seq++}`, ...data };
        items.set(rec.id, rec);
        return { ...rec, category: categories.get(rec.categoryId) };
      }),
      updateMany: jest.fn(async ({ where, data }: any) => {
        const found = items.get(where.id);
        if (!found || found.companyId !== where.companyId) return { count: 0 };
        Object.assign(found, data);
        return { count: 1 };
      }),
      deleteMany: jest.fn(async ({ where }: any) => {
        const found = items.get(where.id);
        if (!found || found.companyId !== where.companyId) return { count: 0 };
        items.delete(where.id);
        return { count: 1 };
      }),
    },
    recipe: {
      count: jest.fn(async ({ where }: any) =>
        [...recipes.values()].filter((r) => r.companyId === where.companyId).length,
      ),
      findMany: jest.fn(async ({ where }: any) =>
        [...recipes.values()].filter((r) => r.companyId === where.companyId),
      ),
      findFirst: jest.fn(async ({ where }: any) => {
        const r = recipes.get(where.id);
        return r && r.companyId === where.companyId ? r : null;
      }),
      create: jest.fn(async ({ data }: any) => {
        const id = `rec-${seq++}`;
        const ingredients = (data.ingredients?.create || []).map((ing: any) => ({
          id: `ing-${seq++}`,
          recipeId: id,
          ...ing,
        }));
        const rec = {
          id,
          companyId: data.companyId,
          name: data.name,
          description: data.description,
          preparation: data.preparation,
          ingredients,
        };
        recipes.set(id, rec);
        return rec;
      }),
    },
  };
  return prisma;
}

describe('core-service (Categories, Inventory, Expiration, Recipes, Dashboard, RBAC, RabbitMQ)', () => {
  let app: INestApplication;
  let jwtService: JwtService;
  let adminToken: string;
  let empToken: string;
  let otherCompanyToken: string;
  let events: Array<{ routingKey: string; companyId: string; payload: any }> = [];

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
    process.env.BUSINESS_TIMEZONE = 'America/Guayaquil';

    const prisma = createInMemoryCorePrisma();
    const rabbitmqMock = {
      isConnected: () => true,
      publish: jest.fn(async (routingKey: string, companyId: string, payload: any) => {
        events.push({ routingKey, companyId, payload });
      }),
    };

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue(prisma)
      .overrideProvider(RabbitMqService)
      .useValue(rabbitmqMock)
      .compile();

    app = moduleRef.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }),
    );
    await app.init();

    jwtService = moduleRef.get(JwtService);
    adminToken = sign({
      sub: 'u-admin',
      companyId: 'comp-1',
      companyName: 'Café Uno',
      name: 'Admin',
      email: 'admin@uno.example',
      role: 'ADMIN',
      tokenVersion: 0,
    });
    empToken = sign({
      sub: 'u-emp',
      companyId: 'comp-1',
      companyName: 'Café Uno',
      name: 'Emp',
      email: 'emp@uno.example',
      role: 'EMPLOYEE',
      tokenVersion: 0,
    });
    otherCompanyToken = sign({
      sub: 'u-other',
      companyId: 'comp-2',
      companyName: 'Café Dos',
      name: 'Other',
      email: 'admin@dos.example',
      role: 'ADMIN',
      tokenVersion: 0,
    });
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    events = [];
  });

  it('computes civil expiration thresholds including singular 1 día and recipe matching', () => {
    const today = businessToday('America/Guayaquil');
    expect(computeExpiration(addDays(today, -1), today).code).toBe('expired');
    expect(computeExpiration(addDays(today, 1), today)).toMatchObject({
      code: 'critical',
      label: 'Crítico: 1 día',
    });
    expect(computeExpiration(addDays(today, 4), today).code).toBe('warning');
    expect(computeExpiration(addDays(today, 8), today).code).toBe('normal');
    expect(ingredientMatches('Zanahoria', 'Zanahoria fresca')).toBe(true);
    expect(ingredientMatches('', 'Zanahoria')).toBe(false);
  });

  it('enforces RBAC on categories and assigns default palette color', async () => {
    await request(app.getHttpServer())
      .post('/categories')
      .set('Authorization', `Bearer ${empToken}`)
      .send({ name: 'Vegetales' })
      .expect(403);

    const created = await request(app.getHttpServer())
      .post('/categories')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Vegetales' })
      .expect(201);

    expect(created.body.category.color).toMatch(/^#[0-9A-F]{6}$/);
    expect(events.some((e) => e.routingKey === 'category.updated')).toBe(true);
  });

  it('performs full inventory CRUD, validates decimals/dates/HTTPS URL, isolates tenants and publishes RabbitMQ events', async () => {
    const cats = await request(app.getHttpServer())
      .get('/categories')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    const categoryId = cats.body.categories[0].id;
    const today = businessToday('America/Guayaquil');

    // Rejects invalid image URL (http instead of https)
    await request(app.getHttpServer())
      .post('/inventory')
      .set('Authorization', `Bearer ${empToken}`)
      .send({
        name: 'Zanahoria',
        categoryId,
        quantity: '2.500',
        unit: 'kg',
        minimumStock: '1.000',
        receivedDate: dateInput(today),
        expiresDate: dateInput(addDays(today, 2)),
        imageUrl: 'http://insecure.example/img.jpg',
      })
      .expect(400);

    // Rejects expiresDate < receivedDate
    await request(app.getHttpServer())
      .post('/inventory')
      .set('Authorization', `Bearer ${empToken}`)
      .send({
        name: 'Zanahoria',
        categoryId,
        quantity: '2.500',
        unit: 'kg',
        minimumStock: '1.000',
        receivedDate: dateInput(addDays(today, 5)),
        expiresDate: dateInput(today),
      })
      .expect(400);

    // EMPLOYEE can create food item (expires in 2 days -> triggers expiring_soon!)
    const created = await request(app.getHttpServer())
      .post('/inventory')
      .set('Authorization', `Bearer ${empToken}`)
      .send({
        name: 'Zanahoria orgánica',
        categoryId,
        quantity: '2.500',
        unit: 'kg',
        minimumStock: '1.000',
        receivedDate: dateInput(today),
        expiresDate: dateInput(addDays(today, 2)),
        imageUrl: 'https://cdn.example.com/zanahoria.jpg',
      })
      .expect(201);

    const itemId = created.body.item.id;
    expect(events.some((e) => e.routingKey === 'inventory.item.created')).toBe(true);
    expect(events.some((e) => e.routingKey === 'inventory.item.expiring_soon')).toBe(true);

    // Tenant isolation: another company cannot read this item
    await request(app.getHttpServer())
      .get(`/inventory/${itemId}`)
      .set('Authorization', `Bearer ${otherCompanyToken}`)
      .expect(404);

    // Shelf snapshot returns item with expiration state
    const shelf = await request(app.getHttpServer())
      .get('/inventory/shelf')
      .set('Authorization', `Bearer ${empToken}`)
      .expect(200);
    expect(shelf.body.productos).toHaveLength(1);
    expect(shelf.body.puedeEliminar).toBe(false);

    // Category in use cannot be deleted (409)
    await request(app.getHttpServer())
      .delete(`/categories/${categoryId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ confirm: 'yes' })
      .expect(409);

    // EMPLOYEE cannot delete item (403)
    await request(app.getHttpServer())
      .delete(`/inventory/${itemId}`)
      .set('Authorization', `Bearer ${empToken}`)
      .send({ confirm: 'yes' })
      .expect(403);
  });

  it('creates recipes (ADMIN only), matches available stock and returns dashboard summary', async () => {
    await request(app.getHttpServer())
      .post('/recipes')
      .set('Authorization', `Bearer ${empToken}`)
      .send({
        name: 'Sopa',
        description: 'Sopa rica',
        preparation: 'Hervir todo',
        ingredients: [{ name: 'Zanahoria', quantity: '0.500', unit: 'kg' }],
      })
      .expect(403);

    const recipeRes = await request(app.getHttpServer())
      .post('/recipes')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Crema de zanahoria',
        description: 'Aprovecha zanahorias críticas',
        preparation: 'Cocinar y licuar.',
        ingredients: [{ name: 'Zanahoria', quantity: '0.500', unit: 'kg' }],
      })
      .expect(201);

    expect(events.some((e) => e.routingKey === 'recipe.created')).toBe(true);

    const detail = await request(app.getHttpServer())
      .get(`/recipes/${recipeRes.body.recipe.id}`)
      .set('Authorization', `Bearer ${empToken}`)
      .expect(200);
    expect(detail.body.ingredients[0].available).toBe(true);

    const summary = await request(app.getHttpServer())
      .get('/dashboard/summary')
      .set('Authorization', `Bearer ${empToken}`)
      .expect(200);
    expect(summary.body.metrics.total).toBe(1);
    expect(summary.body.metrics.soon).toBe(1);
    expect(summary.body.suggested).toHaveLength(1);
    expect(summary.body.suggested[0].name).toBe('Crema de zanahoria');
  });

  it('exposes /health and Prometheus /metrics', async () => {
    const health = await request(app.getHttpServer()).get('/health').expect(200);
    expect(health.body).toMatchObject({ status: 'ok', service: 'core-service', database: 'up' });

    const metrics = await request(app.getHttpServer()).get('/metrics').expect(200);
    expect(metrics.text).toContain('fwf_http_requests_total');
    expect(metrics.text).toContain('fwf_http_request_duration_seconds');
  });
});
