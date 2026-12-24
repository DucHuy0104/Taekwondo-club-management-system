-- CR-03: Record actual arrival timestamp when marking late check-in
ALTER TABLE "attendances" ADD COLUMN "checked_in_at" TIMESTAMPTZ;
