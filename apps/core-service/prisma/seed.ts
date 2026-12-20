import { PrismaClient } from '@fwf/prisma-core';

const prisma = new PrismaClient();

async function main() {
  const companyId = 'demo-cafeteria';

  await prisma.inventory.upsert({
    where: { id: 'demo-inventory' },
    update: {},
    create: { id: 'demo-inventory', companyId, name: 'Inventario principal' },
  });

  await prisma.category.upsert({
    where: { id: 'demo-category' },
    update: {},
    create: { id: 'demo-category', companyId, name: 'Vegetales', color: '#2F9E5B' },
  });

  await prisma.category.upsert({
    where: { id: 'demo-category-lacteos' },
    update: {},
    create: { id: 'demo-category-lacteos', companyId, name: 'Lácteos', color: '#4A7FD6' },
  });

  const receivedDate = new Date();
  receivedDate.setUTCHours(0, 0, 0, 0);

  await prisma.foodItem.upsert({
    where: { id: 'demo-food' },
    update: {},
    create: {
      id: 'demo-food',
      companyId,
      inventoryId: 'demo-inventory',
      categoryId: 'demo-category',
      name: 'Zanahoria',
      quantity: '2.500',
      unit: 'kg',
      minimumStock: '1.000',
      receivedDate,
      expiresDate: new Date(receivedDate.getTime() + 5 * 86400000),
    },
  });

  await prisma.foodItem.upsert({
    where: { id: 'demo-food-leche' },
    update: {},
    create: {
      id: 'demo-food-leche',
      companyId,
      inventoryId: 'demo-inventory',
      categoryId: 'demo-category-lacteos',
      name: 'Leche entera',
      quantity: '1.500',
      unit: 'l',
      minimumStock: '2.000',
      receivedDate,
      expiresDate: new Date(receivedDate.getTime() + 2 * 86400000),
    },
  });

  await prisma.recipe.upsert({
    where: { id: 'demo-recipe' },
    update: {},
    create: {
      id: 'demo-recipe',
      companyId,
      name: 'Zanahoria al vapor',
      description: 'Receta ficticia para aprovechar vegetales frescos.',
      preparation: 'Lavar y cortar. Cocinar al vapor hasta que estén tiernas.',
    },
  });

  await prisma.recipeIngredient.upsert({
    where: { id: 'demo-ingredient' },
    update: {},
    create: {
      id: 'demo-ingredient',
      companyId,
      recipeId: 'demo-recipe',
      name: 'Zanahoria',
      quantity: '0.500',
      unit: 'kg',
    },
  });

  console.log('core-service seed completed (idempotent).');
}

main()
  .catch((err) => {
    console.error('core-service seed failed:', err.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
