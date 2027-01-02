import assert from 'node:assert/strict';
import { createServer, type AddressInfo } from 'node:net';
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
  const attempt = async () => {
    throw failure('ECONNREFUSED');
  };
  await assert.rejects(
    waitForDatabase(attempt, { timeout: 20, pause: 5 }),
    /did not start within 0.02 seconds \(ECONNREFUSED\)/,
  );
});

test('does not repeat an error that waiting cannot fix', async () => {
  const { state, attempt } = database('28P01');
  await assert.rejects(waitForDatabase(attempt, { pause: 1 }), { code: '28P01' });
  assert.equal(state.attempts, 1);
});

test('reports a closed port with a code to wait for', async () => {
  const server = createServer().listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  const { port } = server.address() as AddressInfo;
  await new Promise((resolve) => server.close(resolve));
  await assert.rejects(ping(`postgresql://nobody@127.0.0.1:${port}/none`), { code: 'ECONNREFUSED' });
});
