/** Database migrations with Knex. Prisma only queries the database. */
import { Socket } from 'node:net';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import knex, { type Knex } from 'knex';
import pg from 'pg';

export const directory = fileURLToPath(new URL('./migrations', import.meta.url));
/** Knex keeps its own tables apart, so they are not part of the application schema. */
const schemaName = 'migrations';
const table = 'knex_migrations';

export const connect = (connection: string, searchPath?: string) =>
  knex({
    client: 'pg',
    connection,
    ...(searchPath && { searchPath }),
    migrations: { directory, schemaName, tableName: table, loadExtensions: ['.ts'] },
  });

/** PostgreSQL is starting or recovering (57P03), does not listen yet, or its container has no name in the network yet. */
const NOT_READY = new Set(['57P03', 'ECONNREFUSED', 'ECONNRESET', 'ENOTFOUND', 'EAI_AGAIN']);
const errorCode = (error: unknown) => String((error as { code?: unknown } | null)?.code);

/** One connection of its own, because Knex prints a stack trace for each one that fails. */
export async function ping(connectionString: string) {
  const socket = new Socket();
  const client = new pg.Client({ connectionString, connectionTimeoutMillis: 5_000, stream: () => socket });
  // The client also reports a connection lost after the attempt. Without a listener that would stop the process.
  client.on('error', () => {});
  try {
    await client.connect();
  } finally {
    // `client.end()` would wait, without a limit, for the server to close its side.
    socket.destroy();
  }
}

/**
 * Docker Desktop starts all containers at once, so the database may need some seconds more than the API.
 * Any other failure, such as a wrong password, is thrown at once.
 */
export async function waitForDatabase(attempt: () => Promise<void>, { timeout = 30_000, pause = 1_000 } = {}) {
  const deadline = Date.now() + timeout;
  for (let waiting = false; ; waiting = true) {
    try {
      return await attempt();
    } catch (error) {
      const code = errorCode(error);
      if (!NOT_READY.has(code)) throw error;
      if (Date.now() + pause > deadline) {
        throw new Error(`The database did not start within ${timeout / 1000} seconds (${code})`, { cause: error });
      }
      if (!waiting) console.log('Waiting for the database to start');
    }
    await sleep(pause);
  }
}

/** The tables that existed while Prisma ran the migrations. */
export const BASELINE = [
  '2026_12_30_205353_create_users_table.ts',
  '2026_12_30_205354_create_yards_table.ts',
  '2026_12_30_205355_create_memberships_table.ts',
  '2026_12_30_205356_create_login_sessions_table.ts',
  '2026_12_30_205357_create_invitations_table.ts',
  '2026_12_30_205358_create_layout_versions_table.ts',
  '2026_12_30_205359_create_cars_table.ts',
  '2026_12_30_205400_create_parking_sessions_table.ts',
];
const PRISMA = [
  '20261229000000_init',
  '20261230140000_yard_access',
  '20261230180000_yard_access_approval',
  '20261230200000_account_name_email',
  '20261231000000_parking_marks',
  '20261231100000_position_with_space',
];

/**
 * A database that Prisma migrated already has the baseline tables. It records them as done and keeps the old history,
 * so that nothing is created twice.
 */
async function adopt(db: Knex) {
  const { rows } = await db.raw("SELECT to_regclass('public._prisma_migrations') AS history");
  if (!rows[0].history) return;
  const applied = await db('_prisma_migrations')
    .whereNotNull('finished_at')
    .whereNull('rolled_back_at')
    .pluck('migration_name');
  if (applied.length !== PRISMA.length || PRISMA.some((name) => !applied.includes(name))) {
    throw new Error('This database stopped between Prisma migrations. Update it with the previous version first.');
  }
  // Creates the Knex tables.
  await db.migrate.list();
  await db.transaction(async (trx) => {
    await trx
      .withSchema(schemaName)
      .table(table)
      .insert(BASELINE.map((name) => ({ name, batch: 1, migration_time: new Date() })));
    await trx.raw('ALTER TABLE public._prisma_migrations SET SCHEMA ??', [schemaName]);
  });
}

export async function latest(db: Knex): Promise<string[]> {
  await db.raw('CREATE SCHEMA IF NOT EXISTS ??', [schemaName]);
  await adopt(db);
  const [, names] = await db.migrate.latest();
  return names;
}

/** Undoes the last batch. The first one holds every table, so it needs `force`. */
export async function rollback(db: Knex, force = false): Promise<string[]> {
  const [done] = await db.migrate.list();
  const { rows } = await db.raw('SELECT name FROM ??.?? WHERE batch = (SELECT max(batch) FROM ??.??)', [
    schemaName,
    table,
    schemaName,
    table,
  ]);
  const dropsBaseline = rows.some((row: { name: string }) => BASELINE.includes(row.name));
  if (done.length && dropsBaseline && !force) {
    throw new Error('This would drop every table and all data. Repeat with --force to do it.');
  }
  const [, names] = await db.migrate.rollback();
  return names;
}

export async function status(db: Knex): Promise<{ done: string[]; pending: string[] }> {
  const [done, pending] = await db.migrate.list();
  return { done: done.map((m: { name: string }) => m.name), pending: pending.map((m: { file: string }) => m.file) };
}
