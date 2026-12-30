BEGIN;

CREATE TYPE "YardAccess" AS ENUM ('NONE', 'PENDING', 'APPROVED', 'REJECTED');

ALTER TABLE "users"
  ADD COLUMN "is_admin" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "yard_access" "YardAccess" NOT NULL DEFAULT 'NONE',
  ADD COLUMN "access_requested_at" TIMESTAMPTZ(3),
  ADD COLUMN "access_decided_at" TIMESTAMPTZ(3),
  ADD COLUMN "access_decided_by_id" UUID;

CREATE INDEX "users_yard_access_id_idx" ON "users"("yard_access", "id");

-- Accounts that administer or created a yard keep the right they already used.
UPDATE "users" SET "yard_access" = 'APPROVED'
  WHERE "id" IN (SELECT "user_id" FROM "memberships" WHERE "role" = 'ADMIN')
     OR "id" IN (SELECT "creator_id" FROM "yards" WHERE "creator_id" IS NOT NULL);

COMMIT;
