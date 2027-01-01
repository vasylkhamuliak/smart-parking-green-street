// Backs up the local database to a file, proves that a file restores, and restores the working database from it.
// Usage: node scripts/database-backup.mjs backup | verify [file] | restore <file> --confirm <project>
// The data may be real: files are for the owner only, and errors of PostgreSQL stay hidden, because they quote rows.
import { spawnSync } from 'node:child_process';
import { chmodSync, closeSync, fsyncSync, mkdirSync, openSync, readdirSync, renameSync, rmSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const REPOSITORY = fileURLToPath(new URL('..', import.meta.url));
const BACKUP = /^\d{4}-\d\d-\d\dT[\d-]+Z\.dump$/;
const PARTIAL = /\.(\d+)\.partial$/;
const DOES_NOT_RESTORE = 3;

/**
 * Runs inside a throwaway container with the backup as its input. The server has no network and keeps its files in
 * memory. It is the child of this script and not a service, so nothing stays behind when the script ends.
 */
const CHECK = `
data=/var/lib/postgresql/check
initdb -D "$data" -U postgres --auth=trust >/dev/null
pg_ctl -D "$data" -w -l /dev/null -o "-c listen_addresses='' -c fsync=off" start >/dev/null
createdb -U postgres -T template0 check
pg_restore -U postgres -d check --no-owner --no-privileges --exit-on-error --single-transaction || exit ${DOES_NOT_RESTORE}
psql -U postgres -d check -X -A -t -v ON_ERROR_STOP=1 <<'SQL'
SELECT format('SELECT %L, count(*) FROM %I.%I', schemaname || '.' || tablename, schemaname, tablename)
FROM pg_tables WHERE schemaname NOT IN ('pg_catalog', 'information_schema') ORDER BY 1 \\gexec
SQL
`;

/**
 * Runs in the database container with the backup as its input. The working database is untouched until the restored one
 * is complete. Then both change names in one transaction, which fails while anything else is connected.
 */
const REPLACE = `
new="$POSTGRES_DB"_restoring
old="$POSTGRES_DB"_replaced
export PGUSER="$POSTGRES_USER"
dropdb --if-exists --force --maintenance-db=postgres "$new"
dropdb --if-exists --force --maintenance-db=postgres "$old"
trap 'dropdb --if-exists --force --maintenance-db=postgres "$new"' EXIT
createdb --maintenance-db=postgres -T template0 "$new"
pg_restore -d "$new" --no-owner --no-privileges --exit-on-error --single-transaction
psql -d postgres -X -q -v ON_ERROR_STOP=1 -v db="$POSTGRES_DB" -v new="$new" -v old="$old" <<'SQL'
BEGIN;
ALTER DATABASE :"db" RENAME TO :"old";
ALTER DATABASE :"new" RENAME TO :"db";
COMMIT;
SQL
dropdb --force --maintenance-db=postgres "$old"
`;

/** Runs Docker and returns its result. What it writes to the error output is never shown. */
function docker(args, options) {
  const result = spawnSync('docker', args, { cwd: REPOSITORY, encoding: 'utf8', ...options });
  if (result.error) throw new Error('Docker did not start. Check that it is installed.');
  return result;
}

/** The stack that plain Compose commands reach from here, and the image of its database. */
function currentStack() {
  const { status, stdout } = docker(['compose', 'config', '--format', 'json']);
  if (status !== 0) throw new Error('Compose could not read its configuration. Check `docker compose config`.');
  const { name, services } = JSON.parse(stdout);
  return { project: name, image: services.db.image };
}

/** Outside every checkout, so `git clean`, a removed worktree and a Docker build cannot reach it. */
function openFolder(project) {
  const root = join(homedir(), 'spgs-backups');
  const folder = join(root, project);
  mkdirSync(folder, { recursive: true, mode: 0o700 });
  for (const path of [root, folder]) chmodSync(path, 0o700);
  return folder;
}

function withFile(path, flags, use) {
  let file;
  try {
    file = openSync(path, flags, 0o600);
  } catch (error) {
    throw new Error(`Cannot open ${path} (${error.code})`, { cause: error });
  }
  try {
    return use(file);
  } finally {
    closeSync(file);
  }
}

function isRunning(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error.code === 'EPERM';
  }
}

/** A killed run cannot remove its own unfinished file, and that file may hold real data. */
function removeAbandoned(folder) {
  for (const name of readdirSync(folder)) {
    const pid = PARTIAL.exec(name)?.[1];
    if (pid && !isRunning(Number(pid))) rmSync(join(folder, name), { force: true });
  }
}

