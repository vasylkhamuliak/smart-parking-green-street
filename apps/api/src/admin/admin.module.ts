import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Module,
  Param,
  Post,
  Put,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { AdminSummary, AdminUser, AdminUserPage, AdminYard, AdminYardPage, NewPassword } from '@spgs/shared';
import { DatabaseModule } from '../database.ts';
import { readId } from '../envelope.ts';
import { AppAdminGuard, SessionGuard, SessionsModule, type AuthenticatedRequest } from '../sessions/sessions.ts';
import { Admin } from './admin.service.ts';

@Controller('admin')
@UseGuards(SessionGuard, AppAdminGuard)
export class AdminController {
  constructor(private readonly admin: Admin) {}

  @Get('summary')
  summary(): Promise<AdminSummary> {
    return this.admin.summary();
  }

  @Get('yards')
  list(@Query() query: unknown): Promise<AdminYardPage> {
    return this.admin.yards(query);
  }

  @Get('yards/:id')
  yard(@Param('id') id: string): Promise<AdminYard> {
    return this.admin.yard(readId(id));
  }

  @Put('yards/:id')
  decide(@Param('id') id: string, @Body() body: unknown, @Req() request: AuthenticatedRequest): Promise<AdminYard> {
    return this.admin.decide(request.account.id, readId(id), body);
  }

  @Delete('yards/:id')
  @HttpCode(204)
  remove(@Param('id') id: string): Promise<void> {
    return this.admin.remove(readId(id));
  }

  @Post('yards/:id/admins')
  @HttpCode(200)
  appoint(@Param('id') id: string, @Body() body: unknown, @Req() request: AuthenticatedRequest): Promise<AdminYard> {
    return this.admin.appoint(request.account.id, readId(id), body);
  }

  @Delete('yards/:id/admins/:userId')
  dismiss(@Param('id') id: string, @Param('userId') userId: string): Promise<AdminYard> {
    return this.admin.dismiss(readId(id), readId(userId));
  }

  @Get('users')
  users(@Query() query: unknown): Promise<AdminUserPage> {
    return this.admin.users(query);
  }

  @Get('users/:id')
  user(@Param('id') id: string): Promise<AdminUser> {
    return this.admin.user(readId(id));
  }

  @Put('users/:id')
  changeUser(@Param('id') id: string, @Body() body: unknown, @Req() request: AuthenticatedRequest): Promise<AdminUser> {
    return this.admin.changeUser(request.account.id, readId(id), body);
  }

  @Delete('users/:id')
  @HttpCode(204)
  removeUser(@Param('id') id: string): Promise<void> {
    return this.admin.removeUser(readId(id));
  }

  @Post('users/:id/password')
  @HttpCode(200)
  resetPassword(@Param('id') id: string, @Body() body: unknown): Promise<NewPassword> {
    return this.admin.resetPassword(readId(id), body);
  }
}

@Module({ imports: [DatabaseModule, SessionsModule], controllers: [AdminController], providers: [Admin] })
export class AdminModule {}
