import 'reflect-metadata';
import { Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { DatabaseModule } from './database.ts';
import { HealthController } from './health.controller.ts';
import {
  ApiErrorFilter,
  errorMiddleware,
  notFoundMiddleware,
  securityHeaders,
  requestLog,
  protectWrites,
} from './http.ts';
import { YardsModule } from './yards.module.ts';
import { MembersModule } from './members/members.module.ts';
import { AccountModule } from './account/account.module.ts';
import { AdminModule } from './admin/admin.module.ts';
import { ParkingModule } from './parking/parking.module.ts';
import { SceneModule } from './scene/scene.module.ts';
import { StatisticsModule } from './statistics/statistics.module.ts';

@Module({
  imports: [
    DatabaseModule,
    YardsModule,
    MembersModule,
    AccountModule,
    AdminModule,
    ParkingModule,
    SceneModule,
    StatisticsModule,
  ],
  controllers: [HealthController],
})
class AppModule {}

export async function createApp(): Promise<NestExpressApplication> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { bodyParser: false });
  app.disable('x-powered-by');
  app.setGlobalPrefix('api');
  app.use(requestLog);
  app.use(securityHeaders);
  app.use(protectWrites);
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
