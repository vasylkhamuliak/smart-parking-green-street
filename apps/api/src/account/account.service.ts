/** What a signed-in person reads and changes about themselves: yards, cars, phone and profile. */
import { Injectable } from '@nestjs/common';
import type { Request, Response } from 'express';
import type { ManagedYard, OwnCarYard, OwnCars, OwnYard, OwnYards, Profile } from '@spgs/shared';
import { coveredSpaceIndex, parkingSpaces, sketchOf, spaceState, type MapSpace, type Yard } from '@spgs/yard';
import { Prisma } from '../../generated/prisma/client.ts';
import { Budget } from '../budget.ts';
import { Database } from '../database.ts';
import { exactBody, invalid, readPhoneChange, readShare } from '../envelope.ts';
import { RequestError, notFound } from '../errors.ts';
import { accountConflict } from '../members/accounts.ts';
import {
  hashPassword,
  readPasswordChange,
  readPasswordProof,
  readProfileChange,
  verifyPassword,
} from '../members/credentials.ts';
import { storeConsent, storePhone } from '../members/phone.ts';
import { removeAccount, removeMember } from '../members/removal.ts';
import { carColumns, judge } from '../parking/parking.service.ts';
import { plans } from '../plans.ts';
import { Sessions, forbidden } from '../sessions/sessions.ts';

/** More yards than a person lives in. Each one is drawn and counted. */
const YARDS = 50;
/** Names only, so the menu of a yard finds it even when its administrator has many. */
const MANAGED = 500;
/** A refused request is news for a week. */
const REFUSED_MS = 7 * 24 * 60 * 60 * 1000;
const PASSWORD_CHECKS = 10;

const standing = { endedAt: null, x: { not: null }, y: { not: null } } satisfies Prisma.ParkingSessionWhereInput;
type Mark = Prisma.ParkingSessionGetPayload<{ include: { car: { select: typeof carColumns } } }>;

/** The number of the space under a mark, as the map shows it. */
function spaceNumber(spaces: MapSpace[], shape: ReturnType<typeof judge>['shape']): string | null {
  const index = coveredSpaceIndex(spaces, shape);
  return index < 0 ? null : spaces[index]!.label || String(index + 1);
}

/** The state of one yard now, against its plan. */
function occupancy(plan: Yard, marks: Mark[], userId: string, now: number) {
  const spaces = parkingSpaces(plan);
  const judged = marks.map((mark) => ({ mark, ...judge(mark, plan, now) }));
  const cars = judged.map(({ mark, center, headingDeg, size, fresh }) => ({
    center,
    headingDeg,
    length: size.length,
    width: size.width,
    fresh,
    own: mark.reportedById === userId && !!mark.carId,
  }));
  return {
    cars,
    spaces: spaces.map((space) => spaceState(space, cars)),
    own: judged
      .filter(({ mark }) => mark.reportedById === userId && mark.car)
      .map(({ mark, shape, fresh }) => ({
        id: mark.carId!,
        label: mark.car!.label,
        space: spaceNumber(spaces, shape),
        confirmedAt: mark.confirmedAt.toISOString(),
        fresh,
      })),
  };
}

@Injectable()
export class AccountService {
  private readonly checks = new Budget(PASSWORD_CHECKS);

  constructor(
    private readonly database: Database,
    private readonly sessions: Sessions,
  ) {}

