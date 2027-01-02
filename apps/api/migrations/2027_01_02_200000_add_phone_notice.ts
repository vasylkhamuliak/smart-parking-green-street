import type { Knex } from 'knex';

/**
 * Numbers saved so far were entered when only neighbours could see them, with consent. Their owners are told once that an
 * administrator of the yard sees the number too, and until then it is not shown there.
 */
export async function up(knex: Knex) {
  await knex.schema.alterTable('users', (table) => {
    table.boolean('phone_notice').notNullable().defaultTo(false);
  });
  await knex('users').whereNotNull('phone').update({ phone_notice: true });
}

export async function down(knex: Knex) {
  await knex.schema.alterTable('users', (table) => {
    table.dropColumn('phone_notice');
  });
}
