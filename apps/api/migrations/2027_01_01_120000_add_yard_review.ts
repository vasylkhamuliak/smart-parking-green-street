import type { Knex } from 'knex';

/** An application administrator reviews a new yard. Yards that already exist stay approved. */
export async function up(knex: Knex) {
  await knex.schema.raw("CREATE TYPE review_state AS ENUM ('PENDING', 'APPROVED', 'REJECTED')");
  await knex.schema.alterTable('yards', (table) => {
    table.specificType('review', 'review_state').notNullable().defaultTo('APPROVED');
    table.timestamp('review_requested_at', { useTz: true, precision: 3 });
    table.timestamp('reviewed_at', { useTz: true, precision: 3 });
    table.uuid('reviewed_by_id');
    table.text('address');
    table.double('latitude');
    table.double('longitude');
    table.index(['review', 'id'], 'yards_review_id_idx');
  });
  // A yard that is not explicitly approved waits.
  await knex.schema.raw("ALTER TABLE yards ALTER COLUMN review SET DEFAULT 'PENDING'");
}

export async function down(knex: Knex) {
  await knex.schema.alterTable('yards', (table) => {
    table.dropColumns(
      'review',
      'review_requested_at',
      'reviewed_at',
      'reviewed_by_id',
      'address',
      'latitude',
      'longitude',
    );
  });
  await knex.schema.raw('DROP TYPE review_state');
}
