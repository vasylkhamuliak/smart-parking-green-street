import { Injectable } from '@nestjs/common';
import type { AdminSummary, AdminUserPage, ReviewState, YardReview, YardReviewPage } from '@spgs/shared';
import { Database } from '../database.ts';
import { exactBody, invalid, readReviewPage, readUserPage } from '../envelope.ts';
import { notFound } from '../errors.ts';
import { accountColumns, toAccount } from '../members/accounts.ts';
import { placeColumns, toPlace } from '../review.ts';

const columns = {
  id: true,
  name: true,
  review: true,
  reviewRequestedAt: true,
  reviewedAt: true,
  _count: { select: { members: true } },
  creator: { select: { username: true, name: true } },
  ...placeColumns,
} as const;

type Row = {
  id: string;
  name: string;
  review: ReviewState;
  reviewRequestedAt: Date | null;
  reviewedAt: Date | null;
  _count: { members: number };
  creator: { username: string; name: string | null } | null;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
};

const toReview = (row: Row): YardReview => ({
  id: row.id,
  name: row.name,
  status: row.review,
  members: row._count.members,
  creator: row.creator && { username: row.creator.username, name: row.creator.name ?? row.creator.username },
  requestedAt: row.reviewRequestedAt?.toISOString() ?? null,
  decidedAt: row.reviewedAt?.toISOString() ?? null,
  ...toPlace(row),
});

@Injectable()
export class Admin {
  constructor(private readonly database: Database) {}

  async yards(query: unknown): Promise<YardReviewPage> {
    const { status, limit, after } = readReviewPage(query);
    const rows = await this.database.client.yard.findMany({
      where: { ...(status !== 'ALL' && { review: status }), ...(after && { id: { gt: after } }) },
      select: columns,
      orderBy: { id: 'asc' },
      take: limit + 1,
    });
    const items = rows.slice(0, limit).map(toReview);
    const pending = await this.database.client.yard.count({ where: { review: 'PENDING' } });
    return { items, nextAfter: rows.length > limit ? items.at(-1)!.id : null, pending };
  }

  async summary(): Promise<AdminSummary> {
    const { user, yard } = this.database.client;
    const groups = await yard.groupBy({ by: ['review'], _count: { _all: true } });
    const count = (state: ReviewState) => groups.find((group) => group.review === state)?._count._all ?? 0;
    return {
      pending: count('PENDING'),
      approved: count('APPROVED'),
      rejected: count('REJECTED'),
      accounts: await user.count(),
    };
  }

  async users(query: unknown): Promise<AdminUserPage> {
    const { limit, after } = readUserPage(query);
    const rows = await this.database.client.user.findMany({
      ...(after && { where: { id: { gt: after } } }),
      select: accountColumns,
      orderBy: { id: 'asc' },
      take: limit + 1,
    });
    const items = rows.slice(0, limit).map(toAccount);
    return { items, nextAfter: rows.length > limit ? items.at(-1)!.id : null };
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

  /** A waiting yard gets its decision, and a rejected one can still be approved. An approved one stays. */
  async decide(adminId: string, id: string, body: unknown): Promise<YardReview> {
    const { status } = exactBody(body, ['status']);
    if (status !== 'APPROVED' && status !== 'REJECTED') throw invalid('status must be APPROVED or REJECTED');
    const from: ReviewState[] = status === 'APPROVED' ? ['PENDING', 'REJECTED'] : ['PENDING'];
    const { count } = await this.database.client.yard.updateMany({
      where: { id, review: { in: from } },
      data: { review: status, reviewedAt: new Date(), reviewedById: adminId },
    });
    if (!count) throw notFound();
    return toReview(await this.database.client.yard.findUniqueOrThrow({ where: { id }, select: columns }));
  }
}
