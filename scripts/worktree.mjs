// A development stack of its own for one Git worktree: project name, port, database and session cookie.
// Usage: node scripts/worktree.mjs up [--copy] [--force] | stop | down
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as sleep } from 'node:timers/promises';
import { parseArgs } from 'node:util';

const MAIN_PROJECT = 'spgs';
export const PREFIX = 'spgs-wt-';
const FIRST_PORT = 3082; // 3080 is the main stack, 3081 the preview.
const MAX_RUNNING = 2;
const LOCK_PORT = 3079;
const LOCK_MINUTES = 15;

/** Readable and unique: two worktrees may have folders with the same name. */
export function projectName(path) {
  const slug = basename(path)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, 30);
  return `${PREFIX}${slug}-${createHash('sha256').update(path).digest('hex').slice(0, 6)}`;
}

export const envValue = (text, key) => new RegExp(`^${key}=(.*)$`, 'm').exec(text)?.[1]?.trim();

/** Sets the given keys, removes those set to `undefined` and keeps every other line. */
export function mergeEnv(text, values) {
  const kept = text.split('\n').filter((line) => line && !(line.split('=')[0] in values));
  const set = Object.entries(values).filter(([, value]) => value !== undefined);
  return [...kept, ...set.map(([key, value]) => `${key}=${value}`), ''].join('\n');
}

export async function choosePort(taken, isFree) {
  for (let port = FIRST_PORT; port < FIRST_PORT + 100; port++) {
    if (!taken.has(port) && (await isFree(port))) return port;
  }
  throw new Error('No free port for a new stack');
}

const isFree = (port) =>
  new Promise((resolve) => {
    const server = createServer()
      .once('error', () => resolve(false))
      .listen(port, '127.0.0.1', () => server.close(() => resolve(true)));
  });

/**
 * One start at a time, so that two cannot take the same port or both pass the limit. An open port is the lock:
 * the system frees it even when the process is killed.
 */
async function takeStartLock() {
  for (let second = 0; second < LOCK_MINUTES * 60; second++) {
    const server = createServer();
    const taken = await new Promise((resolve) => {
      server.once('error', () => resolve(false)).listen(LOCK_PORT, '127.0.0.1', () => resolve(true));
    });
    if (taken) return server;
    if (second === 0) console.log('Waiting for another `wt-up` to finish.');
    await sleep(1000);
  }
  throw new Error(`Port ${LOCK_PORT} stayed busy. Another \`wt-up\` may hang, or another program uses the port.`);
}

/** Runs a command and returns its output. With `stdio: 'inherit'` the output goes to the terminal. */
function run(command, args, options = {}) {
  const result = spawnSync(command, args, { encoding: 'utf8', maxBuffer: 512 * 1024 * 1024, ...options });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    // No arguments here: this message goes to logs.
    throw new Error(`${command} failed (${result.signal ?? result.status})\n${result.stderr ?? ''}`.trim());
  }
  return result.stdout ?? '';
}

const readEnv = (directory) => {
  const file = join(directory, '.env');
  return existsSync(file) ? readFileSync(file, 'utf8') : '';
};

function checkout() {
  const [root, gitDir, commonDir] = run('git', [
    'rev-parse',
    '--path-format=absolute',
    '--show-toplevel',
    '--git-dir',
    '--git-common-dir',
  ])
    .trim()
    .split('\n');
  if (gitDir === commonDir) throw new Error('This is the main checkout. Use `make up` and `make down` here.');
  return root;
}

/** Ports written in other worktrees belong to them, also while their stacks are stopped. */
function reservedPorts(root) {
  const others = run('git', ['worktree', 'list', '--porcelain'])
    .split('\n')
    .filter((line) => line.startsWith('worktree '))
    .map((line) => line.slice('worktree '.length))
    .filter((path) => path !== root);
  return new Set(others.map((path) => Number(envValue(readEnv(path), 'SPGS_PORT'))));
}

const runningStacks = () =>
  JSON.parse(run('docker', ['compose', 'ls', '--format', 'json']))
    .map((stack) => stack.Name)
    .filter((name) => name.startsWith(PREFIX));

/** The project is always passed with -p, which wins over `.env`, so no command can reach the main stack. */
const composeFor = (root, env) => (project, args, options) =>
  run('docker', ['compose', '--project-directory', root, '-f', join(root, 'compose.yaml'), '-p', project, ...args], {
    env,
    ...options,
  });

