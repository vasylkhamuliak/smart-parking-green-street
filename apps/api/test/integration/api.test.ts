/** Runs the built API against a real database, which it empties. */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import type { ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import { createHash, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { after, before, beforeEach, describe, test } from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import type { InvitationLink, StoredYard, YardPage } from '@spgs/shared';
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
let adminCookie = '';
const origin = 'http://127.0.0.1:3090';
const admin = { username: 'fictional-admin', password: 'fictional-admin-password' };
const resident = { username: 'fictional-resident', password: 'fictional-resident-password' };

function cookieOf(response: Response): string {
  const value = response.headers.get('set-cookie') ?? '';
  assert.match(value, /HttpOnly/i);
  assert.match(value, /SameSite=Strict/i);
  assert.match(value, /Path=\//i);
  assert.doesNotMatch(value, /Domain=/i);
  return value.split(';')[0]!;
}

function send(method: string, path: string, body?: unknown, cookie = adminCookie, writeOrigin = origin) {
  return fetch(BASE + path, {
    method,
    headers: { 'content-type': 'application/json', cookie, origin: writeOrigin },
    ...(body !== undefined && { body: JSON.stringify(body) }),
  });
}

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
    headers: { 'content-type': 'application/json', origin, cookie: adminCookie },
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
  assert.match(headers.get('x-request-id') ?? '', /^[0-9a-f-]{36}$/);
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
  const provision = spawn(
    'node',
    [fileURLToPath(new URL('../../dist/src/members/provision.js', import.meta.url)), admin.username],
    { stdio: ['pipe', 'ignore', 'inherit'] },
  );
  provision.stdin.end(admin.password);
  assert.equal((await once(provision, 'exit'))[0], 0);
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
    ) {
      const result = await send('POST', '/auth/sign-in', admin);
      assert.equal(result.status, 200);
      adminCookie = cookieOf(result);
      return;
    }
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

beforeEach(() => db.query('TRUNCATE yards CASCADE'));

test('health', async () => {
  assert.deepEqual(await call('GET', '/health'), { status: 200, body: { status: 'ok', environment: 'test' } });
});

describe('create and read', () => {
  test('assigns a stored id and returns what was stored', async () => {
    const input = fixture();
    const created = await create(input);
    assert.notEqual(created.id, input.yard.id);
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
      input.yard.id = created.id;
      if (input.snapshot) input.snapshot.yardId = created.id;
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
    const { rows } = await db.query(
      'SELECT layout, snapshot FROM yards JOIN layout_versions ON yard_id = id WHERE id = $1',
      [created.id],
    );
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
    assert.equal((await call('GET', '/yards')).body.items.length, 1);
    const created = results.find((result) => result.status === 201)!.body;
    assert.equal(again.body.error.currentId, created.id);
    assert.deepEqual((await call('GET', `/yards/${created.id}`)).body, created);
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
    assert.equal((await call('GET', '/yards')).body.items.length, 3);
  });
});

test('paginates in stable id order even when an earlier yard is edited', async () => {
  const first = await create();
  const second = await create();
  const sorted = [first.id, second.id].sort();
  const page: YardPage = (await call('GET', '/yards?limit=1')).body;
  assert.deepEqual(
    page.items.map((item) => item.id),
    sorted.slice(0, 1),
  );
  assert.equal(page.nextAfter, sorted[0]);
  await call('PUT', `/yards/${first.id}`, { revision: 1, document: first.document });
  const more: YardPage = (await call('GET', '/yards?limit=1&after=' + page.nextAfter)).body;
  assert.deepEqual(
    more.items.map((item) => item.id),
    sorted.slice(1),
  );
  assert.equal(more.nextAfter, null);
  assert.deepEqual(Object.keys(page.items[0]!).sort(), ['id', 'name', 'revision', 'updatedAt']);
  assertError(await call('GET', '/yards?limit=101'), 400, 'invalid_request');
  assertError(await call('GET', '/yards?after=bad'), 400, 'invalid_request');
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
    assertError(await call('PUT', `/yards/${MISSING}`, { revision: 1, document }), 404, 'not_found');
  });

  test('400 for malformed JSON', async () => {
    for (const raw of ['{', 'null', '"text"']) {
      assertError(await call('POST', '/yards', undefined, raw), 400, 'invalid_request');
    }
  });

  test('403 for a body that another site could send without permission', async () => {
    // A browser sends these types across sites without asking the server first.
    for (const type of ['text/plain', 'application/x-www-form-urlencoded', 'multipart/form-data; boundary=x']) {
      const response = await fetch(`${BASE}/yards`, {
        method: 'POST',
        headers: { 'content-type': type, origin: 'https://other.example' },
        body: JSON.stringify({ document: fixture() }),
      });
      assertHeaders(response);
      assertError({ status: response.status, body: await response.json() }, 403, 'forbidden');
    }
    assert.deepEqual((await call('GET', '/yards')).body.items, []);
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
    assert.deepEqual((await call('GET', '/yards')).body.items, []);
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
    assert.deepEqual((await call('GET', '/yards')).body.items, []);
  });

  test('500 without details for a broken stored document', async () => {
    const { id } = await create();
    await db.query(`UPDATE layout_versions SET layout = '{"secret": 1}' WHERE yard_id = $1`, [id]);
    const result = await call('GET', `/yards/${id}`);
    assertError(result, 500, 'internal');
    assert.doesNotMatch(JSON.stringify(result.body), /secret/);
  });
});