  /** The yard where an own car stands comes first, then the one saved last. */
  async yards(userId: string): Promise<OwnYards> {
    const { client } = this.database;
    const rows = await client.yard.findMany({
      where: { members: { some: { userId } } },
      select: {
        id: true,
        name: true,
        address: true,
        review: true,
        members: { where: { userId }, select: { role: true } },
        _count: { select: { joinRequests: { where: { state: 'PENDING' } } } },
      },
      orderBy: [{ updatedAt: 'desc' }, { id: 'asc' }],
      take: YARDS,
    });
    const ids = rows.map(({ id }) => id);
    const [layouts, marks, requests] = await Promise.all([
      plans(client, ids),
      client.parkingSession.findMany({
        where: { yardId: { in: ids }, ...standing },
        include: { car: { select: carColumns } },
        orderBy: [{ startedAt: 'asc' }, { id: 'asc' }],
      }),
      client.joinRequest.findMany({
        where: {
          userId,
          yard: { members: { none: { userId } } },
          OR: [{ state: 'PENDING' }, { state: 'REJECTED', decidedAt: { gt: new Date(Date.now() - REFUSED_MS) } }],
        },
        select: {
          state: true,
          requestedAt: true,
          yard: { select: { id: true, name: true, address: true, listAddress: true } },
        },
        orderBy: { requestedAt: 'desc' },
      }),
    ]);
    const now = Date.now();
    const items = rows.map(({ members, _count, ...yard }): OwnYard => {
      const plan = layouts.get(yard.id);
      const theirs = marks.filter((mark) => mark.yardId === yard.id);
      const role = members[0]!.role;
      return {
        ...yard,
        role,
        pending: role === 'ADMIN' ? _count.joinRequests : 0,
        sketch: plan ? sketchOf(plan) : null,
        ...(plan ? occupancy(plan, theirs, userId, now) : { spaces: [], cars: [], own: [] }),
      };
    });
    const parked = (yard: OwnYard) => Number(yard.own.some(({ fresh }) => fresh));
    return {
      now: new Date(now).toISOString(),
      items: items.sort((a, b) => parked(b) - parked(a)),
      requests: requests.map(({ state, requestedAt, yard }) => ({
        yardId: yard.id,
        name: yard.name,
        address: yard.listAddress ? yard.address : null,
        state: state === 'PENDING' ? 'waiting' : 'rejected',
        requestedAt: requestedAt.toISOString(),
      })),
    };
  }

  /** Most waiting requests first. */
  async managed(userId: string): Promise<{ items: ManagedYard[] }> {
    const rows = await this.database.client.yard.findMany({
      where: { members: { some: { userId, role: 'ADMIN' } } },
      select: {
        id: true,
        name: true,
        _count: { select: { joinRequests: { where: { state: 'PENDING' } } } },
      },
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
      take: MANAGED,
    });
    const items = rows.map(({ id, name, _count }) => ({ id, name, pending: _count.joinRequests }));
    return { items: items.sort((a, b) => b.pending - a.pending) };
  }

  async leave(userId: string, yardId: string): Promise<void> {
    await this.database.client.$transaction((tx) => removeMember(tx, yardId, userId));
  }

  /** An answered request stays, because a refusal holds for a day. */
  async cancel(userId: string, yardId: string): Promise<void> {
    const { count } = await this.database.client.joinRequest.deleteMany({
      where: { userId, yardId, state: 'PENDING' },
    });
    if (!count) throw notFound();
  }

  async cars(userId: string): Promise<OwnCars> {
    const { client } = this.database;
    const user = await client.user.findUniqueOrThrow({ where: { id: userId }, select: { phone: true } });
    const rows = await client.membership.findMany({
      where: { userId },
      select: {
        sharePhone: true,
        yard: {
          select: {
            id: true,
            name: true,
            address: true,
            cars: { where: { ownerId: userId }, select: carColumns, orderBy: { id: 'asc' } },
          },
        },
      },
      orderBy: [{ yard: { name: 'asc' } }, { yardId: 'asc' }],
      take: YARDS,
    });
    const occupied = rows.filter(({ yard }) => yard.cars.length).map(({ yard }) => yard.id);
    const [layouts, marks] = await Promise.all([
      plans(client, occupied),
      client.parkingSession.findMany({
        where: { yardId: { in: occupied }, car: { ownerId: userId }, ...standing },
        include: { car: { select: carColumns } },
      }),
    ]);
    const now = Date.now();
    const yards = rows.map(({ sharePhone, yard }): OwnCarYard => {
      const plan = layouts.get(yard.id);
      const spaces = plan ? parkingSpaces(plan) : [];
      const cars = yard.cars.map((car) => {
        const mark = marks.find(({ yardId, carId }) => yardId === yard.id && carId === car.id);
        return {
          ...car,
          parked: !!mark,
          space: mark && plan ? spaceNumber(spaces, judge(mark, plan, now).shape) : null,
        };
      });
      return { ...yard, cars, share: sharePhone };
    });
    return { phone: user.phone, yards };
  }

