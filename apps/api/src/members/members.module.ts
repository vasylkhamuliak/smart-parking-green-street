import { Body, Controller, Get, HttpCode, Module, Post, Req, Res, UseGuards } from '@nestjs/common';
import type { Request, Response } from 'express';
import type { Account } from '@spgs/shared';
import { DatabaseModule } from '../database.ts';
import { SessionGuard, Sessions, SessionsModule, type AuthenticatedRequest } from '../sessions/sessions.ts';
import { MembershipGuard } from './membership.guard.ts';
import { Members } from './members.service.ts';

@Controller('auth')
export class MembersController {
  constructor(
    private readonly members: Members,
    private readonly sessions: Sessions,
  ) {}

  @Get('account')
  async account(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<{ account: Account | null }> {
    return { account: (await this.sessions.account(request, response)) ?? null };
  }

  @Post('sign-in')
  @HttpCode(200)
  signIn(@Body() body: unknown, @Req() request: Request, @Res({ passthrough: true }) response: Response) {
    return this.members.signIn(body, request, response);
  }

  @Post('sign-out')
  @HttpCode(204)
  signOut(@Body() body: unknown, @Req() request: Request, @Res({ passthrough: true }) response: Response) {
    return this.members.signOut(body, request, response);
  }

  @Post('register')
  register(@Body() body: unknown, @Req() request: Request, @Res({ passthrough: true }) response: Response) {
    return this.members.register(body, request, response);
  }

  @Post('access-request')
  @HttpCode(200)
  @UseGuards(SessionGuard)
  requestAccess(@Body() body: unknown, @Req() request: AuthenticatedRequest) {
    return this.members.requestAccess(request.account.id, body);
  }

  @Post('join')
  join(@Body() body: unknown, @Req() request: Request, @Res({ passthrough: true }) response: Response) {
    return this.members.join(body, request, response);
  }
}

@Module({
  imports: [DatabaseModule, SessionsModule],
  controllers: [MembersController],
  providers: [Members, MembershipGuard],
  exports: [Members, MembershipGuard],
})
export class MembersModule {}
