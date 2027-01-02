import { Body, Controller, Delete, Get, HttpCode, Module, Param, Put, Query, Req, UseGuards } from '@nestjs/common';
import type { Account, AdminSummary, AdminUserPage, YardReview, YardReviewPage } from '@spgs/shared';
import { DatabaseModule } from '../database.ts';
import { readId } from '../envelope.ts';
import { AppAdminGuard, SessionGuard, SessionsModule, type AuthenticatedRequest } from '../sessions/sessions.ts';
import { Admin } from './admin.service.ts';

@Controller('admin')
@UseGuards(SessionGuard, AppAdminGuard)
export class AdminController {
  constructor(private readonly admin: Admin) {}

  @Get('yards')
  list(@Query() query: unknown): Promise<YardReviewPage> {
    return this.admin.yards(query);
  }

  @Get('summary')
  summary(): Promise<AdminSummary> {
    return this.admin.summary();
  }

  @Get('users')
  users(@Query() query: unknown): Promise<AdminUserPage> {
    return this.admin.users(query);
  }

  @Delete('yards/:id')
  @HttpCode(204)
  remove(@Param('id') id: string): Promise<void> {
    return this.admin.remove(readId(id));
  }

  @Put('users/:id')
  changeUser(@Param('id') id: string, @Body() body: unknown, @Req() request: AuthenticatedRequest): Promise<Account> {
    return this.admin.changeUser(request.account.id, readId(id), body);
  }

  @Delete('users/:id')
  @HttpCode(204)
  removeUser(@Param('id') id: string): Promise<void> {
    return this.admin.removeUser(readId(id));
  }

  @Put('yards/:id')
  decide(@Param('id') id: string, @Body() body: unknown, @Req() request: AuthenticatedRequest): Promise<YardReview> {
    return this.admin.decide(request.account.id, readId(id), body);
  }
}

@Module({ imports: [DatabaseModule, SessionsModule], controllers: [AdminController], providers: [Admin] })
export class AdminModule {}
