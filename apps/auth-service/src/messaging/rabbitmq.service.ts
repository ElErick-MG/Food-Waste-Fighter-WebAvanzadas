import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import * as amqp from 'amqplib';
import { randomUUID } from 'node:crypto';
import { logger } from '../observability/logger';
import { MetricsService } from '../observability/metrics.service';

export const FWF_EXCHANGE = 'fwf.events';
export const FWF_DLX = 'fwf.dlx';
export const FWF_DLQ = 'fwf.dlq';

export interface DomainEventEnvelope<T = Record<string, unknown>> {
  eventId: string;
  eventType: string;
  occurredAt: string;
  correlationId?: string;
  companyId: string;
  payload: T;
}

@Injectable()
export class RabbitMqService implements OnModuleInit, OnModuleDestroy {
  private connection: amqp.ChannelModel | null = null;
  private channel: amqp.Channel | null = null;
  private reconnectTimer: NodeJS.Timeout | null = null;
  private closing = false;

  constructor(private readonly metrics: MetricsService) {}

  async onModuleInit() {
    if (process.env.NODE_ENV === 'test' || !process.env.RABBITMQ_URL) return;
    await this.connect();
  }

  async onModuleDestroy() {
    this.closing = true;
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    try {
      await this.channel?.close();
      await this.connection?.close();
    } catch {
      // ignore close errors
    }
  }

  isConnected(): boolean {
    return Boolean(this.channel);
  }

  private async connect() {
    const url = process.env.RABBITMQ_URL;
    if (!url || this.closing) return;
    try {
      const conn = await amqp.connect(url);
      this.connection = conn;
      conn.on('error', (err) => {
        logger.warn({ err: err.message }, 'RabbitMQ connection error');
      });
      conn.on('close', () => {
        this.channel = null;
        this.connection = null;
        if (!this.closing) {
          this.reconnectTimer = setTimeout(() => void this.connect(), 5000);
          this.reconnectTimer.unref();
        }
      });
      const ch = await conn.createChannel();
      await ch.assertExchange(FWF_EXCHANGE, 'topic', { durable: true });
      await ch.assertExchange(FWF_DLX, 'direct', { durable: true });
      await ch.assertQueue(FWF_DLQ, { durable: true });
      await ch.bindQueue(FWF_DLQ, FWF_DLX, 'dead-letter');
      this.channel = ch;
      logger.info({ exchange: FWF_EXCHANGE }, 'RabbitMQ publisher connected');
    } catch (err: any) {
      logger.warn({ err: err?.message }, 'RabbitMQ unavailable; retrying in 5s');
      if (!this.closing) {
        this.reconnectTimer = setTimeout(() => void this.connect(), 5000);
        this.reconnectTimer.unref();
      }
    }
  }

  async publish<T extends Record<string, unknown>>(
    routingKey: string,
    companyId: string,
    payload: T,
    correlationId?: string,
  ): Promise<void> {
    const envelope: DomainEventEnvelope<T> = {
      eventId: randomUUID(),
      eventType: routingKey,
      occurredAt: new Date().toISOString(),
      correlationId,
      companyId,
      payload,
    };

    if (!this.channel) {
      logger.warn({ routingKey, companyId, eventId: envelope.eventId }, 'RabbitMQ offline; event skipped');
      return;
    }

    try {
      this.channel.publish(FWF_EXCHANGE, routingKey, Buffer.from(JSON.stringify(envelope)), {
        persistent: true,
        contentType: 'application/json',
        messageId: envelope.eventId,
        correlationId,
      });
      this.metrics.recordPublishedEvent(routingKey);
      logger.info({ routingKey, companyId, eventId: envelope.eventId, correlationId }, 'Published domain event');
    } catch (err: any) {
      logger.error({ err: err?.message, routingKey, companyId }, 'Failed to publish domain event');
    }
  }
}
