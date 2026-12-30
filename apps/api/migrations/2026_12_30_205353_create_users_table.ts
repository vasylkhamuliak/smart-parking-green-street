import type { Knex } from 'knex';

export async function up(knex: Knex) {
  await knex.schema.createTable('users', (table) => {
    table.uuid('id').notNullable();
    table.text('username').notNullable();
    table.text('name');
    table.text('email');
    table.text('password_hash').notNullable();
    table.boolean('is_admin').notNullable().defaultTo(false);
    table
      .enu('yard_access', ['NONE', 'PENDING', 'APPROVED', 'REJECTED'], { useNative: true, enumName: 'YardAccess' })
      .notNullable()
      .defaultTo('NONE');
    table.timestamp('access_requested_at', { useTz: true, precision: 3 });
    table.timestamp('access_decided_at', { useTz: true, precision: 3 });
    table.uuid('access_decided_by_id');

    table.primary(['id'], { constraintName: 'users_pkey' });
    table.unique(['username'], { indexName: 'users_username_key', useConstraint: false });
    table.unique(['email'], { indexName: 'users_email_key', useConstraint: false });
    table.index(['yard_access', 'id'], 'users_yard_access_id_idx');
  });
}

export async function down(knex: Knex) {
  await knex.schema.dropTable('users');
  await knex.raw('DROP TYPE "YardAccess"');
}
