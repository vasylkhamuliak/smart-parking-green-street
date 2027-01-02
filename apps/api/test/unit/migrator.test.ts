import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer, type AddressInfo, type Socket } from 'node:net';
import { test } from 'node:test';
import { ping, waitForDatabase } from '../../migrator.ts';

const failure = (code: string) => Object.assign(new Error(code), { code });

/** Fails with each code in turn, then connects. */
function database(...codes: string[]) {
  const state = { attempts: 0 };
  const attempt = async () => {
    const code = codes[state.attempts++];
    if (code) throw failure(code);
  };
  return { state, attempt };
}

test('waits while the database starts', async () => {
  const { state, attempt } = database('ENOTFOUND', 'EAI_AGAIN', 'ECONNREFUSED', 'ECONNRESET', '57P03');
  await waitForDatabase(attempt, { pause: 1 });
  assert.equal(state.attempts, 6);
});

test('gives up when the database does not start in time', async () => {
  let attempts = 0;
  const attempt = async () => {
    attempts++;
    throw failure('ECONNREFUSED');
  };
  const started = Date.now();
  await assert.rejects(
    waitForDatabase(attempt, { timeout: 200, pause: 20 }),
    /did not start within 0.2 seconds \(ECONNREFUSED\)/,
  );
  assert.ok(attempts > 1);
  assert.ok(Date.now() - started >= 150);
});

test('does not repeat an error that waiting cannot fix', async () => {
  const { state, attempt } = database('28P01');
  await assert.rejects(waitForDatabase(attempt, { pause: 1 }), { code: '28P01' });
  assert.equal(state.attempts, 1);
});

test('reports a closed port with a code to wait for', async () => {
  const server = createServer().listen(0, '127.0.0.1');
  await once(server, 'listening');
  const { port } = server.address() as AddressInfo;
  await new Promise((resolve) => server.close(resolve));
  await assert.rejects(ping(`postgresql://nobody@127.0.0.1:${port}/none`), { code: 'ECONNREFUSED' });
});

test('does not depend on the server to close a refused connection', { timeout: 5_000 }, async (t) => {
  const fields = Buffer.from('SFATAL\0C57P03\0Mthe database system is starting up\0\0');
  const refusal = Buffer.alloc(5);
  refusal.write('E');
  refusal.writeInt32BE(fields.length + 4, 1);
  const sockets: Socket[] = [];
  const server = createServer({ allowHalfOpen: true }, (socket) => {
    sockets.push(socket);
    socket.on('error', () => {});
    socket.once('data', () => socket.write(Buffer.concat([refusal, fields])));
  }).listen(0, '127.0.0.1');
  // Also after a timeout, or the open sockets would keep the whole run waiting.
  t.after(() => {
    for (const socket of sockets) socket.destroy();
    server.close();
  });
  await once(server, 'listening');
  const { port } = server.address() as AddressInfo;
  await assert.rejects(ping(`postgresql://nobody@127.0.0.1:${port}/none`), { code: '57P03' });
});
