import type { Knex } from 'knex';

const names = ['users', 'yards'];

/** Why a yard was rejected. The lists of administration sort names by the Ukrainian alphabet. */
export async function up(knex: Knex) {
  await knex.schema.alterTable('yards', (table) => {
    table.text('review_note');
  });
  for (const table of names) {
    await knex.raw('ALTER TABLE ?? ALTER COLUMN name TYPE text COLLATE "uk-x-icu"', [table]);
  }
}

export async function down(knex: Knex) {
  for (const table of names) {
    await knex.raw('ALTER TABLE ?? ALTER COLUMN name TYPE text COLLATE "default"', [table]);
  }
  await knex.schema.alterTable('yards', (table) => {
    table.dropColumn('review_note');
  });
}
