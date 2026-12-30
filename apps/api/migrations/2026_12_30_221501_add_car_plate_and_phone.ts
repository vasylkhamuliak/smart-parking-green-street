import type { Knex } from 'knex';

/** A plate on a car, a phone on an account, and the owner's consent to show it in one yard. */
export async function up(knex: Knex) {
  await knex.schema.alterTable('cars', (table) => {
    table.text('plate');
  });
  await knex.schema.alterTable('users', (table) => {
    table.text('phone');
  });
  await knex.schema.alterTable('memberships', (table) => {
    table.boolean('share_phone').notNullable().defaultTo(false);
  });
}

export async function down(knex: Knex) {
  await knex.schema.alterTable('cars', (table) => table.dropColumn('plate'));
  await knex.schema.alterTable('users', (table) => table.dropColumn('phone'));
  await knex.schema.alterTable('memberships', (table) => table.dropColumn('share_phone'));
}
