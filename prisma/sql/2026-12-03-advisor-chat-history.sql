-- Advisor chat history: every chat message records which test it was about (attemptRef, testTitle, testSurprise),
-- and a chat is no longer deleted with its test (attemptId becomes null instead), so chats stay readable.
-- Apply with: npx prisma db execute --file prisma/sql/2026-12-03-advisor-chat-history.sql (back up first).
BEGIN;
ALTER TABLE "CoachMessage" ADD COLUMN IF NOT EXISTS "attemptRef" TEXT;
ALTER TABLE "CoachMessage" ADD COLUMN IF NOT EXISTS "testTitle" TEXT;
ALTER TABLE "CoachMessage" ADD COLUMN IF NOT EXISTS "testSurprise" BOOLEAN NOT NULL DEFAULT false;

-- Existing test chats: record their test now (same title format as the app writes).
UPDATE "CoachMessage" m
   SET "attemptRef" = m."attemptId",
       "testTitle" = CASE WHEN position(lower(e."name") in lower(p."title")) > 0 THEN p."title" ELSE e."name" || ' · ' || p."title" END,
       "testSurprise" = (upper(p."examPattern") = 'SURPRISE')
  FROM "Attempt" a
  JOIN "Paper" p ON p."id" = a."paperId"
  JOIN "Exam" e ON e."id" = p."examId"
 WHERE m."attemptId" = a."id" AND m."attemptRef" IS NULL;

CREATE INDEX IF NOT EXISTS "CoachMessage_attemptRef_idx" ON "CoachMessage"("attemptRef");

-- Deleting a test (attempt, paper or exam) keeps its chat.
ALTER TABLE "CoachMessage" DROP CONSTRAINT IF EXISTS "CoachMessage_attemptId_fkey";
ALTER TABLE "CoachMessage" ADD CONSTRAINT "CoachMessage_attemptId_fkey" FOREIGN KEY ("attemptId") REFERENCES "Attempt"("id") ON DELETE SET NULL ON UPDATE CASCADE;
COMMIT;
