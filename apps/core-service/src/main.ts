import 'reflect-metadata';
import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import { AppModule } from './app.module';
import { createHttpLogger, logger } from './observability/logger';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { logger: false });
  app.use(helmet());
  app.use(createHttpLogger());
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  const swaggerConfig = new DocumentBuilder()
    .setTitle('Food Waste Fighter — Core Service')
    .setDescription('Microservicio de inventario, categorías, caducidad, estantes 3D, recetas y resumen')
    .setVersion('2.0.0')
    .addBearerAuth()
    .build();
  const document = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup('docs', app, document);

  const port = Number(process.env.PORT || 4002);
  await app.listen(port, '0.0.0.0');
  logger.info({ port }, 'core-service listening');
}

void bootstrap();
