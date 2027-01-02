/** Runs the built API against a real database, which it empties. */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import type { ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { after, before, beforeEach, describe, test } from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import type {
  AdminUserPage,
  AdminYard,
  Account,
  ApiError,
  DirectoryPage,
  JoinRequestPage,
  YardSearch,
  ActiveInvitations,
  InvitationLink,
  OwnCars,
  OwnYards,
  ParkingState,
  StoredYard,
  YardMembers,
  YardPage,
  AdminYardPage,
} from '@spgs/shared';
import { parkingSpaces } from '@spgs/yard';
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
let api: ChildProcess | undefined;
let analyticsMode: 'live' | 'timeout' | 'down' = 'live';
let analyticsPayload = '';
const analyticsProxy = createServer(async (request, response) => {
  if (analyticsMode === 'down') {
    response.destroy();
    return;
  }
  if (analyticsMode === 'timeout') {
    setTimeout(() => response.end(), 2500);
    return;
  }
  try {
    const parts: Buffer[] = [];
    for await (const part of request) parts.push(Buffer.from(part));
    analyticsPayload = Buffer.concat(parts).toString('utf8');
    const upstream = await fetch('http://analytics:8000/summaries', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: Buffer.concat(parts),
    });
    response.writeHead(upstream.status, { 'content-type': 'application/json' });
    response.end(await upstream.text());
  } catch {
    response.writeHead(503).end();
  }
});
let adminCookie = '';
const origin = 'http://127.0.0.1:3090';
const admin = { username: 'fictional-admin', password: 'fictional-admin-password' };
const resident = {
  name: 'Fictional Resident',
  email: 'resident@example.test',
  password: 'fictional-resident-password',
};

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

/** A yard that passed the review, which has tests of its own. */
async function create(document: unknown = fixture()): Promise<StoredYard> {
  const { status, body } = await call('POST', '/yards', { document });
  assert.equal(status, 201, JSON.stringify(body));
  await db.query("UPDATE yards SET review = 'APPROVED' WHERE id = $1", [body.id]);
  return { ...body, review: 'APPROVED' };
}

function assertError(result: { status: number; body: any }, status: number, code: string): void {
  assert.equal(result.status, status, JSON.stringify(result.body));
  assert.deepEqual(Object.keys(result.body), ['error']);
  assert.equal(result.body.error.code, code);
  assert.equal(typeof result.body.error.message, 'string');
  assert.doesNotMatch(JSON.stringify(result.body), /\bat .+:\d+|prisma|postgres/i);
}

/** The operator command, with the password on stdin. */
async function provision(args: string[], password: string): Promise<number> {
  const child = spawn(
    'node',
    [fileURLToPath(new URL('../../dist/src/members/provision.js', import.meta.url)), ...args],
    { stdio: ['pipe', 'ignore', 'ignore'] },
  );
  child.stdin.end(password);
  return (await once(child, 'exit'))[0];
}

/** Only our own process counts as started: another server on the port would answer the same way. */
async function startApi(port: number, env: NodeJS.ProcessEnv): Promise<ChildProcess> {
  const answers = () =>
    fetch(`http://127.0.0.1:${port}/api/health`).then(
      (r) => r.ok,
      () => false,
    );
  const probe = createServer();
  probe.listen(port, '0.0.0.0');
  // Rejects when the port is taken.
  await once(probe, 'listening');
  probe.close();
  await once(probe, 'close');
  const child = spawn('node', [fileURLToPath(new URL('../../dist/src/main.js', import.meta.url))], {
    env: { ...process.env, PORT: String(port), ...env },
    stdio: ['ignore', 'ignore', 'inherit'],
  });
  for (let attempt = 0; attempt < 100 && isRunning(child); attempt++) {
    if (await answers()) return child;
    await sleep(100);
  }
  await stopApi(child);
  throw new Error('API did not start');
}
const isRunning = (child: ChildProcess) => child.exitCode === null && child.signalCode === null;
async function stopApi(child: ChildProcess | undefined): Promise<void> {
  // The exit is announced once: waiting for one that already happened would never end.
  if (!child || !isRunning(child)) return;
  const exit = once(child, 'exit');
  child.kill('SIGTERM');
  await exit;
}

before(async () => {
  await new Promise<void>((resolve) => analyticsProxy.listen(3988, '127.0.0.1', resolve));
  await db.connect();
  assert.equal(await provision([admin.username], admin.password), 0);
  api = await startApi(PORT, { SPGS_ANALYTICS_URL: 'http://127.0.0.1:3988' });
  const result = await send('POST', '/auth/sign-in', admin);
  assert.equal(result.status, 200);
  adminCookie = cookieOf(result);
});

