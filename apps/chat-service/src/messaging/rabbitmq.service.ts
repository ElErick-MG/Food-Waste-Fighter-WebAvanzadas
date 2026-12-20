import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import * as amqp from 'amqplib';
import { ChatGateway } from '../chat/chat.gateway';
import { ChatService } from '../chat/chat.service';
import { logger } from '../observability/logger';
import { MetricsService } from '../observability/metrics.service';

export const FWF_EXCHANGE = 'fwf.events';
export const FWF_DLX = 'fwf.dlx';
export const FWF_DLQ = 'fwf.dlq';
export const CHAT_AUTH_QUEUE = 'chat.auth.events';
export const CHAT_CORE_QUEUE = 'chat.core.events';

@Injectable()
export class RabbitMqService implements OnModuleInit, OnModuleDestroy {
  private connection: amqp.ChannelModel | null = null;
  private channel: amqp.Channel | null = null;
  private reconnectTimer: NodeJS.Timeout | null = null;
  private closing = false;

  constructor(
    private readonly chatService: ChatService,
    private readonly chatGateway: ChatGateway,
    private readonly metrics: MetricsService,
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

  async handleDomainEvent(event: {
    eventId?: string;
    eventType: string;
    companyId: string;
    payload: Record<string, any>;
    occurredAt?: string;
  }) {
    const { eventType, companyId, payload } = event;
    this.metrics.recordConsumedEvent(eventType);

    switch (eventType) {
      case 'auth.user.registered':
        await this.chatService.ensureGeneralRoom(companyId);
        if (payload?.userId) {
          await this.chatService.upsertUserProjection({
            userId: payload.userId,
            companyId,
            name: payload.name || 'Usuario',
            role: payload.role || 'ADMIN',
            tokenVersion: payload.tokenVersion ?? 0,
          });
        }
        break;

      case 'auth.team.member_added':
        if (payload?.userId) {
          await this.chatService.upsertUserProjection({
            userId: payload.userId,
            companyId,
            name: payload.name || 'Empleado',
            role: payload.role || 'EMPLOYEE',
            tokenVersion: payload.tokenVersion ?? 0,
          });
        }
        this.chatGateway.broadcastToCompany(companyId, 'team:notification', {
          type: 'member_added',
          message: `${payload?.name || 'Un nuevo integrante'} se unió al equipo.`,
          user: { id: payload?.userId, name: payload?.name, role: payload?.role },
          occurredAt: event.occurredAt || new Date().toISOString(),
        });
        break;

      case 'auth.password_reset.requested':
        logger.info({ companyId, userId: payload?.userId }, 'Audit: password reset requested');
        break;

      case 'auth.password_reset.completed':
        if (payload?.userId && typeof payload?.tokenVersion === 'number') {
          await this.chatService.updateTokenVersion(payload.userId, companyId, payload.tokenVersion);
          this.chatGateway.revokeUserSockets(payload.userId, payload.tokenVersion);
        }
        break;

      case 'inventory.item.created':
      case 'inventory.item.updated':
      case 'inventory.item.deleted':
        this.chatGateway.broadcastToCompany(companyId, 'inventory:changed', {
          itemId: payload?.itemId,
          action: payload?.action,
          name: payload?.name || null,
          expiration: payload?.expiration || null,
          nearExpiry: Boolean(payload?.nearExpiry),
          occurredAt: event.occurredAt || new Date().toISOString(),
        });
        break;

      case 'inventory.item.expiring_soon':
        this.chatGateway.broadcastToCompany(companyId, 'inventory:expiring_soon', {
          itemId: payload?.itemId,
          name: payload?.name,
          expiration: payload?.expiration,
          label: payload?.label,
          days: payload?.days,
          expiresDate: payload?.expiresDate,
          occurredAt: event.occurredAt || new Date().toISOString(),
        });
        break;

      case 'category.updated':
        this.chatGateway.broadcastToCompany(companyId, 'category:updated', {
          action: payload?.action,
          categoryId: payload?.categoryId,
          name: payload?.name,
          color: payload?.color,
          occurredAt: event.occurredAt || new Date().toISOString(),
        });
        break;

      case 'recipe.created':
        this.chatGateway.broadcastToCompany(companyId, 'recipe:created', {
          recipeId: payload?.recipeId,
          name: payload?.name,
          occurredAt: event.occurredAt || new Date().toISOString(),
        });
        break;

      default:
        logger.debug({ eventType, companyId }, 'Unhandled RabbitMQ event');
    }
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

      const queueOpts = {
        durable: true,
        arguments: {
          'x-dead-letter-exchange': FWF_DLX,
          'x-dead-letter-routing-key': 'dead-letter',
        },
      };

      await ch.assertQueue(CHAT_AUTH_QUEUE, queueOpts);
      for (const key of [
        'auth.user.registered',
        'auth.team.member_added',
        'auth.password_reset.requested',
        'auth.password_reset.completed',
      ]) {
        await ch.bindQueue(CHAT_AUTH_QUEUE, FWF_EXCHANGE, key);
      }

      await ch.assertQueue(CHAT_CORE_QUEUE, queueOpts);
      for (const key of [
        'inventory.item.created',
        'inventory.item.updated',
        'inventory.item.deleted',
        'inventory.item.expiring_soon',
        'category.updated',
        'recipe.created',
      ]) {
        await ch.bindQueue(CHAT_CORE_QUEUE, FWF_EXCHANGE, key);
      }

      const consume = async (msg: amqp.ConsumeMessage | null) => {
        if (!msg) return;
        try {
          const event = JSON.parse(msg.content.toString('utf8'));
          await this.handleDomainEvent(event);
          ch.ack(msg);
        } catch (err: any) {
          logger.error({ err: err?.message }, 'Failed consuming RabbitMQ event in chat-service');
          ch.nack(msg, false, false);
        }
      };

      await ch.consume(CHAT_AUTH_QUEUE, consume);
      await ch.consume(CHAT_CORE_QUEUE, consume);
      this.channel = ch;
      logger.info(
        { queues: [CHAT_AUTH_QUEUE, CHAT_CORE_QUEUE] },
        'RabbitMQ consumers connected in chat-service',
      );
    } catch (err: any) {
      logger.warn({ err: err?.message }, 'RabbitMQ unavailable; retrying in 5s');
      if (!this.closing) {
        this.reconnectTimer = setTimeout(() => void this.connect(), 5000);
        this.reconnectTimer.unref();
      }
    }
  }
}
