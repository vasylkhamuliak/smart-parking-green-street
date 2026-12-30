import type { Knex } from 'knex';

export async function up(knex: Knex) {
  await knex.schema.createTable('yards', (table) => {
    table.uuid('id').notNullable();
    table.text('name').notNullable();
    table.integer('revision').notNullable();
    table.jsonb('snapshot');
    table.uuid('creator_id');
    table.uuid('creation_key');
    table.timestamp('created_at', { useTz: true, precision: 3 }).notNullable().defaultTo(knex.fn.now());
    table.timestamp('updated_at', { useTz: true, precision: 3 }).notNullable();

    table.primary(['id'], { constraintName: 'yards_pkey' });
    table.unique(['creator_id', 'creation_key'], {
      indexName: 'yards_creator_id_creation_key_key',
      useConstraint: false,
    });
    table
      .foreign('creator_id', 'yards_creator_id_fkey')
      .references('id')
      .inTable('users')
      .onDelete('SET NULL')
      .onUpdate('CASCADE');
  });
  await knex.raw('CREATE INDEX "yards_updated_at_id_idx" ON "yards" ("updated_at" DESC, "id")');
}

export async function down(knex: Knex) {
  await knex.schema.dropTable('yards');
}
