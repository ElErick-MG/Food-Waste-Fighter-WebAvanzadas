import pino from 'pino';
import pinoHttp from 'pino-http';
import { randomUUID } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';

export const logger = pino({
  level: process.env.LOG_LEVEL || (process.env.NODE_ENV === 'test' ? 'silent' : 'info'),
  base: { service: 'auth-service' },
  redact: {
    paths: ['req.headers.authorization', 'req.body.password', 'req.body.confirmPassword', 'req.body.token'],
    censor: '[REDACTED]',
  },
  timestamp: pino.stdTimeFunctions.isoTime,
});

export function createHttpLogger() {
  return pinoHttp({
    logger,
    genReqId(req: IncomingMessage, res: ServerResponse) {
      const incoming = req.headers['x-correlation-id'];
      const id = typeof incoming === 'string' && incoming.trim() ? incoming.trim() : randomUUID();
      res.setHeader('x-correlation-id', id);
      return id;
    },
    customProps(req: IncomingMessage) {
      return { correlationId: (req as any).id };
    },
  });
}
