import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import type { Place, ReviewState, StoredYard, YardPage, YardRole } from '@spgs/shared';
import { parseYardDocument } from '@spgs/yard';
import type { Issue, YardDocument } from '@spgs/yard';
import { Prisma } from '../generated/prisma/client.ts';
import { Database } from './database.ts';
import { exactBody, readCreate, readPlace, readUpdate } from './envelope.ts';
import { RequestError, notFound } from './errors.ts';
import { fromPlace, limitWaiting, toPlace } from './review.ts';

interface Row {
  id: string;
  revision: number;
  createdAt: Date;
  updatedAt: Date;
  review: ReviewState;
  reviewNote: string | null;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
}

const stored = (row: Row, document: YardDocument, warnings: Issue[], role: YardRole, viewer = false): StoredYard => ({
  id: row.id,
  role,
  viewer,
  review: row.review,
  // The reason is for whoever can send the yard again.
  reviewNote: role === 'ADMIN' ? row.reviewNote : null,
  place: toPlace(row),
  revision: row.revision,
  createdAt: row.createdAt.toISOString(),
  updatedAt: row.updatedAt.toISOString(),
  document,
  warnings,
});

const columns = ({ yard, snapshot }: YardDocument) => ({
  name: yard.name,
  snapshot: snapshot ? (snapshot as unknown as Prisma.InputJsonObject) : Prisma.DbNull,
});

const layoutOf = ({ yard }: YardDocument): Prisma.InputJsonValue => ({ ...yard }) as unknown as Prisma.InputJsonObject;

@Injectable()
export class YardsService {
  private readonly database: Database;

  constructor(database: Database) {
    this.database = database;
  }

  async list(
    userId: string,
    { limit, after, recent }: { limit: number; after?: string; recent: boolean },
  ): Promise<YardPage> {
    const rows = await this.database.client.yard.findMany({
      where: { members: { some: { userId } }, ...(after && { id: { gt: after } }) },
      select: { id: true, name: true, revision: true, updatedAt: true, review: true },
      orderBy: recent ? [{ updatedAt: 'desc' }, { id: 'asc' }] : { id: 'asc' },
      take: limit + 1,
    });
    const items = rows.slice(0, limit).map((row) => ({ ...row, updatedAt: row.updatedAt.toISOString() }));
    return { items, nextAfter: !recent && rows.length > limit ? items.at(-1)!.id : null };
  }

  async car(yardId: string, id: string) {
    const car = await this.database.client.car.findUnique({
      where: { yardId_id: { yardId, id } },
      select: { id: true, label: true, plate: true, length: true, width: true },
    });
    if (!car) throw notFound();
    return car;
  }

  async get(id: string, role: YardRole, viewer: boolean): Promise<StoredYard> {
    // Prisma can load the yard and its relation in separate queries.
    const row = await this.database.client.$transaction(
      (tx) =>
        tx.yard.findUnique({
          where: { id },
          include: { layouts: { orderBy: { revision: 'desc' }, take: 1 } },
        }),
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
    if (!row) throw notFound();
    const result = parseYardDocument({
      yard: row.layouts[0]?.layout,
      ...(row.snapshot !== null && { snapshot: row.snapshot }),
    });
    if (!result.ok || result.document.yard.id !== row.id) {
      throw new RequestError(500, 'internal', 'Internal error');
    }
    return stored(row, result.document, result.warnings, role, viewer);
  }

  /** The yards of an application administrator need no review. */
  async create(userId: string, appAdmin: boolean, body: unknown): Promise<StoredYard> {
    const parsed = readCreate(body);
    const { warnings } = parsed;
    const creationKey = parsed.document.yard.id;
    const id = randomUUID();
    const document: YardDocument = {
      yard: { ...parsed.document.yard, id },
      ...(parsed.document.snapshot && { snapshot: { ...parsed.document.snapshot, yardId: id } }),
    };
    const revision = 1;
    const now = new Date();
    const review = appAdmin
      ? { review: 'APPROVED' as const, reviewedAt: now, reviewedById: userId }
      : { review: 'PENDING' as const, reviewRequestedAt: now };
    const row = await this.database.client.$transaction(async (tx) => {
      const [created] = await tx.yard.createManyAndReturn({
        data: [
          { id, revision, creatorId: userId, creationKey, ...columns(document), ...fromPlace(parsed.place), ...review },
        ],
        skipDuplicates: true,
      });
      if (!created) return undefined;
      if (!appAdmin) await limitWaiting(tx, userId);
      await tx.membership.create({ data: { yardId: id, userId, role: 'ADMIN' } });
      await tx.layoutVersion.create({ data: { yardId: id, revision, layout: layoutOf(document) } });
      return created;
    });
    if (row) return stored(row, document, warnings, 'ADMIN');
    const current = await this.database.client.yard.findUnique({
      where: { creatorId_creationKey: { creatorId: userId, creationKey } },
      select: { id: true, revision: true },
    });
    if (!current) throw new RequestError(500, 'internal', 'Internal error');
    throw new RequestError(409, 'revision_conflict', 'The yard was already created', {
      currentRevision: current.revision,
      currentId: current.id,
    });
  }

  async update(id: string, body: unknown): Promise<StoredYard> {
    const { revision, document, warnings } = readUpdate(body, id);
    const row = await this.database.client.$transaction(async (tx) => {
      const [updated] = await tx.yard.updateManyAndReturn({
        where: { id, revision },
        data: { revision: revision + 1, ...columns(document) },
      });
      if (!updated) return undefined;
      await tx.layoutVersion.create({ data: { yardId: id, revision: updated.revision, layout: layoutOf(document) } });
      return updated;
    });
    if (row) return stored(row, document, warnings, 'ADMIN');
    throw await this.conflict(id);
  }

  async setPlace(id: string, body: unknown): Promise<Place> {
    const place = readPlace(body);
    const { count } = await this.database.client.yard.updateMany({ where: { id }, data: fromPlace(place) });
    if (!count) throw notFound();
    return place;
  }

  /** A rejected yard goes back into the queue. Any other keeps its state. */
  async resubmit(id: string, body: unknown): Promise<{ review: ReviewState }> {
    exactBody(body, []);
    return this.database.client.$transaction(async (tx) => {
      const [sent] = await tx.yard.updateManyAndReturn({
        where: { id, review: 'REJECTED' },
        data: {
          review: 'PENDING',
          reviewRequestedAt: new Date(),
          reviewedAt: null,
          reviewedById: null,
          reviewNote: null,
        },
        select: { creatorId: true },
      });
      if (sent?.creatorId) await limitWaiting(tx, sent.creatorId);
      const { review } = await tx.yard.findUniqueOrThrow({ where: { id }, select: { review: true } });
      return { review };
    });
  }

  private async conflict(id: string): Promise<RequestError> {
    const current = await this.database.client.yard.findUnique({ where: { id }, select: { revision: true } });
    if (!current) return notFound();
    return new RequestError(409, 'revision_conflict', 'The yard already has a newer revision', {
      currentRevision: current.revision,
    });
  }
}
