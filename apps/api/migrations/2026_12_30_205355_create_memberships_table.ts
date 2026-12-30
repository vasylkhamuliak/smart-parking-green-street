import type { Knex } from 'knex';

export async function up(knex: Knex) {
  await knex.schema.createTable('memberships', (table) => {
    table.uuid('yard_id').notNullable();
    table.uuid('user_id').notNullable();
    table.enu('role', ['ADMIN', 'RESIDENT'], { useNative: true, enumName: 'YardRole' }).notNullable();

    table.primary(['yard_id', 'user_id'], { constraintName: 'memberships_pkey' });
    table.index(['user_id', 'yard_id'], 'memberships_user_id_yard_id_idx');
    table
      .foreign('yard_id', 'memberships_yard_id_fkey')
      .references('id')
      .inTable('yards')
      .onDelete('CASCADE')
      .onUpdate('CASCADE');
    table
      .foreign('user_id', 'memberships_user_id_fkey')
      .references('id')
      .inTable('users')
      .onDelete('CASCADE')
      .onUpdate('CASCADE');
  });
}

export async function down(knex: Knex) {
  await knex.schema.dropTable('memberships');
  await knex.raw('DROP TYPE "YardRole"');
}
