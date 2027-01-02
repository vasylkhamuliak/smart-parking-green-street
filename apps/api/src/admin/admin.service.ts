import { Injectable } from '@nestjs/common';
import type {
  AdminSummary,
  AdminUser,
  AdminUserPage,
  AdminYard,
  AdminYardPage,
  NewPassword,
  YardFilter,
} from '@spgs/shared';
import { Prisma } from '../../generated/prisma/client.ts';
import { Database, containing } from '../database.ts';
import { exactBody, invalid, readAdminUsers, readAdminYards, readDecision } from '../envelope.ts';
import { notFound } from '../errors.ts';
import { accountColumns, accountConflict, personColumns, toAccount, toPerson } from '../members/accounts.ts';
import { generatePassword, hashPassword, readAccountChange, readAppointee } from '../members/credentials.ts';
import { placeColumns, toPlace } from '../review.ts';
import { forbidden } from '../sessions/sessions.ts';
import { sketches } from './sketches.ts';

const yardColumns = {
  id: true,
  name: true,
  review: true,
  reviewNote: true,
  reviewRequestedAt: true,
  reviewedAt: true,
  _count: { select: { members: true } },
  members: { where: { role: 'ADMIN' }, select: { user: { select: personColumns } } },
  creator: { select: personColumns },
  ...placeColumns,
} satisfies Prisma.YardSelect;

type YardRow = Prisma.YardGetPayload<{ select: typeof yardColumns }>;

const toAdminYard = (row: YardRow): Omit<AdminYard, 'sketch'> => ({
  id: row.id,
  name: row.name,
  status: row.review,
  note: row.reviewNote,
  members: row._count.members,
  admins: row.members.map(({ user }) => toPerson(user)),
  creator: row.creator && toPerson(row.creator),
  requestedAt: row.reviewRequestedAt?.toISOString() ?? null,
  decidedAt: row.reviewedAt?.toISOString() ?? null,
  ...toPlace(row),
});

const userColumns = {
  ...accountColumns,
  email: true,
  _count: { select: { cars: true } },
  memberships: {
    select: {
      role: true,
      yard: {
        select: {
          id: true,
          name: true,
          address: true,
          // Two are enough to know whether this account is the only one.
          members: { where: { role: 'ADMIN' }, select: { userId: true }, take: 2 },
        },
      },
    },
    orderBy: { yard: { name: 'asc' } },
  },
} satisfies Prisma.UserSelect;

type UserRow = Prisma.UserGetPayload<{ select: typeof userColumns }>;

const toAdminUser = (row: UserRow): AdminUser => ({
  ...toAccount(row),
  email: row.email,
  cars: row._count.cars,
  yards: row.memberships.map(({ role, yard: { members, ...yard } }) => ({
    ...yard,
    role,
    onlyAdmin: role === 'ADMIN' && members.length === 1,
  })),
});

const matching = (filter: YardFilter): Prisma.YardWhereInput =>
  filter === 'ALL' ? {} : filter === 'NO_ADMIN' ? { members: { none: { role: 'ADMIN' } } } : { review: filter };

/** The rows that follow one row when names go up, equal names by id, and missing names come last. */
const afterName = ({ id, name }: { id: string; name: string | null }) =>
  name === null
    ? { name: null, id: { gt: id } }
    : { OR: [{ name: { gt: name } }, { name, id: { gt: id } }, { name: null }] };

@Injectable()
export class Admin {
  constructor(private readonly database: Database) {}

  /** Waiting yards come newest first, any other list by name. */
  async yards(query: unknown): Promise<AdminYardPage> {
    const { status, text, limit, after } = readAdminYards(query);
    const { yard } = this.database.client;
    const found = containing(text);
    const person = { OR: [{ name: found }, { username: found }] };
    const where: Prisma.YardWhereInput = {
      AND: [
        matching(status),
        text
          ? { OR: [{ name: found }, { address: found }, { members: { some: { role: 'ADMIN', user: person } } }] }
          : {},
      ],
    };
    const last = after ? await yard.findUnique({ where: { id: after } }) : undefined;
    if (last === null) throw notFound();
    const byTime = status === 'PENDING';
    const time = last?.reviewRequestedAt;
    const rest: Prisma.YardWhereInput = !last
      ? {}
      : !byTime
        ? { OR: [{ name: { gt: last.name } }, { name: last.name, id: { gt: last.id } }] }
        : time
          ? {
              OR: [
                { reviewRequestedAt: { lt: time } },
                { reviewRequestedAt: time, id: { gt: last.id } },
                { reviewRequestedAt: null },
              ],
            }
          : { reviewRequestedAt: null, id: { gt: last.id } };
    const rows = await yard.findMany({
      where: { AND: [where, rest] },
      select: yardColumns,
      orderBy: [byTime ? { reviewRequestedAt: { sort: 'desc', nulls: 'last' } } : { name: 'asc' }, { id: 'asc' }],
      take: limit + 1,
    });
    const items = await this.withSketches(rows.slice(0, limit));
    return { items, nextAfter: rows.length > limit ? items.at(-1)!.id : null, total: await yard.count({ where }) };
  }

