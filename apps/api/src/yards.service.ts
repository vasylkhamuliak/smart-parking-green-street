import { Injectable, Logger } from '@nestjs/common';
import type { StoredYard, YardListItem } from '@spgs/shared';
import { parseYardDocument } from '@spgs/yard';
import type { Issue, YardDocument } from '@spgs/yard';
import { Prisma } from '../generated/prisma/client.ts';
import { Database } from './database.ts';
import { readCreate, readUpdate } from './envelope.ts';
import { RequestError, notFound } from './errors.ts';

interface Row {
  id: string;
  revision: number;
  createdAt: Date;
  updatedAt: Date;
}

const stored = (
  { id, revision, createdAt, updatedAt }: Row,
  document: YardDocument,
  warnings: Issue[],
): StoredYard => ({
  id,
  revision,
  createdAt: createdAt.toISOString(),
  updatedAt: updatedAt.toISOString(),
  document,
  warnings,
});

const columns = ({ yard, snapshot }: YardDocument) => ({
  name: yard.name,
  layout: yard as unknown as Prisma.InputJsonObject,
  snapshot: snapshot ? (snapshot as unknown as Prisma.InputJsonObject) : Prisma.DbNull,
});

@Injectable()
export class YardsService {
  private readonly logger = new Logger(YardsService.name);
  private readonly database: Database;

  constructor(database: Database) {
    this.database = database;
  }

  async list(): Promise<YardListItem[]> {
    const rows = await this.database.client.yard.findMany({
      select: { id: true, name: true, revision: true, updatedAt: true },
      orderBy: [{ updatedAt: 'desc' }, { id: 'asc' }],
    });
    return rows.map((row) => ({ ...row, updatedAt: row.updatedAt.toISOString() }));
  }

  async get(id: string): Promise<StoredYard> {
    const row = await this.database.client.yard.findUnique({ where: { id } });
    if (!row) throw notFound();
    const result = parseYardDocument({ yard: row.layout, ...(row.snapshot !== null && { snapshot: row.snapshot }) });
    if (!result.ok || result.document.yard.id !== row.id) {
      const codes = result.ok ? 'id_mismatch' : [...new Set(result.errors.map((issue) => issue.code))].join(', ');
      this.logger.error(`Stored yard ${row.id} is broken: ${codes}`);
      throw new RequestError(500, 'internal', 'Internal error');
    }
    return stored(row, result.document, result.warnings);
  }

  async create(body: unknown): Promise<StoredYard> {
    const { document, warnings } = readCreate(body);
    const { id } = document.yard;
    // Nothing is returned when the id is taken, also by a concurrent request.
    const [row] = await this.database.client.yard.createManyAndReturn({
      data: [{ id, revision: 1, ...columns(document) }],
      skipDuplicates: true,
    });
    if (row) return stored(row, document, warnings);
    throw await this.conflict(id);
  }

  async update(id: string, body: unknown): Promise<StoredYard> {
    const { revision, document, warnings } = readUpdate(body, id);
    // One conditional statement, so of two concurrent saves only one matches the revision.
    const [row] = await this.database.client.yard.updateManyAndReturn({
      where: { id, revision },
      data: { revision: revision + 1, ...columns(document) },
    });
    if (row) return stored(row, document, warnings);
    throw await this.conflict(id);
  }

  private async conflict(id: string): Promise<RequestError> {
    const current = await this.database.client.yard.findUnique({ where: { id }, select: { revision: true } });
    if (!current) return notFound();
    return new RequestError(409, 'revision_conflict', 'The yard already has a newer revision', {
      currentRevision: current.revision,
    });
  }
}
