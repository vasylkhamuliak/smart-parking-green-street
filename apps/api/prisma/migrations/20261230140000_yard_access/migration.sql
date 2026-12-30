BEGIN;

-- CreateEnum
CREATE TYPE "YardRole" AS ENUM ('ADMIN', 'RESIDENT');

-- CreateEnum
CREATE TYPE "ParkingSource" AS ENUM ('PERSON', 'PHOTO', 'CAMERA');


-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL,
    "username" TEXT NOT NULL,
    "password_hash" TEXT NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "memberships" (
    "yard_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "role" "YardRole" NOT NULL,

    CONSTRAINT "memberships_pkey" PRIMARY KEY ("yard_id","user_id")
);

-- CreateTable
CREATE TABLE "login_sessions" (
    "digest" TEXT NOT NULL,
    "user_id" UUID NOT NULL,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "login_sessions_pkey" PRIMARY KEY ("digest")
);

-- CreateTable
CREATE TABLE "invitations" (
    "digest" TEXT NOT NULL,
    "yard_id" UUID NOT NULL,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "used_at" TIMESTAMPTZ(3),

    CONSTRAINT "invitations_pkey" PRIMARY KEY ("digest")
);

-- CreateTable
CREATE TABLE "layout_versions" (
    "yard_id" UUID NOT NULL,
    "revision" INTEGER NOT NULL,
    "layout" JSONB NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "layout_versions_pkey" PRIMARY KEY ("yard_id","revision")
);

-- CreateTable
CREATE TABLE "cars" (
    "yard_id" UUID NOT NULL,
    "id" UUID NOT NULL,
    "label" TEXT,
    "length" DOUBLE PRECISION NOT NULL,
    "width" DOUBLE PRECISION NOT NULL,

    CONSTRAINT "cars_pkey" PRIMARY KEY ("yard_id","id")
);

-- CreateTable
CREATE TABLE "parking_sessions" (
    "id" UUID NOT NULL,
    "yard_id" UUID NOT NULL,
    "layout_revision" INTEGER NOT NULL,
    "car_id" UUID,
    "space_id" TEXT,
    "x" DOUBLE PRECISION,
    "y" DOUBLE PRECISION,
    "heading_deg" DOUBLE PRECISION,
    "source" "ParkingSource" NOT NULL DEFAULT 'PERSON',
    "confidence" DOUBLE PRECISION NOT NULL DEFAULT 1,
    "started_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ended_at" TIMESTAMPTZ(3),

    CONSTRAINT "parking_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_username_key" ON "users"("username");

-- CreateIndex
CREATE INDEX "memberships_user_id_yard_id_idx" ON "memberships"("user_id", "yard_id");

-- CreateIndex
CREATE INDEX "login_sessions_user_id_idx" ON "login_sessions"("user_id");

-- CreateIndex
CREATE INDEX "login_sessions_expires_at_idx" ON "login_sessions"("expires_at");

-- CreateIndex
CREATE INDEX "invitations_yard_id_idx" ON "invitations"("yard_id");

-- CreateIndex
CREATE INDEX "invitations_expires_at_idx" ON "invitations"("expires_at");

-- CreateIndex
CREATE INDEX "parking_sessions_yard_id_ended_at_idx" ON "parking_sessions"("yard_id", "ended_at");

-- CreateIndex
CREATE INDEX "parking_sessions_yard_id_layout_revision_idx" ON "parking_sessions"("yard_id", "layout_revision");

-- CreateIndex
CREATE INDEX "parking_sessions_yard_id_car_id_idx" ON "parking_sessions"("yard_id", "car_id");

-- AddForeignKey
ALTER TABLE "memberships" ADD CONSTRAINT "memberships_yard_id_fkey" FOREIGN KEY ("yard_id") REFERENCES "yards"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "memberships" ADD CONSTRAINT "memberships_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "login_sessions" ADD CONSTRAINT "login_sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invitations" ADD CONSTRAINT "invitations_yard_id_fkey" FOREIGN KEY ("yard_id") REFERENCES "yards"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "layout_versions" ADD CONSTRAINT "layout_versions_yard_id_fkey" FOREIGN KEY ("yard_id") REFERENCES "yards"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cars" ADD CONSTRAINT "cars_yard_id_fkey" FOREIGN KEY ("yard_id") REFERENCES "yards"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "parking_sessions" ADD CONSTRAINT "parking_sessions_yard_id_layout_revision_fkey" FOREIGN KEY ("yard_id", "layout_revision") REFERENCES "layout_versions"("yard_id", "revision") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "parking_sessions" ADD CONSTRAINT "parking_sessions_yard_id_car_id_fkey" FOREIGN KEY ("yard_id", "car_id") REFERENCES "cars"("yard_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Seed the immutable history with the exact previously saved layout.
INSERT INTO "layout_versions" ("yard_id", "revision", "layout", "created_at")
SELECT "id", "revision", "layout", "updated_at" FROM "yards";

ALTER TABLE "yards" DROP COLUMN "layout";

ALTER TABLE "parking_sessions"
  ADD CONSTRAINT "parking_sessions_position_check" CHECK (
    ("space_id" IS NOT NULL AND "x" IS NULL AND "y" IS NULL AND "heading_deg" IS NULL)
    OR ("space_id" IS NULL AND abs("x") < 'Infinity'::float8
      AND abs("y") < 'Infinity'::float8 AND abs("heading_deg") < 'Infinity'::float8
      AND "x" IS NOT NULL AND "y" IS NOT NULL AND "heading_deg" IS NOT NULL)
  ),
  ADD CONSTRAINT "parking_sessions_confidence_check" CHECK ("confidence" BETWEEN 0 AND 1),
  ADD CONSTRAINT "parking_sessions_end_check" CHECK ("ended_at" >= "started_at");

ALTER TABLE "yards" ADD COLUMN "creator_id" UUID, ADD COLUMN "creation_key" UUID;
CREATE UNIQUE INDEX "yards_creator_id_creation_key_key" ON "yards" ("creator_id", "creation_key");
ALTER TABLE "yards" ADD CONSTRAINT "yards_creator_id_fkey"
  FOREIGN KEY ("creator_id") REFERENCES "users" ("id") ON DELETE SET NULL ON UPDATE CASCADE;

COMMIT;
