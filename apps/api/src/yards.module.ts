import { Module } from '@nestjs/common';
import { DatabaseModule } from './database.ts';
import { Join } from './join.service.ts';
import { MembersModule } from './members/members.module.ts';
import { SessionsModule } from './sessions/sessions.ts';
import { YardsController } from './yards.controller.ts';
import { YardsService } from './yards.service.ts';

@Module({
  imports: [DatabaseModule, MembersModule, SessionsModule],
  controllers: [YardsController],
  providers: [YardsService, Join],
})
export class YardsModule {}
