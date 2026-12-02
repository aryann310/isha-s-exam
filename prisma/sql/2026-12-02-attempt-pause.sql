-- Admin time control: pause/resume a running mock, and paused time left out of "time taken". Additive only.
-- Apply with: npx prisma db execute --file prisma/sql/2026-12-02-attempt-pause.sql (back up first).
ALTER TABLE "Attempt" ADD COLUMN IF NOT EXISTS "pausedAt" TIMESTAMP(3);
ALTER TABLE "Attempt" ADD COLUMN IF NOT EXISTS "pausedSeconds" INTEGER NOT NULL DEFAULT 0;
