import { PrismaClient } from '@fwf/prisma-chat';

const prisma = new PrismaClient();

async function main() {
  const companyId = 'demo-cafeteria';

  await prisma.userDirectory.upsert({
    where: { userId: 'demo-admin' },
    update: {},
    create: {
      userId: 'demo-admin',
      companyId,
      name: 'Administración Semilla',
      role: 'ADMIN',
      tokenVersion: 0,
    },
  });

  await prisma.userDirectory.upsert({
    where: { userId: 'demo-employee' },
    update: {},
    create: {
      userId: 'demo-employee',
      companyId,
      name: 'Equipo Semilla',
      role: 'EMPLOYEE',
      tokenVersion: 0,
    },
  });

  await prisma.chatRoom.upsert({
    where: { id: 'demo-general' },
    update: {},
    create: { id: 'demo-general', companyId, name: 'General' },
  });

  await prisma.chatMessage.upsert({
    where: { id: 'demo-message' },
    update: {},
    create: {
      id: 'demo-message',
      companyId,
      roomId: 'demo-general',
      userId: 'demo-admin',
      senderName: 'Administración Semilla',
      content: 'Bienvenido al equipo de la Cafetería Semilla.',
    },
  });

  console.log('chat-service seed completed (idempotent).');
}

main()
  .catch((err) => {
    console.error('chat-service seed failed:', err.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
