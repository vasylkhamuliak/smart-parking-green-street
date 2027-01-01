// The script and the Make targets in a throwaway repository, with a `docker` that only records its calls.
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { chmodSync, copyFileSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, beforeEach, test } from 'node:test';
import { fileURLToPath } from 'node:url';

const source = fileURLToPath(new URL('..', import.meta.url));
const base = mkdtempSync(join(tmpdir(), 'spgs-wt-test-'));
const main = join(base, 'main');
const task = join(base, 'task');
const log = join(base, 'docker.log');

const FAKE_DOCKER = `#!/bin/sh
echo "$*" >> "$FAKE_LOG"
if [ -n "$FAKE_SLOW" ]; then sleep 0.3; fi
if [ -n "$FAKE_FAIL" ]; then
  case "$*" in *"$FAKE_FAIL"*) echo "row: secret-plate" >&2; exit 1;; esac
fi
case "$*" in
  "compose ls"*) echo "\${FAKE_STACKS:-[]}" ;;
  "compose config"*) echo "$FAKE_CONFIG" ;;
  "volume ls"*) echo "$FAKE_VOLUME" ;;
esac
`;

const exec = (command, args, cwd, env = {}) =>
  spawnSync(command, args, {
    cwd,
    encoding: 'utf8',
    env: { PATH: `${join(base, 'bin')}:${process.env.PATH}`, HOME: base, FAKE_LOG: log, ...env },
  });
const git = (...args) => exec('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.test', ...args], main);
const wt = (args, env) => exec('node', ['scripts/worktree.mjs', ...args], task, env);
const calls = () => (existsSync(log) ? readFileSync(log, 'utf8') : '');
const dotEnv = () => readFileSync(join(task, '.env'), 'utf8');

mkdirSync(join(base, 'bin'));
writeFileSync(join(base, 'bin', 'docker'), FAKE_DOCKER);
chmodSync(join(base, 'bin', 'docker'), 0o755);
mkdirSync(join(main, 'scripts'), { recursive: true });
for (const file of ['Makefile', 'compose.yaml', 'scripts/worktree.mjs', 'scripts/database-backup.mjs']) {
  copyFileSync(join(source, file), join(main, file));
}
git('init', '-q');
git('add', '.');
git('commit', '-qm', 'start');
git('worktree', 'add', '-q', '--detach', task);
after(() => rmSync(base, { recursive: true, force: true }));
beforeEach(() => {
  rmSync(log, { force: true });
  rmSync(join(task, '.env'), { force: true });
});

const guarded = [
  'up',
  'down',
  'restart',
  'logs',
  'migrate',
  'migrate-rollback',
  'migrate-status',
  'seed',
  'preview-up',
  'db-backup',
  'db-verify',
  'db-restore',
];

test('in a worktree without its own stack no Make target reaches the main stack', () => {
  for (const target of guarded) assert.notEqual(exec('make', [target], task).status, 0, target);
  assert.equal(calls(), '');
  assert.equal(exec('make', ['down'], main).status, 0);
});

test('a refused start already points the worktree at its own project', () => {
  const stacks = JSON.stringify([{ Name: 'spgs-wt-a' }, { Name: 'spgs-wt-b' }]);
  assert.notEqual(wt(['up'], { FAKE_STACKS: stacks }).status, 0);
  assert.match(dotEnv(), /^COMPOSE_PROJECT_NAME=spgs-wt-task-/m);
  assert.equal(exec('make', ['down'], task).status, 0);
});

test('only 1 switches the copy and force flags on', () => {
  const dry = (...args) => exec('make', ['-n', 'wt-up', ...args], task).stdout;
  assert.doesNotMatch(dry('copy=0', 'force=0'), /--copy|--force/);
  assert.match(dry('copy=1', 'force=1'), /--copy --force/);
});

for (const [step, args] of [
  ['up --wait db', ['up', '--copy']],
  ['psql', ['up', '--copy']],
  ['up --build', ['up', '--copy']],
  ['seed.js', ['up']],
]) {
  test(`a new stack that fails at "${step}" leaves no database`, () => {
    const result = wt(args, { FAKE_FAIL: step, SPGS_SEED_PASSWORD: 'secret-password' });
    assert.notEqual(result.status, 0);
    assert.match(calls(), /down --volumes\n$/);
    assert.doesNotMatch(result.stderr.replace(/^row: secret-plate$/gm, ''), /secret/);
  });
}