/** Restores the file into a throwaway database and returns the number of rows of each table. */
function restoreForCheck(image, path) {
  // --init passes Ctrl-C on to the script, which would ignore it as the first process of the container.
  const container = ['run', '--rm', '-i', '--init', '--network', 'none', '--user', 'postgres'];
  const memory = ['--tmpfs', '/var/lib/postgresql'];
  const { status, stdout } = withFile(path, 'r', (file) =>
    docker([...container, ...memory, '--entrypoint', 'sh', image, '-ec', CHECK], { stdio: [file, 'pipe', 'ignore'] }),
  );
  if (status === DOES_NOT_RESTORE) throw new Error('The backup does not restore. Do not rely on this file.');
  if (status !== 0)
    throw new Error('The check could not run, so the backup is not proven. Check Docker and try again.');
  const rows = new Map(
    stdout
      .trim()
      .split('\n')
      .map((line) => line.split('|'))
      .map(([table, count]) => [table, Number(count)]),
  );
  if (!rows.get('migrations.knex_migrations')) throw new Error('The backup restores, but it holds no SPGS database.');
  return rows;
}

function printCounts(rows) {
  const tables = [...rows].filter(([table]) => table.startsWith('public.'));
  console.log(`Restored into a throwaway database. Rows in ${tables.length} tables:`);
  for (const [table, count] of tables) console.log(`  ${table.slice('public.'.length)}: ${count}`);
}

/** The file gets its final name only after it restored, so an unfinished backup never looks like a good one. */
function backup({ project, image }) {
  const folder = openFolder(project);
  removeAbandoned(folder);
  const path = join(folder, `${new Date().toISOString().replace(/[:.]/g, '-')}.dump`);
  const draft = `${path}.${process.pid}.partial`;
  const dump = 'exec pg_dump --format=custom -U "$POSTGRES_USER" -d "$POSTGRES_DB"';
  try {
    withFile(draft, 'wx', (file) => {
      const args = ['compose', '-p', project, 'exec', '-T', 'db', 'sh', '-c', dump];
      const { status } = docker(args, { stdio: ['ignore', file, 'ignore'] });
      if (status !== 0) throw new Error(`The backup failed. Check that the stack ${project} runs.`);
      fsyncSync(file);
    });
    printCounts(restoreForCheck(image, draft));
    renameSync(draft, path);
  } finally {
    rmSync(draft, { force: true });
  }
  console.log(`Backup: ${path}`);
  return path;
}

function latestBackup(folder) {
  const name = readdirSync(folder)
    .filter((entry) => BACKUP.test(entry))
    .sort()
    .at(-1);
  if (!name) throw new Error(`No backup in ${folder}. Run \`make db-backup\` first.`);
  return name;
}

function verify({ project, image }, file) {
  const folder = openFolder(project);
  const path = resolve(folder, file || latestBackup(folder));
  printCounts(restoreForCheck(image, path));
  console.log(`The backup restores: ${path}`);
}

function restore({ project, image }, file, confirmed) {
  if (!file) throw new Error('Name the backup: make db-restore file=<backup> confirm=<project>');
  if (confirmed !== project) {
    throw new Error(`This replaces the working database of ${project}. Add confirm=${project} to do it.`);
  }
  const path = resolve(openFolder(project), file);
  printCounts(restoreForCheck(image, path));

  const compose = (...args) => ['compose', '-p', project, ...args];
  const running = docker(compose('ps', '--status', 'running', '--services')).stdout.split('\n');
  const hadApi = running.includes('api');
  let safety;
  try {
    // No change may come between the copy of the current data and its replacement.
    if (hadApi && docker(compose('stop', 'api')).status !== 0) throw new Error('The API did not stop.');
    console.log('Saving the current data first.');
    safety = backup({ project, image });
    const { status } = withFile(path, 'r', (input) =>
      docker(compose('exec', '-T', 'db', 'sh', '-ec', REPLACE), { stdio: [input, 'ignore', 'ignore'] }),
    );
    if (status !== 0) {
      throw new Error(`Restoring did not finish. Close other database clients. The data from before: ${safety}`);
    }
  } finally {
    // The start also applies the migrations that are newer than the backup.
    if (hadApi && docker(compose('start', '--wait', 'api')).status !== 0) {
      console.error('The API did not start again. Look at `make logs`.');
      process.exitCode = 1;
    }
  }
  console.log(`Restored ${project} from ${path}`);
}

function main() {
  const { values, positionals } = parseArgs({ allowPositionals: true, options: { confirm: { type: 'string' } } });
  const [command, file] = positionals;
  const commands = {
    backup: (stack) => backup(stack),
    verify: (stack) => verify(stack, file),
    restore: (stack) => restore(stack, file, values.confirm),
  };
  if (!Object.hasOwn(commands, command ?? '')) {
    throw new Error('Use: backup | verify [file] | restore <file> --confirm <project>');
  }
  // Ctrl-C stops the running command, and the script lives on to remove the unfinished file.
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(signal, () => {});
  commands[command](currentStack());
}

try {
  main();
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