after(async () => {
  await stopApi(api);
  await db.end();
  analyticsProxy.close();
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
  assert.deepEqual(Object.keys(page.items[0]!).sort(), ['id', 'name', 'review', 'revision', 'updatedAt']);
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

test('the links that still work are listed without their tokens and revoked by an administrator of their yard', async () => {
  const mine = await create();
  const theirs = await create();
  const path = `/yards/${mine.id}/invitations`;
  const invite = async (yardId = mine.id) =>
    (await (await send('POST', `/yards/${yardId}/invitations`, {})).json()) as InvitationLink;
  const list = async () => (await (await send('GET', path)).json()) as ActiveInvitations;
  const ids = async () => (await list()).items.map(({ id }) => id);
  const expire = (id: string) =>
    db.query("UPDATE invitations SET expires_at = CURRENT_TIMESTAMP - INTERVAL '1 second' WHERE digest = $1", [id]);

  assert.deepEqual(await list(), { total: 0, items: [] });
  const old = await invite();
  const used = await invite();
  const first = await invite();
  const last = await invite();
  const foreign = await invite(theirs.id);
  await expire(old.id);
  const account = {
    name: 'Вигадана Мешканка',
    email: 'listed-links@example.test',
    password: 'fictional-guest-password',
  };
  const joined = await send('POST', '/auth/join', { token: used.token, account }, '');
  assert.equal(joined.status, 201);
  const cookie = cookieOf(joined);

  const { token, ...shown } = last;
  assert.equal(Date.parse(shown.expiresAt) - Date.parse(shown.createdAt), 24 * 60 * 60 * 1000);
  const listed = await list();
  assert.equal(listed.total, 2);
  assert.deepEqual(new Set(listed.items.map(({ id }) => id)), new Set([first.id, last.id]));
  assert.deepEqual(
    listed.items.find(({ id }) => id === last.id),
    shown,
  );

  // Neither a resident nor somebody without an account reads or revokes, and a yard holds only its own links.
  for (const [who, status] of [
    [cookie, 403],
    ['', 401],
  ] as const) {
    assert.equal((await send('GET', path, undefined, who)).status, status);
    assert.equal((await send('DELETE', `${path}/${last.id}`, {}, who)).status, status);
  }
  for (const id of [old.id, used.id, foreign.id, 'a'.repeat(64)]) {
    assert.equal((await send('DELETE', `${path}/${id}`, {})).status, 404);
  }
  for (const id of ['a', last.id.toUpperCase(), token]) {
    assert.equal((await send('DELETE', `${path}/${id}`, {})).status, 400);
  }
  assert.equal((await ids()).length, 2);

  assert.equal((await send('DELETE', `${path}/${last.id}`, {})).status, 204);
  assert.deepEqual(await ids(), [first.id]);
  assert.equal((await send('DELETE', `${path}/${last.id}`, {})).status, 404);
  assert.equal((await send('POST', '/auth/join', { token, account: null }, cookie)).status, 404);
  assert.equal((await send('GET', '/yards/' + mine.id, undefined, cookie)).status, 200);
});

test('a link is either used or revoked when both happen at once, and a long list says how long it is', async () => {
  const yard = await create();
  const path = `/yards/${yard.id}/invitations`;
  const registered = await send(
    'POST',
    '/auth/register',
    { name: 'Вигаданий Гість', email: 'invited-race@example.test', password: 'fictional-guest-password' },
    '',
  );
  const guest = { account: (await registered.json()) as Account, cookie: cookieOf(registered) };
  for (let round = 0; round < 8; round++) {
    await db.query('DELETE FROM memberships WHERE yard_id = $1 AND user_id = $2', [yard.id, guest.account.id]);
    const { id, token } = (await (await send('POST', path, {})).json()) as InvitationLink;
    const [joined, revoked] = await Promise.all([
      send('POST', '/auth/join', { token, account: null }, guest.cookie),
      send('DELETE', `${path}/${id}`, {}),
    ]);
    if (joined.ok) guest.cookie = cookieOf(joined);
    assert.deepEqual([joined.status, revoked.status], joined.ok ? [201, 404] : [404, 204]);
    const member = await send('GET', '/yards/' + yard.id, undefined, guest.cookie);
    assert.equal(member.status, joined.ok ? 200 : 404);
  }
  await db.query(
    `INSERT INTO invitations (digest, yard_id, expires_at)
     SELECT lpad(to_hex(n), 64, '0'), $1, now() + interval '1 hour' + n * interval '1 second'
     FROM generate_series(1, 101) n`,
    [yard.id],
  );
  const { total, items } = (await (await send('GET', path)).json()) as ActiveInvitations;
  assert.equal(total, 101);
  assert.equal(items.length, 100);
  assert.equal(items[0]!.id, (101).toString(16).padStart(64, '0'));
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

describe('session renewal', () => {
  const day = 24 * 60 * 60 * 1000;
  const hashOf = (cookie: string) => createHash('sha256').update(cookie.split('=')[1]!).digest('hex');
  const signIn = async () => cookieOf(await send('POST', '/auth/sign-in', admin, ''));
  /** Stands in for a clock: moves the end of a session. */
  const expireIn = (cookie: string, ms: number) =>
    db.query('UPDATE login_sessions SET expires_at = $2 WHERE digest = $1', [
      hashOf(cookie),
      new Date(Date.now() + ms),
    ]);
  const daysLeft = async (cookie: string) => {
    const { rows } = await db.query(
      'SELECT EXTRACT(EPOCH FROM expires_at - CURRENT_TIMESTAMP) AS left FROM login_sessions WHERE digest = $1',
      [hashOf(cookie)],
    );
    return rows[0] ? Math.round((Number(rows[0].left) * 1000) / day) : null;
  };

  test('a session in use lasts 60 days and is renewed at most once a day', async () => {
    const cookie = await signIn();
    assert.equal(await daysLeft(cookie), 60);
    for (const path of ['/yards', '/auth/account']) {
      await expireIn(cookie, 59 * day + 60_000);
      assert.equal((await send('GET', path, undefined, cookie)).headers.get('set-cookie'), null, path);
      await expireIn(cookie, 5 * day);
      const renewed = await send('GET', path, undefined, cookie);
      assert.equal(cookieOf(renewed), cookie, path);
      assert.match(renewed.headers.get('set-cookie')!, /Max-Age=5184000/);
      assert.equal(await daysLeft(cookie), 60);
    }
  });

  test('neither an expired nor a signed-out session comes back', async () => {
    const expired = await signIn();
    await expireIn(expired, -1000);
    const refused = await send('GET', '/yards', undefined, expired);
    assert.equal(refused.status, 401);
    assert.equal(refused.headers.get('set-cookie'), null);
    assert.ok((await daysLeft(expired))! <= 0);

    const cookie = await signIn();
    await expireIn(cookie, 5 * day);
    await Promise.all([
      send('GET', '/yards', undefined, cookie),
      send('POST', '/auth/sign-out', {}, cookie),
      send('GET', '/auth/account', undefined, cookie),
    ]);
    assert.equal(await daysLeft(cookie), null);
    assert.equal((await send('GET', '/yards', undefined, cookie)).status, 401);
  });

  test('a sign-out wins over renewals at the same moment', async () => {
    for (let round = 0; round < 10; round++) {
      const cookie = await signIn();
      await expireIn(cookie, 5 * day);
      const reads = () => Array.from({ length: 4 }, () => send('GET', '/yards', undefined, cookie));
      const before = reads();
      const signedOut = send('POST', '/auth/sign-out', {}, cookie);
      await Promise.all([...before, signedOut, ...reads()]);
      assert.equal((await signedOut).status, 204);
      assert.equal(await daysLeft(cookie), null);
      assert.equal((await send('GET', '/yards', undefined, cookie)).status, 401);
    }
  });

  test('parallel requests do not bring an expired session back', async () => {
    const cookie = await signIn();
    await expireIn(cookie, -1000);
    const responses = await Promise.all(Array.from({ length: 5 }, () => send('GET', '/yards', undefined, cookie)));
    assert.ok(responses.every((response) => response.status === 401 && !response.headers.has('set-cookie')));
    assert.ok((await daysLeft(cookie))! <= 0);
  });

  test('parallel requests renew once', async () => {
    const cookie = await signIn();
    await expireIn(cookie, 5 * day);
    const responses = await Promise.all(Array.from({ length: 5 }, () => send('GET', '/yards', undefined, cookie)));
    assert.deepEqual(
      responses.map((response) => response.status),
      [200, 200, 200, 200, 200],
    );
    assert.equal(responses.filter((response) => response.headers.has('set-cookie')).length, 1);
  });
});

test('a taken port is an error, not a started API', async () => {
  await assert.rejects(startApi(3988, {}), /EADDRINUSE/);
});

describe('behind HTTPS, as for a test on a phone', () => {
  const secureOrigin = 'https://fictional-phone.test:3443';
  const base = 'http://127.0.0.1:3998/api';
  let secureApi: ChildProcess | undefined;
  const ask = (method: string, path: string, body?: unknown, cookie = '', from = secureOrigin) =>
    fetch(base + path, {
      method,
      headers: { 'content-type': 'application/json', cookie, origin: from },
      ...(body !== undefined && { body: JSON.stringify(body) }),
    });

  before(async () => {
    secureApi = await startApi(3998, { SPGS_ORIGIN: secureOrigin });
  });
  after(() => stopApi(secureApi));

  test('only the HTTPS address may write, and the cookie never leaves HTTPS', async () => {
    for (const other of [
      'http://localhost:3080',
      'http://127.0.0.1:3090',
      'http://fictional-phone.test:3443',
      'null',
    ]) {
      assert.equal((await ask('POST', '/auth/sign-in', admin, '', other)).status, 403, other);
    }
    const signedIn = await ask('POST', '/auth/sign-in', admin);
    assert.equal(signedIn.status, 200);
    const cookie = cookieOf(signedIn);
    assert.match(cookie, /^__Host-spgs_session=/);
    assert.match(signedIn.headers.get('set-cookie')!, /; Secure/);

    await db.query("UPDATE login_sessions SET expires_at = CURRENT_TIMESTAMP + INTERVAL '5 days' WHERE digest = $1", [
      createHash('sha256').update(cookie.split('=')[1]!).digest('hex'),
    ]);
    const renewed = await ask('GET', '/yards', undefined, cookie);
    assert.equal(cookieOf(renewed), cookie);
    assert.match(renewed.headers.get('set-cookie')!, /; Secure/);
    // The name without the prefix could be set over plain HTTP, so it signs nobody in.
    assert.equal((await ask('GET', '/yards', undefined, cookie.replace('__Host-', ''))).status, 401);

    assert.equal((await ask('POST', '/auth/sign-out', {}, cookie)).status, 204);
    assert.equal((await ask('GET', '/yards', undefined, cookie)).status, 401);
  });
});

describe('accounts and the review of yards', () => {
  const password = 'fictional-password-123';
  const appAdmin = { username: 'fictional-app-admin', password };
  let appAdminCookie = '';

  before(async () => {
    assert.equal(await provision(['--admin', appAdmin.username], password), 0);
    const signedIn = await send('POST', '/auth/sign-in', appAdmin, '');
    appAdminCookie = cookieOf(signedIn);
    assert.partialDeepStrictEqual(await signedIn.json(), { appAdmin: true });
  });

  const emailOf = (who: string) => who + '@example.test';
  const registration = (who: string) => ({ name: who, email: emailOf(who), password });
  async function register(who: string) {
    const response = await send('POST', '/auth/register', registration(who), '');
    assert.equal(response.status, 201);
    const account = (await response.json()) as Account;
    return { account, cookie: cookieOf(response) };
  }
  const make = (cookie: string, place?: unknown) =>
    send('POST', '/yards', { document: fixture(), ...(place !== undefined && { place }) }, cookie);
  async function made(cookie: string, place?: unknown): Promise<StoredYard> {
    const response = await make(cookie, place);
    assert.equal(response.status, 201);
    return (await response.json()) as StoredYard;
  }
  /** Decides on the yard as it is now. */
  const decideWith = async (id: string, decision: object, cookie = appAdminCookie) => {
    const read = await send('GET', '/admin/yards/' + id, undefined, appAdminCookie);
    const { status: from = 'PENDING', decidedAt = null } = read.ok ? ((await read.json()) as AdminYard) : {};
    return send('PUT', '/admin/yards/' + id, { from, decidedAt, ...decision }, cookie);
  };
  const decide = (id: string, status: string, cookie = appAdminCookie) =>
    decideWith(id, { status, note: null }, cookie);
  const code = async (response: Response) => ((await response.json()) as ApiError).error.code;
  const waiting = async (status = 'PENDING') => {
    const listed = await send('GET', '/admin/yards?limit=100&status=' + status, undefined, appAdminCookie);
    return (await listed.json()) as AdminYardPage;
  };

  test('a new account creates a yard that waits until it is approved', async () => {
    assert.equal((await make('')).status, 401);
    const { account, cookie } = await register('fictional-applicant');
    const place = { address: '  вул. Вигадана, 1 ', point: { lat: 49.5, lng: 24 } };
    const yard = await made(cookie, place);
    const stored = { address: 'вул. Вигадана, 1', point: { lat: 49.5, lng: 24 } };
    assert.partialDeepStrictEqual(yard, { review: 'PENDING', role: 'ADMIN', viewer: false, place: stored });

    const refused = await send('POST', `/yards/${yard.id}/invitations`, {}, cookie);
    assert.equal(refused.status, 409);
    assert.equal(await code(refused), 'yard_pending');

    const { items, total } = await waiting();
    assert.equal(total, 1);
    assert.partialDeepStrictEqual(items, [
      { id: yard.id, status: 'PENDING', creator: { username: account.username, name: account.name }, ...stored },
    ]);
    assert.equal((await decide(yard.id, 'APPROVED')).status, 200);
    assert.equal((await send('POST', `/yards/${yard.id}/invitations`, {}, cookie)).status, 201);
    // An approved yard is not rejected at once, and a late decision on the waiting one is refused.
    assert.equal((await decide(yard.id, 'REJECTED')).status, 400);
    assert.equal(
      (await decideWith(yard.id, { status: 'REJECTED', note: null, from: 'PENDING', decidedAt: null })).status,
      404,
    );
  });

  test('a rejected yard can be sent again, and three may wait at once', async () => {
    const { cookie } = await register('fictional-eager');
    const first = await made(cookie);
    await made(cookie);
    await made(cookie);
    const fourth = await make(cookie);
    assert.equal(fourth.status, 409);
    assert.equal(await code(fourth), 'yard_limit');

    assert.equal((await decide(first.id, 'REJECTED')).status, 200);
    const replacement = await made(cookie);
    const resubmit = () => send('POST', `/yards/${first.id}/review`, {}, cookie);
    assert.equal(await code(await resubmit()), 'yard_limit');
    assert.equal((await waiting('REJECTED')).items.length, 1);
    assert.equal((await decide(replacement.id, 'APPROVED')).status, 200);
    assert.deepEqual(await (await resubmit()).json(), { review: 'PENDING' });
    assert.equal((await waiting()).total, 3);
    // Sending an approved yard changes nothing.
    const kept = await send('POST', `/yards/${replacement.id}/review`, {}, cookie);
    assert.deepEqual(await kept.json(), { review: 'APPROVED' });
  });

  test('concurrent creates stop at three waiting yards', async () => {
    const { cookie } = await register('fictional-parallel');
    const results = await Promise.all(Array.from({ length: 5 }, () => make(cookie)));
    assert.deepEqual(results.map((response) => response.status).sort(), [201, 201, 201, 409, 409]);
  });

  test('the queue of waiting yards is bounded', async () => {
    const { cookie } = await register('fictional-late');
    await db.query(
      "INSERT INTO yards (id, name, revision, updated_at) SELECT gen_random_uuid(), 'queued', 1, now() FROM generate_series(1, 100)",
    );
    assert.equal((await make(cookie)).status, 429);
  });

  test('the yard of an application administrator needs no review', async () => {
    assert.partialDeepStrictEqual(await made(appAdminCookie), { review: 'APPROVED' });
    assert.equal((await waiting()).total, 0);
  });

  test('an application administrator administers any yard, and parks only where it lives', async () => {
    const { cookie } = await register('fictional-owner');
    const yard = await made(cookie);
    const path = '/yards/' + yard.id;
    const read = await send('GET', path, undefined, appAdminCookie);
    assert.partialDeepStrictEqual(await read.json(), { id: yard.id, role: 'ADMIN', viewer: true });
    for (const part of ['/parking', '/scene', '/photo', '/search', '/join-requests']) {
      assert.equal((await send('GET', path + part, undefined, appAdminCookie)).status, 200, part);
    }
    assert.equal((await send('GET', '/yards/' + MISSING, undefined, appAdminCookie)).status, 404);
    for (const [method, part, body] of [
      ['POST', '/cars', { label: 'x', size: 'small' }],
      ['PUT', '/contact', { phone: null, share: false }],
      ['POST', '/parking', { id: randomUUID(), carId: null, x: 1, y: 1, headingDeg: 0 }],
    ] as const) {
      assert.equal((await send(method, path + part, body, appAdminCookie)).status, 404, method + part);
    }
    const saved = await send('PUT', path, { revision: 1, document: yard.document }, appAdminCookie);
    assert.partialDeepStrictEqual(await saved.json(), { revision: 2, role: 'ADMIN' });
    const place = { address: 'Fictional street 2', point: null };
    assert.equal((await send('PUT', path + '/place', place, appAdminCookie)).status, 200);
    assert.equal((await decide(yard.id, 'APPROVED')).status, 200);
    assert.equal((await send('PUT', path + '/search', { listed: true, address: true }, appAdminCookie)).status, 200);
    assert.equal((await send('POST', path + '/invitations', {}, appAdminCookie)).status, 201);
    // The creator of one yard sees nothing of another.
    const other = await register('fictional-stranger');
    assert.equal((await send('GET', path, undefined, other.cookie)).status, 404);
    assert.equal((await send('PUT', path + '/place', place, other.cookie)).status, 404);
    const listed = await send('GET', '/yards', undefined, appAdminCookie);
    assert.ok(!((await listed.json()) as YardPage).items.some((item) => item.id === yard.id));
  });

  test('only an application administrator deletes a yard, with everything in it', async () => {
    const owner = await register('fictional-deleted');
    const kept = await made(owner.cookie);
    const response = await send('POST', '/yards', { document: fixture('demo') }, owner.cookie);
    const yard = (await response.json()) as StoredYard;
    assert.equal((await decide(yard.id, 'APPROVED')).status, 200);
    const path = `/yards/${yard.id}`;
    await send('POST', path + '/invitations', {}, owner.cookie);
    const added = await send('POST', path + '/cars', { label: 'Fictional', size: 'small' }, owner.cookie);
    const [car] = ((await added.json()) as ParkingState).cars;
    const parked = await send(
      'POST',
      path + '/parking',
      { id: randomUUID(), carId: car!.id, x: 4.25, y: 3, headingDeg: 180 },
      owner.cookie,
    );
    assert.equal(parked.status, 200, await parked.clone().text());

    const remove = (id: string, who: string) => send('DELETE', '/admin/yards/' + id, undefined, who);
    assert.equal((await remove(yard.id, '')).status, 401);
    assert.equal((await remove(yard.id, owner.cookie)).status, 403);
    assert.equal((await remove(yard.id, appAdminCookie)).status, 204);
    assert.equal((await remove(yard.id, appAdminCookie)).status, 404);
    assert.equal((await send('GET', path, undefined, owner.cookie)).status, 404);
    for (const table of ['memberships', 'layout_versions', 'cars', 'parking_sessions', 'invitations']) {
      const { rows } = await db.query(`SELECT count(*)::int AS n FROM ${table} WHERE yard_id = $1`, [yard.id]);
      assert.equal(rows[0].n, 0, table);
    }
    assert.equal((await send('GET', '/yards/' + kept.id, undefined, owner.cookie)).status, 200);
    const all = await waiting('ALL');
    assert.deepEqual(
      all.items.map((item) => [item.id, item.members]),
      [[kept.id, 1]],
    );
  });

  test('only a yard or an application administrator moves a car', async () => {
    const owner = await register('fictional-mover');
    // The demo yard, where (4.25, 3) and (6.75, 3) are clear of everything.
    const response = await send('POST', '/yards', { document: fixture('demo') }, owner.cookie);
    const yard = (await response.json()) as StoredYard;
    await db.query("UPDATE yards SET review = 'APPROVED' WHERE id = $1", [yard.id]);
    const path = `/yards/${yard.id}`;
    const invited = await send('POST', path + '/invitations', {}, owner.cookie);
    const { token } = (await invited.json()) as InvitationLink;
    const joined = await send('POST', '/auth/join', { token, account: registration('fictional-parker') }, '');
    const resident = cookieOf(joined);
    const marksOf = async (response: Response) => ((await response.json()) as ParkingState).marks;
    const at = { x: 4.25, y: 3, headingDeg: 180 };
    const parked = await send('POST', path + '/parking', { id: randomUUID(), carId: null, ...at }, resident);
    assert.equal(parked.status, 200, await parked.clone().text());
    const [mark] = await marksOf(parked);
    assert.partialDeepStrictEqual(mark, { own: true, canMove: false });
    const move = (cookie: string, body: object, id = mark!.id) =>
      send('POST', `${path}/parking/${id}/move`, body, cookie);
    const to = { x: 6.75, y: 3, headingDeg: 0 };
    assert.equal((await move(resident, to)).status, 403);
    const stranger = await register('fictional-passer');
    assert.equal((await move(stranger.cookie, to)).status, 404);
    assert.equal((await move(owner.cookie, { ...to, x: 500 })).status, 422);
    assert.equal((await move(owner.cookie, { x: 6.75, y: 3 })).status, 400);

    const [moved] = await marksOf(await move(owner.cookie, to));
    assert.partialDeepStrictEqual(moved, { center: { x: 6.75, y: 3 }, headingDeg: 0, own: false, canMove: true });
    assert.equal(moved!.id, mark!.id);
    assert.equal((await move(owner.cookie, to, randomUUID())).status, 404);
    // The application administrator is not a member, and the mark stays with who made it.
    assert.equal((await move(appAdminCookie, at, moved!.id)).status, 200);
    const [kept] = await marksOf(await send('GET', path + '/parking', undefined, resident));
    assert.partialDeepStrictEqual(kept, { center: { x: 4.25, y: 3 }, own: true });
    const { rows } = await db.query('SELECT count(*)::int AS n FROM parking_sessions WHERE yard_id = $1', [yard.id]);
    assert.equal(rows[0].n, 3);
    // The id the resident had before the moves still takes the car away.
    const left = await send('POST', `${path}/parking/${mark!.id}/leave`, {}, resident);
    assert.deepEqual(await marksOf(left), []);
    assert.equal((await move(owner.cookie, to)).status, 404);
  });

  describe('joining a yard', () => {
    before(async () => {
      await restart();
      host = await register('fictional-join-host');
      otherHost = await register('fictional-join-other-host');
    });
    after(restart);

    type Owner = Awaited<ReturnType<typeof register>>;
    let host: Owner;
    let otherHost: Owner;
    /** Registration has one budget for everyone, and these tests use much of it. */
    async function restart() {
      await stopApi(api);
      api = await startApi(PORT, { SPGS_ANALYTICS_URL: 'http://127.0.0.1:3988' });
    }
    /** An approved yard, shown in the search unless asked otherwise. */
    async function listedYard(owner: Owner, search: YardSearch | null = { listed: true, address: false }) {
      const yard = await made(owner.cookie, { address: 'Fictional street 1', point: { lat: 1, lng: 2 } });
      assert.equal((await decide(yard.id, 'APPROVED')).status, 200);
      if (search) assert.equal((await send('PUT', `/yards/${yard.id}/search`, search, owner.cookie)).status, 200);
      return { ...yard, owner };
    }
    const found = async (cookie: string, query = 'yard', after?: string) => {
      const params = new URLSearchParams({ query, ...(after && { after }) });
      const response = await send('GET', '/yards/directory?' + params, undefined, cookie);
      assert.equal(response.status, 200, await response.clone().text());
      return (await response.json()) as DirectoryPage;
    };
    const ask = (yardId: string, cookie: string) => send('POST', `/yards/${yardId}/join-requests`, {}, cookie);
    const requests = (yardId: string, cookie: string) =>
      send('GET', `/yards/${yardId}/join-requests`, undefined, cookie);
    const answer = async (yardId: string, userId: string, status: string, cookie: string, at?: string) => {
      // The time the request was made, as its list shows it.
      const { rows } = await db.query('SELECT requested_at FROM join_requests WHERE yard_id = $1 AND user_id = $2', [
        yardId,
        userId,
      ]);
      const requestedAt = at ?? rows[0]?.requested_at.toISOString() ?? new Date().toISOString();
      return send('PUT', `/yards/${yardId}/join-requests/${userId}`, { status, requestedAt }, cookie);
    };

    test('the search shows only yards that are turned on, by name, with the address only when shown', async () => {
      const hidden = await listedYard(host, null);
      const shown = await listedYard(host);
      const { cookie } = await register('fictional-join-seeker');
      const name = shown.document.yard.name;
      const fragment = name.slice(1, 5).toUpperCase();
      const page = await found(cookie, fragment);
      assert.deepEqual(page, { items: [{ id: shown.id, name, address: null, state: 'none' }], nextAfter: null });
      assert.deepEqual((await found(cookie, '%%')).items, []);
      assert.deepEqual((await found(cookie, '__')).items, []);
      for (const query of ['', 'a', ' a ', 'x'.repeat(121)]) {
        const response = await send('GET', '/yards/directory?query=' + encodeURIComponent(query), undefined, cookie);
        assert.equal(response.status, 400, query);
      }
      assert.equal((await send('GET', '/yards/directory?query=yard', undefined, '')).status, 401);
      assert.equal((await ask(hidden.id, cookie)).status, 404);
      assert.equal((await ask(MISSING, cookie)).status, 404);

      const search = `/yards/${shown.id}/search`;
      assert.equal((await send('PUT', search, { listed: true, address: true }, cookie)).status, 404);
      assert.equal((await send('PUT', search, { listed: 'yes', address: true }, shown.owner.cookie)).status, 400);
      assert.equal((await send('PUT', search, { listed: true, address: true }, shown.owner.cookie)).status, 200);
      assert.deepEqual((await found(cookie, fragment)).items[0]?.address, 'Fictional street 1');
      assert.equal((await send('PUT', search, { listed: false, address: true }, shown.owner.cookie)).status, 200);
      assert.deepEqual((await found(cookie, fragment)).items, []);
      assert.equal((await ask(shown.id, cookie)).status, 404);

      const waitingYard = await made(shown.owner.cookie);
      const early = await send(
        'PUT',
        `/yards/${waitingYard.id}/search`,
        { listed: true, address: false },
        shown.owner.cookie,
      );
      assert.equal(early.status, 409);
      assert.equal(await code(early), 'yard_pending');
    });

    test('a person asks to join, the yard administrator approves, and the person is a resident', async () => {
      const yard = await listedYard(host);
      const other = await listedYard(otherHost);
      const { cookie, account } = await register('fictional-join-guest');
      assert.deepEqual(await (await ask(yard.id, cookie)).json(), { state: 'waiting' });
      assert.deepEqual(await (await ask(yard.id, cookie)).json(), { state: 'waiting' });
      assert.equal((await send('GET', '/yards/' + yard.id, undefined, cookie)).status, 404);

      const listed = (await (await requests(yard.id, yard.owner.cookie)).json()) as JoinRequestPage;
      assert.equal(listed.pending, 1);
      assert.partialDeepStrictEqual(listed.items, [{ userId: account.id, username: emailOf('fictional-join-guest') }]);
      // Neither the person who asks nor the administrator of another yard sees or decides.
      for (const who of [cookie, other.owner.cookie]) {
        assert.equal((await requests(yard.id, who)).status, 404);
        assert.equal((await answer(yard.id, account.id, 'APPROVED', who)).status, 404);
      }
      assert.equal((await answer(other.id, account.id, 'APPROVED', other.owner.cookie)).status, 404);
      assert.equal((await answer(yard.id, account.id, 'PENDING', yard.owner.cookie)).status, 400);

      assert.equal((await answer(yard.id, account.id, 'APPROVED', yard.owner.cookie)).status, 204);
      assert.equal((await answer(yard.id, account.id, 'REJECTED', yard.owner.cookie)).status, 404);
      const joined = await send('GET', '/yards/' + yard.id, undefined, cookie);
      assert.partialDeepStrictEqual(await joined.json(), { role: 'RESIDENT' });
      assert.deepEqual(await (await ask(yard.id, cookie)).json(), { state: 'member' });
      // A resident does not decide.
      assert.equal((await requests(yard.id, cookie)).status, 403);
      assert.equal((await answer(yard.id, account.id, 'APPROVED', cookie)).status, 403);
    });

    test('an invitation closes a waiting request, and the list is paged', async () => {
      const yard = await listedYard(host);
      const invited = await register('fictional-join-invited');
      const other = await register('fictional-join-also');
      await ask(yard.id, invited.cookie);
      await ask(yard.id, other.cookie);
      const path = `/yards/${yard.id}/join-requests?limit=1`;
      const first = (await (await send('GET', path, undefined, host.cookie)).json()) as JoinRequestPage;
      assert.equal(first.items.length, 1);
      assert.equal(first.pending, 2);
      const next = await send('GET', path + '&after=' + first.nextAfter, undefined, host.cookie);
      assert.equal(((await next.json()) as JoinRequestPage).nextAfter, null);

      const created = await send('POST', `/yards/${yard.id}/invitations`, {}, host.cookie);
      const { token } = (await created.json()) as InvitationLink;
      assert.equal((await send('POST', '/auth/join', { token, account: null }, invited.cookie)).status, 201);
      const left = (await (await requests(yard.id, host.cookie)).json()) as JoinRequestPage;
      assert.deepEqual(
        left.items.map((item) => item.userId),
        [other.account.id],
      );
      assert.equal((await answer(yard.id, invited.account.id, 'REJECTED', host.cookie)).status, 404);
    });

    test('an application administrator decides in any yard, also one where it lives', async () => {
      const yard = await listedYard(host);
      const first = await register('fictional-join-first');
      const second = await register('fictional-join-second');
      await ask(yard.id, first.cookie);
      await ask(yard.id, second.cookie);
      assert.equal((await requests(yard.id, appAdminCookie)).status, 200);
      assert.equal((await answer(yard.id, first.account.id, 'APPROVED', appAdminCookie)).status, 204);
      await db.query(
        `INSERT INTO memberships (yard_id, user_id, role)
         SELECT $1, id, 'RESIDENT' FROM users WHERE username = $2`,
        [yard.id, appAdmin.username],
      );
      assert.equal((await answer(yard.id, second.account.id, 'APPROVED', appAdminCookie)).status, 204);
    });

    test('a rejected person asks again after a day, and five requests may wait at once', async () => {
      const yards = [];
      for (let i = 0; i < 6; i++) yards.push(await listedYard(host));
      const [first, ...rest] = yards as [(typeof yards)[number], ...typeof yards];
      const { cookie, account } = await register('fictional-join-eager');
      await ask(first.id, cookie);
      assert.equal((await answer(first.id, account.id, 'REJECTED', first.owner.cookie)).status, 204);
      assert.equal((await found(cookie)).items.find((item) => item.id === first.id)?.state, 'rejected');
      const soon = await ask(first.id, cookie);
      assert.equal(soon.status, 409);
      assert.equal(await code(soon), 'join_wait');
      await db.query("UPDATE join_requests SET decided_at = now() - interval '25 hours'");
      const before = new Date(0).toISOString();
      assert.deepEqual(await (await ask(first.id, cookie)).json(), { state: 'waiting' });
      // A late decision on the earlier request does not touch the new one.
      assert.equal((await answer(first.id, account.id, 'REJECTED', first.owner.cookie, before)).status, 404);
      assert.equal((await answer(first.id, account.id, 'REJECTED', first.owner.cookie, 'yesterday')).status, 400);

      // The sixth at the same moment as the others is refused, not stored.
      const results = await Promise.all(rest.map((yard) => ask(yard.id, cookie)));
      assert.deepEqual(results.map((response) => response.status).sort(), [200, 200, 200, 200, 409]);
      assert.equal(await code(results.find((response) => response.status === 409)!), 'join_limit');
    });

    test('searches of one account are limited', async () => {
      const { cookie } = await register('fictional-join-restless');
      const statuses = [];
      for (let i = 0; i < 40; i++) {
        statuses.push((await send('GET', '/yards/directory?query=yard', undefined, cookie)).status);
      }
      assert.ok(statuses.includes(429));
      const other = await register('fictional-join-calm');
      assert.deepEqual((await found(other.cookie)).items, []);
    });
  });

  test('an address and a point are optional, bounded and stored by the yard administrator', async () => {
    const { cookie } = await register('fictional-mapper');
    const yard = await made(cookie);
    assert.deepEqual(yard.place, { address: null, point: null });
    const put = (body: unknown) => send('PUT', `/yards/${yard.id}/place`, body, cookie);
    for (const wrong of [
      { address: 'x'.repeat(201), point: null },
      { address: 'a\u202eb', point: null },
      { address: 5, point: null },
      { address: null, point: { lat: 91, lng: 0 } },
      { address: null, point: { lat: 0, lng: 181 } },
      { address: null, point: { lat: '1', lng: 0 } },
      { address: null, point: { lat: 1 } },
      { address: null },
    ]) {
      assert.equal((await put(wrong)).status, 400, JSON.stringify(wrong));
    }
    assert.equal((await make(cookie, { address: null, point: { lat: 100, lng: 0 } })).status, 400);
    const saved = await put({ address: '   ', point: { lat: -90, lng: 180 } });
    assert.deepEqual(await saved.json(), { address: null, point: { lat: -90, lng: 180 } });
    const read = await send('GET', '/yards/' + yard.id, undefined, cookie);
    assert.partialDeepStrictEqual(await read.json(), { place: { address: null, point: { lat: -90, lng: 180 } } });
  });

  test('administration is closed to guests, other accounts and yard administrators', async () => {
    const { cookie } = await register('fictional-outsider');
    const yard = await made(cookie);
    for (const [who, status] of [
      ['', 401],
      [cookie, 403],
      [adminCookie, 403],
    ] as const) {
      for (const path of ['/admin/yards', '/admin/summary', '/admin/users']) {
        assert.equal((await send('GET', path, undefined, who)).status, status, path);
      }
      assert.equal((await decide(yard.id, 'APPROVED', who)).status, status);
    }
    const foreign = await send(
      'PUT',
      '/admin/yards/' + yard.id,
      { status: 'APPROVED', note: null, from: 'PENDING', decidedAt: null },
      appAdminCookie,
      'http://other.test',
    );
    assert.equal(foreign.status, 403);
    assert.equal((await waiting()).total, 1);
    assert.equal((await decide(MISSING, 'APPROVED')).status, 404);
    for (const status of ['ALL', 'NONE', 'approved']) {
      assert.equal((await decide(yard.id, status)).status, 400);
    }
    assert.equal((await send('GET', '/admin/yards?status=NONE', undefined, appAdminCookie)).status, 400);
  });

  test('a decision can be taken back, and a rejection carries its reason to the creator', async () => {
    const { cookie } = await register('fictional-undone');
    const yard = await made(cookie);
    const put = (body: object) => decideWith(yard.id, body);
    const own = async () => (await (await send('GET', '/yards/' + yard.id, undefined, cookie)).json()) as StoredYard;
    const requestedAt = (await waiting()).items[0]!.requestedAt;

    for (const wrong of [
      { status: 'APPROVED' },
      { status: 'APPROVED', note: 'why' },
      { status: 'REJECTED', note: 'x'.repeat(301) },
      { status: 'REJECTED', note: 'disguised \u202e' },
    ]) {
      assert.equal((await put(wrong)).status, 400, JSON.stringify(wrong));
    }
    assert.equal((await put({ status: 'PENDING', note: null })).status, 400);
    assert.equal((await put({ status: 'REJECTED', note: '  Draw the\nentrance ' })).status, 200);
    assert.partialDeepStrictEqual(await own(), { review: 'REJECTED', reviewNote: 'Draw the\nentrance' });

    // Back in the queue at its old place, without the reason.
    const back = await put({ status: 'PENDING', note: null });
    assert.partialDeepStrictEqual(await back.json(), { status: 'PENDING', note: null, decidedAt: null, requestedAt });

    assert.equal((await put({ status: 'APPROVED', note: null })).status, 200);
    const invited = await send('POST', `/yards/${yard.id}/invitations`, {}, cookie);
    const { token } = (await invited.json()) as { token: string };
    await send('PUT', `/yards/${yard.id}/search`, { listed: true, address: false }, cookie);
    assert.equal((await put({ status: 'PENDING', note: null })).status, 200);
    assert.equal((await send('POST', `/yards/${yard.id}/invitations`, {}, cookie)).status, 409);
    const guest = { token, account: registration('fictional-too-late') };
    assert.equal((await send('POST', '/auth/join', guest, '')).status, 404);
    const found = await send(
      'GET',
      '/yards/directory?query=' + encodeURIComponent(yard.document.yard.name),
      undefined,
      cookie,
    );
    assert.deepEqual(((await found.json()) as { items: unknown[] }).items, []);
    assert.partialDeepStrictEqual(await own(), { review: 'PENDING', role: 'ADMIN' });
  });

  test('a decision made from an old list does not replace the one of another administrator', async () => {
    const { cookie } = await register('fictional-two-admins');
    const yard = await made(cookie);
    const seen = { from: 'PENDING', decidedAt: null };
    const rejection = { status: 'REJECTED', note: 'No entrance' };
    const rejected = (await (await decideWith(yard.id, { ...rejection, ...seen })).json()) as AdminYard;
    const late = (decision: object) => decideWith(yard.id, { status: 'APPROVED', note: null, ...decision });
    assert.equal((await late(seen)).status, 404);
    assert.partialDeepStrictEqual((await waiting('REJECTED')).items, [{ id: yard.id, note: 'No entrance' }]);
    // Rejected again since then: the earlier rejection is not the one on the screen.
    assert.equal((await decide(yard.id, 'PENDING')).status, 200);
    assert.equal((await decideWith(yard.id, rejection)).status, 200);
    assert.equal((await late({ from: 'REJECTED', decidedAt: rejected.decidedAt })).status, 404);
    assert.equal((await late({ from: 'REJECTED', decidedAt: 'yesterday' })).status, 400);
    assert.equal((await late({})).status, 200);
  });

  test('only who can send a yard again reads why it was rejected', async () => {
    const owner = await register('fictional-reason-owner');
    const resident = await register('fictional-reason-resident');
    const yard = await made(owner.cookie);
    await db.query("INSERT INTO memberships (yard_id, user_id, role) VALUES ($1, $2, 'RESIDENT')", [
      yard.id,
      resident.account.id,
    ]);
    assert.equal((await decideWith(yard.id, { status: 'REJECTED', note: 'Private reason' })).status, 200);
    const noteFor = async (cookie: string) =>
      ((await (await send('GET', '/yards/' + yard.id, undefined, cookie)).json()) as StoredYard).reviewNote;
    assert.equal(await noteFor(owner.cookie), 'Private reason');
    assert.equal(await noteFor(appAdminCookie), 'Private reason');
    assert.equal(await noteFor(resident.cookie), null);
  });

  test('yards are found by name, address and administrator, and every page continues the last', async () => {
    const lada = await register('fictional-lada');
    const oles = await register('fictional-oles');
    const first = await made(lada.cookie, { address: 'вул. Вигадана, 100%', point: null });
    const second = await made(oles.cookie);
    const third = await made(oles.cookie);
    await db.query("UPDATE yards SET name = 'Їжаковий' WHERE id = $1", [first.id]);
    await db.query("UPDATE yards SET name = 'Яблуневий' WHERE id = ANY($1)", [[second.id, third.id]]);
    const list = async (query: Record<string, string>) => {
      const response = await send('GET', '/admin/yards?' + new URLSearchParams(query), undefined, appAdminCookie);
      assert.equal(response.status, 200);
      return (await response.json()) as AdminYardPage;
    };
    const ids = async (query: Record<string, string>) => (await list(query)).items.map((item) => item.id).sort();
    assert.deepEqual(await ids({ status: 'ALL', query: 'їЖАК' }), [first.id]);
    assert.deepEqual(await ids({ status: 'ALL', query: '100%' }), [first.id]);
    assert.deepEqual(await ids({ status: 'ALL', query: '%' }), [first.id]);
    assert.deepEqual(await ids({ status: 'ALL', query: 'OLES@' }), [second.id, third.id].sort());
    assert.deepEqual(await ids({ status: 'APPROVED', query: 'їжак' }), []);

    // The Ukrainian alphabet, and two equal names with different ids.
    const all = await list({ status: 'ALL' });
    assert.deepEqual(
      all.items.map((item) => item.name),
      ['Їжаковий', 'Яблуневий', 'Яблуневий'],
    );
    assert.equal(all.items[0]!.sketch?.boundary.length, fixture().yard.boundary.vertices.length);
    for (const status of ['ALL', 'PENDING']) {
      const seen: string[] = [];
      let after: string | null = null;
      do {
        const page: AdminYardPage = await list({ status, limit: '1', ...(after && { after }) });
        assert.equal(page.total, 3);
        seen.push(...page.items.map((item) => item.id));
        after = page.nextAfter;
      } while (after);
      assert.deepEqual(seen.sort(), [first.id, second.id, third.id].sort(), status);
    }
    const newest = await list({ status: 'PENDING' });
    assert.equal(newest.items.at(-1)!.id, first.id);
    assert.equal((await send('GET', '/admin/yards?after=' + MISSING, undefined, appAdminCookie)).status, 404);
  });

  test('a yard that lost its administrator is listed, and gets a new one', async () => {
    const owner = await register('fictional-leaving');
    const heir = await register('fictional-heir');
    const yard = await made(owner.cookie);
    const read = async (path: string) => (await send('GET', path, undefined, appAdminCookie)).json();
    assert.partialDeepStrictEqual(await read('/admin/users/' + owner.account.id), {
      cars: 0,
      yards: [{ id: yard.id, role: 'ADMIN', onlyAdmin: true }],
    });
    assert.equal((await send('DELETE', '/admin/users/' + owner.account.id, undefined, appAdminCookie)).status, 204);
    assert.partialDeepStrictEqual(await read('/admin/yards?status=NO_ADMIN'), {
      total: 1,
      items: [{ id: yard.id, admins: [], creator: null }],
    });
    assert.partialDeepStrictEqual(await read('/admin/summary'), { withoutAdmin: 1 });

    const path = `/admin/yards/${yard.id}/admins`;
    const appoint = (username: unknown, who = appAdminCookie) => send('POST', path, { username }, who);
    assert.equal((await appoint(heir.account.username, heir.cookie)).status, 403);
    assert.equal((await appoint('nobody@example.test')).status, 404);
    assert.equal((await appoint(null)).status, 400);
    const appointed = await appoint(heir.account.username);
    assert.partialDeepStrictEqual(await appointed.json(), { admins: [{ id: heir.account.id }], members: 1 });
    const members = await send('GET', `/yards/${yard.id}/members`, undefined, heir.cookie);
    assert.deepEqual(await members.json(), {
      items: [
        { id: heir.account.id, name: 'fictional-heir', username: heir.account.username, role: 'ADMIN', phone: null },
      ],
    });

    const dismiss = () => send('DELETE', `${path}/${heir.account.id}`, undefined, appAdminCookie);
    assert.partialDeepStrictEqual(await (await dismiss()).json(), { admins: [], members: 1 });
    assert.equal((await dismiss()).status, 404);

    // The sign-in name passes to somebody else, and the id still means the same person.
    await db.query("UPDATE users SET username = 'moved@example.test', email = 'moved@example.test' WHERE id = $1", [
      heir.account.id,
    ]);
    await register('fictional-heir');
    const again = await send('POST', path, { userId: heir.account.id }, appAdminCookie);
    assert.partialDeepStrictEqual(await again.json(), { admins: [{ id: heir.account.id }] });
    for (const wrong of [{ userId: 'x' }, { userId: null }, { userId: MISSING, username: 'a@example.test' }]) {
      assert.equal((await send('POST', path, wrong, appAdminCookie)).status, 400);
    }
    assert.equal((await send('POST', path, { userId: MISSING }, appAdminCookie)).status, 404);
    await dismiss();
    // A resident does not see who else lives there.
    assert.equal((await send('GET', `/yards/${yard.id}/members`, undefined, heir.cookie)).status, 403);
  });

  test('a new password ends the sessions, and never replaces the one of an administrator', async () => {
    const { account, cookie } = await register('fictional-forgetful');
    const reset = (id: string, who = appAdminCookie) => send('POST', `/admin/users/${id}/password`, {}, who);
    assert.equal((await reset(account.id, cookie)).status, 403);
    assert.equal((await reset(MISSING)).status, 404);
    const { rows } = await db.query('SELECT id FROM users WHERE username = $1', [appAdmin.username]);
    assert.equal((await reset(rows[0].id)).status, 403);

    const response = await reset(account.id);
    assert.equal(response.status, 200);
    const { password: next } = (await response.json()) as { password: string };
    assert.match(next, /^(?:[a-z2-9]{4}-){3}[a-z2-9]{4}$/);
    assert.equal((await send('GET', '/yards', undefined, cookie)).status, 401);
    const signIn = (password: string) => send('POST', '/auth/sign-in', { username: account.username, password }, '');
    assert.equal((await signIn(password)).status, 401);
    assert.equal((await signIn(next)).status, 200);
  });

  test('an application administrator changes and deletes an account, and nobody else does', async () => {
    const owner = await register('fictional-landlord');
    const renamed = await register('fictional-renamed');
    const user = (id: string) => '/admin/users/' + id;
    const change = (id: string, body: unknown, who = appAdminCookie) => send('PUT', user(id), body, who);
    const remove = (id: string, who = appAdminCookie) => send('DELETE', user(id), undefined, who);
    const id = renamed.account.id;
    const next = { name: 'New Name', email: 'Fictional-Moved@example.test' };
    assert.equal((await change(id, next, '')).status, 401);
    assert.equal((await change(id, next, owner.cookie)).status, 403);
    assert.equal((await remove(id, owner.cookie)).status, 403);
    for (const wrong of [{ name: '', email: null }, { name: 'x', email: 'no' }, { name: 'x' }]) {
      assert.equal((await change(id, wrong)).status, 400, JSON.stringify(wrong));
    }
    const taken = await change(id, { name: 'x', email: emailOf('fictional-landlord') });
    assert.equal(taken.status, 409);
    assert.equal(await code(taken), 'account_conflict');
    const changed = await change(id, next);
    assert.partialDeepStrictEqual(await changed.json(), { name: 'New Name', username: 'fictional-moved@example.test' });
    const signIn = await send('POST', '/auth/sign-in', { username: 'fictional-moved@example.test', password }, '');
    assert.equal(signIn.status, 200);
    // An account with an email cannot lose it, and nothing else of such a change is stored.
    assert.equal((await change(id, { name: 'No Email', email: null })).status, 400);
    const users = await send('GET', '/admin/users?limit=100', undefined, appAdminCookie);
    const row = ((await users.json()) as AdminUserPage).items.find((item) => item.id === id);
    assert.partialDeepStrictEqual(row, { name: 'New Name', email: 'fictional-moved@example.test' });
    assert.equal((await change(MISSING, next)).status, 404);
    assert.equal((await remove(MISSING)).status, 404);

    const { rows } = await db.query('SELECT id FROM users WHERE username = $1', [appAdmin.username]);
    assert.equal((await remove(rows[0].id)).status, 403);

    const response = await send('POST', '/yards', { document: fixture('demo') }, owner.cookie);
    const yard = (await response.json()) as StoredYard;
    assert.equal((await decide(yard.id, 'APPROVED')).status, 200);
    const path = `/yards/${yard.id}`;
    const added = await send('POST', path + '/cars', { label: 'Fictional', size: 'small' }, owner.cookie);
    const [car] = ((await added.json()) as ParkingState).cars;
    const at = { id: randomUUID(), carId: car!.id, x: 4.25, y: 3, headingDeg: 180 };
    assert.equal((await send('POST', path + '/parking', at, owner.cookie)).status, 200);
    assert.equal((await remove(owner.account.id)).status, 204);
    assert.equal((await send('GET', path, undefined, owner.cookie)).status, 401);
    const left = await send('GET', path + '/parking', undefined, appAdminCookie);
    assert.deepEqual(((await left.json()) as ParkingState).marks, []);
    const history = await db.query(
      'SELECT car_id, reported_by_id, ended_at IS NOT NULL AS ended FROM parking_sessions WHERE yard_id = $1',
      [yard.id],
    );
    assert.deepEqual(history.rows, [{ car_id: null, reported_by_id: null, ended: true }]);
    const cars = await db.query('SELECT count(*)::int AS n FROM cars WHERE yard_id = $1', [yard.id]);
    assert.equal(cars.rows[0].n, 0);
  });

  test('the summary counts yards, and the list of users names accounts', async () => {
    const { cookie } = await register('fictional-counted');
    await made(cookie);
    const { rows } = await db.query('SELECT count(*)::int AS accounts FROM users');
    const summary = await send('GET', '/admin/summary', undefined, appAdminCookie);
    assert.deepEqual(await summary.json(), {
      pending: 1,
      yards: 1,
      withoutAdmin: 0,
      accounts: rows[0].accounts,
    });

    const first = await send('GET', '/admin/users?limit=1', undefined, appAdminCookie);
    const page = (await first.json()) as AdminUserPage;
    assert.deepEqual(Object.keys(page.items[0]!).sort(), [
      'appAdmin',
      'cars',
      'email',
      'id',
      'name',
      'username',
      'yards',
    ]);
    assert.equal(page.total, rows[0].accounts);
    const second = await send('GET', '/admin/users?limit=100&after=' + page.nextAfter, undefined, appAdminCookie);
    assert.equal(((await second.json()) as AdminUserPage).items.length + 1, rows[0].accounts);
    assert.equal((await send('GET', '/admin/users?status=PENDING', undefined, appAdminCookie)).status, 400);
  });

  test('a registered account signs in by its email', async () => {
    const answered = await send(
      'POST',
      '/auth/register',
      { name: '  Вигадана Особа ', email: ' Fictional.Person@Example.TEST ', password },
      '',
    );
    assert.equal(answered.status, 201);
    const account = (await answered.json()) as Account;
    assert.partialDeepStrictEqual(account, { username: 'fictional.person@example.test', name: 'Вигадана Особа' });
    const signedIn = await send('POST', '/auth/sign-in', { username: account.username, password }, '');
    assert.equal(signedIn.status, 200);
  });

  test('a registration needs a readable name, an email and a long password', async () => {
    const valid = registration('fictional-invalid');
    for (const wrong of [
      { ...valid, name: '  ' },
      { ...valid, name: 'x'.repeat(61) },
      { ...valid, name: 'Fictional\u202eName' },
      { ...valid, email: 'fictional-invalid' },
      { ...valid, email: 'fictional @example.test' },
      { ...valid, email: 'x'.repeat(250) + '@example.test' },
      { ...valid, password: 'short' },
      { ...valid, password: '123456789' },
      { username: 'fictional-invalid', password },
    ]) {
      assert.equal((await send('POST', '/auth/register', wrong, '')).status, 400, JSON.stringify(wrong));
    }
    assert.equal((await db.query("SELECT 1 FROM users WHERE username LIKE 'fictional-invalid%'")).rowCount, 0);
  });

  test('ten characters are enough for a password, and a taken email is refused', async () => {
    const short = { ...registration('fictional-ten'), password: '1234567890' };
    assert.equal((await send('POST', '/auth/register', short, '')).status, 201);
    const taken = await send('POST', '/auth/register', { ...short, email: emailOf('FICTIONAL-TEN') }, '');
    assert.equal(taken.status, 409);
  });

  test('an operator promotes an existing account without its password', async () => {
    const { account } = await register('fictional-promoted');
    assert.equal(await provision(['--admin', account.username], ''), 0);
    const { rows } = await db.query('SELECT is_admin FROM users WHERE id = $1', [account.id]);
    assert.deepEqual(rows, [{ is_admin: true }]);
    assert.notEqual(await provision(['--admin', 'fictional-nobody'], ''), 0);
  });

  describe('the own cabinet', () => {
    const at = { x: 4.25, y: 3, headingDeg: 180 };
    /**
     * Accounts outlive a test, so each one is new. Made directly, as registration spends the shared sign-in budget.
     * The password is the one of the application administrator.
     */
    async function fresh(who: string) {
      const id = randomUUID();
      const username = emailOf(`${who}-${id.slice(0, 8)}`);
      const token = randomBytes(32).toString('base64url');
      await db.query(
        `INSERT INTO users (id, username, email, name, password_hash)
         SELECT $1, $2, $2, $3, password_hash FROM users WHERE username = $4`,
        [id, username, who, appAdmin.username],
      );
      await db.query(
        "INSERT INTO login_sessions (digest, user_id, expires_at) VALUES ($1, $2, now() + interval '1 day')",
        [createHash('sha256').update(token).digest('hex'), id],
      );
      return { account: { id, username }, cookie: 'spgs_session=' + token };
    }
    async function resident(yardId: string, who: string) {
      const person = await fresh(who);
      await db.query("INSERT INTO memberships (yard_id, user_id, role) VALUES ($1, $2, 'RESIDENT')", [
        yardId,
        person.account.id,
      ]);
      return person;
    }
    async function parkedCar(yardId: string, cookie: string, label = 'Клен') {
      const added = await send('POST', `/yards/${yardId}/cars`, { label, size: 'medium' }, cookie);
      const carId = ((await added.json()) as ParkingState).cars[0]!.id;
      const parked = await send('POST', `/yards/${yardId}/parking`, { id: randomUUID(), carId, ...at }, cookie);
      assert.equal(parked.status, 200);
      return carId;
    }
    /** Sends a request that waits for a lock on the person, and lets `change` win the race. */
    async function overtaken(change: [sql: string, values: unknown[]][], request: () => Promise<Response>) {
      await db.query('BEGIN');
      try {
        for (const [sql, values] of change) await db.query(sql, values);
        const answer = request();
        for (let i = 0; ; i++) {
          const { rowCount } = await db.query('SELECT 1 FROM pg_locks WHERE NOT granted');
          if (rowCount) break;
          assert.ok(i < 200, 'The request did not wait for the lock');
          await sleep(20);
        }
        await db.query('COMMIT');
        return await answer;
      } catch (error) {
        await db.query('ROLLBACK');
        throw error;
      }
    }
    const demo = async (cookie: string) => {
      const response = await send('POST', '/yards', { document: fixture('demo') }, cookie);
      assert.equal(response.status, 201);
      return (await response.json()) as StoredYard;
    };
    const read = async <T>(path: string, cookie: string) => {
      const response = await send('GET', '/account/' + path, undefined, cookie);
      assert.equal(response.status, 200);
      return (await response.json()) as T;
    };

    test('every route is for the signed-in account', async () => {
      for (const path of ['yards', 'managed', 'cars', 'profile']) {
        assert.equal((await send('GET', '/account/' + path, undefined, '')).status, 401, path);
      }
      for (const [method, path] of [
        ['DELETE', '/account'],
        ['DELETE', '/account/yards/' + MISSING],
        ['DELETE', '/account/requests/' + MISSING],
        ['PUT', '/account/phone'],
        ['PUT', '/account/profile'],
        ['PUT', '/account/password'],
        ['PUT', `/account/yards/${MISSING}/share`],
      ] as const) {
        assert.equal((await send(method, path, {}, '')).status, 401, path);
      }
    });

    test('the yard with the own car comes first, with its free spaces and the number under the car', async () => {
      const olha = await fresh('fictional-olha');
      const first = await demo(olha.cookie);
      const second = await demo(olha.cookie);
      const carId = await parkedCar(first.id, olha.cookie);
      // The other one was saved later.
      await db.query("UPDATE yards SET updated_at = now() + interval '1 hour' WHERE id = $1", [second.id]);
      const { items, requests } = await read<OwnYards>('yards', olha.cookie);
      assert.deepEqual(
        items.map(({ id }) => id),
        [first.id, second.id],
      );
      assert.deepEqual(requests, []);
      const [yard] = items;
      const spaces = parkingSpaces(first.document.yard);
      assert.equal(yard!.spaces.length, spaces.length);
      assert.equal(yard!.sketch!.spaces.length, spaces.length);
      assert.equal(yard!.spaces.filter((state) => state === 'taken').length, 1);
      assert.partialDeepStrictEqual(yard!.own, [{ id: carId, label: 'Клен', fresh: true }]);
      assert.match(yard!.own[0]!.space!, /^\d+$/);
      assert.partialDeepStrictEqual(yard!.cars, [{ own: true, fresh: true }]);

      // After half a day nobody knows, and the car is no reason to open this yard.
      await db.query("UPDATE parking_sessions SET confirmed_at = now() - interval '13 hours'");
      const later = await read<OwnYards>('yards', olha.cookie);
      assert.equal(later.items[0]!.id, second.id);
      assert.equal(later.items[1]!.spaces.filter((state) => state === 'unknown').length, 1);

      const stranger = await fresh('fictional-stranger');
      assert.deepEqual((await read<OwnYards>('yards', stranger.cookie)).items, []);
      assert.equal((await send('DELETE', '/account/yards/' + first.id, {}, stranger.cookie)).status, 404);
    });

    test('a neighbour sees whose car is not theirs, and nothing that names the owner', async () => {
      const olha = await fresh('fictional-olha');
      const yard = await demo(olha.cookie);
      await parkedCar(yard.id, olha.cookie, 'Вигадана липа');
      const petro = await resident(yard.id, 'fictional-petro');
      const response = await read<OwnYards>('yards', petro.cookie);
      assert.partialDeepStrictEqual(response.items[0]!, { role: 'RESIDENT', pending: 0, own: [] });
      assert.equal(response.items[0]!.cars[0]!.own, false);
      assert.doesNotMatch(JSON.stringify(response), /Вигадана липа|fictional-olha/);
    });

    test('a request is listed and cancelled while it waits, and a refusal stays', async () => {
      const olha = await fresh('fictional-olha');
      const yard = await demo(olha.cookie);
      await decide(yard.id, 'APPROVED');
      await send('PUT', `/yards/${yard.id}/search`, { listed: true, address: false }, olha.cookie);
      const place = { address: 'вул. Прихована, 1', point: null };
      await send('PUT', `/yards/${yard.id}/place`, place, olha.cookie);
      const petro = await fresh('fictional-petro');
      const ask = () => send('POST', `/yards/${yard.id}/join-requests`, {}, petro.cookie);
      const cancel = () => send('DELETE', '/account/requests/' + yard.id, {}, petro.cookie);
      assert.equal((await cancel()).status, 404);
      await ask();
      const { requests } = await read<OwnYards>('yards', petro.cookie);
      assert.partialDeepStrictEqual(requests, [{ yardId: yard.id, state: 'waiting', address: null }]);
      assert.deepEqual(await read('managed', olha.cookie), {
        items: [{ id: yard.id, name: yard.document.yard.name, pending: 1 }],
      });
      assert.deepEqual(await read('managed', petro.cookie), { items: [] });
      assert.equal((await cancel()).status, 204);
      assert.deepEqual((await read<OwnYards>('yards', petro.cookie)).requests, []);

      await ask();
      const waits = await send('GET', `/yards/${yard.id}/join-requests`, undefined, olha.cookie);
      const { userId, requestedAt } = ((await waits.json()) as JoinRequestPage).items[0]!;
      const refusal = { status: 'REJECTED', requestedAt };
      assert.equal((await send('PUT', `/yards/${yard.id}/join-requests/${userId}`, refusal, olha.cookie)).status, 204);
      assert.partialDeepStrictEqual((await read<OwnYards>('yards', petro.cookie)).requests, [{ state: 'rejected' }]);
      // Cancelling a refusal would let the person ask again at once.
      assert.equal((await cancel()).status, 404);
      assert.equal(await code(await ask()), 'join_wait');
    });

    test('leaving takes the cars out, and an administrator removes only residents', async () => {
      const olha = await fresh('fictional-olha');
      const yard = await demo(olha.cookie);
      const petro = await resident(yard.id, 'fictional-petro');
      const iryna = await resident(yard.id, 'fictional-iryna');
      await parkedCar(yard.id, petro.cookie);
      const member = (id: string, cookie: string) => send('DELETE', `/yards/${yard.id}/members/${id}`, {}, cookie);
      assert.equal((await member(petro.account.id, iryna.cookie)).status, 403);
      assert.equal((await member(olha.account.id, olha.cookie)).status, 404);
      assert.equal((await member(iryna.account.id, olha.cookie)).status, 204);
      assert.equal((await send('GET', '/yards/' + yard.id, undefined, iryna.cookie)).status, 404);

      assert.equal((await send('DELETE', '/account/yards/' + yard.id, {}, petro.cookie)).status, 204);
      assert.equal((await send('DELETE', '/account/yards/' + yard.id, {}, petro.cookie)).status, 404);
      const { rows } = await db.query('SELECT car_id, ended_at IS NOT NULL AS ended FROM parking_sessions');
      assert.deepEqual(rows, [{ car_id: null, ended: true }]);
      assert.equal((await db.query('SELECT 1 FROM cars')).rowCount, 0);
    });

    test('a phone belongs to the person, and only an administrator sees it without consent', async () => {
      const olha = await fresh('fictional-olha');
      const yard = await demo(olha.cookie);
      const other = await demo(olha.cookie);
      const petro = await resident(yard.id, 'fictional-petro');
      const phone = (value: unknown) => send('PUT', '/account/phone', { phone: value }, petro.cookie);
      const share = (id: string, value: unknown) =>
        send('PUT', `/account/yards/${id}/share`, { share: value }, petro.cookie);
      assert.equal((await phone('call me')).status, 400);
      assert.equal((await phone('+38 000 000 00 01')).status, 200);
      assert.equal((await share(yard.id, 'yes')).status, 400);
      assert.equal((await share(other.id, true)).status, 404);
      await parkedCar(yard.id, petro.cookie);
      const seen = async () => {
        const state = await send('GET', `/yards/${yard.id}/parking`, undefined, olha.cookie);
        return ((await state.json()) as ParkingState).marks[0]!.phone;
      };
      assert.equal(await seen(), null);
      const listed = await send('GET', `/yards/${yard.id}/members`, undefined, olha.cookie);
      assert.partialDeepStrictEqual(await listed.json(), {
        items: [{ phone: null }, { id: petro.account.id, phone: '+38 000 000 00 01' }],
      });
      assert.equal((await send('GET', `/yards/${yard.id}/members`, undefined, petro.cookie)).status, 403);
      assert.equal((await share(yard.id, true)).status, 200);
      assert.equal(await seen(), '+38 000 000 00 01');
      const own = await read<OwnCars>('cars', petro.cookie);
      assert.partialDeepStrictEqual(own, {
        phone: '+38 000 000 00 01',
        yards: [{ id: yard.id, share: true, cars: [{ label: 'Клен', parked: true }] }],
      });
      // The consent goes with the number, so the next one starts hidden.
      assert.equal((await phone(null)).status, 200);
      await phone('+38 000 000 00 02');
      assert.equal((await read<OwnCars>('cars', petro.cookie)).yards[0]!.share, false);
    });

    test('a number removed in one yard takes the consent of every yard with it', async () => {
      const olha = await fresh('fictional-olha');
      const first = await demo(olha.cookie);
      const second = await demo(olha.cookie);
      const petro = await resident(first.id, 'fictional-petro');
      await db.query("INSERT INTO memberships (yard_id, user_id, role) VALUES ($1, $2, 'RESIDENT')", [
        second.id,
        petro.account.id,
      ]);
      const phone = (value: unknown) => send('PUT', '/account/phone', { phone: value }, petro.cookie);
      const share = () => send('PUT', `/account/yards/${second.id}/share`, { share: true }, petro.cookie);
      const shared = async () => (await read<OwnCars>('cars', petro.cookie)).yards.map((yard) => yard.share);
      await phone('+38 000 000 00 01');
      assert.equal((await share()).status, 200);
      // The map of the first yard removes the number, whatever its consent says.
      const contact = { phone: null, share: true };
      assert.equal((await send('PUT', `/yards/${first.id}/contact`, contact, petro.cookie)).status, 200);
      assert.deepEqual(await shared(), [false, false]);
      assert.equal(await code(await share()), 'invalid_request');

      // A consent on its way while the number is removed comes too late.
      await phone('+38 000 000 00 02');
      const late = await overtaken([['UPDATE users SET phone = NULL WHERE id = $1', [petro.account.id]]], share);
      assert.equal(late.status, 400);
      await phone('+38 000 000 00 03');
      assert.deepEqual(await shared(), [false, false]);
    });

    test('a number saved earlier waits until its owner knows who sees it', async () => {
      const olha = await fresh('fictional-olha');
      const yard = await demo(olha.cookie);
      const petro = await resident(yard.id, 'fictional-petro');
      const iryna = await resident(yard.id, 'fictional-iryna');
      await parkedCar(yard.id, petro.cookie);
      const number = '+38 000 000 00 01';
      const contact = (body: object) => send('PUT', `/yards/${yard.id}/contact`, body, petro.cookie);
      const notice = async () => {
        const answer = await send('GET', '/auth/account', undefined, petro.cookie);
        const { account } = (await answer.json()) as { account: object };
        assert.ok(!('phone' in account));
        return 'phoneNotice' in account;
      };
      const listed = async (cookie: string) => {
        const members = await send('GET', `/yards/${yard.id}/members`, undefined, cookie);
        const { items } = (await members.json()) as YardMembers;
        return items.find(({ id }) => id === petro.account.id)!.phone;
      };
      const onMap = async (cookie: string) => {
        const state = await send('GET', `/yards/${yard.id}/parking`, undefined, cookie);
        return ((await state.json()) as ParkingState).marks[0]!.phone;
      };
      const read = (body: object, cookie = petro.cookie) => send('PUT', '/account/phone-notice', body, cookie);
      assert.equal(await notice(), false);

      // A page opened before the change saves without saying who sees the number.
      assert.equal((await contact({ phone: number, share: true })).status, 200);
      assert.equal(await notice(), true);
      assert.equal(await onMap(iryna.cookie), number);
      for (const cookie of [olha.cookie, appAdminCookie]) assert.equal(await listed(cookie), null);
      assert.equal(await onMap(appAdminCookie), null);

      // Nobody reads it for another person, also when a second tab changed who is signed in.
      assert.equal((await read({ accountId: petro.account.id }, '')).status, 401);
      assert.equal((await read({})).status, 400);
      assert.equal((await read({ accountId: olha.account.id })).status, 403);
      assert.equal(await notice(), true);
      assert.equal((await read({ accountId: petro.account.id })).status, 204);
      assert.equal(await notice(), false);
      for (const cookie of [olha.cookie, appAdminCookie]) assert.equal(await listed(cookie), number);
      assert.equal(await onMap(appAdminCookie), number);

      // The forms of today say it themselves.
      const untold = () => db.query('UPDATE users SET phone_told = false WHERE id = $1', [petro.account.id]);
      await untold();
      assert.equal((await contact({ phone: number, share: false, told: 'yes' })).status, 400);
      assert.equal((await contact({ phone: number, share: false, told: true })).status, 200);
      assert.equal(await notice(), false);
      await untold();
      assert.equal((await send('PUT', '/account/phone', { phone: number }, petro.cookie)).status, 200);
      assert.equal(await listed(olha.cookie), number);
    });

    test('a new email asks for the password, and becomes the sign-in name', async () => {
      const { account, cookie } = await fresh('fictional-olha');
      const other = await fresh('fictional-taken');
      const change = (body: object) => send('PUT', '/account/profile', body, cookie);
      const email = account.username;
      const renamed = await change({ name: ' Ольга Вигадана ', email, password: null });
      assert.partialDeepStrictEqual(await renamed.json(), { name: 'Ольга Вигадана', email, onlyAdminOf: [] });
      const moved = { name: 'Ольга', email: 'fictional-new-address@example.test' };
      assert.equal(await code(await change({ ...moved, password: null })), 'wrong_password');
      assert.equal(await code(await change({ ...moved, password: 'not-the-password' })), 'wrong_password');
      assert.equal((await change({ ...moved, email: null, password })).status, 400);
      const taken = await change({ ...moved, email: other.account.username, password });
      assert.equal(await code(taken), 'account_conflict');
      assert.partialDeepStrictEqual(await (await change({ ...moved, password })).json(), { username: moved.email });
      const signIn = (username: string) => send('POST', '/auth/sign-in', { username, password }, '');
      assert.equal((await signIn(email)).status, 401);
      assert.equal((await signIn(moved.email)).status, 200);
    });

    test('a new password signs out every other device', async () => {
      const { account, cookie } = await fresh('fictional-olha');
      const signIn = (secret: string) =>
        send('POST', '/auth/sign-in', { username: account.username, password: secret }, '');
      const other = cookieOf(await signIn(password));
      const change = (body: object) => send('PUT', '/account/password', body, cookie);
      const next = 'another-fictional-password';
      assert.equal(await code(await change({ password: 'not-the-password', next })), 'wrong_password');
      assert.equal((await change({ password, next: 'short' })).status, 400);
      const changed = await change({ password, next });
      assert.equal(changed.status, 204);
      const status = async (who: string) => (await send('GET', '/account/profile', undefined, who)).status;
      assert.equal(await status(cookieOf(changed)), 200);
      assert.equal(await status(cookie), 401);
      assert.equal(await status(other), 401);
      assert.equal((await signIn(password)).status, 401);
      assert.equal((await signIn(next)).status, 200);
    });

    test('guessing the password of an open session stops after ten tries', async () => {
      const { cookie } = await fresh('fictional-olha');
      const guess = () => send('PUT', '/account/password', { password: 'not-the-password', next: password }, cookie);
      for (let i = 0; i < 10; i++) assert.equal((await guess()).status, 403);
      assert.equal(await code(await guess()), 'rate_limited');
    });

    test('a person deletes the own account with its cars, and the yard stays', async () => {
      const olha = await fresh('fictional-olha');
      const yard = await demo(olha.cookie);
      await parkedCar(yard.id, olha.cookie);
      const remove = (secret: string, cookie = olha.cookie) => send('DELETE', '/account', { password: secret }, cookie);
      assert.partialDeepStrictEqual(await read('profile', olha.cookie), { onlyAdminOf: [{ id: yard.id }] });
      assert.equal(await code(await remove('not-the-password')), 'wrong_password');
      // The role is given and taken by the operator.
      assert.equal((await remove(password, appAdminCookie)).status, 403);
      assert.equal((await remove(password)).status, 204);
      assert.equal((await send('GET', '/account/profile', undefined, olha.cookie)).status, 401);
      assert.equal((await db.query('SELECT 1 FROM users WHERE id = $1', [olha.account.id])).rowCount, 0);
      assert.equal((await db.query('SELECT 1 FROM cars')).rowCount, 0);
      assert.equal((await db.query('SELECT 1 FROM yards WHERE id = $1', [yard.id])).rowCount, 1);
    });

    test('a deleted account leaves no active mark, also of a car that was never named', async () => {
      const olha = await fresh('fictional-olha');
      const yard = await demo(olha.cookie);
      const petro = await resident(yard.id, 'fictional-petro');
      const mark = { id: randomUUID(), carId: null, ...at };
      assert.equal((await send('POST', `/yards/${yard.id}/parking`, mark, petro.cookie)).status, 200);
      assert.equal((await send('DELETE', '/account', { password }, petro.cookie)).status, 204);
      const state = await send('GET', `/yards/${yard.id}/parking`, undefined, olha.cookie);
      assert.deepEqual(((await state.json()) as ParkingState).marks, []);
    });

    test('a password changed meanwhile stops the deletion that waits', async () => {
      const olha = await fresh('fictional-olha');
      const refused = await overtaken(
        [["UPDATE users SET password_hash = 'changed' WHERE id = $1", [olha.account.id]]],
        () => send('DELETE', '/account', { password }, olha.cookie),
      );
      assert.equal(await code(refused), 'wrong_password');
      assert.equal((await db.query('SELECT 1 FROM users WHERE id = $1', [olha.account.id])).rowCount, 1);
    });
  });
});

describe('the look of a yard', () => {
  const scene = () =>
    JSON.parse(readFileSync(new URL('../../../../packages/yard/fixtures/scene/demo.json', import.meta.url), 'utf8'));
  const placement = { x: 0, y: 0, metresPerPixel: 0.05, rotationDeg: 0 };
  /** A 4 by 3 pixel JPEG with a comment that must not be stored. */
  const image = Buffer.from(
    'ffd8' +
      'fffe00097365637265742e' +
      'ffdb0005000102' +
      'ffc0000b080003000401011100' +
      'ffda0008010100003f0012' +
      'ffd9',
    'hex',
  ).toString('base64');

  async function resident(yardId: string) {
    const invited = await send('POST', '/yards/' + yardId + '/invitations', {});
    const { token } = (await invited.json()) as InvitationLink;
    const account = {
      name: 'Fictional Neighbour',
      email: randomUUID() + '@example.test',
      password: 'fictional-pass-1',
    };
    return cookieOf(await send('POST', '/auth/join', { token, account }, ''));
  }
  const status = async (...args: Parameters<typeof send>) => (await send(...args)).status;

  test('an administrator stores and removes a scene, and a resident only reads it', async () => {
    const yard = await create(fixture('demo'));
    const path = `/yards/${yard.id}/scene`;
    assert.deepEqual((await call('GET', path)).body, { scene: null, warnings: [] });
    const stored = await call('PUT', path, { scene: scene() });
    assert.deepEqual(stored, { status: 200, body: { scene: scene(), warnings: [] } });
    const cookie = await resident(yard.id);
    assert.deepEqual(await (await send('GET', path, undefined, cookie)).json(), stored.body);
    assert.equal(await status('PUT', path, { scene: scene() }, cookie), 403);
    assert.equal(await status('DELETE', path, undefined, cookie), 403);
    assert.equal((await call('DELETE', path)).body.scene, null);
    assert.equal((await call('GET', path)).body.scene, null);
  });

  test('a scene with errors is refused with the fields, and nothing is stored', async () => {
    const yard = await create(fixture('demo'));
    const path = `/yards/${yard.id}/scene`;
    const refused = await call('PUT', path, { scene: { ...scene(), ground: 'lava' } });
    assertError(refused, 422, 'invalid_scene');
    assert.equal(refused.body.error.issues[0].path, 'ground');
    assertError(await call('PUT', path, { scene: { ...scene(), extra: 'x'.repeat(300_000) } }), 422, 'invalid_scene');
    assertError(await call('PUT', path, {}), 400, 'invalid_request');
    assert.equal((await call('GET', path)).body.scene, null);
  });

  test('a photo is stored without metadata, moved, and removed', async () => {
    const yard = await create();
    const path = `/yards/${yard.id}/photo`;
    assertError(await call('PUT', path, { placement }), 404, 'not_found');
    const stored = await call('PUT', path, { image, placement });
    assert.equal(stored.status, 200, JSON.stringify(stored.body));
    assert.partialDeepStrictEqual(stored.body.photo, { width: 4, height: 3, placement });
    assert.ok(!Buffer.from(stored.body.photo.image, 'base64').includes('secret'));
    const moved = await call('PUT', path, { placement: { ...placement, x: 5 } });
    assert.equal(moved.body.photo.placement.x, 5);
    assert.equal(moved.body.photo.image, stored.body.photo.image);
    assert.equal((await call('DELETE', path)).body.photo, null);
  });

  test('wrong photos and placements are refused', async () => {
    const yard = await create();
    const path = `/yards/${yard.id}/photo`;
    const svg = Buffer.from('<svg/>').toString('base64');
    assertError(await call('PUT', path, { image: svg, placement }), 422, 'invalid_photo');
    assertError(await call('PUT', path, { image: 'A'.repeat(990_000), placement }), 422, 'invalid_photo');
    assertError(
      await call('PUT', path, { image, placement: { ...placement, metresPerPixel: 0 } }),
      400,
      'invalid_request',
    );
    assertError(await call('PUT', path, { image }), 400, 'invalid_request');
  });

  test('the look of one yard is closed to people of another and to visitors', async () => {
    const own = await create();
    const other = await create();
    await call('PUT', `/yards/${other.id}/photo`, { image, placement });
    const cookie = await resident(own.id);
    for (const part of ['scene', 'photo']) {
      const path = `/yards/${other.id}/${part}`;
      assert.equal(await status('GET', path, undefined, cookie), 404);
      assert.equal(await status('DELETE', path, undefined, cookie), 404);
      assert.equal(await status('GET', path, undefined, ''), 401);
    }
  });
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

describe('parking marks', () => {
  /** Two places side by side in the demo yard, both clear of everything. */
  const first = { x: 4.25, y: 3, headingDeg: 180 };
  const second = { x: 6.75, y: 3, headingDeg: 180 };

  /** A resident with a session, made directly: joining over HTTP spends the shared sign-in budget. */
  async function neighbour(yardId: string) {
    const id = randomUUID();
    const token = randomBytes(32).toString('base64url');
    await db.query('INSERT INTO users (id, username, password_hash) VALUES ($1, $2, $3)', [id, id, 'unused']);
    await db.query("INSERT INTO memberships (yard_id, user_id, role) VALUES ($1, $2, 'RESIDENT')", [yardId, id]);
    await db.query(
      "INSERT INTO login_sessions (digest, user_id, expires_at) VALUES ($1, $2, now() + interval '1 day')",
      [createHash('sha256').update(token).digest('hex'), id],
    );
    return 'spgs_session=' + token;
  }

  const placeOf = ({ x, y, headingDeg }: typeof first) => ({ center: { x, y }, headingDeg });

  async function answer(response: Response) {
    assertHeaders(response);
    return { status: response.status, body: (await response.json()) as any };
  }
  const state = async (yardId: string, cookie = adminCookie) =>
    (await answer(await send('GET', `/yards/${yardId}/parking`, undefined, cookie))).body as ParkingState;
  const park = async (yardId: string, cookie: string, place = first, carId: string | null = null, id = randomUUID()) =>
    answer(await send('POST', `/yards/${yardId}/parking`, { id, carId, ...place }, cookie));
  const act = async (yardId: string, markId: string, action: 'leave' | 'confirm', cookie: string) =>
    answer(await send('POST', `/yards/${yardId}/parking/${markId}/${action}`, {}, cookie));
  const addCar = async (yardId: string, cookie: string, label: string) =>
    answer(await send('POST', `/yards/${yardId}/cars`, { label, size: 'medium' }, cookie));
  const age = (markId: string, hours: number) =>
    db.query(`UPDATE parking_sessions SET confirmed_at = now() - make_interval(hours => $2) WHERE id = $1`, [
      markId,
      hours,
    ]);
  const activeRows = async () => (await db.query('SELECT 1 FROM parking_sessions WHERE ended_at IS NULL')).rowCount;

  test('statistics count the computed spaces of a plan without drawn ones', async () => {
    const yard = await create(fixture('demo'));
    const spaces = parkingSpaces(yard.document.yard);
    for (let index = 0; index < 5; index++) await neighbour(yard.id);
    const reporters = await db.query(
      "SELECT user_id FROM memberships WHERE yard_id = $1 AND role = 'RESIDENT' ORDER BY user_id LIMIT 5",
      [yard.id],
    );
    for (const [index, row] of reporters.rows.entries()) {
      const { center, headingDeg } = spaces[index]!;
      await db.query(
        'INSERT INTO parking_sessions (id, yard_id, layout_revision, x, y, heading_deg, source, confidence, started_at, ended_at, confirmed_at, reported_by_id) VALUES ($1,$2,1,$3,$4,$5,$6,1,$7,$8,$7,$9)',
        [
          randomUUID(),
          yard.id,
          center.x,
          center.y,
          headingDeg,
          'PERSON',
          '2026-01-01T00:00:00Z',
          '2026-01-01T01:00:00Z',
          row.user_id,
        ],
      );
    }
    const counted = await call('GET', `/yards/${yard.id}/statistics?day=2026-01-01`);
    assert.equal(counted.body.status, 'ok', JSON.stringify(counted.body));
    const sent = JSON.parse(analyticsPayload) as { spaces: string[]; intervals: { space_id: string }[] };
    assert.equal(sent.spaces.length, spaces.length);
    assert.deepEqual(sent.intervals.map((item) => item.space_id).sort(), sent.spaces.slice(0, 5));
  });

  test('statistics use only this yard, hide small groups and survive an analytics timeout', async () => {
    const yard = await create(fixture('demo'));
    const other = await create(fixture('demo'));
    const path = `/yards/${yard.id}/statistics?day=2026-01-01`;
    assert.deepEqual(await call('GET', path), {
      status: 200,
      body: { status: 'suppressed', day: '2026-01-01', timezone: 'Europe/Kyiv', hours: [], meanSessionMinutes: null },
    });
    const layout = {
      ...yard.document.yard,
      parkingSpaces: Array.from({ length: 5 }, (_, index) => ({
        id: `fictional-space-${index + 1}`,
        kind: 'standard',
        center: { x: 4.25 + 2.5 * index, y: 3 },
        headingDeg: 180,
        length: 4.5,
        width: 1.8,
      })),
    };
    await db.query('UPDATE layout_versions SET layout = $1 WHERE yard_id = $2', [layout, yard.id]);
    await db.query('UPDATE layout_versions SET layout = $1 WHERE yard_id = $2', [
      { ...layout, id: other.id },
      other.id,
    ]);
    const residentCookie = await neighbour(yard.id);
    assert.equal((await send('GET', path, undefined, residentCookie)).status, 403);
    assert.equal(
      (await send('GET', `/yards/${other.id}/statistics?day=2026-01-01`, undefined, residentCookie)).status,
      404,
    );
    assertError(await call('GET', `/yards/${yard.id}/statistics?day=2026-02-30`), 400, 'invalid_request');

    for (let index = 0; index < 5; index++) {
      await neighbour(yard.id);
    }
    const reporters = await db.query(
      "SELECT user_id FROM memberships WHERE yard_id = $1 AND role = 'RESIDENT' ORDER BY user_id LIMIT 5",
      [yard.id],
    );
    for (const [index, row] of reporters.rows.entries()) {
      await db.query(
        'INSERT INTO parking_sessions (id, yard_id, layout_revision, space_id, source, confidence, started_at, ended_at, confirmed_at, reported_by_id) VALUES ($1,$2,1,$3,$4,1,$5,$6,$5,$7)',
        [
          randomUUID(),
          yard.id,
          `fictional-space-${index + 1}`,
          'PERSON',
          '2026-01-01T00:00:00Z',
          '2026-01-01T01:00:00Z',
          row.user_id,
        ],
      );
    }
    const counted = await call('GET', path);
    assert.equal(counted.status, 200, JSON.stringify(counted.body));
    assert.equal(counted.body.status, 'ok');
    assert.equal(counted.body.hours.length, 24);
    assert.deepEqual(counted.body.hours[2].yard, {
      occupiedMinutes: 60,
      unknownMinutes: 0,
      coverage: 1,
      averageOccupied: 5,
    });
    assert.equal(counted.body.hours[3].yard.unknownMinutes, 60);
    assert.equal(counted.body.meanSessionMinutes, 60);
    assert.doesNotMatch(analyticsPayload, /fictional-space|reportedById|plate|carId/);
    assert.ok(!analyticsPayload.includes(yard.id));
    assert.equal((await call('GET', `/yards/${other.id}/statistics?day=2026-01-01`)).body.status, 'suppressed');
    analyticsMode = 'timeout';
    try {
      const late = await call('GET', path);
      assert.equal(late.body.status, 'unavailable');
      analyticsMode = 'down';
      assert.equal((await call('GET', path)).body.status, 'unavailable');
      assert.equal((await call('GET', `/yards/${yard.id}/parking`)).status, 200);
    } finally {
      analyticsMode = 'live';
    }
  });

  test('only members of the yard read and change its marks', async () => {
    const yard = await create(fixture('demo'));
    const other = await create(fixture('demo'));
    const cookie = await neighbour(yard.id);
    const made = await park(yard.id, cookie);
    assert.equal(made.status, 200, JSON.stringify(made.body));
    const markId = made.body.marks[0].id;
    for (const [who, status] of [
      ['', 401],
      [cookie, 404],
    ] as const) {
      assert.equal((await send('GET', `/yards/${other.id}/parking`, undefined, who)).status, status);
      assert.equal((await park(other.id, who)).status, status);
      assert.equal((await act(other.id, markId, 'leave', who)).status, status);
      assert.equal((await addCar(other.id, who, 'x')).status, status);
    }
    // A mark of another yard is not reachable through the caller's own yard.
    const theirs = await neighbour(other.id);
    assert.equal((await act(other.id, markId, 'leave', theirs)).status, 404);
    assert.equal((await park(other.id, theirs, first, null, markId)).status, 400);
    const foreign = await send(
      'POST',
      `/yards/${yard.id}/parking`,
      { id: randomUUID(), carId: null, ...second },
      cookie,
      'http://other.test',
    );
    assert.equal(foreign.status, 403);
    assert.equal(await activeRows(), 1);
  });

  test('a phone reaches others only with consent, on a fresh mark of another person, inside the yard', async () => {
    const yard = await create(fixture('demo'));
    const other = await create(fixture('demo'));
    const [owner, viewer] = [await neighbour(yard.id), await neighbour(yard.id)];
    const put = async (path: string, body: unknown, cookie: string) =>
      answer(await send('PUT', `/yards/${yard.id}/${path}`, body, cookie));
    const added = await answer(
      await send('POST', `/yards/${yard.id}/cars`, { label: 'Blue', size: 'medium', plate: ' ab 12-cd ' }, owner),
    );
    const car = added.body.cars[0];
    assert.equal(car.plate, 'AB 12-CD');
    const markId = (await park(yard.id, owner, first, car.id)).body.marks[0].id;
    const seen = async (cookie = viewer) => (await state(yard.id, cookie)).marks[0]!;

    assert.equal((await put('contact', { phone: '+38 (000) 000-00-00', share: false }, owner)).status, 200);
    assert.equal((await seen()).plate, 'AB 12-CD');
    assert.equal((await seen()).phone, null);
    assert.equal((await seen(adminCookie)).phone, null);
    await put('contact', { phone: '+38 (000) 000-00-00', share: true }, owner);
    assert.equal((await seen()).phone, '+38 (000) 000-00-00');
    assert.equal((await seen(owner)).phone, null);
    assert.equal((await state(yard.id, viewer)).contact.phone, null);
    assert.doesNotMatch(JSON.stringify(await state(other.id, await neighbour(other.id))), /000-00/);

    await age(markId, 13);
    assert.equal((await seen()).phone, null);
    await age(markId, 0);
    await put('contact', { phone: '', share: true }, owner);
    assert.equal((await seen()).phone, null);
    // The consent goes with the number, so the next one starts hidden.
    assert.deepEqual((await state(yard.id, owner)).contact, { phone: null, share: false });

    // Another person cannot change the plate, and a wrong value changes nothing.
    assert.equal((await put('cars/' + car.id, { plate: 'XX' }, viewer)).status, 404);
    for (const plate of ['<b>', '-- --', 'A'.repeat(17), 5]) {
      assert.equal((await put('cars/' + car.id, { plate }, owner)).status, 400, String(plate));
    }
    for (const phone of ['12345', 'call me', '1'.repeat(16), '+1 2 3 4 5 6 7;x']) {
      assert.equal((await put('contact', { phone, share: true }, owner)).status, 400, phone);
    }
    assert.equal((await put('contact', { phone: '', share: 'yes' }, owner)).status, 400);
    assert.equal((await seen()).plate, 'AB 12-CD');
    assert.equal((await put('cars/' + car.id, { plate: null }, owner)).status, 200);
    assert.equal((await seen()).plate, null);

    // The owner renames and resizes the parked car. Nobody else can.
    assert.equal((await put('cars/' + car.id, { label: 'Mine now' }, viewer)).status, 404);
    for (const body of [{}, { label: ' ' }, { label: 'x'.repeat(41) }, { size: 'huge' }, { ownerId: car.id }]) {
      assert.equal((await put('cars/' + car.id, body, owner)).status, 400, JSON.stringify(body));
    }
    assert.equal((await seen()).label, 'Blue');
    assert.equal((await put('cars/' + car.id, { label: ' Green ', size: 'large' }, owner)).status, 200);
    const { label, length, width } = await seen();
    assert.deepEqual({ label, length, width }, { label: 'Green', length: 5.2, width: 2 });
  });

  test('of two cars sent to one place only one gets it, and a repeated request changes nothing', async () => {
    const yard = await create(fixture('demo'));
    const [a, b] = [await neighbour(yard.id), await neighbour(yard.id)];
    for (let round = 0; round < 5; round++) {
      const results = await Promise.all([park(yard.id, a), park(yard.id, b)]);
      assert.deepEqual(results.map((r) => r.status).sort(), [200, 409]);
      assert.equal(results.find((r) => r.status === 409)!.body.error.code, 'space_taken');
      assert.equal(await activeRows(), 1);
      await db.query('UPDATE parking_sessions SET ended_at = now()');
    }
    const id = randomUUID();
    assert.equal((await park(yard.id, a, first, null, id)).status, 200);
    const again = await park(yard.id, a, second, null, id);
    assert.equal(again.status, 200);
    assert.deepEqual(again.body.marks[0].center, { x: first.x, y: first.y });
    assert.equal(await activeRows(), 1);
    assert.equal((await park(yard.id, b, first, null, id)).status, 400);
  });

  test('a fresh mark is for its maker and the yard administrator, an old one for everyone', async () => {
    const yard = await create(fixture('demo'));
    const [a, b] = [await neighbour(yard.id), await neighbour(yard.id)];
    const made = await park(yard.id, a);
    const mark = made.body.marks[0];
    assert.partialDeepStrictEqual(mark, { own: true, fresh: true, canEnd: true, canConfirm: true, label: null });
    const seen = (await state(yard.id, b)).marks[0]!;
    assert.partialDeepStrictEqual(seen, { own: false, carId: null, canEnd: false, canConfirm: false });
    assert.deepEqual(Object.keys(seen).sort(), [
      'canConfirm',
      'canEnd',
      'canMove',
      'carId',
      'center',
      'confirmedAt',
      'fresh',
      'headingDeg',
      'id',
      'label',
      'length',
      'own',
      'phone',
      'plate',
      'width',
    ]);
    for (const action of ['leave', 'confirm'] as const) {
      assert.equal((await act(yard.id, mark.id, action, b)).status, 403);
    }
    assert.partialDeepStrictEqual((await state(yard.id)).marks[0], { own: false, canEnd: true, canConfirm: true });

    await age(mark.id, 11);
    assert.equal((await state(yard.id, b)).marks[0]!.fresh, true);
    await age(mark.id, 12);
    assert.partialDeepStrictEqual((await state(yard.id, b)).marks[0], {
      fresh: false,
      canEnd: true,
      canConfirm: false,
    });
    assert.equal((await act(yard.id, mark.id, 'confirm', b)).status, 403);
    assert.equal((await act(yard.id, mark.id, 'confirm', a)).body.marks[0].fresh, true);

    await age(mark.id, 12);
    const over = await park(yard.id, b);
    assert.equal(over.status, 200);
    assert.equal(over.body.marks.length, 1);
    assert.equal(over.body.marks[0].own, true);
    // Leaving an ended mark again is harmless, confirming it is not possible.
    assert.equal((await act(yard.id, mark.id, 'leave', a)).status, 200);
    assert.equal((await act(yard.id, mark.id, 'confirm', a)).status, 404);
    const next = over.body.marks[0].id;
    assert.equal((await act(yard.id, next, 'leave', adminCookie)).body.marks.length, 0);
  });

  test('cars belong to their owner, move as one and leave no label behind', async () => {
    const yard = await create(fixture('demo'));
    const [a, b] = [await neighbour(yard.id), await neighbour(yard.id)];
    const added = await addCar(yard.id, a, ' Синя вигадана ');
    assert.equal(added.status, 200);
    const car = added.body.cars[0];
    assert.equal(car.label, 'Синя вигадана');
    assert.equal((await addCar(yard.id, a, 'Синя вигадана')).body.cars.length, 1);
    assert.deepEqual((await state(yard.id, b)).cars, []);

    assert.equal((await park(yard.id, b, first, car.id)).status, 404);
    const remove = (cookie: string) => send('DELETE', `/yards/${yard.id}/cars/${car.id}`, {}, cookie);
    assert.equal((await remove(b)).status, 404);
    assert.equal((await remove(adminCookie)).status, 404);

    assert.equal((await park(yard.id, a, first, car.id)).status, 200);
    const moved = await park(yard.id, a, second, car.id);
    assert.equal(moved.body.marks.length, 1);
    assert.partialDeepStrictEqual(moved.body.marks[0], { label: 'Синя вигадана', carId: car.id });
    assert.equal((await state(yard.id, b)).marks[0]!.label, 'Синя вигадана');

    assert.equal((await remove(a)).status, 200);
    assert.deepEqual((await state(yard.id, a)).marks, []);
    const { rows } = await db.query('SELECT car_id, ended_at FROM parking_sessions');
    assert.ok(rows.length > 0 && rows.every((row) => row.car_id === null && row.ended_at !== null));
  });

  test('refuses places that do not fit, hostile input and more than the limits', async () => {
    const input = fixture('demo');
    const house = [
      { x: 6, y: 9.6 },
      { x: 23.5, y: 9.6 },
      { x: 23.5, y: 16 },
      { x: 6, y: 16 },
    ];
    input.yard.obstacles.push({ id: 'house', kind: 'building', polygon: house });
    const yard = await create(input);
    const cookie = await neighbour(yard.id);
    for (const place of [
      { x: -10, y: 3, headingDeg: 0 },
      { x: 12, y: 12, headingDeg: 90 },
      // The farthest position a request may name, as from a damaged suggestion of a browser.
      { x: 1e6, y: -1e6, headingDeg: 360 },
    ]) {
      const refused = await park(yard.id, cookie, place);
      assert.equal(refused.status, 422);
      assert.equal(refused.body.error.code, 'does_not_fit');
    }
    const valid = { id: randomUUID(), carId: null, ...first };
    for (const wrong of [
      { ...valid, id: 'nope' },
      { ...valid, carId: 'nope' },
      { ...valid, x: '4' },
      { ...valid, y: 1e9 },
      { ...valid, x: 1e17, y: 1e17 },
      { ...valid, headingDeg: null },
      { ...valid, headingDeg: 725 },
      { ...valid, extra: 1 },
    ]) {
      assert.equal((await send('POST', `/yards/${yard.id}/parking`, wrong, cookie)).status, 400, JSON.stringify(wrong));
    }
    for (const label of ['  ', 'x'.repeat(41), 'a\u0000b', 5]) {
      const wrong = { label, size: 'medium' };
      assert.equal((await send('POST', `/yards/${yard.id}/cars`, wrong, cookie)).status, 400, JSON.stringify(label));
    }
    const size = { label: 'x', size: 'huge' };
    assert.equal((await send('POST', `/yards/${yard.id}/cars`, size, cookie)).status, 400);
    assert.equal(await activeRows(), 0);

    for (let i = 0; i < 3; i++) {
      assert.equal((await park(yard.id, cookie, { ...first, x: first.x + i * 2.5 })).status, 200);
    }
    const fourth = await park(yard.id, cookie, { ...first, x: first.x + 7.5 });
    assert.equal(fourth.status, 429);
    assert.equal(fourth.body.error.code, 'limit_reached');
    for (let i = 0; i < 5; i++) assert.equal((await addCar(yard.id, cookie, 'car ' + i)).status, 200);
    assert.equal((await addCar(yard.id, cookie, 'one more')).status, 429);
  });

  test('a mark that no longer fits the plan is unknown', async () => {
    const yard = await create(fixture('demo'));
    const cookie = await neighbour(yard.id);
    const mark = (await park(yard.id, cookie)).body.marks[0];
    const { document } = yard;
    document.yard.obstacles.push({
      id: 'new-building',
      kind: 'building',
      polygon: [
        { x: 3, y: 1 },
        { x: 6, y: 1 },
        { x: 6, y: 5 },
        { x: 3, y: 5 },
      ],
    });
    assert.equal((await call('PUT', '/yards/' + yard.id, { revision: 1, document })).status, 200);
    const now = await state(yard.id, cookie);
    assert.equal(now.layoutRevision, 2);
    assert.partialDeepStrictEqual(now.marks[0], { id: mark.id, fresh: false });
    assert.equal((await act(yard.id, mark.id, 'confirm', cookie)).status, 422);
  });

  describe('the limits of a yard', () => {
    const codes = (responses: { status: number; body: any }[]) =>
      responses.map((response) => (response.status === 200 ? 200 : response.body.error.code)).sort();

    /** The demo yard with its administrator, and places for many cars side by side. */
    async function crowded() {
      const yard = await create(fixture('demo'));
      const spots = parkingSpaces(yard.document.yard).map(({ center, headingDeg }) => ({ ...center, headingDeg }));
      assert.ok(spots.length >= 22);
      return { yard, spots };
    }
    async function parked(yardId: string, cookie: string, place: typeof first) {
      const id = randomUUID();
      const response = await park(yardId, cookie, place, null, id);
      assert.equal(response.status, 200, JSON.stringify(response.body));
      return id;
    }
    /** Marks written directly, all on one place, which is quick for the limit of a whole yard. */
    const seed = async (yardId: string, count: number, place: typeof first, hours: number) => {
      const { rows } = await db.query<{ id: string }>(
        `INSERT INTO parking_sessions (id, yard_id, layout_revision, x, y, heading_deg, source, confidence, started_at, confirmed_at)
         SELECT gen_random_uuid(), $1, 1, $2, $3, $4, 'PERSON', 1, at, at
         FROM (SELECT now() - make_interval(hours => $6, secs => n) AS at FROM generate_series(1, $5) AS n) AS times
         RETURNING id`,
        [yardId, place.x, place.y, place.headingDeg, count, hours],
      );
      return rows.map((row) => row.id);
    };
    const ended = async (id: string) =>
      (await db.query('SELECT ended_at FROM parking_sessions WHERE id = $1', [id])).rows[0].ended_at !== null;
    const isOld = async (id: string) =>
      (
        await db.query("SELECT confirmed_at < now() - interval '12 hours' AS old FROM parking_sessions WHERE id = $1", [
          id,
        ])
      ).rows[0].old as boolean;

    test('a resident who confirms an old mark is held to three fresh ones', async () => {
      const { yard, spots } = await crowded();
      const cookie = await neighbour(yard.id);
      const old = await parked(yard.id, cookie, spots[0]!);
      await age(old, 13);
      const mine = [];
      for (const spot of spots.slice(1, 4)) mine.push(await parked(yard.id, cookie, spot));

      const refused = await act(yard.id, old, 'confirm', cookie);
      assert.equal(refused.status, 429);
      assert.equal(refused.body.error.code, 'limit_reached');
      assert.equal(await isOld(old), true);
      // A fresh mark adds nothing, so it is confirmed also at the limit.
      assert.equal((await act(yard.id, mine[0]!, 'confirm', cookie)).status, 200);
      assert.equal((await act(yard.id, mine[0]!, 'leave', cookie)).status, 200);
      assert.equal((await act(yard.id, old, 'confirm', cookie)).status, 200);
      assert.equal(await isOld(old), false);
      // The old mark stayed on the map all the time.
      assert.equal((await state(yard.id, cookie)).marks.length, 3);
    });

    test('a yard administrator places twenty cars, and confirms and moves past the limit of a resident', async () => {
      const { yard, spots } = await crowded();
      for (const spot of spots.slice(0, 20)) await parked(yard.id, adminCookie, spot);
      const standing = (await state(yard.id)).marks;
      assert.equal(standing.filter((mark) => mark.own && mark.fresh).length, 20);
      const old = standing[0]!.id;
      await age(old, 13);
      assert.equal((await act(yard.id, old, 'confirm', adminCookie)).status, 200);

      // The resident holds three fresh marks and two old ones: the administrator confirms and moves those.
      const cookie = await neighbour(yard.id);
      for (const id of standing.slice(15).map((mark) => mark.id)) await act(yard.id, id, 'leave', adminCookie);
      const theirs = await parked(yard.id, cookie, spots[15]!);
      const other = await parked(yard.id, cookie, spots[16]!);
      await age(theirs, 13);
      await age(other, 13);
      for (const spot of spots.slice(17, 20)) await parked(yard.id, cookie, spot);
      assert.equal((await act(yard.id, theirs, 'confirm', adminCookie)).status, 200);
      const moved = await answer(await send('POST', `/yards/${yard.id}/parking/${other}/move`, spots[20]));
      assert.equal(moved.status, 200, JSON.stringify(moved.body));
      const held = (await state(yard.id, cookie)).marks.filter((mark) => mark.own && mark.fresh);
      assert.equal(held.length, 5);
      assert.equal((await park(yard.id, cookie, spots[21]!)).body.error.code, 'limit_reached');
    });

    test('an application administrator who lives in the yard has no limit of a resident, another one parks nothing', async () => {
      const { yard, spots } = await crowded();
      const residentOf = async (yardId: string) =>
        (await db.query("SELECT user_id FROM memberships WHERE yard_id = $1 AND role = 'RESIDENT'", [yardId])).rows[0]
          .user_id as string;
      const member = await neighbour(yard.id);
      await db.query('UPDATE users SET is_admin = true WHERE id = $1', [await residentOf(yard.id)]);
      for (const spot of spots.slice(0, 5)) await parked(yard.id, member, spot);

      const elsewhere = await create(fixture('demo'));
      const outsider = await neighbour(elsewhere.id);
      await db.query('UPDATE users SET is_admin = true WHERE id = $1', [await residentOf(elsewhere.id)]);
      const mark = (await state(yard.id, member)).marks[0]!;
      assert.equal((await park(yard.id, outsider, spots[6]!)).status, 404);
      assert.equal((await act(yard.id, mark.id, 'confirm', outsider)).status, 404);
      assert.equal(await activeRows(), 5);
    });

    test('the rights of a yard administrator end at that yard', async () => {
      const { yard, spots } = await crowded();
      const other = await crowded();
      // The administrator of the first yard is a resident of the second one.
      const admin = (await db.query("SELECT user_id FROM memberships WHERE yard_id = $1 AND role = 'ADMIN'", [yard.id]))
        .rows[0].user_id;
      await db.query('DELETE FROM memberships WHERE yard_id = $1 AND user_id = $2', [other.yard.id, admin]);
      const foreign = await neighbour(other.yard.id);
      const mine = await parked(other.yard.id, foreign, other.spots[0]!);
      await age(mine, 13);

      assert.equal((await park(other.yard.id, adminCookie, other.spots[1]!)).status, 404);
      assert.equal((await act(other.yard.id, mine, 'confirm', adminCookie)).status, 404);
      // The id of a mark of another yard does not open it through the own one.
      assert.equal((await act(yard.id, mine, 'confirm', adminCookie)).status, 404);
      assert.equal(await isOld(mine), true);

      await db.query("INSERT INTO memberships (yard_id, user_id, role) VALUES ($1, $2, 'RESIDENT')", [
        other.yard.id,
        admin,
      ]);
      for (const spot of other.spots.slice(1, 4)) await parked(other.yard.id, adminCookie, spot);
      assert.equal((await park(other.yard.id, adminCookie, other.spots[4]!)).body.error.code, 'limit_reached');
      for (const spot of spots.slice(0, 4)) await parked(yard.id, adminCookie, spot);
    });

    test('parking and confirming at once never pass the limit of a resident', async () => {
      const { yard, spots } = await crowded();
      const cookie = await neighbour(yard.id);
      const together = await Promise.all(spots.slice(0, 6).map((spot) => park(yard.id, cookie, spot)));
      assert.deepEqual(codes(together), [200, 200, 200, 'limit_reached', 'limit_reached', 'limit_reached']);

      await db.query("UPDATE parking_sessions SET confirmed_at = now() - interval '13 hours'");
      const old = (await state(yard.id, cookie)).marks.map((mark) => mark.id);
      for (const spot of spots.slice(6, 8)) await parked(yard.id, cookie, spot);
      const mixed = await Promise.all([
        ...old.map((id) => act(yard.id, id, 'confirm', cookie)),
        park(yard.id, cookie, spots[8]!),
        park(yard.id, cookie, spots[9]!),
      ]);
      assert.deepEqual(codes(mixed), [200, 'limit_reached', 'limit_reached', 'limit_reached', 'limit_reached']);
      assert.equal((await state(yard.id, cookie)).marks.filter((mark) => mark.fresh).length, 3);
    });

    test('a full yard closes only its oldest old mark, and refuses when all are fresh', async () => {
      const { yard, spots } = await crowded();
      const [oldest] = await seed(yard.id, 1, spots[10]!, 100);
      // On ground of its own, so that it can be confirmed.
      const [younger] = await seed(yard.id, 1, spots[12]!, 13);
      await seed(yard.id, 197, spots[10]!, 1);

      // 199 stand: the old ones stay on the map as unknown.
      await parked(yard.id, adminCookie, spots[0]!);
      assert.equal(await ended(oldest!), false);
      const full = await state(yard.id);
      assert.equal(full.marks.length, 200);
      assert.equal(full.marks.filter((mark) => !mark.fresh).length, 2);

      await parked(yard.id, adminCookie, spots[1]!);
      assert.equal(await ended(oldest!), true);
      assert.equal(await ended(younger!), false);
      // Confirming adds no mark, so a full yard allows it.
      assert.equal((await act(yard.id, younger!, 'confirm', adminCookie)).status, 200);
      assert.equal(await activeRows(), 200);
      const refused = await park(yard.id, adminCookie, spots[2]!);
      assert.equal(refused.status, 429);
      assert.equal(refused.body.error.code, 'limit_reached');
      assert.equal(await activeRows(), 200);
    });

    test('cars placed at once do not pass the limit of the yard', async () => {
      const { yard, spots } = await crowded();
      await seed(yard.id, 199, spots[10]!, 1);
      const together = await Promise.all(spots.slice(0, 5).map((spot) => park(yard.id, adminCookie, spot)));
      assert.deepEqual(codes(together), [200, 'limit_reached', 'limit_reached', 'limit_reached', 'limit_reached']);
      assert.equal(await activeRows(), 200);
    });
  });

  test('a mark records the space of the plan that the car covers, and none between spaces', async () => {
    const input = fixture('demo');
    input.yard.parkingSpaces = [{ id: 'a', kind: 'electric', ...placeOf(first), length: 5, width: 2.5 }];
    const yard = await create(input);
    const cookie = await neighbour(yard.id);
    assert.equal((await park(yard.id, cookie, first)).status, 200);
    assert.equal((await park(yard.id, cookie, { ...first, x: 14.25 })).status, 200);
    const { rows } = await db.query('SELECT x, space_id FROM parking_sessions ORDER BY x');
    assert.deepEqual(rows, [
      { x: first.x, space_id: 'a' },
      { x: 14.25, space_id: null },
    ]);
  });
});
