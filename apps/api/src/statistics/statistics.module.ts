import { Controller, Get, Module, Param, Query, UseGuards } from '@nestjs/common';
import type { YardStatistics } from '@spgs/shared';
import { DatabaseModule } from '../database.ts';
import { invalid, readId } from '../envelope.ts';
import { MembershipGuard, YardAdmin } from '../members/membership.guard.ts';
import { MembersModule } from '../members/members.module.ts';
import { SessionGuard, SessionsModule } from '../sessions/sessions.ts';
import { Statistics } from './statistics.service.ts';

@Controller('yards/:id/statistics')
@UseGuards(SessionGuard, MembershipGuard)
export class StatisticsController {
  constructor(private readonly statistics: Statistics) {}

  @Get()
  @YardAdmin()
  get(@Param('id') id: string, @Query() query: Record<string, unknown>): Promise<YardStatistics> {
    if (Object.keys(query).length !== 1 || typeof query.day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(query.day)) {
      throw invalid('Expected one day in YYYY-MM-DD format');
    }
    const day = query.day;
    const parsed = new Date(day + 'T00:00:00Z');
    if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== day) throw invalid('Invalid day');
    return this.statistics.get(readId(id), day);
  }
}

@Module({
  imports: [DatabaseModule, SessionsModule, MembersModule],
  controllers: [StatisticsController],
  providers: [Statistics],
})
export class StatisticsModule {}
