import type { Knex } from 'knex';

export async function up(knex: Knex) {
  await knex.schema.createTable('cars', (table) => {
    table.uuid('yard_id').notNullable();
    table.uuid('id').notNullable();
    table.text('label');
    table.double('length').notNullable();
    table.double('width').notNullable();
    table.uuid('owner_id');

    table.primary(['yard_id', 'id'], { constraintName: 'cars_pkey' });
    table
      .foreign('yard_id', 'cars_yard_id_fkey')
      .references('id')
      .inTable('yards')
      .onDelete('CASCADE')
      .onUpdate('CASCADE');
    table
      .foreign('owner_id', 'cars_owner_id_fkey')
      .references('id')
      .inTable('users')
      .onDelete('SET NULL')
      .onUpdate('CASCADE');
  });
}

export async function down(knex: Knex) {
  await knex.schema.dropTable('cars');
}
