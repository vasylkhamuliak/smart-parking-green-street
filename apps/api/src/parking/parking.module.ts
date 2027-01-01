import { Body, Controller, Delete, Get, HttpCode, Module, Param, Post, Put, Req, UseGuards } from '@nestjs/common';
import type { ParkingState } from '@spgs/shared';
import { DatabaseModule } from '../database.ts';
import { exactBody, readId } from '../envelope.ts';
import { AppAdminWrites, MembershipGuard, type YardRequest } from '../members/membership.guard.ts';
import { MembersModule } from '../members/members.module.ts';
import { SessionGuard, SessionsModule } from '../sessions/sessions.ts';
import { Parking, type Caller } from './parking.service.ts';

const callerOf = ({ account, yardRole, viewer }: YardRequest): Caller => ({
  userId: account.id,
  appAdmin: account.appAdmin,
  role: yardRole,
  viewer,
});

/** Every route is for members of the yard, and reading also for an application administrator. Whose mark or car it is, the service decides. */
@Controller('yards/:id')
@UseGuards(SessionGuard, MembershipGuard)
export class ParkingController {
  constructor(private readonly parking: Parking) {}

  @Get('parking')
  state(@Param('id') id: string, @Req() request: YardRequest): Promise<ParkingState> {
    return this.parking.state(readId(id), callerOf(request));
  }

  @Post('parking')
  @HttpCode(200)
  park(@Param('id') id: string, @Body() body: unknown, @Req() request: YardRequest): Promise<ParkingState> {
    return this.parking.park(readId(id), callerOf(request), body);
  }

  @Post('parking/:markId/leave')
  @HttpCode(200)
  leave(
    @Param('id') id: string,
    @Param('markId') markId: string,
    @Body() body: unknown,
    @Req() request: YardRequest,
  ): Promise<ParkingState> {
    exactBody(body, []);
    return this.parking.leave(readId(id), callerOf(request), readId(markId));
  }

  @Post('parking/:markId/confirm')
  @HttpCode(200)
  confirm(
    @Param('id') id: string,
    @Param('markId') markId: string,
    @Body() body: unknown,
    @Req() request: YardRequest,
  ): Promise<ParkingState> {
    exactBody(body, []);
    return this.parking.confirm(readId(id), callerOf(request), readId(markId));
  }

  @Post('parking/:markId/move')
  @HttpCode(200)
  @AppAdminWrites()
  move(
    @Param('id') id: string,
    @Param('markId') markId: string,
    @Body() body: unknown,
    @Req() request: YardRequest,
  ): Promise<ParkingState> {
    return this.parking.move(readId(id), callerOf(request), readId(markId), body);
  }

  @Post('cars')
  @HttpCode(200)
  addCar(@Param('id') id: string, @Body() body: unknown, @Req() request: YardRequest): Promise<ParkingState> {
    return this.parking.addCar(readId(id), callerOf(request), body);
  }

  @Put('cars/:carId')
  changeCar(
    @Param('id') id: string,
    @Param('carId') carId: string,
    @Body() body: unknown,
    @Req() request: YardRequest,
  ): Promise<ParkingState> {
    return this.parking.changeCar(readId(id), callerOf(request), readId(carId), body);
  }

  @Put('contact')
  contact(@Param('id') id: string, @Body() body: unknown, @Req() request: YardRequest): Promise<ParkingState> {
    return this.parking.contact(readId(id), callerOf(request), body);
  }

  @Delete('cars/:carId')
  removeCar(
    @Param('id') id: string,
    @Param('carId') carId: string,
    @Body() body: unknown,
    @Req() request: YardRequest,
  ): Promise<ParkingState> {
    exactBody(body, []);
    return this.parking.removeCar(readId(id), callerOf(request), readId(carId));
  }
}

@Module({
  imports: [DatabaseModule, SessionsModule, MembersModule],
  controllers: [ParkingController],
  providers: [Parking],
})
export class ParkingModule {}
