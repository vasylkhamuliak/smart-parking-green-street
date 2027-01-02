# Database migrations

Status: done
Date: 2026-12-30

## Problem

The owner found the migrations strange and asked for migrations as in Laravel or Phinx.

## Behavior

1. A migration is a file in `apps/api/migrations` with `up` and `down`, named by its UTC time of creation.
2. `make migration name=<name>` creates one. A `create_<table>_table` name starts with a new table.
3. `make migrate` applies the pending ones as one batch in a transaction. `make up` does it too.
4. `make migrate-rollback` undoes the last batch. A batch with the first tables needs `force=1`, because their data goes.
5. `make migrate-status` lists what is done and what waits.
6. A database that Prisma migrated keeps its tables and data. The first run records the first tables as done and moves the
   old history to the `migrations` schema. A database that stopped between Prisma migrations is refused and not changed.
7. Applying migrations waits up to 30 seconds for a database that is still starting, because the Start button of Docker
   Desktop starts all containers at once. Any other error, such as a wrong password, stops it at once.

## Data and access

The tables, columns, indexes and constraints stay as they were. Prisma only queries the database, through
`prisma/schema.prisma`. A migration that changes tables must change that file too. `make test-api` fails when they differ;
it does not compare `CHECK` constraints, which API tests cover.

## Acceptance

- [x] Apply, undo and apply again; refusal without `--force` (`migrations.test.ts`)
- [x] Adoption keeps data, and a half migrated database is left alone (`migrations.test.ts`)
- [x] Waits for a starting database, gives up in time, and does not repeat other errors (`migrator.test.ts`)
- [x] `schema.prisma` matches the migrations (`npm run schema:check` in `make test-api`)
- [x] Schema dumps before and after differ only in how one default is written; checked by hand

## Out of scope

Seeders, and migrations in the production image (they run from the development image, as before).

## Decisions

The owner chose Knex over keeping Prisma Migrate. The six Prisma migrations became one file for each table; their data
changes had already run in every existing database. Knex keeps its tables in a schema of their own.
