// The script in a throwaway home folder, with a `docker` that only records its calls. It never reaches a database.
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, beforeEach, test } from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('database-backup.mjs', import.meta.url));
const base = mkdtempSync(join(tmpdir(), 'spgs-backup-test-'));
const log = join(base, 'docker.log');
const folder = join(base, 'spgs-backups', 'spgs-wt-demo');

const FAKE_DOCKER = `#!/bin/sh
echo "$*" | head -n 1 >> "$FAKE_LOG"
case "$*" in
  *pg_dump*) echo "secret-plate" ;;
  *"--services"*) echo "\${FAKE_SERVICES-api}" ;;
  "compose config"*) echo '{"name":"spgs-wt-demo","services":{"db":{"image":"postgres:test"}}}' ;;
  run*) cat >/dev/null; printf '%b' "\${FAKE_COUNTS-migrations.knex_migrations|10\\npublic.cars|7\\n}" ;;
esac
if [ -n "$FAKE_FAIL" ]; then
  case "$*" in *"$FAKE_FAIL"*) echo "row: secret-plate" >&2; exit "\${FAKE_STATUS:-1}";; esac
fi
case "$*" in *pg_dump*) if [ -n "$FAKE_SLOW" ]; then exec sleep 20; fi ;; esac
`;

const environment = (env) => ({ PATH: `${join(base, 'bin')}:${process.env.PATH}`, HOME: base, FAKE_LOG: log, ...env });
const run = (args, env = {}) =>
  spawnSync(process.execPath, [script, ...args], { encoding: 'utf8', env: environment(env) });
const calls = () => (existsSync(log) ? readFileSync(log, 'utf8') : '');
const files = () => (existsSync(folder) ? readdirSync(folder) : []);
const mode = (path) => statSync(path).mode & 0o777;
const addBackup = (name) => {
  mkdirSync(folder, { recursive: true });
  writeFileSync(join(folder, name), 'dump');
};

mkdirSync(join(base, 'bin'));
writeFileSync(join(base, 'bin', 'docker'), FAKE_DOCKER, { mode: 0o755 });
after(() => rmSync(base, { recursive: true, force: true }));
beforeEach(() => {
  rmSync(log, { force: true });
  rmSync(join(base, 'spgs-backups'), { recursive: true, force: true });
});

test('a backup is kept outside the repository, only for its owner, and only counts are printed', () => {
  mkdirSync(folder, { recursive: true, mode: 0o755 });
  const result = run(['backup']);
  assert.equal(result.status, 0, result.stderr);
  const [name, ...others] = files();
  assert.match(name, /^\d{4}-\d\d-\d\dT[\d-]+Z\.dump$/);
  assert.deepEqual(others, []);
  assert.equal(readFileSync(join(folder, name), 'utf8'), 'secret-plate\n');
  assert.equal(mode(join(folder, name)), 0o600);
  assert.equal(mode(folder), 0o700);
  assert.equal(mode(join(base, 'spgs-backups')), 0o700);
  assert.match(result.stdout, /cars: 7/);
  assert.doesNotMatch(result.stdout + result.stderr, /secret/);
});

for (const [name, env, message] of [
  ['a failed dump', { FAKE_FAIL: 'pg_dump' }, /backup failed/],
  ['a copy that does not restore', { FAKE_FAIL: 'run --rm', FAKE_STATUS: '3' }, /does not restore/],
  ['a check that cannot start', { FAKE_FAIL: 'run --rm', FAKE_STATUS: '125' }, /check could not run/],
  ['a copy without tables', { FAKE_COUNTS: '' }, /no SPGS database/],
  ['a copy without applied migrations', { FAKE_COUNTS: 'migrations.knex_migrations|0\\n' }, /no SPGS database/],
]) {
  test(`${name} leaves no file and quotes no row`, () => {
    const result = run(['backup'], env);
    assert.equal(result.status, 1);
    assert.match(result.stderr, message);
    assert.doesNotMatch(result.stdout + result.stderr, /secret/);
    assert.deepEqual(files(), []);
  });
}

