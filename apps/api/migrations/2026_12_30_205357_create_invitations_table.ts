import type { Knex } from 'knex';

export async function up(knex: Knex) {
  await knex.schema.createTable('invitations', (table) => {
    table.text('digest').notNullable();
    table.uuid('yard_id').notNullable();
    table.timestamp('expires_at', { useTz: true, precision: 3 }).notNullable();
    table.timestamp('used_at', { useTz: true, precision: 3 });

    table.primary(['digest'], { constraintName: 'invitations_pkey' });
    table.index(['yard_id'], 'invitations_yard_id_idx');
    table.index(['expires_at'], 'invitations_expires_at_idx');
    table
      .foreign('yard_id', 'invitations_yard_id_fkey')
      .references('id')
      .inTable('yards')
      .onDelete('CASCADE')
      .onUpdate('CASCADE');
  });
}

export async function down(knex: Knex) {
  await knex.schema.dropTable('invitations');
}
