import { Body, Controller, Delete, Get, Module, Param, Put, UseGuards } from '@nestjs/common';
import type { YardPhotoState, YardSceneState } from '@spgs/shared';
import { DatabaseModule } from '../database.ts';
import { readId } from '../envelope.ts';
import { MembershipGuard, YardAdmin } from '../members/membership.guard.ts';
import { MembersModule } from '../members/members.module.ts';
import { SessionGuard, SessionsModule } from '../sessions/sessions.ts';
import { SceneService } from './scene.service.ts';

@Controller('yards/:id')
@UseGuards(SessionGuard, MembershipGuard)
export class SceneController {
  constructor(private readonly scenes: SceneService) {}

  @Get('scene')
  scene(@Param('id') id: string): Promise<YardSceneState> {
    return this.scenes.scene(readId(id));
  }

  @Put('scene')
  @YardAdmin()
  storeScene(@Param('id') id: string, @Body() body: unknown): Promise<YardSceneState> {
    return this.scenes.storeScene(readId(id), body);
  }

  @Delete('scene')
  @YardAdmin()
  removeScene(@Param('id') id: string): Promise<YardSceneState> {
    return this.scenes.removeScene(readId(id));
  }

  @Get('photo')
  photo(@Param('id') id: string): Promise<YardPhotoState> {
    return this.scenes.photo(readId(id));
  }

  @Put('photo')
  @YardAdmin()
  storePhoto(@Param('id') id: string, @Body() body: unknown): Promise<YardPhotoState> {
    return this.scenes.storePhoto(readId(id), body);
  }

  @Delete('photo')
  @YardAdmin()
  removePhoto(@Param('id') id: string): Promise<YardPhotoState> {
    return this.scenes.removePhoto(readId(id));
  }
}

@Module({
  imports: [DatabaseModule, MembersModule, SessionsModule],
  controllers: [SceneController],
  providers: [SceneService],
})
export class SceneModule {}
