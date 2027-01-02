import { Body, Controller, Delete, Get, HttpCode, Module, Param, Put, Req, Res, UseGuards } from '@nestjs/common';
import type { Response } from 'express';
import type { ManagedYard, OwnCars, OwnYards, Profile } from '@spgs/shared';
import { DatabaseModule } from '../database.ts';
import { exactBody, readId } from '../envelope.ts';
import { SessionGuard, Sessions, SessionsModule, type AuthenticatedRequest } from '../sessions/sessions.ts';
import { AccountService } from './account.service.ts';

/** Every route reads or changes the signed-in account only. */
@Controller('account')
@UseGuards(SessionGuard)
export class AccountController {
  constructor(
    private readonly own: AccountService,
    private readonly sessions: Sessions,
  ) {}

  @Get('yards')
  yards(@Req() { account }: AuthenticatedRequest): Promise<OwnYards> {
    return this.own.yards(account.id);
  }

  @Get('managed')
  managed(@Req() { account }: AuthenticatedRequest): Promise<{ items: ManagedYard[] }> {
    return this.own.managed(account.id);
  }

  @Delete('yards/:yardId')
  @HttpCode(204)
  leave(@Req() { account }: AuthenticatedRequest, @Param('yardId') id: string, @Body() body: unknown): Promise<void> {
    exactBody(body, []);
    return this.own.leave(account.id, readId(id));
  }

  @Put('yards/:yardId/share')
  share(@Req() { account }: AuthenticatedRequest, @Param('yardId') id: string, @Body() body: unknown) {
    return this.own.share(account.id, readId(id), body);
  }

  @Delete('requests/:yardId')
  @HttpCode(204)
  cancel(@Req() { account }: AuthenticatedRequest, @Param('yardId') id: string, @Body() body: unknown): Promise<void> {
    exactBody(body, []);
    return this.own.cancel(account.id, readId(id));
  }

  @Get('cars')
  cars(@Req() { account }: AuthenticatedRequest): Promise<OwnCars> {
    return this.own.cars(account.id);
  }

  @Put('phone')
  changePhone(@Req() { account }: AuthenticatedRequest, @Body() body: unknown) {
    return this.own.changePhone(account.id, body);
  }

  @Delete('phone-notice')
  @HttpCode(204)
  readPhoneNotice(@Req() { account }: AuthenticatedRequest, @Body() body: unknown): Promise<void> {
    exactBody(body, []);
    return this.own.readPhoneNotice(account.id);
  }

  @Get('profile')
  profile(@Req() { account }: AuthenticatedRequest): Promise<Profile> {
    return this.own.profile(account.id);
  }

  @Put('profile')
  changeProfile(@Req() { account }: AuthenticatedRequest, @Body() body: unknown): Promise<Profile> {
    return this.own.changeProfile(account.id, body);
  }

  @Put('password')
  @HttpCode(204)
  async changePassword(
    @Req() request: AuthenticatedRequest,
    @Body() body: unknown,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    await this.own.changePassword(request.account.id, body, request, response);
  }

  @Delete()
  @HttpCode(204)
  async remove(
    @Req() { account }: AuthenticatedRequest,
    @Body() body: unknown,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    await this.own.remove(account.id, account.appAdmin, body);
    this.sessions.clearCookie(response);
  }
}

@Module({
  imports: [DatabaseModule, SessionsModule],
  controllers: [AccountController],
  providers: [AccountService],
})
export class AccountModule {}
