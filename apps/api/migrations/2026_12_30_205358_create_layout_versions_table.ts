import type { Knex } from 'knex';

export async function up(knex: Knex) {
  await knex.schema.createTable('layout_versions', (table) => {
    table.uuid('yard_id').notNullable();
    table.integer('revision').notNullable();
    table.jsonb('layout').notNullable();
    table.timestamp('created_at', { useTz: true, precision: 3 }).notNullable().defaultTo(knex.fn.now());

    table.primary(['yard_id', 'revision'], { constraintName: 'layout_versions_pkey' });
    table
      .foreign('yard_id', 'layout_versions_yard_id_fkey')
      .references('id')
      .inTable('yards')
      .onDelete('CASCADE')
      .onUpdate('CASCADE');
  });
}

export async function down(knex: Knex) {
  await knex.schema.dropTable('layout_versions');
}