test('an interrupted backup leaves no file', async () => {
  const child = spawn(process.execPath, [script, 'backup'], {
    env: environment({ FAKE_SLOW: '1' }),
    stdio: 'ignore',
    detached: true,
  });
  const closed = new Promise((done) => child.on('close', done));
  while (!files().some((name) => statSync(join(folder, name)).size > 0)) await sleep(20);
  assert.match(files()[0], /\.partial$/);
  // Like Ctrl-C in a terminal: the whole process group gets the signal.
  process.kill(-child.pid, 'SIGINT');
  assert.equal(await closed, 1);
  assert.deepEqual(files(), []);
});

test('the next backup removes the file of a killed run and keeps one that is being written', () => {
  const { pid: dead } = spawnSync(process.execPath, ['-e', '']);
  addBackup(`2027-01-01T10-00-00-000Z.dump.${dead}.partial`);
  addBackup(`2027-01-01T11-00-00-000Z.dump.${process.pid}.partial`);
  assert.equal(run(['backup']).status, 0);
  assert.deepEqual(
    files().filter((name) => name.endsWith('.partial')),
    [`2027-01-01T11-00-00-000Z.dump.${process.pid}.partial`],
  );
});

test('a check takes the latest finished backup or the named one, without the working database', () => {
  for (const name of ['2027-01-01T10-00-00-000Z.dump', '2027-01-02T10-00-00-000Z.dump']) addBackup(name);
  addBackup('2027-01-03T10-00-00-000Z.dump.1.partial');
  assert.match(run(['verify', '']).stdout, /restores: .*2027-01-02/);
  assert.match(run(['verify', '2027-01-01T10-00-00-000Z.dump']).stdout, /restores: .*2027-01-01/);
  assert.match(run(['verify', join(folder, '2027-01-01T10-00-00-000Z.dump')]).stdout, /restores: .*2027-01-01/);
  assert.match(calls(), /--network none/);
  assert.doesNotMatch(calls(), / exec /);
});

test('a check without a backup or with a wrong name fails clearly', () => {
  assert.match(run(['verify']).stderr, /No backup in/);
  assert.match(run(['verify', 'missing.dump']).stderr, /Cannot open .*missing\.dump/);
});

test('a restore without the name of this stack changes nothing', () => {
  addBackup('2027-01-01T10-00-00-000Z.dump');
  for (const args of [[], ['--confirm', ''], ['--confirm', '1'], ['--confirm', 'spgs']]) {
    const result = run(['restore', '2027-01-01T10-00-00-000Z.dump', ...args]);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /confirm=spgs-wt-demo/);
  }
  assert.equal(run(['restore', '', '--confirm', 'spgs-wt-demo']).status, 1);
  assert.doesNotMatch(calls(), /exec|stop/);
});

const restore = (env) => {
  addBackup('2027-01-01T10-00-00-000Z.dump');
  return run(['restore', '2027-01-01T10-00-00-000Z.dump', '--confirm', 'spgs-wt-demo'], env);
};

test('a restore checks the file, stops the API, saves the current data and starts the API again', () => {
  const result = restore();
  assert.equal(result.status, 0, result.stderr);
  assert.match(calls(), /run --rm[\s\S]*stop api[\s\S]*pg_dump[\s\S]*run --rm[\s\S]*sh -ec[\s\S]*start --wait api/);
  assert.equal(files().length, 2);
});

test('a restore leaves an API that did not run stopped', () => {
  assert.equal(restore({ FAKE_SERVICES: 'db' }).status, 0);
  assert.doesNotMatch(calls(), /(stop|start --wait) api/);
});

test('a broken file never reaches the working database', () => {
  assert.equal(restore({ FAKE_FAIL: 'run --rm', FAKE_STATUS: '3' }).status, 1);
  assert.doesNotMatch(calls(), /exec|stop/);
});

test('without a copy of the current data nothing is replaced, and the API starts again', () => {
  assert.equal(restore({ FAKE_FAIL: 'pg_dump' }).status, 1);
  assert.doesNotMatch(calls(), /sh -ec/);
  assert.match(calls(), /start --wait api\n$/);
});

test('a failed replacement names the saved data, quotes no row and starts the API again', () => {
  const result = restore({ FAKE_FAIL: 'dropdb' });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /data from before: .*\.dump/);
  assert.doesNotMatch(result.stdout + result.stderr, /secret/);
  assert.match(calls(), /start --wait api\n$/);
});
