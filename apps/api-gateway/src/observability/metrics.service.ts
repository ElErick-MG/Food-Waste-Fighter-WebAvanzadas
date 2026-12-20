import { Injectable, NestInterceptor, ExecutionContext, CallHandler } from '@nestjs/common';
import { Observable, tap } from 'rxjs';
import * as client from 'prom-client';

@Injectable()
export class MetricsService {
  readonly registry = new client.Registry();
  readonly httpRequestsTotal: client.Counter<string>;
  readonly httpRequestDuration: client.Histogram<string>;
  readonly httpErrorsTotal: client.Counter<string>;
  readonly circuitBreakerState: client.Gauge<string>;

  constructor() {
    this.registry.setDefaultLabels({ service: 'api-gateway' });
    client.collectDefaultMetrics({ register: this.registry });

    this.httpRequestsTotal = new client.Counter({
      name: 'fwf_http_requests_total',
      help: 'Total HTTP requests processed by api-gateway',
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

    this.circuitBreakerState = new client.Gauge({
      name: 'fwf_circuit_breaker_state',
      help: 'Circuit breaker state per downstream service (0=closed, 1=half-open, 2=open)',
      labelNames: ['target'],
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

  setCircuitState(target: string, state: 'closed' | 'half-open' | 'open') {
    const numeric = state === 'closed' ? 0 : state === 'half-open' ? 1 : 2;
    this.circuitBreakerState.set({ target }, numeric);
  }

  getMetrics(): Promise<string> {
    return this.registry.metrics();
  }
}

@Injectable()
export class MetricsInterceptor implements NestInterceptor {
  constructor(private readonly metrics: MetricsService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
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
