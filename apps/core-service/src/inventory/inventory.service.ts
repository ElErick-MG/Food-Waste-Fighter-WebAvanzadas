import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { RabbitMqService } from '../messaging/rabbitmq.service';
import {
  businessToday,
  computeExpiration,
  dateInput,
  displayDate,
  expirationWhere,
} from '../expiration/expiration';
import { InventoryQueryDto, UpsertFoodItemDto } from './inventory.dto';
import { buildShelfData, SHELF_LIMIT } from './inventory.shelf';
import type { UserRole } from '../auth/roles.decorator';

export const PAGE_SIZE = 10;

@Injectable()
export class InventoryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly rabbitmq: RabbitMqService,
  ) {}

  private serializeItem(item: any, today: Date) {
    const exp = computeExpiration(item.expiresDate, today);
    return {
      id: item.id,
      companyId: item.companyId,
      inventoryId: item.inventoryId,
      categoryId: item.categoryId,
      category: item.category
        ? { id: item.category.id, name: item.category.name, color: item.category.color }
        : undefined,
      name: item.name,
      quantity: String(item.quantity),
      unit: item.unit,
      minimumStock: String(item.minimumStock),
      lowStock: Number(item.quantity) <= Number(item.minimumStock),
      receivedDate: dateInput(item.receivedDate),
      expiresDate: dateInput(item.expiresDate),
      expiresDisplay: displayDate(item.expiresDate),
      imageUrl: item.imageUrl || null,
      expiration: exp,
    };
  }

  private async ensureInventory(companyId: string) {
    return this.prisma.inventory.upsert({
      where: { companyId },
      update: {},
      create: { companyId, name: 'Inventario principal' },
    });
  }

  async list(companyId: string, query: InventoryQueryDto) {
    const today = businessToday();
    const page = Number(query.page || 1);
    const q = query.q || '';
    const categoryId = query.categoryId || '';
    const status = query.status || '';

    if (categoryId) {
      const cat = await this.prisma.category.findFirst({ where: { companyId, id: categoryId } });
      if (!cat) {
        throw new BadRequestException('Selecciona una categoría de tu empresa.');
      }
    }

    const where: any = {
      companyId,
      ...expirationWhere(status, today),
      ...(q && {
        OR: [{ name: { contains: q } }, { category: { name: { contains: q } } }],
      }),
      ...(categoryId && { categoryId }),
      ...(status === 'low' && {
        quantity: { lte: (this.prisma.foodItem as any).fields?.minimumStock },
      }),
    };

    // Fallback for in-memory test mocks where Prisma `fields` is unavailable
    let total: number;
    let rawItems: any[];
    if (status === 'low' && !(this.prisma.foodItem as any).fields?.minimumStock) {
      delete where.quantity;
      const all = await this.prisma.foodItem.findMany({
        where,
        include: { category: true },
        orderBy: [{ expiresDate: 'asc' }, { id: 'asc' }],
      });
      const filtered = all.filter((i: any) => Number(i.quantity) <= Number(i.minimumStock));
      total = filtered.length;
      rawItems = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
    } else {
      const [count, rows] = await this.prisma.$transaction([
        this.prisma.foodItem.count({ where }),
        this.prisma.foodItem.findMany({
          where,
          skip: (page - 1) * PAGE_SIZE,
          take: PAGE_SIZE,
          include: { category: true },
          orderBy: [{ expiresDate: 'asc' }, { id: 'asc' }],
        }),
      ]);
      total = count;
      rawItems = rows;
    }

    const categories = await this.prisma.category.findMany({
      where: { companyId },
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
    });

    const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
    return {
      items: rawItems.map((item) => this.serializeItem(item, today)),
      categories,
      filters: { q, categoryId, status },
      pagination: { total, page, pages, pageSize: PAGE_SIZE },
      today: dateInput(today),
      businessTimezone: process.env.BUSINESS_TIMEZONE || 'America/Guayaquil',
    };
  }

  async shelf(companyId: string, role: UserRole, filters: { status?: string; categoryId?: string }) {
    const today = businessToday();
    const [items, categories] = await Promise.all([
      this.prisma.foodItem.findMany({
        where: { companyId },
        orderBy: [{ expiresDate: 'asc' }, { id: 'asc' }],
        take: SHELF_LIMIT,
        select: {
          id: true,
          name: true,
          categoryId: true,
          quantity: true,
          unit: true,
          minimumStock: true,
          receivedDate: true,
          expiresDate: true,
          imageUrl: true,
        },
      }),
      this.prisma.category.findMany({
        where: { companyId },
        orderBy: [{ name: 'asc' }, { id: 'asc' }],
        select: { id: true, name: true, color: true },
      }),
    ]);

    return buildShelfData({ items, categories, today, filters, role });
  }

  async findOne(companyId: string, id: string) {
    const today = businessToday();
    const item = await this.prisma.foodItem.findFirst({
      where: { companyId, id },
      include: { category: true },
    });
    if (!item) {
      throw new NotFoundException('El registro no existe o no pertenece a tu empresa.');
    }
    return { item: this.serializeItem(item, today) };
  }

  async create(companyId: string, dto: UpsertFoodItemDto, correlationId?: string) {
    const cat = await this.prisma.category.findFirst({
      where: { companyId, id: dto.categoryId },
    });
    if (!cat) {
      throw new BadRequestException('Selecciona una categoría de tu empresa.');
    }

    const inventory = await this.ensureInventory(companyId);
    const receivedDate = new Date(`${dto.receivedDate}T00:00:00.000Z`);
    const expiresDate = new Date(`${dto.expiresDate}T00:00:00.000Z`);
    const normalizedImage =
      dto.imageUrl === undefined ? null : dto.imageUrl === '' ? null : new URL(dto.imageUrl).href;

    try {
      const created = await this.prisma.foodItem.create({
        data: {
          companyId,
          inventoryId: inventory.id,
          categoryId: dto.categoryId,
          name: dto.name,
          quantity: dto.quantity,
          unit: dto.unit,
          minimumStock: dto.minimumStock,
          receivedDate,
          expiresDate,
          imageUrl: normalizedImage,
        },
        include: { category: true },
      });

      const today = businessToday();
      const exp = computeExpiration(created.expiresDate, today);
      const nearExpiry = exp.days >= 0 && exp.days <= 5;

      await this.rabbitmq.publish(
        'inventory.item.created',
        companyId,
        {
          itemId: created.id,
          action: 'created',
          name: created.name,
          expiration: exp.code,
          days: exp.days,
          nearExpiry,
        },
        correlationId,
      );

      if (nearExpiry || exp.code === 'expired') {
        await this.rabbitmq.publish(
          'inventory.item.expiring_soon',
          companyId,
          {
            itemId: created.id,
            name: created.name,
            expiration: exp.code,
            label: exp.label,
            days: exp.days,
            expiresDate: dateInput(created.expiresDate),
          },
          correlationId,
        );
      }

      return { item: this.serializeItem(created, today), message: 'Producto registrado.' };
    } catch (error: any) {
      if (['P2003', 'P2025'].includes(error?.code)) {
        throw new ConflictException(
          'La categoría cambió. Recarga el formulario y selecciona una categoría disponible.',
        );
      }
      throw error;
    }
  }

  async update(companyId: string, id: string, dto: UpsertFoodItemDto, correlationId?: string) {
    const existing = await this.prisma.foodItem.findFirst({ where: { companyId, id } });
    if (!existing) {
      throw new NotFoundException('El registro no existe o no pertenece a tu empresa.');
    }

    const cat = await this.prisma.category.findFirst({
      where: { companyId, id: dto.categoryId },
    });
    if (!cat) {
      throw new BadRequestException('Selecciona una categoría de tu empresa.');
    }

    const receivedDate = new Date(`${dto.receivedDate}T00:00:00.000Z`);
    const expiresDate = new Date(`${dto.expiresDate}T00:00:00.000Z`);
    const data: Record<string, unknown> = {
      name: dto.name,
      categoryId: dto.categoryId,
      quantity: dto.quantity,
      unit: dto.unit,
      minimumStock: dto.minimumStock,
      receivedDate,
      expiresDate,
    };
    if (dto.imageUrl !== undefined) {
      data.imageUrl = dto.imageUrl === '' ? null : new URL(dto.imageUrl).href;
    }

    const result = await this.prisma.foodItem.updateMany({
      where: { companyId, id },
      data,
    });
    if (!result.count) {
      throw new NotFoundException('El registro no existe o no pertenece a tu empresa.');
    }

    const updated = await this.prisma.foodItem.findFirst({
      where: { companyId, id },
      include: { category: true },
    });
    const today = businessToday();
    const exp = computeExpiration(updated!.expiresDate, today);
    const nearExpiry = exp.days >= 0 && exp.days <= 5;

    await this.rabbitmq.publish(
      'inventory.item.updated',
      companyId,
      {
        itemId: id,
        action: 'updated',
        name: updated!.name,
        expiration: exp.code,
        days: exp.days,
        nearExpiry,
      },
      correlationId,
    );

    if (nearExpiry || exp.code === 'expired') {
      await this.rabbitmq.publish(
        'inventory.item.expiring_soon',
        companyId,
        {
          itemId: id,
          name: updated!.name,
          expiration: exp.code,
          label: exp.label,
          days: exp.days,
          expiresDate: dateInput(updated!.expiresDate),
        },
        correlationId,
      );
    }

    return { item: this.serializeItem(updated, today), message: 'Producto actualizado.' };
  }

  async remove(companyId: string, id: string, correlationId?: string) {
    const existing = await this.prisma.foodItem.findFirst({ where: { companyId, id } });
    if (!existing) {
      throw new NotFoundException('El registro no existe o no pertenece a tu empresa.');
    }

    const deleted = await this.prisma.foodItem.deleteMany({ where: { companyId, id } });
    if (!deleted.count) {
      throw new NotFoundException('El registro no existe o no pertenece a tu empresa.');
    }

    await this.rabbitmq.publish(
      'inventory.item.deleted',
      companyId,
      {
        itemId: id,
        action: 'deleted',
        name: existing.name,
        expiration: null,
        nearExpiry: false,
      },
      correlationId,
    );

    return { ok: true, message: 'Producto eliminado.' };
  }
}
