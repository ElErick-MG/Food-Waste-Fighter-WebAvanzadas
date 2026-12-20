import { Module } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { PrismaService } from './prisma/prisma.service';
import { MetricsInterceptor, MetricsService } from './observability/metrics.service';
import { JwtAuthGuard } from './auth/jwt-auth.guard';
import { ChatService } from './chat/chat.service';
import { ChatGateway } from './chat/chat.gateway';
import { ChatController } from './chat/chat.controller';
import { RabbitMqService } from './messaging/rabbitmq.service';
import { HealthController } from './health/health.controller';

@Module({
  imports: [JwtModule.register({})],
  controllers: [ChatController, HealthController],
  providers: [
    PrismaService,
    MetricsService,
    JwtAuthGuard,
    ChatService,
    ChatGateway,
    RabbitMqService,
    { provide: APP_INTERCEPTOR, useClass: MetricsInterceptor },
  ],
})
export class AppModule {}