/** Copies through memory: the data may be real, so it is never written to a file or quoted in an error. */
function copyDatabase(compose, name) {
  const inDatabase = (script) => ['exec', '-T', 'db', 'sh', '-c', script];
  try {
    const dump = compose(
      MAIN_PROJECT,
      inDatabase('exec pg_dump --no-owner --no-privileges -U "$POSTGRES_USER" -d "$POSTGRES_DB"'),
    );
    compose(
      name,
      inDatabase('exec psql -q -v ON_ERROR_STOP=1 --single-transaction -U "$POSTGRES_USER" -d "$POSTGRES_DB"'),
      { input: dump },
    );
  } catch {
    // The details can quote rows of the database.
    throw new Error('Copying the main database failed. Check that the main stack runs.');
  }
}

const show = { stdio: 'inherit' };
const startWeb = (compose, name) => compose(name, ['up', '--build', '--wait', 'web'], show);

/** The first start of a stack. The caller removes the database if any step fails. */
function create(compose, name, copy) {
  if (copy) {
    compose(name, ['up', '--wait', 'db'], show);
    copyDatabase(compose, name);
  }
  startWeb(compose, name);
  if (!copy) {
    // Only the name is on the command line: Compose takes the value from the environment.
    compose(name, ['exec', '-T', '-e', 'SPGS_SEED_PASSWORD', 'api', 'node', 'dist/src/members/seed.js'], show);
  }
}

/**
 * `.env` may be a link to the file of the main checkout, which must never be changed from here. A rename replaces the
 * link itself and does not follow it, and a killed run leaves no half of a file.
 */
function writeEnv(root, values) {
  const draft = join(root, `.env.${process.pid}`);
  writeFileSync(draft, mergeEnv(readEnv(root), values));
  renameSync(draft, join(root, '.env'));
}

async function up(root, name, { copy, force }) {
  const text = readEnv(root);
  const saved = envValue(text, 'COMPOSE_PROJECT_NAME') === name && Number(envValue(text, 'SPGS_PORT'));
  const port = saved || (await choosePort(reservedPorts(root), isFree));
  const values = { COMPOSE_PROJECT_NAME: name, SPGS_PORT: String(port), SPGS_COOKIE_SUFFIX: `_${port}` };
  // Before anything can fail: from now on plain Compose commands here stay away from the main stack.
  writeEnv(root, values);

  const others = runningStacks().filter((stack) => stack !== name);
  if (others.length >= MAX_RUNNING && !force) {
    throw new Error(`Already running: ${others.join(', ')}. Stop one with \`make wt-stop\`, or add force=1.`);
  }
  const compose = composeFor(root, { ...process.env, ...values });
  const remove = () => compose(name, ['down', '--volumes'], show);
  let exists = Boolean(run('docker', ['volume', 'ls', '-q', '--filter', `name=^${name}_db-data$`]).trim());
  // A start that was killed could not clean up after itself.
  if (exists && envValue(text, 'SPGS_STACK_PENDING')) {
    remove();
    exists = false;
  }

  if (exists) {
    if (copy) throw new Error('This stack already has a database. Run `make wt-down` before copying.');
    startWeb(compose, name);
  } else {
    // Ctrl-C stops the running command, and the script lives on to remove the unfinished stack.
    for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(signal, () => {});
    writeEnv(root, { SPGS_STACK_PENDING: '1' });
    try {
      create(compose, name, copy);
    } catch (error) {
      // The log of a copy can quote its rows.
      if (!copy) compose(name, ['logs', '--tail', '40', 'api'], show);
      remove();
      throw error;
    }
    writeEnv(root, { SPGS_STACK_PENDING: undefined });
  }
  console.log(`http://localhost:${port}`);
}

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { copy: { type: 'boolean' }, force: { type: 'boolean' } },
  });
  const [command] = positionals;
  if (!['up', 'stop', 'down'].includes(command)) throw new Error('Use: up [--copy] [--force] | stop | down');
  const root = checkout();
  const name = projectName(root);
  if (command === 'up') {
    const lock = await takeStartLock();
    try {
      return await up(root, name, values);
    } finally {
      lock.close();
    }
  }
  const args = command === 'stop' ? ['stop'] : ['down', '--volumes', '--rmi', 'local', '--remove-orphans'];
  // Every profile: an HTTPS entry left from `make phone-up` would open the next start to the home network.
  composeFor(root, process.env)(name, ['--profile', '*', ...args], { stdio: 'inherit' });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
