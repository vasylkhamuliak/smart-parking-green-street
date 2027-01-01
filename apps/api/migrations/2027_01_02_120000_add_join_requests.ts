import type { Knex } from 'knex';

/** A yard can be found in the search, and an account can ask to join it. Existing yards stay hidden. */
export async function up(knex: Knex) {
  await knex.schema.alterTable('yards', (table) => {
    table.boolean('listed').notNullable().defaultTo(false);
    table.boolean('list_address').notNullable().defaultTo(false);
  });
  await knex.schema.createTable('join_requests', (table) => {
    table.uuid('yard_id').notNullable();
    table.uuid('user_id').notNullable();
    table.specificType('state', 'review_state').notNullable().defaultTo('PENDING');
    table.timestamp('requested_at', { useTz: true, precision: 3 }).notNullable().defaultTo(knex.fn.now());
    table.timestamp('decided_at', { useTz: true, precision: 3 });
    table.uuid('decided_by_id');
    table.primary(['yard_id', 'user_id'], { constraintName: 'join_requests_pkey' });
    table.index(['user_id', 'state'], 'join_requests_user_id_state_idx');
    table.index(['yard_id', 'state', 'user_id'], 'join_requests_yard_id_state_user_id_idx');
    for (const [column, target] of [
      ['yard_id', 'yards'],
      ['user_id', 'users'],
    ] as const) {
      table
        .foreign(column, `join_requests_${column}_fkey`)
        .references('id')
        .inTable(target)
        .onDelete('CASCADE')
        .onUpdate('CASCADE');
    }
  });
}

export async function down(knex: Knex) {
  await knex.schema.dropTable('join_requests');
  await knex.schema.alterTable('yards', (table) => {
    table.dropColumns('listed', 'list_address');
  });
}
