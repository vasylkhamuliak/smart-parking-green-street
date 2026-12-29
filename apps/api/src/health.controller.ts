import { Controller, Get, Res } from '@nestjs/common';
import type { Health } from '@spgs/shared';
import type { Response } from 'express';
import { Database } from './database.ts';

@Controller('health')
export class HealthController {
  private readonly database: Database;

  constructor(database: Database) {
    this.database = database;
  }

  @Get()
  async check(@Res({ passthrough: true }) response: Response): Promise<Health> {
    try {
      await this.database.client.$queryRaw`SELECT 1`;
      return { status: 'ok', ...(process.env.SPGS_ENV === 'test' && { environment: 'test' }) };
    } catch {
      response.status(503);
      return { status: 'unavailable' };
    }
  }
}
