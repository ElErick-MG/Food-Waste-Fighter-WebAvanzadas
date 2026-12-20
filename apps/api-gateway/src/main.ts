import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import { createProxyMiddleware } from 'http-proxy-middleware';
import { AppModule } from './app.module';
import { createHttpLogger, logger } from './observability/logger';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { logger: false });

  const allowedOrigins = Array.from(
    new Set(
      [
        process.env.FRONTEND_ORIGIN || 'http://localhost:3000',
        'http://localhost:3000',
        'http://127.0.0.1:3000',
      ].filter(Boolean),
    ),
  );

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    }),
  );

  app.enableCors({
    origin: allowedOrigins,
    credentials: true,
    methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Authorization', 'Content-Type', 'X-Correlation-Id'],
    exposedHeaders: ['X-Correlation-Id'],
  });

  app.use(createHttpLogger());

  // Proxy /socket.io (HTTP polling + WebSocket upgrade) through the single API Gateway entry point
  const chatServiceUrl = process.env.CHAT_SERVICE_URL || 'http://127.0.0.1:4003';
  const socketProxy = createProxyMiddleware({
    target: chatServiceUrl,
    changeOrigin: true,
    ws: true,
    logger: {
      info: (msg: string) => logger.debug({ proxy: 'socket.io' }, msg),
      warn: (msg: string) => logger.warn({ proxy: 'socket.io' }, msg),
      error: (msg: string) => logger.error({ proxy: 'socket.io' }, msg),
    },
  });

  const expressApp = app.getHttpAdapter().getInstance();
  expressApp.use('/socket.io', socketProxy);

  const swaggerConfig = new DocumentBuilder()
    .setTitle('Food Waste Fighter — API Gateway')
    .setDescription(
      'Punto de entrada único HTTP/WebSocket con validación JWT, RBAC, composición (/api/dashboard/overview) y Circuit Breaker (opossum)',
    )
    .setVersion('2.0.0')
    .addBearerAuth()
    .build();
  const document = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup('docs', app, document);

  const port = Number(process.env.PORT || 4000);
  await app.listen(port, '0.0.0.0');

  const httpServer = app.getHttpServer();
  httpServer.on('upgrade', (req: any, socket: any, head: any) => {
    if (typeof req.url === 'string' && req.url.startsWith('/socket.io')) {
      (socketProxy as any).upgrade(req, socket, head);
    }
  });

  logger.info({ port, allowedOrigins, chatServiceUrl }, 'api-gateway listening');
}

void bootstrap();
