import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import type { ParkingMark, ParkingState, YardRole } from '@spgs/shared';
import {
  CAR_SIZES,
  MEMBER_CARS,
  YARD_MARKS,
  atOwnLimit,
  displacedMarks,
  carsOverlap,
  fitsYard,
  isFresh,
  marksToClose,
  spaceUnder,
  vehicleFootprint,
  type Yard,
} from '@spgs/yard';
import { Prisma } from '../../generated/prisma/client.ts';
import { Database } from '../database.ts';
import { invalid, readCar, readMove, readContact, readPark, readCarChange } from '../envelope.ts';
import { RequestError, notFound } from '../errors.ts';
import { storeConsent, storePhone } from '../members/phone.ts';
import { forbidden } from '../sessions/sessions.ts';

export interface Caller {
  userId: string;
  role: YardRole;
  viewer: boolean;
  appAdmin: boolean;
}

export const carColumns = { id: true, label: true, plate: true, length: true, width: true } as const;
const limitReached = (message: string) => new RequestError(429, 'limit_reached', message);

type Tx = Prisma.TransactionClient;

const movesCars = ({ role, appAdmin }: Caller) => role === 'ADMIN' || appAdmin;
/** The role of the guard is already ADMIN for an application administrator. */
const manages = ({ role }: Caller) => role === 'ADMIN';

const activeMarks = (tx: Tx, yardId: string) =>
  tx.parkingSession.findMany({
    where: { yardId, endedAt: null, x: { not: null }, y: { not: null } },
    include: { car: { select: carColumns } },
    orderBy: [{ startedAt: 'asc' }, { id: 'asc' }],
    take: YARD_MARKS,
  });
type Row = Awaited<ReturnType<typeof activeMarks>>[number];

/**
 * Numbers by car, of other people who let members of this yard see them. Nothing else selects a phone of someone else.
 * An application administrator from outside the yard is no neighbour, so the owner has to know about that one.
 */
async function sharedPhones(tx: Tx, yardId: string, { userId, viewer }: Caller) {
  const cars = await tx.car.findMany({
    where: {
      yardId,
      ownerId: { not: userId },
      owner: {
        phone: { not: null },
        ...(viewer && { phoneTold: true }),
        memberships: { some: { yardId, sharePhone: true } },
      },
    },
    select: { id: true, owner: { select: { phone: true } } },
  });
  return new Map(cars.map((car) => [car.id, car.owner?.phone ?? null]));
}

/** The car of a mark as it stands now, against the current plan. */
export function judge(row: Row, yard: Yard, now: number) {
  const size = row.car ?? CAR_SIZES.medium;
  const center = { x: row.x!, y: row.y! };
  const headingDeg = row.headingDeg ?? 0;
  const shape = vehicleFootprint(size, { center, headingDeg });
  const fresh = isFresh(row.confirmedAt.getTime(), now) && fitsYard(yard, shape);
  return { size, center, headingDeg, shape, fresh };
}

/** A standing mark with what the rules of placing and of the limits ask about it. */
const standing = (row: Row, yard: Yard, now: number) => ({
  ...judge(row, yard, now),
  id: row.id,
  reportedById: row.reportedById,
  confirmedAt: row.confirmedAt.getTime(),
});

const ownFresh = (marks: ReturnType<typeof standing>[], userId: string) =>
  marks.filter((mark) => mark.fresh && mark.reportedById === userId).length;

async function currentYard(tx: Tx, yardId: string) {
  const row = await tx.layoutVersion.findFirst({ where: { yardId }, orderBy: { revision: 'desc' } });
  if (!row) throw notFound();
  return { revision: row.revision, yard: row.layout as unknown as Yard };
}

@Injectable()
export class Parking {
  constructor(private readonly database: Database) {}

