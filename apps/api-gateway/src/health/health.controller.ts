import { Controller, Get, Header, Res } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { MetricsService } from '../observability/metrics.service';
import { CircuitBreakerService } from '../resilience/circuit-breaker.service';

@ApiTags('System')
@Controller()
export class HealthController {
  constructor(
    private readonly metrics: MetricsService,
    private readonly cb: CircuitBreakerService,
  ) {}

  @Get('health')
  @ApiOperation({ summary: 'Healthcheck de api-gateway y estado de Circuit Breakers' })
  health(@Res() res: Response) {
    const circuitBreakers = this.cb.getStates();
    const anyOpen = Object.values(circuitBreakers).some((s) => s === 'open');
    res.setHeader('Cache-Control', 'no-store');
    return res.status(200).json({
      status: anyOpen ? 'degraded' : 'ok',
      service: 'api-gateway',
      circuitBreakers,
      timestamp: new Date().toISOString(),
    });
  }

  @Get('metrics')
  @Header('Content-Type', 'text/plain; version=0.0.4; charset=utf-8')
  @ApiOperation({ summary: 'Métricas Prometheus de api-gateway (latencia, errores y circuit breakers)' })
  metricsEndpoint() {
    return this.metrics.getMetrics();
  }
}
