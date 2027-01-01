import { Body, Controller, Get, HttpCode, Param, Post, Put, Query, Req, UseGuards } from '@nestjs/common';
import type { InvitationLink, Place, ReviewState, StoredYard, YardCar, YardPage } from '@spgs/shared';
import { readId, readYardPage } from './envelope.ts';
import { MembershipGuard, YardAdmin, type YardRequest } from './members/membership.guard.ts';
import { Members } from './members/members.service.ts';
import { SessionGuard } from './sessions/sessions.ts';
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
  create(@Req() request: AuthenticatedRequest, @Body() body: unknown): Promise<StoredYard> {
    return this.yards.create(request.account.id, request.account.appAdmin, body);
  }

  @Get(':id')
  @UseGuards(MembershipGuard)
  get(@Param('id') id: string, @Req() request: YardRequest): Promise<StoredYard> {
    return this.yards.get(readId(id), request.yardRole, request.viewer);
  }

  @Put(':id')
  @UseGuards(MembershipGuard)
  @YardAdmin()
  update(@Param('id') id: string, @Body() body: unknown): Promise<StoredYard> {
    return this.yards.update(readId(id), body);
  }

  @Put(':id/place')
  @UseGuards(MembershipGuard)
  @YardAdmin()
  place(@Param('id') id: string, @Body() body: unknown): Promise<Place> {
    return this.yards.setPlace(readId(id), body);
  }

  @Post(':id/review')
  @HttpCode(200)
  @UseGuards(MembershipGuard)
  @YardAdmin()
  resubmit(@Param('id') id: string, @Body() body: unknown): Promise<{ review: ReviewState }> {
    return this.yards.resubmit(readId(id), body);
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
