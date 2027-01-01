// A development stack of its own for one Git worktree: project name, port, database and session cookie.
// Usage: node scripts/worktree.mjs up [--copy] [--force] | stop | down
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const MAIN_PROJECT = 'spgs';
const PREFIX = 'spgs-wt-';
const FIRST_PORT = 3082; // 3080 is the main stack, 3081 the preview.
const MAX_RUNNING = 2;

/** Readable and unique: two worktrees may have folders with the same name. */
export function projectName(path) {
  const slug = basename(path)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, 30);
  return `${PREFIX}${slug}-${createHash('sha256').update(path).digest('hex').slice(0, 6)}`;
}

export const envValue = (text, key) => new RegExp(`^${key}=(.*)$`, 'm').exec(text)?.[1]?.trim();

/** Sets the given keys and keeps every other line. */
export function mergeEnv(text, values) {
  const kept = text.split('\n').filter((line) => line && !(line.split('=')[0] in values));
  return [...kept, ...Object.entries(values).map(([key, value]) => `${key}=${value}`), ''].join('\n');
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

/** Runs a command and returns its output. With `stdio: 'inherit'` the output goes to the terminal. */
function run(command, args, options = {}) {
  const result = spawnSync(command, args, { encoding: 'utf8', maxBuffer: 512 * 1024 * 1024, ...options });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error(`${command} ${args.join(' ')} failed\n${result.stderr ?? ''}`.trim());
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

/** Copies through memory: the data may be real, so it is never written to a file. */
function copyDatabase(compose, name) {
  const inDatabase = (script) => ['exec', '-T', 'db', 'sh', '-c', script];
  const dump = compose(
    MAIN_PROJECT,
    inDatabase('exec pg_dump --no-owner --no-privileges -U "$POSTGRES_USER" -d "$POSTGRES_DB"'),
  );
  compose(
    name,
    inDatabase('exec psql -q -v ON_ERROR_STOP=1 --single-transaction -U "$POSTGRES_USER" -d "$POSTGRES_DB"'),
    { input: dump },
  );
}

async function up(root, name, { copy, force }) {
  const others = runningStacks().filter((stack) => stack !== name);
  if (others.length >= MAX_RUNNING && !force) {
    throw new Error(`Already running: ${others.join(', ')}. Stop one with \`make wt-stop\`, or add force=1.`);
  }
  const fresh = !run('docker', ['volume', 'ls', '-q', '--filter', `name=^${name}_db-data$`]).trim();
  if (copy && !fresh) throw new Error('This stack already has a database. Run `make wt-down` before copying.');

  const text = readEnv(root);
  const saved = envValue(text, 'COMPOSE_PROJECT_NAME') === name && Number(envValue(text, 'SPGS_PORT'));
  const port = saved || (await choosePort(reservedPorts(root), isFree));
  const values = { COMPOSE_PROJECT_NAME: name, SPGS_PORT: String(port), SPGS_COOKIE_SUFFIX: `_${port}` };
  writeFileSync(join(root, '.env'), mergeEnv(text, values));

  const compose = composeFor(root, { ...process.env, ...values });
  const show = { stdio: 'inherit' };
  if (copy) {
    compose(name, ['up', '--wait', 'db'], show);
    try {
      copyDatabase(compose, name);
    } catch (error) {
      compose(name, ['down', '--volumes'], show);
      throw error;
    }
  }
  compose(name, ['up', '--build', '--wait', 'web'], show);
  if (fresh && !copy) {
    const password = `SPGS_SEED_PASSWORD=${process.env.PASSWORD ?? ''}`;
    compose(name, ['exec', '-T', '-e', password, 'api', 'node', 'dist/src/members/seed.js'], show);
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
  if (command === 'up') return up(root, name, values);
  const args = command === 'stop' ? ['stop'] : ['down', '--volumes', '--rmi', 'local', '--remove-orphans'];
  composeFor(root, process.env)(name, args, { stdio: 'inherit' });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
