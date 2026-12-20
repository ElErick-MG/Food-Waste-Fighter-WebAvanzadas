import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import * as amqp from 'amqplib';
import { randomUUID } from 'node:crypto';
import { logger } from '../observability/logger';
import { MetricsService } from '../observability/metrics.service';
import { PrismaService } from '../prisma/prisma.service';

export const FWF_EXCHANGE = 'fwf.events';
export const FWF_DLX = 'fwf.dlx';
export const FWF_DLQ = 'fwf.dlq';
export const CORE_AUTH_QUEUE = 'core.auth.events';

@Injectable()
export class RabbitMqService implements OnModuleInit, OnModuleDestroy {
  private connection: amqp.ChannelModel | null = null;
  private channel: amqp.Channel | null = null;
  private reconnectTimer: NodeJS.Timeout | null = null;
  private closing = false;

  constructor(
    private readonly metrics: MetricsService,
    private readonly prisma: PrismaService,
  ) {}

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
      conn.on('error', (err) => logger.warn({ err: err.message }, 'RabbitMQ error'));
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

      await ch.assertQueue(CORE_AUTH_QUEUE, {
        durable: true,
        arguments: {
          'x-dead-letter-exchange': FWF_DLX,
          'x-dead-letter-routing-key': 'dead-letter',
        },
      });
      await ch.bindQueue(CORE_AUTH_QUEUE, FWF_EXCHANGE, 'auth.user.registered');

      await ch.consume(CORE_AUTH_QUEUE, async (msg) => {
        if (!msg) return;
        try {
          const event = JSON.parse(msg.content.toString('utf8'));
          if (event.eventType === 'auth.user.registered' && event.companyId) {
            await this.prisma.inventory.upsert({
              where: { companyId: event.companyId },
              update: {},
              create: { companyId: event.companyId, name: 'Inventario principal' },
            });
            this.metrics.recordConsumedEvent(event.eventType);
            logger.info(
              { companyId: event.companyId, eventId: event.eventId },
              'Provisioned default inventory from auth.user.registered',
            );
          }
          ch.ack(msg);
        } catch (err: any) {
          logger.error({ err: err?.message }, 'Failed processing RabbitMQ event in core-service');
          ch.nack(msg, false, false);
        }
      });

      this.channel = ch;
      logger.info({ exchange: FWF_EXCHANGE, queue: CORE_AUTH_QUEUE }, 'RabbitMQ connected (pub/sub)');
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
    const envelope = {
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