test('migration preserves a saved yard, its snapshot and current revision', async () => {
  const original = fixture();
  const saved = new Date('2026-12-01T12:00:00Z');
  let temporary = false;
  try {
    await db.query('CREATE SCHEMA legacy_yard');
    temporary = true;
    await db.query('SET search_path TO legacy_yard');
    const migration = (folder: string) =>
      readFileSync(new URL('../../prisma/migrations/' + folder + '/migration.sql', import.meta.url), 'utf8');
    await db.query(migration('20261229000000_init'));
    await db.query(
      'INSERT INTO yards (id, name, revision, layout, snapshot, created_at, updated_at) VALUES ($1,$2,5,$3,$4,$5,$5)',
      [original.yard.id, original.yard.name, original.yard, original.snapshot ?? null, saved],
    );
    await db.query(migration('20261230140000_yard_access'));
    const { rows } = await db.query(
      'SELECT revision, layout, snapshot, updated_at FROM yards JOIN layout_versions USING (revision) WHERE id = yard_id',
    );
    assert.deepEqual(rows, [
      { revision: 5, layout: original.yard, snapshot: original.snapshot ?? null, updated_at: saved },
    ]);
  } finally {
    await db.query('ROLLBACK');
    await db.query('SET search_path TO public');
    if (temporary) await db.query('DROP SCHEMA legacy_yard CASCADE');
  }
});

test('a layout edit and a new parking session both commit and preserve the recorded revision', async () => {
  const yard = await create();
  const other = await create();
  const car = randomUUID();
  await db.query('INSERT INTO cars (yard_id,id,length,width) VALUES ($1,$2,4,2)', [yard.id, car]);
  const park = (yardId: string, carId: string, revision: number) =>
    db.query(
      'INSERT INTO parking_sessions (id,yard_id,car_id,layout_revision,x,y,heading_deg) VALUES ($1,$2,$3,$4,1,2,90)',
      [randomUUID(), yardId, carId, revision],
    );
  const [saved] = await Promise.all([
    call('PUT', '/yards/' + yard.id, {
      revision: 1,
      document: { ...yard.document, yard: { ...yard.document.yard, name: 'New plan' } },
    }),
    park(yard.id, car, 1),
  ]);
  assert.equal(saved.status, 200);
  assert.equal(saved.body.revision, 2);
  const { rows } = await db.query('SELECT layout_revision, ended_at, x, y FROM parking_sessions WHERE yard_id = $1', [
    yard.id,
  ]);
  assert.deepEqual(rows, [{ layout_revision: 1, ended_at: null, x: 1, y: 2 }]);
  await assert.rejects(park(other.id, car, 1), { code: '23503', constraint: 'parking_sessions_yard_id_car_id_fkey' });
  await assert.rejects(park(other.id, car, 2), { code: '23503' });
  await assert.rejects(park(yard.id, car, 3), {
    code: '23503',
    constraint: 'parking_sessions_yard_id_layout_revision_fkey',
  });
});

