// Rebuilds and restarts the API when sources change. It polls because file
// events from bind mounts can be lost, and a poll of a few files is cheap.
import { spawn, spawnSync } from 'node:child_process';
import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

const watched = ['src', '../../packages/yard/src', '../../packages/shared/src'];
const fingerprint = () =>
  watched
    .flatMap((root) => readdirSync(root, { recursive: true }).map((name) => join(root, name)))
    .map((path) => `${path}:${statSync(path, { throwIfNoEntry: false })?.mtimeMs}`)
    .join('\n');

let server;
let stopping = false;
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    stopping = true;
    if (!server || server.exitCode !== null) process.exit(0);
    server.once('exit', () => process.exit(0));
    server.kill(signal);
  });
}

let seen;
while (!stopping) {
  const current = fingerprint();
  if (current !== seen) {
    seen = current;
    // A broken edit keeps the previous server running. The import also covers
    // packages/, which the build does not compile.
    const works = (command, args) => spawnSync(command, args, { stdio: 'inherit' }).status === 0;
    if (works('npm', ['run', '--silent', 'build']) && works('node', ['-e', "import('./dist/src/app.js')"])) {
      if (server && server.exitCode === null && server.signalCode === null) {
        const exited = new Promise((resolve) => server.once('exit', resolve));
        server.kill('SIGTERM');
        await exited;
      }
      server = spawn('node', ['dist/src/main.js'], { stdio: 'inherit' });
    }
  }
  await sleep(1000);
}