test('a failed copy does not quote the database, and the password stays out of the commands', () => {
  assert.doesNotMatch(wt(['up', '--copy'], { FAKE_FAIL: 'psql' }).stderr, /secret/);
  assert.equal(wt(['up'], { SPGS_SEED_PASSWORD: 'secret-password' }).status, 0);
  assert.doesNotMatch(calls(), /secret/);
});

test('a database left by an interrupted start is replaced, a finished one is kept', () => {
  assert.equal(wt(['up']).status, 0);
  rmSync(log);
  assert.equal(wt(['up'], { FAKE_VOLUME: 'x' }).status, 0);
  assert.doesNotMatch(calls(), /down|seed/);

  writeFileSync(join(task, '.env'), dotEnv() + 'SPGS_STACK_PENDING=1\n');
  rmSync(log);
  assert.equal(wt(['up'], { FAKE_VOLUME: 'x' }).status, 0);
  assert.match(calls(), /down --volumes[\s\S]*seed\.js/);
  assert.doesNotMatch(dotEnv(), /PENDING/);
});

test('a linked .env becomes a file of its own and the main one is not changed', () => {
  writeFileSync(join(main, '.env'), 'SPGS_PORT=3080\n');
  symlinkSync(join(main, '.env'), join(task, '.env'));
  assert.equal(wt(['up']).status, 0);
  assert.equal(readFileSync(join(main, '.env'), 'utf8'), 'SPGS_PORT=3080\n');
  assert.equal(lstatSync(join(task, '.env')).isSymbolicLink(), false);
});

// Left running, the HTTPS entry of `make phone-up` would open the next start to the home network.
test('stopping or removing a stack also takes the optional services', () => {
  for (const command of ['stop', 'down']) {
    rmSync(log, { force: true });
    assert.equal(wt([command]).status, 0);
    assert.match(calls(), new RegExp(`-p spgs-wt-task-\\w+ --profile \\* ${command}`));
  }
});

test('only 1 forces a rollback', () => {
  const dry = (value) => exec('make', ['-n', 'migrate-rollback', `force=${value}`], main).stdout;
  assert.doesNotMatch(dry(0), /--force/);
  assert.match(dry(1), /--force/);
});

test('starts at the same moment run one after another and take different ports', async () => {
  const second = join(base, 'second');
  git('worktree', 'add', '-q', '--detach', second);
  const start = (cwd) =>
    new Promise((resolve) => {
      const env = { PATH: `${join(base, 'bin')}:${process.env.PATH}`, HOME: base, FAKE_LOG: log, FAKE_SLOW: '1' };
      spawn('node', ['scripts/worktree.mjs', 'up'], { cwd, env, stdio: 'ignore' }).on('close', resolve);
    });
  assert.deepEqual(await Promise.all([start(task), start(second)]), [0, 0]);
  const port = (directory) => /^SPGS_PORT=(\d+)$/m.exec(readFileSync(join(directory, '.env'), 'utf8'))[1];
  assert.notEqual(port(task), port(second));
  // Everything that one start asks from Docker comes before the first question of the other.
  const projects = calls()
    .split('\n')
    .map((line) => /-p (spgs-wt-[a-z]+)/.exec(line)?.[1])
    .filter(Boolean);
  assert.equal(projects.filter((name, index) => name !== projects[index - 1]).length, 2);
});

test('the values of the backup targets reach the script as they are and never run', () => {
  const proof = join(base, 'proof');
  for (const text of [`"; touch ${proof}; "`, `\`touch ${proof}\``, `$(shell touch ${proof})`, `$$(touch ${proof})`]) {
    for (const args of [
      ['db-verify', `file=${text}`],
      ['db-restore', `file=${text}`, `confirm=${text}`],
    ]) {
      assert.notEqual(exec('make', args, main).status, 0);
      assert.equal(existsSync(proof), false, args.join(' '));
    }
  }
});

test('a quoted backup name arrives unchanged', () => {
  const stacks = { FAKE_CONFIG: '{"name":"spgs","services":{"db":{"image":"postgres:test"}}}' };
  const result = exec('make', ['db-verify', 'file=a"b\'$(x).dump'], main, stacks);
  assert.match(result.stderr, /a"b'\$\(x\)\.dump/);
});
