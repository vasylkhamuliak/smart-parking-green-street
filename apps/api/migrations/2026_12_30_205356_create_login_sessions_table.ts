import type { Knex } from 'knex';

export async function up(knex: Knex) {
  await knex.schema.createTable('login_sessions', (table) => {
    table.text('digest').notNullable();
    table.uuid('user_id').notNullable();
    table.timestamp('expires_at', { useTz: true, precision: 3 }).notNullable();

    table.primary(['digest'], { constraintName: 'login_sessions_pkey' });
    table.index(['user_id'], 'login_sessions_user_id_idx');
    table.index(['expires_at'], 'login_sessions_expires_at_idx');
    table
      .foreign('user_id', 'login_sessions_user_id_fkey')
      .references('id')
      .inTable('users')
      .onDelete('CASCADE')
      .onUpdate('CASCADE');
  });
}

export async function down(knex: Knex) {
  await knex.schema.dropTable('login_sessions');
}
