import { Body, Controller, Get, Param, Post, Put, Query, Req, UseGuards } from '@nestjs/common';
import type { InvitationLink, StoredYard, YardCar, YardPage } from '@spgs/shared';
import { readId, readYardPage } from './envelope.ts';
import { MembershipGuard, YardAdmin, type YardRequest } from './members/membership.guard.ts';
import { Members } from './members/members.service.ts';
import { ApprovedGuard, SessionGuard } from './sessions/sessions.ts';
import type { AuthenticatedRequest } from './sessions/sessions.ts';
import { YardsService } from './yards.service.ts';

@Controller('yards')
@UseGuards(SessionGuard)
export class YardsController {
  constructor(
    private readonly yards: YardsService,
    private readonly members: Members,
  ) {}

  @Get()
  list(@Req() request: AuthenticatedRequest, @Query() query: unknown): Promise<YardPage> {
    const page = readYardPage(query);
    return this.yards.list(request.account.id, page);
  }

  @Post()
  @UseGuards(ApprovedGuard)
  create(@Req() request: AuthenticatedRequest, @Body() body: unknown): Promise<StoredYard> {
    return this.yards.create(request.account.id, body);
  }

  @Get(':id')
  @UseGuards(MembershipGuard)
  get(@Param('id') id: string, @Req() request: YardRequest): Promise<StoredYard> {
    return this.yards.get(readId(id), request.yardRole);
  }

  @Put(':id')
  @UseGuards(MembershipGuard)
  @YardAdmin()
  update(@Param('id') id: string, @Body() body: unknown): Promise<StoredYard> {
    return this.yards.update(readId(id), body);
  }

  @Post(':id/invitations')
  @UseGuards(MembershipGuard)
  @YardAdmin()
  invite(@Param('id') id: string, @Body() body: unknown): Promise<InvitationLink> {
    return this.members.invite(readId(id), body);
  }

  @Get(':id/cars/:carId')
  @UseGuards(MembershipGuard)
  car(@Param('id') id: string, @Param('carId') carId: string): Promise<YardCar> {
    return this.yards.car(readId(id), readId(carId));
  }
}
