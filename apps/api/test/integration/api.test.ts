/** Runs the built API against a real database, which it empties. */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import type { ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { after, before, beforeEach, describe, test } from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import type { StoredYard, YardListItem } from '@spgs/shared';
import pg from 'pg';

const databaseUrl = process.env.DATABASE_URL ?? '';
if (!databaseUrl || !new URL(databaseUrl).pathname.endsWith('_test')) {
  throw new Error('Integration tests need a DATABASE_URL of a database named *_test');
}
// The name alone is not proof: these tests delete every yard.
if (process.env.SPGS_ENV !== 'test') throw new Error('Integration tests need SPGS_ENV=test. Use `make test-api`.');

const PORT = 3999;
const BASE = `http://127.0.0.1:${PORT}/api`;
const MISSING = '00000000-0000-4000-8000-000000000000';
const db = new pg.Client({ connectionString: databaseUrl });
let api: ChildProcess;

/** A fixture with a new id, as the client would send it. */
function fixture(name = 'obstacles') {
  const input = JSON.parse(
    readFileSync(new URL(`../../../../packages/yard/fixtures/valid/${name}.json`, import.meta.url), 'utf8'),
  );
  input.yard.id = randomUUID();
  if (input.snapshot) input.snapshot.yardId = input.yard.id;
  return input;
}

async function call(method: string, path: string, body?: unknown, raw?: string) {
  const payload = raw ?? (body === undefined ? undefined : JSON.stringify(body));
  const response = await fetch(BASE + path, {
    method,
    headers: { 'content-type': 'application/json' },
    ...(payload !== undefined && { body: payload }),
  });
  assertHeaders(response);
  return { status: response.status, body: (await response.json()) as any };
}

/** Every answer, also an error, tells the browser to treat it as private data. */
function assertHeaders({ headers }: Response): void {
  assert.equal(headers.get('x-content-type-options'), 'nosniff');
  assert.equal(headers.get('cache-control'), 'no-store');
  assert.match(headers.get('content-security-policy') ?? '', /default-src 'none'/);
  assert.match(headers.get('content-type') ?? '', /^application\/json/);
  assert.equal(headers.get('x-powered-by'), null);
  assert.equal(headers.get('access-control-allow-origin'), null);
}

async function create(document: unknown = fixture()): Promise<StoredYard> {
  const { status, body } = await call('POST', '/yards', { document });
  assert.equal(status, 201, JSON.stringify(body));
  return body;
}

function assertError(result: { status: number; body: any }, status: number, code: string): void {
  assert.equal(result.status, status, JSON.stringify(result.body));
  assert.deepEqual(Object.keys(result.body), ['error']);
  assert.equal(result.body.error.code, code);
  assert.equal(typeof result.body.error.message, 'string');
  assert.doesNotMatch(JSON.stringify(result.body), /\bat .+:\d+|prisma|postgres/i);
}

before(async () => {
  await db.connect();
  api = spawn('node', [fileURLToPath(new URL('../../dist/src/main.js', import.meta.url))], {
    env: { ...process.env, PORT: String(PORT) },
    stdio: ['ignore', 'ignore', 'inherit'],
  });
  for (let attempt = 0; attempt < 100; attempt++) {
    if (
      await fetch(`${BASE}/health`).then(
        (r) => r.ok,
        () => false,
      )
    )
      return;
    await sleep(100);
  }
  throw new Error('API did not start');
});

after(async () => {
  if (api.exitCode === null) {
    api.kill('SIGTERM');
    await once(api, 'exit');
  }
  await db.end();
});

beforeEach(() => db.query('TRUNCATE yards'));

test('health', async () => {
  assert.deepEqual(await call('GET', '/health'), { status: 200, body: { status: 'ok', environment: 'test' } });
});

describe('create and read', () => {
  test('keeps the client id and returns what was stored', async () => {
    const input = fixture();
    const created = await create(input);
    assert.equal(created.id, input.yard.id);
    assert.equal(created.revision, 1);
    assert.equal(created.document.yard.id, created.id);
    const read = await call('GET', `/yards/${created.id}`);
    assert.deepEqual(read, { status: 200, body: created });
  });

  test('keeps the document equal after a round trip', async () => {
    for (const name of ['rectangle', 'irregular', 'obstacles']) {
      const input = fixture(name);
      input.yard.boundary.vertices[0].x += 0.1 + 0.2 - 0.3;
      input.yard.entrances = [];
      input.yard.parkingZones = [];
      const created = await create(input);
      const { body } = await call('GET', `/yards/${created.id}`);
      assert.deepEqual(body.document, input);
    }
  });

  test('stores geometry and occupancy apart and keeps the snapshot', async () => {
    const input = fixture();
    input.snapshot ??= {
      schemaVersion: 1,
      yardId: input.yard.id,
      vehicles: [{ id: 'car-1', length: 4, width: 2 }],
      positions: [],
    };
    const created = await create(input);
    assert.ok(created.document.snapshot);
    const { rows } = await db.query('SELECT layout, snapshot FROM yards WHERE id = $1', [created.id]);
    assert.equal(rows[0].layout.snapshot, undefined);
    assert.deepEqual(rows[0].snapshot, created.document.snapshot);

    delete input.snapshot;
    input.yard.id = randomUUID();
    const bare = await create(input);
    assert.equal(bare.document.snapshot, undefined);
    assert.equal((await call('GET', `/yards/${bare.id}`)).body.document.snapshot, undefined);
  });

  test('a repeated create answers 409 and keeps the first yard', async () => {
    const input = fixture();
    const results = await Promise.all([1, 2, 3].map(() => call('POST', '/yards', { document: input })));
    assert.deepEqual(results.map((r) => r.status).sort(), [201, 409, 409]);
    const other = { ...input, yard: { ...input.yard, name: 'Інший двір' } };
    const again = await call('POST', '/yards', { document: other });
    assertError(again, 409, 'revision_conflict');
    assert.equal(again.body.error.currentRevision, 1);
    assert.equal((await call('GET', '/yards')).body.length, 1);
    assert.deepEqual((await call('GET', `/yards/${input.yard.id}`)).body.document, input);
  });

  test('returns warnings on create, read and update', async () => {
    const input = fixture('rectangle');
    input.snapshot = {
      schemaVersion: 1,
      yardId: input.yard.id,
      vehicles: [{ id: 'car-1', length: 4, width: 2 }],
      positions: [{ vehicleId: 'car-1', center: { x: 5000, y: 5000 }, headingDeg: 0 }],
    };
    const created = await create(input);
    assert.equal(created.warnings[0]?.code, 'vehicle_outside_boundary');
    assert.deepEqual((await call('GET', `/yards/${created.id}`)).body.warnings, created.warnings);
    const updated = await call('PUT', `/yards/${created.id}`, { revision: 1, document: created.document });
    assert.deepEqual(updated.body.warnings, created.warnings);
  });

  test('accepts unusual names', async () => {
    const long = 'Двір на вулиці Їжаковій, ґанок №1 — '.padEnd(120, 'ї');
    for (const name of [long, `'; DROP TABLE yards; --`, '<b>"Двір"</b> 🚗']) {
      const input = fixture();
      input.yard.name = name;
      const created = await create(input);
      assert.equal((await call('GET', `/yards/${created.id}`)).body.document.yard.name, name);
    }
    assert.equal((await call('GET', '/yards')).body.length, 3);
  });
});

test('lists the most recently saved first', async () => {
  assert.deepEqual((await call('GET', '/yards')).body, []);
  const first = await create();
  await sleep(5);
  const second = await create();
  const ids = async () => ((await call('GET', '/yards')).body as YardListItem[]).map((item) => item.id);
  assert.deepEqual(await ids(), [second.id, first.id]);
  await sleep(5);
  await call('PUT', `/yards/${first.id}`, { revision: 1, document: first.document });
  assert.deepEqual(await ids(), [first.id, second.id]);
  const [item] = (await call('GET', '/yards')).body;
  assert.deepEqual(Object.keys(item).sort(), ['id', 'name', 'revision', 'updatedAt']);
});

describe('update', () => {
  test('saves a new revision and can drop the snapshot', async () => {
    const created = await create();
    const document = { yard: { ...created.document.yard, name: 'Новий двір' } };
    const { status, body } = await call('PUT', `/yards/${created.id}`, { revision: 1, document });
    assert.equal(status, 200);
    assert.equal(body.revision, 2);
    assert.equal(body.createdAt, created.createdAt);
    assert.deepEqual((await call('GET', `/yards/${created.id}`)).body.document, document);
  });

  test('rejects a stale revision', async () => {
    const { id, document } = await create();
    await call('PUT', `/yards/${id}`, { revision: 1, document });
    const result = await call('PUT', `/yards/${id}`, { revision: 1, document });
    assertError(result, 409, 'revision_conflict');
    assert.equal(result.body.error.currentRevision, 2);
  });

  test('lets exactly one of concurrent saves win', async () => {
    const { id, document } = await create();
    for (let revision = 1; revision <= 10; revision++) {
      const results = await Promise.all(
        ['A', 'B'].map((name) =>
          call('PUT', `/yards/${id}`, { revision, document: { ...document, yard: { ...document.yard, name } } }),
        ),
      );
      assert.deepEqual(results.map((r) => r.status).sort(), [200, 409]);
      const winner = results.find((r) => r.status === 200)?.body;
      assert.deepEqual((await call('GET', `/yards/${id}`)).body, winner);
      assert.equal(results.find((r) => r.status === 409)?.body.error.currentRevision, revision + 1);
    }
  });
});

describe('errors', () => {
  test('400 for bad ids and envelopes', async () => {
    const { id, document } = await create();
    assertError(await call('GET', '/yards/nope'), 400, 'invalid_request');
    assertError(await call('GET', '/yards/%E0%A4%A'), 400, 'invalid_request');
    assertError(await call('PUT', '/yards/nope', { revision: 1, document }), 400, 'invalid_request');
    assertError(await call('POST', '/yards', { document, extra: 1 }), 400, 'invalid_request');
    assertError(await call('POST', '/yards'), 400, 'invalid_request');
    const draft = fixture();
    draft.yard.id = 'draft-yard';
    assertError(await call('POST', '/yards', { document: draft }), 400, 'invalid_request');
    assertError(await call('PUT', `/yards/${id}`, { revision: '1', document }), 400, 'invalid_request');
    assertError(await call('PUT', `/yards/${MISSING}`, { revision: 1, document }), 400, 'invalid_request');
  });

  test('400 for malformed JSON', async () => {
    for (const raw of ['{', 'null', '"text"']) {
      assertError(await call('POST', '/yards', undefined, raw), 400, 'invalid_request');
    }
  });

  test('400 for a body that another site could send without permission', async () => {
    // A browser sends these types across sites without asking the server first.
    for (const type of ['text/plain', 'application/x-www-form-urlencoded', 'multipart/form-data; boundary=x']) {
      const response = await fetch(`${BASE}/yards`, {
        method: 'POST',
        headers: { 'content-type': type, origin: 'https://other.example' },
        body: JSON.stringify({ document: fixture() }),
      });
      assertHeaders(response);
      assertError({ status: response.status, body: await response.json() }, 400, 'invalid_request');
    }
    assert.deepEqual((await call('GET', '/yards')).body, []);
  });

  test('400 for keys that could change object prototypes', async () => {
    // Written as text, because an object literal would set the prototype instead of a key.
    const { yard } = fixture();
    const fields = JSON.stringify(yard).slice(1);
    for (const key of ['__proto__', 'constructor']) {
      const top = `{"${key}":{"admin":true},"document":{"yard":{${fields}}}`;
      assertError(await call('POST', '/yards', undefined, top), 400, 'invalid_request');
      const nested = `{"document":{"yard":{"${key}":{"admin":true},${fields}}}`;
      assertError(await call('POST', '/yards', undefined, nested), 422, 'invalid_yard');
    }
    assert.deepEqual((await call('GET', '/yards')).body, []);
  });

  test('404 for unknown yards and routes', async () => {
    const document = fixture('rectangle');
    document.yard.id = MISSING;
    if (document.snapshot) document.snapshot.yardId = MISSING;
    assertError(await call('GET', `/yards/${MISSING}`), 404, 'not_found');
    assertError(await call('PUT', `/yards/${MISSING}`, { revision: 1, document }), 404, 'not_found');
    assertError(await call('DELETE', `/yards/${MISSING}`), 404, 'not_found');
    assertError(await call('GET', '/nothing'), 404, 'not_found');
    const outside = await fetch(`http://127.0.0.1:${PORT}/nothing`);
    assertError({ status: outside.status, body: await outside.json() }, 404, 'not_found');
  });

  test('413 above 1 MB', async () => {
    const result = await call('POST', '/yards', { document: 'x'.repeat(1_100_000) });
    assertError(result, 413, 'payload_too_large');
    // Deep nesting fits into 1 MB and must not exhaust the stack.
    const deep = '['.repeat(400_000) + ']'.repeat(400_000);
    assertError(await call('POST', '/yards', undefined, `{"document":${deep}}`), 422, 'invalid_yard');
    assert.equal((await call('GET', '/health')).status, 200);
  });

  test('422 with issues, and nothing is saved', async () => {
    const input = fixture();
    input.yard.name = '   ';
    input.yard.boundary.vertices = input.yard.boundary.vertices.slice(0, 2);
    const result = await call('POST', '/yards', { document: input });
    assertError(result, 422, 'invalid_yard');
    assert.ok(result.body.error.issues.some((issue: { path: string }) => issue.path === 'yard.name'));
    assert.deepEqual((await call('GET', '/yards')).body, []);
  });

  test('500 without details for a broken stored document', async () => {
    const { id } = await create();
    await db.query(`UPDATE yards SET layout = '{"secret": 1}' WHERE id = $1`, [id]);
    const result = await call('GET', `/yards/${id}`);
    assertError(result, 500, 'internal');
    assert.doesNotMatch(JSON.stringify(result.body), /secret/);
  });
});