  async changePhone(userId: string, body: unknown): Promise<{ phone: string | null }> {
    const phone = readPhoneChange(body);
    await this.database.client.$transaction((tx) => storePhone(tx, userId, phone, true));
    return { phone };
  }

  /** Another tab may have signed in somebody else since the notice was shown, and that person has not read it. */
  async readPhoneNotice(userId: string, body: unknown): Promise<void> {
    const { accountId } = exactBody(body, ['accountId']);
    if (accountId !== userId) throw forbidden();
    await this.database.client.user.update({ where: { id: userId }, data: { phoneTold: true } });
  }

  async share(userId: string, yardId: string, body: unknown): Promise<{ share: boolean }> {
    const share = readShare(body);
    await this.database.client.$transaction((tx) => storeConsent(tx, userId, yardId, share));
    return { share };
  }

  async profile(userId: string): Promise<Profile> {
    const user = await this.database.client.user.findUniqueOrThrow({
      where: { id: userId },
      select: {
        name: true,
        username: true,
        email: true,
        isAdmin: true,
        memberships: {
          where: { role: 'ADMIN', yard: { members: { none: { role: 'ADMIN', userId: { not: userId } } } } },
          select: { yard: { select: { id: true, name: true, address: true } } },
          orderBy: { yard: { name: 'asc' } },
        },
      },
    });
    const { name, username, email, isAdmin, memberships } = user;
    return {
      name: name ?? username,
      username,
      email,
      appAdmin: isAdmin,
      onlyAdminOf: memberships.map(({ yard }) => yard),
    };
  }

  /** The email is the sign-in name of a registered account, so a change of it asks for the password. */
  async changeProfile(userId: string, body: unknown): Promise<Profile> {
    const { name, email, password } = readProfileChange(body);
    const user = await this.database.client.user.findUniqueOrThrow({
      where: { id: userId },
      select: { username: true, email: true },
    });
    if (user.email !== null && email === null) throw invalid('The account needs an email');
    const moves = email !== user.email;
    const hash = moves ? await this.prove(userId, password) : undefined;
    try {
      const { count } = await this.database.client.user.updateMany({
        // The checked password and the email on the screen are still the stored ones.
        where: { id: userId, email: user.email, ...(hash && { passwordHash: hash }) },
        data: { name, ...(moves && { email, ...(user.username === user.email && { username: email! }) }) },
      });
      if (!count) throw new RequestError(409, 'revision_conflict', 'The account changed meanwhile');
    } catch (error) {
      throw accountConflict(error);
    }
    return this.profile(userId);
  }

  /** Every other device is signed out. This one gets a new session. */
  async changePassword(userId: string, body: unknown, request: Request, response: Response): Promise<void> {
    const { password, next } = readPasswordChange(body);
    const passwordHash = await this.prove(userId, password);
    const nextHash = await hashPassword(next);
    const token = await this.database.client.$transaction(async (tx) => {
      const { count } = await tx.user.updateMany({
        where: { id: userId, passwordHash },
        data: { passwordHash: nextHash },
      });
      if (!count) throw wrongPassword();
      await tx.loginSession.deleteMany({ where: { userId } });
      return this.sessions.rotate(tx, request, userId);
    });
    this.sessions.setCookie(response, token);
  }

  async remove(userId: string, appAdmin: boolean, body: unknown): Promise<void> {
    const password = readPasswordProof(body);
    if (appAdmin) throw forbidden();
    const hash = await this.prove(userId, password);
    await this.database.client.$transaction((tx) =>
      removeAccount(tx, userId, ({ passwordHash }) => {
        // Somebody who just took the account back with a new password keeps it.
        if (passwordHash !== hash) throw wrongPassword();
      }),
    );
  }

  /** Confirms that the person at the screen knows the password. Returns the hash that it matched. */
  private async prove(userId: string, password: string | null): Promise<string> {
    if (password === null) throw wrongPassword();
    this.checks.spend(userId);
    const { passwordHash } = await this.database.client.user.findUniqueOrThrow({
      where: { id: userId },
      select: { passwordHash: true },
    });
    if (!(await verifyPassword(password, passwordHash))) throw wrongPassword();
    return passwordHash;
  }
}

const wrongPassword = () => new RequestError(403, 'wrong_password', 'The password is wrong');