  async yard(id: string): Promise<AdminYard> {
    const row = await this.database.client.yard.findUnique({ where: { id }, select: yardColumns });
    if (!row) throw notFound();
    return (await this.withSketches([row]))[0]!;
  }

  private async withSketches(rows: YardRow[]): Promise<AdminYard[]> {
    const drawn = await sketches(
      this.database.client,
      rows.map((row) => row.id),
    );
    return rows.map((row) => ({ ...toAdminYard(row), sketch: drawn.get(row.id) ?? null }));
  }

  async summary(): Promise<AdminSummary> {
    const { user, yard } = this.database.client;
    const [pending, yards, withoutAdmin, accounts] = await Promise.all([
      yard.count({ where: matching('PENDING') }),
      yard.count(),
      yard.count({ where: matching('NO_ADMIN') }),
      user.count(),
    ]);
    return { pending, yards, withoutAdmin, accounts };
  }

  async users(query: unknown): Promise<AdminUserPage> {
    const { text, limit, after } = readAdminUsers(query);
    const { user } = this.database.client;
    const found = containing(text);
    const where: Prisma.UserWhereInput = text ? { OR: [{ name: found }, { username: found }, { email: found }] } : {};
    const last = after ? await user.findUnique({ where: { id: after } }) : undefined;
    if (last === null) throw notFound();
    const rows = await user.findMany({
      where: { AND: [where, last ? afterName(last) : {}] },
      select: userColumns,
      orderBy: [{ name: { sort: 'asc', nulls: 'last' } }, { id: 'asc' }],
      take: limit + 1,
    });
    const items = rows.slice(0, limit).map(toAdminUser);
    return { items, nextAfter: rows.length > limit ? items.at(-1)!.id : null, total: await user.count({ where }) };
  }

  async user(id: string): Promise<AdminUser> {
    const row = await this.database.client.user.findUnique({ where: { id }, select: userColumns });
    if (!row) throw notFound();
    return toAdminUser(row);
  }

  /** Removes the yard with everything in it. Accounts stay. */
  async remove(id: string): Promise<void> {
    await this.database.client.$transaction(async (tx) => {
      // The lock of a change of marks, so no car is parked while the yard goes.
      await tx.$queryRaw`SELECT id FROM yards WHERE id = ${id}::uuid FOR UPDATE`;
      // A mark holds on to its car and its layout revision, so it goes first.
      await tx.parkingSession.deleteMany({ where: { yardId: id } });
      const { count } = await tx.yard.deleteMany({ where: { id } });
      if (!count) throw notFound();
    });
  }

  /** Another application administrator is left alone: the role is given and taken by the operator. */
  async changeUser(adminId: string, id: string, body: unknown): Promise<AdminUser> {
    const { name, email } = readAccountChange(body);
    try {
      await this.database.client.$transaction(async (tx) => {
        // Locked, so the role cannot be granted between this check and the change.
        await tx.$queryRaw`SELECT 1 FROM users WHERE id = ${id}::uuid FOR NO KEY UPDATE`;
        const user = await tx.user.findUnique({
          where: { id },
          select: { username: true, email: true, isAdmin: true },
        });
        if (!user) throw notFound();
        if (user.isAdmin && id !== adminId) throw forbidden();
        if (user.email !== null && email === null) throw invalid('The account needs an email');
        // A registered account signs in by its email, so the two change together.
        const signsInByEmail = user.username === user.email;
        await tx.user.update({
          where: { id },
          data: { name, ...(email && { email, ...(signsInByEmail && { username: email }) }) },
        });
      });
    } catch (error) {
      throw accountConflict(error);
    }
    return this.user(id);
  }

