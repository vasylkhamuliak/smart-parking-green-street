import { Injectable } from '@nestjs/common';
import type { AccessRequest, AccessRequestPage, AdminSummary, AdminUserPage } from '@spgs/shared';
import { Database } from '../database.ts';
import { exactBody, invalid, readAccessPage, readUserPage } from '../envelope.ts';
import { notFound } from '../errors.ts';
import { accountColumns, toAccount } from '../members/accounts.ts';

const columns = {
  id: true,
  username: true,
  name: true,
  yardAccess: true,
  accessRequestedAt: true,
  accessDecidedAt: true,
} as const;

type Row = {
  id: string;
  username: string;
  name: string | null;
  yardAccess: string;
  accessRequestedAt: Date | null;
  accessDecidedAt: Date | null;
};

const toRequest = (row: Row): AccessRequest => ({
  id: row.id,
  username: row.username,
  name: row.name ?? row.username,
  status: row.yardAccess as AccessRequest['status'],
  requestedAt: row.accessRequestedAt?.toISOString() ?? null,
  decidedAt: row.accessDecidedAt?.toISOString() ?? null,
});

@Injectable()
export class Admin {
  constructor(private readonly database: Database) {}

  async list(query: unknown): Promise<AccessRequestPage> {
    const { status, limit, after } = readAccessPage(query);
    const rows = await this.database.client.user.findMany({
      where: { yardAccess: status, isAdmin: false, ...(after && { id: { gt: after } }) },
      select: columns,
      orderBy: { id: 'asc' },
      take: limit + 1,
    });
    const items = rows.slice(0, limit).map(toRequest);
    const pending = await this.database.client.user.count({ where: { yardAccess: 'PENDING', isAdmin: false } });
    return { items, nextAfter: rows.length > limit ? items.at(-1)!.id : null, pending };
  }

  async summary(): Promise<AdminSummary> {
    const { user } = this.database.client;
    const groups = await user.groupBy({ by: ['yardAccess'], where: { isAdmin: false }, _count: { _all: true } });
    const count = (status: string) => groups.find((group) => group.yardAccess === status)?._count._all ?? 0;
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

  async decide(adminId: string, id: string, body: unknown): Promise<AccessRequest> {
    const { status } = exactBody(body, ['status']);
    if (status !== 'APPROVED' && status !== 'REJECTED') throw invalid('status must be APPROVED or REJECTED');
    // Administrators and accounts that never asked have no request to decide.
    const [row] = await this.database.client.user.updateManyAndReturn({
      where: { id, isAdmin: false, yardAccess: { not: 'NONE' } },
      data: { yardAccess: status, accessDecidedAt: new Date(), accessDecidedById: adminId },
      select: columns,
    });
    if (!row) throw notFound();
    return toRequest(row);
  }
}
