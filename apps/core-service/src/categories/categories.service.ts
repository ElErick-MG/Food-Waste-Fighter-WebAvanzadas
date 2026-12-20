import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { RabbitMqService } from '../messaging/rabbitmq.service';
import { CATEGORY_PALETTE, defaultCategoryColor } from './category-colors';
import { UpsertCategoryDto } from './categories.dto';

@Injectable()
export class CategoriesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly rabbitmq: RabbitMqService,
  ) {}

  async list(companyId: string) {
    const categories = await this.prisma.category.findMany({
      where: { companyId },
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
      include: { _count: { select: { items: true } } },
    });
    return {
      categories: categories.map((c) => ({
        id: c.id,
        name: c.name,
        color: c.color,
        itemsCount: c._count.items,
      })),
      nextColor: defaultCategoryColor(categories.length),
      palette: CATEGORY_PALETTE,
    };
  }

  async create(companyId: string, dto: UpsertCategoryDto, correlationId?: string) {
    try {
      const count = await this.prisma.category.count({ where: { companyId } });
      const color = dto.color ?? defaultCategoryColor(count);
      const category = await this.prisma.category.create({
        data: { companyId, name: dto.name, color },
      });
      await this.rabbitmq.publish(
        'category.updated',
        companyId,
        { action: 'created', categoryId: category.id, name: category.name, color: category.color },
        correlationId,
      );
      return { category, message: 'Categoría creada.' };
    } catch (error: any) {
      if (error?.code === 'P2002') {
        throw new ConflictException('Ya existe una categoría con ese nombre.');
      }
      throw error;
    }
  }

  async update(companyId: string, id: string, dto: UpsertCategoryDto, correlationId?: string) {
    const existing = await this.prisma.category.findFirst({ where: { companyId, id } });
    if (!existing) {
      throw new NotFoundException('El registro no existe o no pertenece a tu empresa.');
    }
    try {
      const data: { name: string; color?: string } = { name: dto.name };
      if (dto.color !== undefined) data.color = dto.color;
      const result = await this.prisma.category.updateMany({
        where: { id, companyId },
        data,
      });
      if (!result.count) {
        throw new NotFoundException('El registro no existe o no pertenece a tu empresa.');
      }
      const updated = await this.prisma.category.findFirst({ where: { id, companyId } });
      await this.rabbitmq.publish(
        'category.updated',
        companyId,
        { action: 'updated', categoryId: id, name: updated?.name, color: updated?.color },
        correlationId,
      );
      return { category: updated, message: 'Categoría actualizada.' };
    } catch (error: any) {
      if (error?.code === 'P2002') {
        throw new ConflictException('Ya existe una categoría con ese nombre.');
      }
      throw error;
    }
  }

  async remove(companyId: string, id: string, correlationId?: string) {
    const existing = await this.prisma.category.findFirst({ where: { companyId, id } });
    if (!existing) {
      throw new NotFoundException('El registro no existe o no pertenece a tu empresa.');
    }
    try {
      const result = await this.prisma.category.deleteMany({ where: { id, companyId } });
      if (!result.count) {
        throw new NotFoundException('El registro no existe o no pertenece a tu empresa.');
      }
      await this.rabbitmq.publish(
        'category.updated',
        companyId,
        { action: 'deleted', categoryId: id, name: existing.name },
        correlationId,
      );
      return { ok: true, message: 'Categoría eliminada.' };
    } catch (error: any) {
      if (error?.code === 'P2003') {
        throw new ConflictException(
          'La categoría tiene productos. Reasígnalos antes de eliminarla.',
        );
      }
      throw error;
    }
  }
}
