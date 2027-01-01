/** The search of yards and the requests to join one. */
import { Injectable } from '@nestjs/common';
import type { DirectoryPage, JoinRequestPage, JoinState, YardSearch } from '@spgs/shared';
import { Database } from './database.ts';
import { exactBody, readDirectoryQuery, readJoinDecision, readJoinPage, readSearch } from './envelope.ts';
import { RequestError, notFound } from './errors.ts';

const PAGE = 20;
/** Waiting requests of one account. */
const WAITING_LIMIT = 5;
/** After a rejection the same account waits this long before it asks again. */
const AGAIN_MS = 24 * 60 * 60 * 1000;
/** Searches of one account in a minute. */
const SEARCH_LIMIT = 30;

const open = { review: 'APPROVED', listed: true } as const;

type Standing = { members: unknown[]; joinRequests: { state: string }[] };

const standing = ({ members, joinRequests }: Standing): JoinState => {
  if (members.length) return 'member';
  const state = joinRequests[0]?.state;
  return state === 'PENDING' ? 'waiting' : state === 'REJECTED' ? 'rejected' : 'none';
};

@Injectable()
export class Join {
  private windowEnds = 0;
  private readonly searches = new Map<string, number>();

  constructor(private readonly database: Database) {}

  /** The name of a listed yard, and its address when the administrator shows it. Never the point. */
  async directory(userId: string, query: unknown): Promise<DirectoryPage> {
    const { text, after } = readDirectoryQuery(query);
    this.limitSearches(userId);
    // Prisma passes the wildcards of LIKE through, and they would list every yard.
    const name = text.replace(/[\\%_]/g, '\\$&');
    const rows = await this.database.client.yard.findMany({
      where: { ...open, name: { contains: name, mode: 'insensitive' }, ...(after && { id: { gt: after } }) },
      select: {
        id: true,
        name: true,
        address: true,
        listAddress: true,
        members: { where: { userId }, select: { role: true } },
        joinRequests: { where: { userId }, select: { state: true } },
      },
      orderBy: { id: 'asc' },
      take: PAGE + 1,
    });
    const items = rows.slice(0, PAGE).map((row) => ({
      id: row.id,
      name: row.name,
      address: row.listAddress ? row.address : null,
      state: standing(row),
    }));
    return { items, nextAfter: rows.length > PAGE ? items.at(-1)!.id : null };
  }

  /** A yard that is not in the search answers as a missing one, so ids cannot be probed. */
  async ask(yardId: string, userId: string, body: unknown): Promise<{ state: JoinState }> {
    exactBody(body, []);
    return this.database.client.$transaction(async (tx) => {
      // Requests of one account count one after another.
      await tx.$executeRaw`SELECT 1 FROM users WHERE id = ${userId}::uuid FOR NO KEY UPDATE`;
      if (await tx.membership.count({ where: { yardId, userId } })) return { state: 'member' };
      if (!(await tx.yard.count({ where: { id: yardId, ...open } }))) throw notFound();
      const key = { yardId_userId: { yardId, userId } };
      const earlier = await tx.joinRequest.findUnique({ where: key });
      if (earlier?.state === 'PENDING') return { state: 'waiting' };
      if (earlier?.state === 'REJECTED' && Date.now() < earlier.decidedAt!.getTime() + AGAIN_MS) {
        throw new RequestError(409, 'join_wait', 'The request was rejected less than a day ago');
      }
      if ((await tx.joinRequest.count({ where: { userId, state: 'PENDING' } })) >= WAITING_LIMIT) {
        throw new RequestError(409, 'join_limit', 'Five requests of this account are already waiting');
      }
      const fresh = { state: 'PENDING' as const, requestedAt: new Date(), decidedAt: null, decidedById: null };
      await tx.joinRequest.upsert({ where: key, create: { yardId, userId, ...fresh }, update: fresh });
      return { state: 'waiting' };
    });
  }

  async waiting(yardId: string, query: unknown): Promise<JoinRequestPage> {
    const { limit, after } = readJoinPage(query);
    const where = { yardId, state: 'PENDING' as const };
    const rows = await this.database.client.joinRequest.findMany({
      where: { ...where, ...(after && { userId: { gt: after } }) },
      select: { userId: true, requestedAt: true, user: { select: { username: true, name: true } } },
      orderBy: { userId: 'asc' },
      take: limit + 1,
    });
    const items = rows.slice(0, limit).map(({ userId, requestedAt, user }) => ({
      userId,
      name: user.name ?? user.username,
      username: user.username,
      requestedAt: requestedAt.toISOString(),
    }));
    const pending = await this.database.client.joinRequest.count({ where });
    return { items, nextAfter: rows.length > limit ? items.at(-1)!.userId : null, pending };
  }

  /**
   * A waiting request gets one decision. Approval makes the account a resident. The decision names the time of the
   * request it was made on, so a late one cannot decide a newer request of the same account.
   */
  async decide(yardId: string, userId: string, deciderId: string, body: unknown): Promise<void> {
    const { status, requestedAt } = readJoinDecision(body);
    await this.database.client.$transaction(async (tx) => {
      const { count } = await tx.joinRequest.updateMany({
        where: { yardId, userId, state: 'PENDING', requestedAt },
        data: { state: status, decidedAt: new Date(), decidedById: deciderId },
      });
      if (!count) throw notFound();
      if (status === 'APPROVED') {
        await tx.membership.createMany({ data: [{ yardId, userId, role: 'RESIDENT' }], skipDuplicates: true });
      }
    });
  }

  async search(yardId: string): Promise<YardSearch> {
    const row = await this.database.client.yard.findUnique({
      where: { id: yardId },
      select: { listed: true, listAddress: true },
    });
    if (!row) throw notFound();
    return { listed: row.listed, address: row.listAddress };
  }

  async setSearch(yardId: string, body: unknown): Promise<YardSearch> {
    const search = readSearch(body);
    const { count } = await this.database.client.yard.updateMany({
      where: { id: yardId, review: 'APPROVED' },
      data: { listed: search.listed, listAddress: search.address },
    });
    if (!count) throw new RequestError(409, 'yard_pending', 'The yard is not approved');
    return search;
  }

  /** One window for all accounts, so the map never holds more than the searches of one minute. */
  private limitSearches(userId: string): void {
    const now = Date.now();
    if (now >= this.windowEnds) {
      this.windowEnds = now + 60_000;
      this.searches.clear();
    }
    const count = (this.searches.get(userId) ?? 0) + 1;
    if (count > SEARCH_LIMIT) throw new RequestError(429, 'rate_limited', 'Try again in a minute');
    this.searches.set(userId, count);
  }
}
