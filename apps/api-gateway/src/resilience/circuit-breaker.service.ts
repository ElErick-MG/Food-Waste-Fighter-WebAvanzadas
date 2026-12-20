import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import CircuitBreaker from 'opossum';
import { logger } from '../observability/logger';
import { MetricsService } from '../observability/metrics.service';

export type TargetService = 'auth-service' | 'core-service' | 'chat-service';

export interface DownstreamRequest {
  method: string;
  path: string;
  query?: Record<string, any>;
  body?: unknown;
  authorization?: string;
  correlationId?: string;
}

export interface DownstreamResponse {
  status: number;
  data: any;
  fallback?: boolean;
}

@Injectable()
export class CircuitBreakerService {
  private readonly breakers = new Map<TargetService, CircuitBreaker<[DownstreamRequest], DownstreamResponse>>();

  constructor(private readonly metrics: MetricsService) {
    this.registerBreaker('auth-service');
    this.registerBreaker('core-service');
    this.registerBreaker('chat-service');
  }

  private getBaseUrl(target: TargetService): string {
    switch (target) {
      case 'auth-service':
        return process.env.AUTH_SERVICE_URL || 'http://127.0.0.1:4001';
      case 'core-service':
        return process.env.CORE_SERVICE_URL || 'http://127.0.0.1:4002';
      case 'chat-service':
        return process.env.CHAT_SERVICE_URL || 'http://127.0.0.1:4003';
    }
  }

  private registerBreaker(target: TargetService) {
    const action = async (req: DownstreamRequest): Promise<DownstreamResponse> => {
      const base = this.getBaseUrl(target);
      const url = new URL(req.path, base);
      if (req.query) {
        for (const [key, val] of Object.entries(req.query)) {
          if (val !== undefined && val !== null && val !== '') {
            url.searchParams.set(key, String(val));
          }
        }
      }

      const headers: Record<string, string> = {
        Accept: 'application/json',
      };
      if (req.authorization) headers.Authorization = req.authorization;
      if (req.correlationId) headers['x-correlation-id'] = req.correlationId;

      const hasBody = !['GET', 'HEAD'].includes(req.method.toUpperCase()) && req.body !== undefined;
      if (hasBody) headers['Content-Type'] = 'application/json';

      const response = await fetch(url.toString(), {
        method: req.method.toUpperCase(),
        headers,
        body: hasBody ? JSON.stringify(req.body) : undefined,
      });

      const contentType = response.headers.get('content-type') || '';
      const data = contentType.includes('application/json')
        ? await response.json().catch(() => ({}))
        : await response.text().catch(() => '');

      // Only 5xx failures should trip the Circuit Breaker; 4xx are valid domain/client errors.
      if (response.status >= 500) {
        const err = new Error(`Downstream ${target} returned HTTP ${response.status}`);
        (err as any).statusCode = response.status;
        throw err;
      }

      return { status: response.status, data };
    };

    const breaker = new CircuitBreaker(action, {
      name: target,
      timeout: Number(process.env.CB_TIMEOUT_MS || 4000),
      errorThresholdPercentage: Number(process.env.CB_ERROR_THRESHOLD || 50),
      resetTimeout: Number(process.env.CB_RESET_TIMEOUT_MS || 15000),
      volumeThreshold: Number(process.env.CB_VOLUME_THRESHOLD || 3),
    });

    this.metrics.setCircuitState(target, 'closed');

    breaker.on('open', () => {
      this.metrics.setCircuitState(target, 'open');
      logger.warn({ target, state: 'open' }, 'Circuit breaker OPENED');
    });
    breaker.on('halfOpen', () => {
      this.metrics.setCircuitState(target, 'half-open');
      logger.info({ target, state: 'half-open' }, 'Circuit breaker HALF-OPEN');
    });
    breaker.on('close', () => {
      this.metrics.setCircuitState(target, 'closed');
      logger.info({ target, state: 'closed' }, 'Circuit breaker CLOSED');
    });

    this.breakers.set(target, breaker);
  }

  async call(
    target: TargetService,
    req: DownstreamRequest,
    fallbackFactory?: () => DownstreamResponse,
  ): Promise<DownstreamResponse> {
    const breaker = this.breakers.get(target)!;
    try {
      return await breaker.fire(req);
    } catch (err: any) {
      logger.warn(
        { target, path: req.path, err: err?.message, circuitOpen: breaker.opened },
        'Downstream call failed through circuit breaker',
      );
      if (fallbackFactory) {
        return { ...fallbackFactory(), fallback: true };
      }
      throw new ServiceUnavailableException({
        statusCode: 503,
        service: target,
        circuitOpen: breaker.opened,
        message: `El servicio ${target} no está disponible temporalmente. Intenta nuevamente en unos segundos.`,
      });
    }
  }

  getStates(): Record<TargetService, 'closed' | 'half-open' | 'open'> {
    const result = {} as Record<TargetService, 'closed' | 'half-open' | 'open'>;
    for (const [target, breaker] of this.breakers) {
      result[target] = breaker.opened ? 'open' : breaker.halfOpen ? 'half-open' : 'closed';
    }
    return result;
  }
}
