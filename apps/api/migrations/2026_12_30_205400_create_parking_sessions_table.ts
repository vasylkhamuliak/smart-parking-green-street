import type { Knex } from 'knex';

export async function up(knex: Knex) {
  await knex.schema.createTable('parking_sessions', (table) => {
    table.uuid('id').notNullable();
    table.uuid('yard_id').notNullable();
    table.integer('layout_revision').notNullable();
    table.uuid('car_id');
    table.text('space_id');
    table.double('x');
    table.double('y');
    table.double('heading_deg');
    table
      .enu('source', ['PERSON', 'PHOTO', 'CAMERA'], { useNative: true, enumName: 'ParkingSource' })
      .notNullable()
      .defaultTo('PERSON');
    table.double('confidence').notNullable().defaultTo(1);
    table.timestamp('started_at', { useTz: true, precision: 3 }).notNullable().defaultTo(knex.fn.now());
    table.timestamp('ended_at', { useTz: true, precision: 3 });
    table.uuid('reported_by_id');
    table.timestamp('confirmed_at', { useTz: true, precision: 3 }).notNullable().defaultTo(knex.fn.now());

    table.primary(['id'], { constraintName: 'parking_sessions_pkey' });
    table.index(['yard_id', 'ended_at'], 'parking_sessions_yard_id_ended_at_idx');
    table.index(['yard_id', 'layout_revision'], 'parking_sessions_yard_id_layout_revision_idx');
    table.index(['yard_id', 'car_id'], 'parking_sessions_yard_id_car_id_idx');
    table
      .foreign(['yard_id', 'layout_revision'], 'parking_sessions_yard_id_layout_revision_fkey')
      .references(['yard_id', 'revision'])
      .inTable('layout_versions')
      .onDelete('RESTRICT')
      .onUpdate('CASCADE');
    table
      .foreign(['yard_id', 'car_id'], 'parking_sessions_yard_id_car_id_fkey')
      .references(['yard_id', 'id'])
      .inTable('cars')
      .onDelete('RESTRICT')
      .onUpdate('CASCADE');
    table
      .foreign('reported_by_id', 'parking_sessions_reported_by_id_fkey')
      .references('id')
      .inTable('users')
      .onDelete('SET NULL')
      .onUpdate('CASCADE');
  });
  // A mark has a position, a space of the plan, or both.
  await knex.raw(`
    ALTER TABLE "parking_sessions"
      ADD CONSTRAINT "parking_sessions_position_check" CHECK (
        ("space_id" IS NOT NULL AND "x" IS NULL AND "y" IS NULL AND "heading_deg" IS NULL)
        OR ("x" IS NOT NULL AND "y" IS NOT NULL AND "heading_deg" IS NOT NULL
          AND abs("x") < 'Infinity'::float8 AND abs("y") < 'Infinity'::float8
          AND abs("heading_deg") < 'Infinity'::float8)
      ),
      ADD CONSTRAINT "parking_sessions_confidence_check" CHECK ("confidence" BETWEEN 0 AND 1),
      ADD CONSTRAINT "parking_sessions_end_check" CHECK ("ended_at" >= "started_at")
  `);
}

export async function down(knex: Knex) {
  await knex.schema.dropTable('parking_sessions');
  await knex.raw('DROP TYPE "ParkingSource"');
}
