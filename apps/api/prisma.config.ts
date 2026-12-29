import { defineConfig } from 'prisma/config';

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  // "prisma generate" needs no database, so an empty URL must not fail here.
  datasource: { url: process.env.DATABASE_URL ?? '' },
});
