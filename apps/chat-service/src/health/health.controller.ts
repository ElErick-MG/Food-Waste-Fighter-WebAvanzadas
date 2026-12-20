import { Controller, Get, Header, Res } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { PrismaService } from '../prisma/prisma.service';
import { RabbitMqService } from '../messaging/rabbitmq.service';
import { MetricsService } from '../observability/metrics.service';

@ApiTags('System')
@Controller()
export class HealthController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly rabbitmq: RabbitMqService,
    private readonly metrics: MetricsService,
  ) {}

  @Get('health')
  @ApiOperation({ summary: 'Healthcheck de chat-service (proceso, MySQL y RabbitMQ)' })
  async health(@Res() res: Response) {
    const dbUp = await this.prisma.isHealthy();
    const rmqUp = this.rabbitmq.isConnected();
    const status = dbUp ? (rmqUp ? 'ok' : 'degraded') : 'unavailable';
    res.setHeader('Cache-Control', 'no-store');
    return res.status(dbUp ? 200 : 503).json({
      status,
      service: 'chat-service',
      database: dbUp ? 'up' : 'down',
      rabbitmq: rmqUp ? 'up' : 'down',
      timestamp: new Date().toISOString(),
    });
  }

  @Get('metrics')
  @Header('Content-Type', 'text/plain; version=0.0.4; charset=utf-8')
  @ApiOperation({ summary: 'Métricas Prometheus de chat-service (HTTP y WebSocket)' })
  metricsEndpoint() {
    return this.metrics.getMetrics();
  }
}
