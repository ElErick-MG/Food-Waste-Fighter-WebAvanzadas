import { Module } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { PrismaService } from './prisma/prisma.service';
import { MetricsInterceptor, MetricsService } from './observability/metrics.service';
import { RabbitMqService } from './messaging/rabbitmq.service';
import { JwtAuthGuard } from './auth/jwt-auth.guard';
import { RolesGuard } from './auth/roles.guard';
import { CategoriesService } from './categories/categories.service';
import { CategoriesController } from './categories/categories.controller';
import { InventoryService } from './inventory/inventory.service';
import { InventoryController } from './inventory/inventory.controller';
import { RecipesService } from './recipes/recipes.service';
import { RecipesController } from './recipes/recipes.controller';
import { DashboardController } from './dashboard/dashboard.controller';
import { HealthController } from './health/health.controller';

@Module({
  imports: [JwtModule.register({})],
  controllers: [
    CategoriesController,
    InventoryController,
    RecipesController,
    DashboardController,
    HealthController,
  ],
  providers: [
    PrismaService,
    MetricsService,
    RabbitMqService,
    JwtAuthGuard,
    RolesGuard,
    CategoriesService,
    InventoryService,
    RecipesService,
    { provide: APP_INTERCEPTOR, useClass: MetricsInterceptor },
  ],
})
export class AppModule {}