test('an invitation works once, scopes membership and prevents yard and car ID swaps', async () => {
  const mine = await create();
  const theirs = await create();
  const invite = await send('POST', '/yards/' + mine.id + '/invitations', {});
  assert.equal(invite.status, 201);
  const { token } = (await invite.json()) as InvitationLink;
  const joins = await Promise.all([1, 2].map(() => send('POST', '/auth/join', { token, account: resident }, '')));
  assert.deepEqual(joins.map((result) => result.status).sort(), [201, 404]);
  const joined = joins.find((result) => result.ok)!;
  assert.deepEqual(await joined.json(), { yardId: mine.id });
  const cookie = cookieOf(joined);
  assert.equal((await send('GET', '/yards/' + mine.id, undefined, cookie)).status, 200);
  const hidden = await send('GET', '/yards/' + theirs.id, undefined, cookie);
  const missing = await send('GET', '/yards/' + MISSING, undefined, cookie);
  assert.equal(hidden.status, 404);
  assert.deepEqual(await hidden.json(), await missing.json());
  const list = (await (await send('GET', '/yards', undefined, cookie)).json()) as YardPage;
  assert.deepEqual(
    list.items.map((item) => item.id),
    [mine.id],
  );
  assert.equal((await send('PUT', '/yards/' + mine.id, { revision: 1, document: mine.document }, cookie)).status, 403);
  assert.equal(
    (await send('PUT', '/yards/' + theirs.id, { revision: 1, document: theirs.document }, cookie)).status,
    404,
  );
  assert.equal((await send('POST', '/yards/' + mine.id + '/invitations', {}, cookie)).status, 403);
  const carId = randomUUID();
  const foreignCarId = randomUUID();
  await db.query('INSERT INTO cars (yard_id,id,length,width) VALUES ($1,$2,4,2),($3,$4,4,2)', [
    mine.id,
    carId,
    theirs.id,
    foreignCarId,
  ]);
  assert.equal((await send('GET', '/yards/' + mine.id + '/cars/' + carId, undefined, cookie)).status, 200);
  assert.equal((await send('GET', '/yards/' + mine.id + '/cars/' + foreignCarId, undefined, cookie)).status, 404);
  assert.equal((await send('GET', '/yards/' + theirs.id + '/cars/' + foreignCarId, undefined, cookie)).status, 404);
  assert.equal((await call('GET', '/yards/' + mine.id)).body.revision, 1);
});

test('expired or unknown invitations are identical, and foreign origins cannot change state', async () => {
  const yard = await create();
  const invited = await send('POST', '/yards/' + yard.id + '/invitations', {});
  const { token } = (await invited.json()) as InvitationLink;
  await db.query("UPDATE invitations SET expires_at = CURRENT_TIMESTAMP - INTERVAL '1 second' WHERE yard_id = $1", [
    yard.id,
  ]);
  const expired = await send('POST', '/auth/join', { token, account: null });
  const guessed = await send('POST', '/auth/join', { token: 'A'.repeat(43), account: null });
  assert.equal(expired.status, 404);
  assert.deepEqual(await expired.json(), await guessed.json());
  const response = await send(
    'PUT',
    '/yards/' + yard.id,
    { revision: 1, document: yard.document },
    adminCookie,
    'http://other.test',
  );
  assert.equal(response.status, 403);
  assert.equal((await call('GET', '/yards/' + yard.id)).body.revision, 1);
});

test('sign-in rotates sessions, expiry and sign-out revoke access', async () => {
  const signed = await send('POST', '/auth/sign-in', admin, '');
  assert.equal(signed.status, 200);
  const first = cookieOf(signed);
  const second = cookieOf(await send('POST', '/auth/sign-in', admin, first));
  assert.notEqual(first, second);
  for (const rejected of ['', first, 'spgs_session=' + 'A'.repeat(43)]) {
    assert.equal((await send('GET', '/yards', undefined, rejected)).status, 401);
  }
  const hash = createHash('sha256').update(second.split('=')[1]!).digest('hex');
  await db.query("UPDATE login_sessions SET expires_at = CURRENT_TIMESTAMP - INTERVAL '1 second' WHERE digest = $1", [
    hash,
  ]);
  assert.equal((await send('GET', '/yards', undefined, second)).status, 401);
  const third = cookieOf(await send('POST', '/auth/sign-in', admin, ''));
  assert.equal((await send('POST', '/auth/sign-out', {}, third, 'http://other.test')).status, 403);
  assert.equal((await send('GET', '/yards', undefined, third)).status, 200);
  assert.equal((await send('POST', '/auth/sign-out', {}, third)).status, 204);
  assert.equal((await send('GET', '/yards', undefined, third)).status, 401);
});

test('authentication guesses are bounded independent of username', async () => {
  const bad = { username: 'fictional-admin', password: 'incorrect-password' };
  assert.equal((await send('POST', '/auth/sign-in', bad, '')).status, 401);
  const attempts = await Promise.all(
    Array.from({ length: 65 }, (_, i) =>
      send('POST', '/auth/sign-in', { ...bad, username: 'guessed-account-' + i }, ''),
    ),
  );
  assert.ok(attempts.some((response) => response.status === 429));
  assert.ok(attempts.every((response) => [401, 429].includes(response.status)));
});
