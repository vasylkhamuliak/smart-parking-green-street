BEGIN;

ALTER TABLE "users" ADD COLUMN "name" TEXT, ADD COLUMN "email" TEXT;
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

COMMIT;
