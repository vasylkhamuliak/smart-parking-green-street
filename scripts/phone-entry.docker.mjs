// The HTTPS entry of `make phone-up`: the real Caddyfile, image and certificate script, in front of a stub.
// Needs Docker, so it runs with `make test-e2e` and not with the unit tests. The port is on this computer only.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { request } from 'node:https';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const host = 'fictional-phone.local';
const image = /image: (caddy:\S+)/.exec(readFileSync(join(root, 'compose.yaml'), 'utf8'))[1];
const work = mkdtempSync(join(tmpdir(), 'spgs-phone-test-'));
const docker = (...args) => execFileSync('docker', args, { encoding: 'utf8' }).trim();
let container;
let port;

/** The certificate is checked against its authority and name, as on the phone. */
const get = (path) =>
  new Promise((resolve, reject) => {
    const ca = readFileSync(join(work, '.phone', 'ca.crt'));
    request(
      { host: '127.0.0.1', port, path, ca, servername: host, headers: { Host: host }, timeout: 5000 },
      (answer) => {
        let body = '';
        answer.on('data', (part) => (body += part)).on('end', () => resolve({ status: answer.statusCode, body }));
      },
    )
      .on('timeout', function () {
        this.destroy(new Error('No answer'));
      })
      .on('error', reject)
      .end();
  });

before(async () => {
  execFileSync('sh', [join(root, 'tools/phone/cert.sh'), host], { cwd: work, stdio: 'ignore' });
  container = docker(
    ...['run', '--detach', '--rm', '--add-host', 'web:127.0.0.1', '--publish', '127.0.0.1::3443'],
    ...['--volume', `${join(root, 'tools/phone/Caddyfile')}:/etc/caddy/Caddyfile:ro`],
    ...['--volume', `${join(work, '.phone')}:/certs:ro`],
    ...[image, 'sh', '-c'],
    'caddy respond --listen 127.0.0.1:3080 application & exec caddy run --config /etc/caddy/Caddyfile',
  );
  port = Number(docker('port', container, '3443/tcp').split(':').at(-1));
  let last;
  for (let attempt = 0; attempt < 100; attempt++) {
    last = await get('/').catch((error) => error);
    if (last.status === 200) return;
    await sleep(100);
  }
  throw new Error(`The entry did not start: ${last.message ?? last.status}`);
});
after(() => {
  if (container) docker('rm', '--force', container);
  rmSync(work, { recursive: true, force: true });
});

test('pages, the API and what the pages load pass through', async () => {
  for (const path of ['/', '/yards', '/api/health', '/_next/static/chunks/a.js', '/_next/hmr?id=a']) {
    assert.deepEqual(await get(path), { status: 200, body: 'application' }, path);
  }
});

test('the tools of the development server are closed, however the path is written', async () => {
  for (const path of [
    '/__nextjs_restart_dev',
    '/__nextjs_original-stack-frames',
    '/__nextjs_launch-editor?file=a',
    '/_next/mcp',
    '/__NEXTJS_restart_dev',
    '/__nextjs%5Frestart_dev',
    '//__nextjs_restart_dev',
    '/a/../__nextjs_restart_dev',
  ]) {
    assert.deepEqual(await get(path), { status: 404, body: '' }, path);
  }
});
