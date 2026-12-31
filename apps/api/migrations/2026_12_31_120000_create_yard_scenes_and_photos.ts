import type { Knex } from 'knex';

/** How a yard looks and the photo it is traced from. One of each per yard. */
export async function up(knex: Knex) {
  const perYard = (table: Knex.CreateTableBuilder, name: string) => {
    table.uuid('yard_id').notNullable();
    table.timestamp('updated_at', { useTz: true, precision: 3 }).notNullable();
    table.primary(['yard_id'], { constraintName: `${name}_pkey` });
    table
      .foreign('yard_id', `${name}_yard_id_fkey`)
      .references('id')
      .inTable('yards')
      .onDelete('CASCADE')
      .onUpdate('CASCADE');
  };
  await knex.schema.createTable('yard_scenes', (table) => {
    perYard(table, 'yard_scenes');
    table.jsonb('scene').notNullable();
  });
  await knex.schema.createTable('yard_photos', (table) => {
    perYard(table, 'yard_photos');
    table.binary('image').notNullable();
    table.integer('width').notNullable();
    table.integer('height').notNullable();
    table.double('x').notNullable();
    table.double('y').notNullable();
    table.double('metres_per_pixel').notNullable();
    table.double('rotation_deg').notNullable();
  });
}

export async function down(knex: Knex) {
  await knex.schema.dropTable('yard_photos');
  await knex.schema.dropTable('yard_scenes');
}
