-- A mark with a position can also name the space of the plan that the car covers.
ALTER TABLE "parking_sessions"
  DROP CONSTRAINT "parking_sessions_position_check",
  ADD CONSTRAINT "parking_sessions_position_check" CHECK (
    ("space_id" IS NOT NULL AND "x" IS NULL AND "y" IS NULL AND "heading_deg" IS NULL)
    OR ("x" IS NOT NULL AND "y" IS NOT NULL AND "heading_deg" IS NOT NULL
      AND abs("x") < 'Infinity'::float8 AND abs("y") < 'Infinity'::float8
      AND abs("heading_deg") < 'Infinity'::float8)
  );
