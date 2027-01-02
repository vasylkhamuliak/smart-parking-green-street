import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put, Query, Req, UseGuards } from '@nestjs/common';
import type {
  ActiveInvitations,
  DirectoryPage,
  InvitationLink,
  JoinRequestPage,
  JoinState,
  Place,
  ReviewState,
  StoredYard,
  YardCar,
  YardMembers,
  YardPage,
  YardSearch,
} from '@spgs/shared';
import { exactBody, readId, readYardPage } from './envelope.ts';
import { Join } from './join.service.ts';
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
    private readonly join: Join,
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

  /** Before the routes with an id, which would take the word for one. */
  @Get('directory')
  directory(@Req() request: AuthenticatedRequest, @Query() query: unknown): Promise<DirectoryPage> {
    return this.join.directory(request.account.id, query);
  }

  /** For any account: it is not a member yet. */
  @Post(':id/join-requests')
  @HttpCode(200)
  ask(
    @Param('id') id: string,
    @Req() request: AuthenticatedRequest,
    @Body() body: unknown,
  ): Promise<{ state: JoinState }> {
    return this.join.ask(readId(id), request.account.id, body);
  }

  @Get(':id/join-requests')
  @UseGuards(MembershipGuard)
  @YardAdmin()
  waiting(@Param('id') id: string, @Query() query: unknown): Promise<JoinRequestPage> {
    return this.join.waiting(readId(id), query);
  }

  @Put(':id/join-requests/:userId')
  @HttpCode(204)
  @UseGuards(MembershipGuard)
  @YardAdmin()
  decide(
    @Param('id') id: string,
    @Param('userId') userId: string,
    @Req() request: YardRequest,
    @Body() body: unknown,
  ): Promise<void> {
    return this.join.decide(readId(id), readId(userId), request.account.id, body);
  }

  @Get(':id/search')
  @UseGuards(MembershipGuard)
  @YardAdmin()
  search(@Param('id') id: string): Promise<YardSearch> {
    return this.join.search(readId(id));
  }

  @Put(':id/search')
  @UseGuards(MembershipGuard)
  @YardAdmin()
  setSearch(@Param('id') id: string, @Body() body: unknown): Promise<YardSearch> {
    return this.join.setSearch(readId(id), body);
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

  @Get(':id/members')
  @UseGuards(MembershipGuard)
  @YardAdmin()
  people(@Param('id') id: string): Promise<YardMembers> {
    return this.members.list(readId(id));
  }

  @Delete(':id/members/:userId')
  @HttpCode(204)
  @UseGuards(MembershipGuard)
  @YardAdmin()
  removeMember(@Param('id') id: string, @Param('userId') userId: string, @Body() body: unknown): Promise<void> {
    exactBody(body, []);
    return this.members.removeResident(readId(id), readId(userId));
  }

  @Post(':id/invitations')
  @UseGuards(MembershipGuard)
  @YardAdmin()
  invite(@Param('id') id: string, @Body() body: unknown): Promise<InvitationLink> {
    return this.members.invite(readId(id), body);
  }

  @Get(':id/invitations')
  @UseGuards(MembershipGuard)
  @YardAdmin()
  invitations(@Param('id') id: string): Promise<ActiveInvitations> {
    return this.members.invitations(readId(id));
  }

  @Delete(':id/invitations/:invitationId')
  @HttpCode(204)
  @UseGuards(MembershipGuard)
  @YardAdmin()
  revokeInvitation(
    @Param('id') id: string,
    @Param('invitationId') invitationId: string,
    @Body() body: unknown,
  ): Promise<void> {
    exactBody(body, []);
    return this.members.revokeInvitation(readId(id), invitationId);
  }

  @Get(':id/cars/:carId')
  @UseGuards(MembershipGuard)
  car(@Param('id') id: string, @Param('carId') carId: string): Promise<YardCar> {
    return this.yards.car(readId(id), readId(carId));
  }
}
