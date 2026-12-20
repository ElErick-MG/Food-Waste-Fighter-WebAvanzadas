import { Module } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { MetricsInterceptor, MetricsService } from './observability/metrics.service';
import { JwtAuthGuard } from './auth/jwt-auth.guard';
import { RolesGuard } from './auth/roles.guard';
import { CircuitBreakerService } from './resilience/circuit-breaker.service';
import { DashboardCompositionController } from './gateway/dashboard-composition.controller';
import { ProxyController } from './gateway/proxy.controller';
import { HealthController } from './health/health.controller';

@Module({
  imports: [JwtModule.register({})],
  controllers: [DashboardCompositionController, ProxyController, HealthController],
  providers: [
    MetricsService,
    JwtAuthGuard,
    RolesGuard,
    CircuitBreakerService,
    { provide: APP_INTERCEPTOR, useClass: MetricsInterceptor },
  ],
})
export class AppModule {}
