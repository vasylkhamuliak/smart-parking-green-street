// Usage: node migrate.ts [latest | rollback [--force] | status | make <name>]
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { connect, directory, latest, ping, rollback, status, waitForDatabase } from './migrator.ts';

const [command = 'latest', argument] = process.argv.slice(2);

/** `create_<table>_table` starts with a new table, any other name with a change of one. */
function stub(name: string) {
  const created = /^create_(\w+)_table$/.exec(name)?.[1];
  const [up, down] = created
    ? [`createTable('${created}', (table) => {\n    table.uuid('id').primary();\n  })`, `dropTable('${created}')`]
    : [`alterTable('table_name', (table) => {})`, `alterTable('table_name', (table) => {})`];
  return `import type { Knex } from 'knex';

export async function up(knex: Knex) {
  await knex.schema.${up};
}

export async function down(knex: Knex) {
  await knex.schema.${down};
}
`;
}

/** The time of creation, in UTC, keeps the files in the order in which they were written. */
function make(name = '') {
  if (!/^[a-z0-9_]+$/.test(name)) throw new Error('Give a name in lower case, such as add_color_to_cars');
  const [date, time] = new Date().toISOString().slice(0, 19).split('T') as [string, string];
  const file = join(directory, `${date.replaceAll('-', '_')}_${time.replaceAll(':', '')}_${name}.ts`);
  writeFileSync(file, stub(name), { flag: 'wx' });
  console.log(file);
}

async function run() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL is not set');
  if (command === 'latest') await waitForDatabase(() => ping(url));
  const db = connect(url);
  try {
    if (command === 'status') {
      const { done, pending } = await status(db);
      for (const name of done) console.log('done    ' + name);
      for (const name of pending) console.log('pending ' + name);
      return;
    }
    if (command !== 'latest' && command !== 'rollback') throw new Error('Unknown command: ' + command);
    const names = command === 'latest' ? await latest(db) : await rollback(db, argument === '--force');
    console.log(names.length ? names.join('\n') : 'Nothing to do');
  } finally {
    await db.destroy();
  }
}

try {
  if (command === 'make') make(argument);
  else await run();
} catch (error) {
  console.error((error as Error).message);
  process.exitCode = 1;
}