  /** A new password for someone who lost the old one. Whoever used the account before is signed out. */
  async resetPassword(id: string, body: unknown): Promise<NewPassword> {
    exactBody(body, []);
    const password = generatePassword();
    const passwordHash = await hashPassword(password);
    await this.database.client.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT 1 FROM users WHERE id = ${id}::uuid FOR NO KEY UPDATE`;
      const user = await tx.user.findUnique({ where: { id }, select: { isAdmin: true } });
      if (!user) throw notFound();
      if (user.isAdmin) throw forbidden();
      await tx.user.update({ where: { id }, data: { passwordHash } });
      await tx.loginSession.deleteMany({ where: { userId: id } });
    });
    return { password };
  }

  /**
   * Removes the account with its cars. Their marks end and stay in the history without the car, and the database
   * takes the name of the reporter off everything else.
   */
  async removeUser(id: string): Promise<void> {
    await this.database.client.$transaction(async (tx) => {
      // The lock of a change of marks, for the yards where this account has cars.
      await tx.$queryRaw`
        SELECT id FROM yards WHERE id IN (SELECT yard_id FROM cars WHERE owner_id = ${id}::uuid) ORDER BY id FOR UPDATE`;
      // Yards before the account, as parking locks them. Then no car can be added and no role granted.
      await tx.$queryRaw`SELECT 1 FROM users WHERE id = ${id}::uuid FOR UPDATE`;
      const user = await tx.user.findUnique({
        where: { id },
        select: { isAdmin: true, cars: { select: { yardId: true, id: true } } },
      });
      if (!user) throw notFound();
      if (user.isAdmin) throw forbidden();
      // The id of a car is unique only within its yard.
      const theirs = user.cars.map((car) => ({ yardId: car.yardId, carId: car.id }));
      if (theirs.length) {
        await tx.parkingSession.updateMany({ where: { OR: theirs, endedAt: null }, data: { endedAt: new Date() } });
        await tx.parkingSession.updateMany({ where: { OR: theirs }, data: { carId: null } });
      }
      await tx.car.deleteMany({ where: { ownerId: id } });
      await tx.user.delete({ where: { id } });
    });
  }

  /**
   * Decides on a waiting yard, approves a rejected one, or takes a decision back. Members keep their places then,
   * while invitations and the search ask for an approved yard.
   */
  async decide(adminId: string, id: string, body: unknown): Promise<AdminYard> {
    const { status, note, from, decidedAt } = readDecision(body);
    const decided = status !== 'PENDING';
    await this.database.client.$transaction(async (tx) => {
      const { count } = await tx.yard.updateMany({
        // A decision of somebody else in the meantime stands.
        where: { id, review: from, reviewedAt: decidedAt },
        data: {
          review: status,
          reviewNote: note,
          reviewedAt: decided ? new Date() : null,
          reviewedById: decided ? adminId : null,
        },
      });
      if (!count) throw notFound();
      // A yard that never waited gets its place in the queue now. Any other returns to its old one.
      if (!decided) {
        await tx.yard.updateMany({ where: { id, reviewRequestedAt: null }, data: { reviewRequestedAt: new Date() } });
      }
    });
    return this.yard(id);
  }

  /** Any account may be appointed: it becomes a member, and its waiting request is answered. */
  async appoint(adminId: string, yardId: string, body: unknown): Promise<AdminYard> {
    const who = readAppointee(body);
    await this.database.client.$transaction(async (tx) => {
      // The yard first, as a deletion of it does.
      await tx.$queryRaw`SELECT 1 FROM yards WHERE id = ${yardId}::uuid FOR KEY SHARE`;
      const found = await tx.user.findUnique({ where: who, select: { id: true } });
      if (!found) throw notFound();
      await tx.$queryRaw`SELECT 1 FROM users WHERE id = ${found.id}::uuid FOR NO KEY UPDATE`;
      // Read again under the lock: a sign-in name could have passed to somebody else.
      const user = await tx.user.findUnique({ where: { ...who, id: found.id }, select: { id: true } });
      if (!user || !(await tx.yard.count({ where: { id: yardId } }))) throw notFound();
      const key = { yardId, userId: user.id };
      await tx.membership.upsert({
        where: { yardId_userId: key },
        create: { ...key, role: 'ADMIN' },
        update: { role: 'ADMIN' },
      });
      await tx.joinRequest.updateMany({
        where: { ...key, state: 'PENDING' },
        data: { state: 'APPROVED', decidedAt: new Date(), decidedById: adminId },
      });
    });
    return this.yard(yardId);
  }

  /** The person stays in the yard as a resident. */
  async dismiss(yardId: string, userId: string): Promise<AdminYard> {
    const { count } = await this.database.client.membership.updateMany({
      where: { yardId, userId, role: 'ADMIN' },
      data: { role: 'RESIDENT' },
    });
    if (!count) throw notFound();
    return this.yard(yardId);
  }
}
