import 'reflect-metadata';
import { Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Database } from './database.ts';
import { HealthController } from './health.controller.ts';
import { ApiErrorFilter, errorMiddleware, notFoundMiddleware, securityHeaders } from './http.ts';
import { YardsController } from './yards.controller.ts';
import { YardsService } from './yards.service.ts';

@Module({ controllers: [HealthController, YardsController], providers: [Database, YardsService] })
class AppModule {}

export async function createApp(): Promise<NestExpressApplication> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { bodyParser: false });
  app.disable('x-powered-by');
  app.setGlobalPrefix('api');
  app.use(securityHeaders);
  app.useBodyParser('json', { limit: '1mb' });
  app.use(errorMiddleware);
  app.useGlobalFilters(new ApiErrorFilter());
  app.enableShutdownHooks();
  await app.init();
  // Registered after the routes: everything that reaches this point is unknown.
  app.use(notFoundMiddleware);
  app.use(errorMiddleware);
  return app;
}
