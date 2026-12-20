import { Injectable, NestInterceptor, ExecutionContext, CallHandler } from '@nestjs/common';
import { Observable, tap } from 'rxjs';
import * as client from 'prom-client';

@Injectable()
export class MetricsService {
  readonly registry = new client.Registry();
  readonly httpRequestsTotal: client.Counter<string>;
  readonly httpRequestDuration: client.Histogram<string>;
  readonly httpErrorsTotal: client.Counter<string>;
  readonly wsConnectedClients: client.Gauge<string>;
  readonly wsErrorsTotal: client.Counter<string>;
  readonly rmqConsumedTotal: client.Counter<string>;

  constructor() {
    this.registry.setDefaultLabels({ service: 'chat-service' });
    client.collectDefaultMetrics({ register: this.registry });

    this.httpRequestsTotal = new client.Counter({
      name: 'fwf_http_requests_total',
      help: 'Total HTTP requests processed by chat-service',
      labelNames: ['method', 'route', 'status_code'],
      registers: [this.registry],
    });

    this.httpRequestDuration = new client.Histogram({
      name: 'fwf_http_request_duration_seconds',
      help: 'HTTP request latency in seconds',
      labelNames: ['method', 'route', 'status_code'],
      buckets: [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5],
      registers: [this.registry],
    });

    this.httpErrorsTotal = new client.Counter({
      name: 'fwf_http_errors_total',
      help: 'Total HTTP 4xx and 5xx errors',
      labelNames: ['method', 'route', 'status_code'],
      registers: [this.registry],
    });

    this.wsConnectedClients = new client.Gauge({
      name: 'fwf_ws_connected_clients',
      help: 'Current number of authenticated WebSocket clients',
      registers: [this.registry],
    });

    this.wsErrorsTotal = new client.Counter({
      name: 'fwf_ws_errors_total',
      help: 'Total WebSocket authentication or runtime errors',
      labelNames: ['code'],
      registers: [this.registry],
    });

    this.rmqConsumedTotal = new client.Counter({
      name: 'fwf_rmq_events_consumed_total',
      help: 'Total domain events consumed from RabbitMQ',
      labelNames: ['routing_key'],
      registers: [this.registry],
    });
  }

  recordHttp(method: string, route: string, statusCode: number, durationSeconds: number) {
    const code = String(statusCode);
    this.httpRequestsTotal.inc({ method, route, status_code: code });
    this.httpRequestDuration.observe({ method, route, status_code: code }, durationSeconds);
    if (statusCode >= 400) {
      this.httpErrorsTotal.inc({ method, route, status_code: code });
    }
  }

  setWsClients(count: number) {
    this.wsConnectedClients.set(count);
  }

  recordWsError(code: string) {
    this.wsErrorsTotal.inc({ code });
  }

  recordConsumedEvent(routingKey: string) {
    this.rmqConsumedTotal.inc({ routing_key: routingKey });
  }

  getMetrics(): Promise<string> {
    return this.registry.metrics();
  }
}

@Injectable()
export class MetricsInterceptor implements NestInterceptor {
  constructor(private readonly metrics: MetricsService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== 'http') return next.handle();
    const start = process.hrtime.bigint();
    const http = context.switchToHttp();
    const req = http.getRequest();
    const res = http.getResponse();
    const method = req?.method || 'UNKNOWN';
    const route = req?.route?.path || req?.path || 'unknown';
    if (route === '/metrics') return next.handle();

    return next.handle().pipe(
      tap({
        next: () => {
          const duration = Number(process.hrtime.bigint() - start) / 1e9;
          this.metrics.recordHttp(method, route, res.statusCode || 200, duration);
        },
        error: (err) => {
          const duration = Number(process.hrtime.bigint() - start) / 1e9;
          const status = typeof err?.getStatus === 'function' ? err.getStatus() : 500;
          this.metrics.recordHttp(method, route, status, duration);
        },
      }),
    );
  }
}
