ALTER TABLE "cars" ADD COLUMN "owner_id" UUID;
ALTER TABLE "cars" ADD CONSTRAINT "cars_owner_id_fkey" FOREIGN KEY ("owner_id")
  REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "parking_sessions" ADD COLUMN "reported_by_id" UUID;
ALTER TABLE "parking_sessions" ADD COLUMN "confirmed_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE "parking_sessions" ADD CONSTRAINT "parking_sessions_reported_by_id_fkey" FOREIGN KEY ("reported_by_id")
  REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
UPDATE "parking_sessions" SET "confirmed_at" = "started_at";
