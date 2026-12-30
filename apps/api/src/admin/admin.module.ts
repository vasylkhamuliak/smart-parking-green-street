import { Body, Controller, Get, Module, Param, Put, Query, Req, UseGuards } from '@nestjs/common';
import type { AccessRequest, AccessRequestPage, AdminSummary, AdminUserPage } from '@spgs/shared';
import { DatabaseModule } from '../database.ts';
import { readId } from '../envelope.ts';
import { AppAdminGuard, SessionGuard, SessionsModule, type AuthenticatedRequest } from '../sessions/sessions.ts';
import { Admin } from './admin.service.ts';

@Controller('admin')
@UseGuards(SessionGuard, AppAdminGuard)
export class AdminController {
  constructor(private readonly admin: Admin) {}

  @Get('requests')
  list(@Query() query: unknown): Promise<AccessRequestPage> {
    return this.admin.list(query);
  }

  @Get('summary')
  summary(): Promise<AdminSummary> {
    return this.admin.summary();
  }

  @Get('users')
  users(@Query() query: unknown): Promise<AdminUserPage> {
    return this.admin.users(query);
  }

  @Put('requests/:id')
  decide(@Param('id') id: string, @Body() body: unknown, @Req() request: AuthenticatedRequest): Promise<AccessRequest> {
    return this.admin.decide(request.account.id, readId(id), body);
  }
}

@Module({ imports: [DatabaseModule, SessionsModule], controllers: [AdminController], providers: [Admin] })
export class AdminModule {}
