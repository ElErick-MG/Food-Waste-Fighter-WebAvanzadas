import { PrismaClient, Role } from '@fwf/prisma-auth';
import * as argon2 from 'argon2';
import { randomBytes } from 'node:crypto';

const prisma = new PrismaClient();
const ARGON2_OPTS: argon2.Options = {
  type: argon2.argon2id,
  memoryCost: 19456,
  timeCost: 2,
  parallelism: 1,
};

async function main() {
  // Demo seed: random discarded passwords by default (access via password recovery),
  // unless SEED_DEMO_PASSWORD is explicitly provided in development.
  const demoPassword = process.env.SEED_DEMO_PASSWORD || randomBytes(32).toString('base64url');
  const [adminHash, employeeHash] = await Promise.all([
    argon2.hash(demoPassword, ARGON2_OPTS),
    argon2.hash(demoPassword, ARGON2_OPTS),
  ]);

  await prisma.company.upsert({
    where: { id: 'demo-cafeteria' },
    update: {},
    create: {
      id: 'demo-cafeteria',
      name: 'Cafetería Semilla (ficticia)',
      description: 'Datos sintéticos para Food Waste Fighter (Microservicios).',
    },
  });

  await prisma.user.upsert({
    where: { id: 'demo-admin' },
    update: {},
    create: {
      id: 'demo-admin',
      companyId: 'demo-cafeteria',
      role: Role.ADMIN,
      name: 'Administración Semilla',
      email: 'admin@semilla.example',
      passwordHash: adminHash,
    },
  });

  await prisma.user.upsert({
    where: { id: 'demo-employee' },
    update: {},
    create: {
      id: 'demo-employee',
      companyId: 'demo-cafeteria',
      role: Role.EMPLOYEE,
      name: 'Equipo Semilla',
      email: 'equipo@semilla.example',
      passwordHash: employeeHash,
    },
  });

  console.log('auth-service seed completed (idempotent).');
}

main()
  .catch((err) => {
    console.error('auth-service seed failed:', err.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
