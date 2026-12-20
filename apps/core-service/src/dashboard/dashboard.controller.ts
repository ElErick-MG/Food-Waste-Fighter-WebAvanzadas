import { Controller, Get, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { PrismaService } from '../prisma/prisma.service';
import { RecipesService } from '../recipes/recipes.service';
import {
  businessToday,
  computeExpiration,
  dateInput,
  displayDate,
  expirationWhere,
} from '../expiration/expiration';

@ApiTags('Dashboard')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('dashboard')
export class DashboardController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly recipesService: RecipesService,
  ) {}

  @Get('summary')
  @Roles('ADMIN', 'EMPLOYEE')
  @ApiOperation({ summary: 'Resumen de inventario: 4 KPIs, top 3 alertas y top 2 recetas sugeridas' })
  async summary(@Req() req: any) {
    const companyId = req.user.companyId;
    const today = businessToday();
    const food = this.prisma.foodItem as any;

    const hasFields = Boolean(food.fields?.minimumStock);
    let total: number;
    let soon: number;
    let expired: number;
    let low: number;
    let alertsRaw: any[];
    let usableSoon: Array<{ name: string }>;

    if (hasFields) {
      [total, soon, expired, low, alertsRaw, usableSoon] = await this.prisma.$transaction([
        this.prisma.foodItem.count({ where: { companyId } }),
        this.prisma.foodItem.count({ where: { companyId, ...expirationWhere('soon', today) } }),
        this.prisma.foodItem.count({ where: { companyId, ...expirationWhere('expired', today) } }),
        this.prisma.foodItem.count({
          where: { companyId, quantity: { lte: food.fields.minimumStock } },
        }),
        this.prisma.foodItem.findMany({
          where: { companyId },
          orderBy: [{ expiresDate: 'asc' }, { id: 'asc' }],
          take: 3,
          include: { category: { select: { name: true, color: true } } },
        }),
        this.prisma.foodItem.findMany({
          where: { companyId, quantity: { gt: 0 }, ...expirationWhere('soon', today) },
          orderBy: [{ expiresDate: 'asc' }, { id: 'asc' }],
          take: 3,
          select: { name: true },
        }),
      ]);
    } else {
      const all = await this.prisma.foodItem.findMany({
        where: { companyId },
        orderBy: [{ expiresDate: 'asc' }, { id: 'asc' }],
        include: { category: { select: { name: true, color: true } } },
      });
      total = all.length;
      soon = all.filter((i: any) => {
        const d = computeExpiration(i.expiresDate, today).days;
        return d >= 0 && d <= 5;
      }).length;
      expired = all.filter((i: any) => computeExpiration(i.expiresDate, today).days < 0).length;
      low = all.filter((i: any) => Number(i.quantity) <= Number(i.minimumStock)).length;
      alertsRaw = all.slice(0, 3);
      usableSoon = all
        .filter((i: any) => {
          const d = computeExpiration(i.expiresDate, today).days;
          return Number(i.quantity) > 0 && d >= 0 && d <= 5;
        })
        .slice(0, 3)
        .map((i: any) => ({ name: i.name }));
    }

    const suggested = await this.recipesService.suggested(companyId, usableSoon);

    return {
      metrics: { total, soon, expired, low },
      alerts: alertsRaw.map((item) => ({
        id: item.id,
        name: item.name,
        quantity: String(item.quantity),
        unit: item.unit,
        minimumStock: String(item.minimumStock),
        lowStock: Number(item.quantity) <= Number(item.minimumStock),
        expiresDate: dateInput(item.expiresDate),
        expiresDisplay: displayDate(item.expiresDate),
        imageUrl: item.imageUrl || null,
        category: item.category || null,
        expiration: computeExpiration(item.expiresDate, today),
      })),
      suggested,
      today: dateInput(today),
      todayDisplay: displayDate(today),
      businessTimezone: process.env.BUSINESS_TIMEZONE || 'America/Guayaquil',
    };
  }
}
