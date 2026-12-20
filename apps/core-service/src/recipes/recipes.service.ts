import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { RabbitMqService } from '../messaging/rabbitmq.service';
import { businessToday } from '../expiration/expiration';
import { CreateRecipeDto } from './recipes.dto';
import { PAGE_SIZE } from '../inventory/inventory.service';

export function ingredientMatches(ingredient: string, food: string): boolean {
  const a = ingredient.trim().toLocaleLowerCase('es');
  const b = food.trim().toLocaleLowerCase('es');
  return Boolean(a && b && (a.includes(b) || b.includes(a)));
}

@Injectable()
export class RecipesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly rabbitmq: RabbitMqService,
  ) {}

  async list(companyId: string, page = 1) {
    const [total, recipes] = await this.prisma.$transaction([
      this.prisma.recipe.count({ where: { companyId } }),
      this.prisma.recipe.findMany({
        where: { companyId },
        orderBy: [{ name: 'asc' }, { id: 'asc' }],
        skip: (page - 1) * PAGE_SIZE,
        take: PAGE_SIZE,
        include: { ingredients: { orderBy: [{ name: 'asc' }, { id: 'asc' }] } },
      }),
    ]);

    const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
    return {
      recipes: recipes.map((r) => ({
        ...r,
        ingredients: r.ingredients.map((i) => ({ ...i, quantity: String(i.quantity) })),
      })),
      pagination: { total, page, pages, pageSize: PAGE_SIZE },
    };
  }

  async create(companyId: string, dto: CreateRecipeDto, correlationId?: string) {
    const created = await this.prisma.recipe.create({
      data: {
        companyId,
        name: dto.name,
        description: dto.description,
        preparation: dto.preparation,
        ingredients: {
          create: dto.ingredients.map((i) => ({
            companyId,
            name: i.name,
            quantity: i.quantity,
            unit: i.unit,
          })),
        },
      },
      include: { ingredients: true },
    });

    await this.rabbitmq.publish(
      'recipe.created',
      companyId,
      {
        recipeId: created.id,
        name: created.name,
        ingredientsCount: created.ingredients.length,
      },
      correlationId,
    );

    return {
      recipe: {
        ...created,
        ingredients: created.ingredients.map((i) => ({ ...i, quantity: String(i.quantity) })),
      },
      message: 'Receta agregada.',
    };
  }

  async detail(companyId: string, id: string) {
    const today = businessToday();
    const recipe = await this.prisma.recipe.findFirst({
      where: { companyId, id },
      include: { ingredients: { orderBy: [{ name: 'asc' }, { id: 'asc' }] } },
    });
    if (!recipe) {
      throw new NotFoundException('El registro no existe o no pertenece a tu empresa.');
    }

    const foods = await this.prisma.foodItem.findMany({
      where: { companyId, quantity: { gt: 0 }, expiresDate: { gte: today } },
      select: { name: true },
    });

    return {
      recipe: {
        id: recipe.id,
        name: recipe.name,
        description: recipe.description,
        preparation: recipe.preparation,
      },
      ingredients: recipe.ingredients.map((ing) => ({
        id: ing.id,
        name: ing.name,
        quantity: String(ing.quantity),
        unit: ing.unit,
        available: foods.some((f) => ingredientMatches(ing.name, f.name)),
      })),
    };
  }

  async suggested(companyId: string, soonFoods: Array<{ name: string }>) {
    if (!soonFoods.length) return [];
    const recipes = await this.prisma.recipe.findMany({
      where: { companyId },
      include: { ingredients: { select: { id: true, name: true } } },
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
    });

    return recipes
      .map((recipe) => {
        const matches = recipe.ingredients
          .filter((ing) => soonFoods.some((food) => ingredientMatches(ing.name, food.name)))
          .map((ing) => ing.name);
        return {
          id: recipe.id,
          name: recipe.name,
          description: recipe.description,
          matches,
        };
      })
      .filter((r) => r.matches.length > 0)
      .sort((a, b) => b.matches.length - a.matches.length || a.name.localeCompare(b.name))
      .slice(0, 2);
  }
}