  /** One change of a yard's marks at a time, so two cars cannot take one place. */
  private change(yardId: string, apply: (tx: Tx, now: number) => Promise<void>, caller: Caller) {
    return this.database.client.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM yards WHERE id = ${yardId}::uuid FOR UPDATE`;
      const now = Date.now();
      await apply(tx, now);
      return this.read(tx, yardId, caller, now);
    });
  }

  state(yardId: string, caller: Caller): Promise<ParkingState> {
    return this.database.client.$transaction((tx) => this.read(tx, yardId, caller, Date.now()), {
      isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead,
    });
  }

  private async read(tx: Tx, yardId: string, caller: Caller, now: number): Promise<ParkingState> {
    const { userId, role, viewer } = caller;
    const { revision, yard } = await currentYard(tx, yardId);
    const rows = await activeMarks(tx, yardId);
    const cars = await tx.car.findMany({
      where: { yardId, ownerId: userId },
      select: carColumns,
      orderBy: { id: 'asc' },
    });
    const phones = await sharedPhones(tx, yardId, caller);
    const membership = await tx.membership.findUnique({
      where: { yardId_userId: { yardId, userId } },
      select: { sharePhone: true, user: { select: { phone: true } } },
    });
    const marks = rows.map((row): ParkingMark => {
      const { size, center, headingDeg, fresh } = judge(row, yard, now);
      const own = row.reportedById === userId;
      const keeper = own || role === 'ADMIN';
      return {
        id: row.id,
        center,
        headingDeg,
        length: size.length,
        width: size.width,
        label: row.car?.label ?? null,
        plate: row.car?.plate ?? null,
        phone: (fresh && row.carId && phones.get(row.carId)) || null,
        own,
        carId: own ? row.carId : null,
        confirmedAt: row.confirmedAt.toISOString(),
        fresh,
        canEnd: !viewer && (keeper || !fresh),
        canConfirm: !viewer && keeper,
        canMove: movesCars(caller),
      };
    });
    const contact = { phone: membership?.user.phone ?? null, share: membership?.sharePhone ?? false };
    return { now: new Date(now).toISOString(), layoutRevision: revision, marks, cars, contact };
  }

  park(yardId: string, caller: Caller, body: unknown): Promise<ParkingState> {
    const { id, carId, x, y, headingDeg } = readPark(body);
    const { userId } = caller;
    return this.change(
      yardId,
      async (tx, now) => {
        const repeated = await tx.parkingSession.findUnique({
          where: { id },
          select: { yardId: true, reportedById: true },
        });
        if (repeated) {
          if (repeated.yardId === yardId && repeated.reportedById === userId) return;
          throw invalid('The mark id is already used');
        }
        const car = carId
          ? await tx.car.findFirst({ where: { yardId, id: carId, ownerId: userId }, select: carColumns })
          : null;
        if (carId && !car) throw notFound();
        const { revision, yard } = await currentYard(tx, yardId);
        const shape = vehicleFootprint(car ?? CAR_SIZES.medium, { center: { x, y }, headingDeg });
        if (!fitsYard(yard, shape)) {
          throw new RequestError(422, 'does_not_fit', 'The car does not fit at this place');
        }
        const rows = await activeMarks(tx, yardId);
        // A car stands in one place, so its earlier mark moves here.
        const ended = rows.filter((row) => carId && row.carId === carId).map((row) => row.id);
        const others = rows.filter((row) => !ended.includes(row.id)).map((row) => standing(row, yard, now));
        const displaced = displacedMarks(shape, others);
        if (!displaced) throw new RequestError(409, 'space_taken', 'Another car is marked here');
        ended.push(...displaced);
        if (atOwnLimit(manages(caller), ownFresh(others, userId))) throw limitReached('Too many active marks');
        const closed = marksToClose(others.filter((other) => !displaced.includes(other.id)));
        if (!closed) throw limitReached('The yard has too many marks');
        ended.push(...closed);
        const at = new Date(now);
        await tx.parkingSession.updateMany({ where: { yardId, id: { in: ended } }, data: { endedAt: at } });
        await tx.parkingSession.create({
          data: {
            id,
            yardId,
            layoutRevision: revision,
            carId,
            x,
            y,
            headingDeg,
            spaceId: spaceUnder(yard, shape),
            reportedById: userId,
            startedAt: at,
            confirmedAt: at,
          },
        });
      },
      caller,
    );
  }

  /** Puts a standing car elsewhere. The history keeps both places, and the mark stays with who made it. */
  move(yardId: string, caller: Caller, markId: string, body: unknown): Promise<ParkingState> {
    const { x, y, headingDeg } = readMove(body);
    return this.change(
      yardId,
      async (tx, now) => {
        if (!movesCars(caller)) throw forbidden();
        const rows = await activeMarks(tx, yardId);
        const row = rows.find((item) => item.id === markId);
        if (!row) throw notFound();
        const { revision, yard } = await currentYard(tx, yardId);
        const shape = vehicleFootprint(row.car ?? CAR_SIZES.medium, { center: { x, y }, headingDeg });
        if (!fitsYard(yard, shape)) {
          throw new RequestError(422, 'does_not_fit', 'The car does not fit at this place');
        }
        const others = rows.filter((other) => other.id !== markId).map((other) => standing(other, yard, now));
        const displaced = displacedMarks(shape, others);
        if (!displaced) throw new RequestError(409, 'space_taken', 'Another car is marked here');
        const at = new Date(now);
        await tx.parkingSession.updateMany({ where: { yardId, id: { in: displaced } }, data: { endedAt: at } });
        // The standing car keeps its id, so a tap on "I left" that was already on its way still ends it.
        // The old place is what goes to the history, as a row of its own.
        const { car: _car, ...before } = row;
        await tx.parkingSession.create({ data: { ...before, id: randomUUID(), endedAt: at } });
        await tx.parkingSession.update({
          where: { id: markId },
          data: {
            layoutRevision: revision,
            x,
            y,
            headingDeg,
            spaceId: spaceUnder(yard, shape),
            startedAt: at,
            confirmedAt: at,
          },
        });
      },
      caller,
    );
  }

  /** Ends a mark or confirms it. Ending an ended mark again changes nothing. */
  private act(yardId: string, caller: Caller, markId: string, action: 'leave' | 'confirm') {
    return this.change(
      yardId,
      async (tx, now) => {
        const row = await tx.parkingSession.findFirst({
          where: { yardId, id: markId },
          include: { car: { select: carColumns } },
        });
        if (!row || (row.endedAt && action === 'confirm')) throw notFound();
        if (row.endedAt) return;
        const { yard } = await currentYard(tx, yardId);
        const keeper = row.reportedById === caller.userId || caller.role === 'ADMIN';
        const { fresh, shape } = judge(row, yard, now);
        if (!keeper && (action === 'confirm' || fresh)) throw forbidden();
        if (action === 'confirm') {
          if (!fitsYard(yard, shape)) {
            throw new RequestError(422, 'does_not_fit', 'The car does not fit at this place');
          }
          // An old mark may have been covered by a newer one in the meantime.
          const others = (await activeMarks(tx, yardId))
            .filter((other) => other.id !== markId)
            .map((other) => standing(other, yard, now));
          if (others.some((other) => other.fresh && carsOverlap(shape, other.shape))) {
            throw new RequestError(409, 'space_taken', 'Another car is marked here');
          }
          // Only an old mark becomes one more fresh one.
          if (!fresh && atOwnLimit(manages(caller), ownFresh(others, caller.userId))) {
            throw limitReached('Too many active marks');
          }
        }
        await tx.parkingSession.update({
          where: { id: markId },
          data: action === 'leave' ? { endedAt: new Date(now) } : { confirmedAt: new Date(now) },
        });
      },
      caller,
    );
  }

  leave(yardId: string, caller: Caller, markId: string): Promise<ParkingState> {
    return this.act(yardId, caller, markId, 'leave');
  }

  confirm(yardId: string, caller: Caller, markId: string): Promise<ParkingState> {
    return this.act(yardId, caller, markId, 'confirm');
  }

  addCar(yardId: string, caller: Caller, body: unknown): Promise<ParkingState> {
    const { label, size, plate } = readCar(body);
    return this.change(
      yardId,
      async (tx) => {
        const own = await tx.car.findMany({ where: { yardId, ownerId: caller.userId }, select: { label: true } });
        // A repeated request must not add the car twice.
        if (own.some((car) => car.label === label)) return;
        if (own.length >= MEMBER_CARS) throw limitReached('Too many cars');
        await tx.car.create({
          data: { yardId, ownerId: caller.userId, label, plate: plate ?? null, ...CAR_SIZES[size] },
        });
      },
      caller,
    );
  }

  changeCar(yardId: string, caller: Caller, carId: string, body: unknown): Promise<ParkingState> {
    const { size, ...named } = readCarChange(body);
    return this.change(
      yardId,
      async (tx) => {
        const own = { yardId, id: carId, ownerId: caller.userId };
        const { count } = await tx.car.updateMany({ where: own, data: { ...named, ...(size && CAR_SIZES[size]) } });
        if (!count) throw notFound();
      },
      caller,
    );
  }

  contact(yardId: string, caller: Caller, body: unknown): Promise<ParkingState> {
    const { phone, share, told } = readContact(body);
    const { userId } = caller;
    return this.change(
      yardId,
      async (tx) => {
        await storePhone(tx, userId, phone, told);
        await storeConsent(tx, userId, yardId, share && !!phone);
      },
      caller,
    );
  }

  removeCar(yardId: string, caller: Caller, carId: string): Promise<ParkingState> {
    return this.change(
      yardId,
      async (tx, now) => {
        const car = await tx.car.findFirst({ where: { yardId, id: carId, ownerId: caller.userId } });
        if (!car) throw notFound();
        const where = { yardId, carId };
        await tx.parkingSession.updateMany({ where: { ...where, endedAt: null }, data: { endedAt: new Date(now) } });
        // Ended marks keep nothing that names the removed car.
        await tx.parkingSession.updateMany({ where, data: { carId: null } });
        await tx.car.delete({ where: { yardId_id: { yardId, id: carId } } });
      },
      caller,
    );
  }
}
