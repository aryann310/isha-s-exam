-- A hint per question, shown on request during the test (NMAT Hint Papers). Additive and nullable.
ALTER TABLE "Question" ADD COLUMN IF NOT EXISTS "hint" TEXT;
