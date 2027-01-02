import type { Knex } from 'knex';

/**
 * Whether the person knows that administrators see the phone. Nobody was told so far. A number that the previous version
 * saves while it is being replaced is not told about either, so this starts as false for everybody.
 */
export async function up(knex: Knex) {
  await knex.schema.alterTable('users', (table) => {
    table.boolean('phone_told').notNullable().defaultTo(false);
  });
}

export async function down(knex: Knex) {
  await knex.schema.alterTable('users', (table) => {
    table.dropColumn('phone_told');
  });
}
