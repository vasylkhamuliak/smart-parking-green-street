/** Runs the migrations on databases of its own, which it creates and drops. */
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import pg from 'pg';
import { BASELINE, connect, latest, rollback, status } from '../../migrator.ts';

const databaseUrl = process.env.DATABASE_URL ?? '';
if (process.env.SPGS_ENV !== 'test') throw new Error('Integration tests need SPGS_ENV=test. Use `make test-api`.');

const name = 'spgs_migrations_test';
const url = new URL(databaseUrl);
url.pathname = name;
const server = new pg.Client({ connectionString: databaseUrl });
let db: ReturnType<typeof connect>;

const tables = async () => {
  const { rows } = await db.raw("SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename");
  return rows.map((row: { tablename: string }) => row.tablename);
};
const ALL = [
  'cars',
  'invitations',
  'join_requests',
  'layout_versions',
  'login_sessions',
  'memberships',
  'parking_sessions',
  'users',
  'yard_photos',
  'yard_scenes',
  'yards',
];
const PRISMA = [
  '20261229000000_init',
  '20261230140000_yard_access',
  '20261230180000_yard_access_approval',
  '20261230200000_account_name_email',
  '20261231000000_parking_marks',
  '20261231100000_position_with_space',
];

/** The history that Prisma left in a database it migrated. */
async function prismaHistory(names: string[]) {
  // Prisma never ran the later migrations, so only the first tables exist.
  await rollback(db, true);
  for (const name of BASELINE) await db.migrate.up({ name });
  await db.raw('DROP SCHEMA migrations CASCADE');
  await db.schema.createTable('_prisma_migrations', (table) => {
    table.text('migration_name');
    table.timestamp('finished_at');
    table.timestamp('rolled_back_at');
  });
  await db('_prisma_migrations').insert(names.map((migration_name) => ({ migration_name, finished_at: new Date() })));
}

before(async () => {
  await server.connect();
  await server.query(`DROP DATABASE IF EXISTS ${name}`);
  await server.query(`CREATE DATABASE ${name}`);
  db = connect(url.href);
});
after(async () => {
  await db?.destroy();
  await server.query(`DROP DATABASE IF EXISTS ${name}`);
  await server.end();
});

test('every migration can be applied, undone and applied again', async () => {
  const applied = await latest(db);
  assert.deepEqual(await tables(), ALL);
  assert.deepEqual((await status(db)).pending, []);
  await assert.rejects(rollback(db), /--force/);
  assert.deepEqual(await tables(), ALL);
  assert.equal((await rollback(db, true)).length, applied.length);
  assert.deepEqual(await tables(), []);
  const { rows } = await db.raw("SELECT typname FROM pg_type WHERE typtype = 'e'");
  assert.deepEqual(rows, []);
  assert.deepEqual(await latest(db), applied);
});

test('yards from before the review stay approved, and new ones wait', async () => {
  await rollback(db, true);
  const all = (await status(db)).pending;
  for (const name of all.filter((name) => name < '2027_01_01')) await db.migrate.up({ name });
  const yard = (id: string) => ({ id, name: 'fictional', revision: 1, updated_at: new Date() });
  await db('yards').insert(yard('00000000-0000-4000-8000-000000000011'));
  await latest(db);
  await db('yards').insert(yard('00000000-0000-4000-8000-000000000012'));
  assert.deepEqual(await db('yards').orderBy('id').pluck('review'), ['APPROVED', 'PENDING']);
  // One batch for the next test, as it was found.
  await db.raw('DROP SCHEMA public CASCADE; CREATE SCHEMA public; DROP SCHEMA migrations CASCADE');
  await latest(db);
});

test('a database that Prisma migrated keeps its tables and data', async () => {
  await prismaHistory(PRISMA);
  await db('users').insert({ id: '00000000-0000-4000-8000-000000000001', username: 'kept', password_hash: '' });
  const later = await latest(db);
  assert.ok(later.every((name) => !BASELINE.includes(name)));
  assert.deepEqual(await db('users').pluck('username'), ['kept']);
  assert.deepEqual(await tables(), ALL);
  assert.deepEqual((await status(db)).pending, []);
});

test('a database that stopped between Prisma migrations is left alone', async () => {
  await prismaHistory(PRISMA.slice(0, 3));
  await assert.rejects(latest(db), /previous version/);
  // The tables of stage 02.7 and of join requests come from later migrations.
  const early = ALL.filter((table) => !table.startsWith('yard_') && table !== 'join_requests');
  assert.deepEqual(await tables(), ['_prisma_migrations', ...early]);
});
