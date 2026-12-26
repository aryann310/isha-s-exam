-- Revise tab (RevisionCard) and the sign-in limit (LoginThrottle). Additive only: two new tables.
-- Apply with: npx prisma db execute --file prisma/sql/2026-12-26-revision.sql
CREATE TABLE IF NOT EXISTS "RevisionCard" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "questionId" TEXT NOT NULL,
    "saved" BOOLEAN NOT NULL DEFAULT false,
    "box" INTEGER NOT NULL DEFAULT 0,
    "dueAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastReviewedAt" TIMESTAMP(3),
    "lastCorrect" BOOLEAN,
    "timesRight" INTEGER NOT NULL DEFAULT 0,
    "timesWrong" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "RevisionCard_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "RevisionCard_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "RevisionCard_questionId_fkey" FOREIGN KEY ("questionId") REFERENCES "Question"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "RevisionCard_userId_questionId_key" ON "RevisionCard"("userId", "questionId");
CREATE INDEX IF NOT EXISTS "RevisionCard_questionId_idx" ON "RevisionCard"("questionId");
CREATE TABLE IF NOT EXISTS "LoginThrottle" (
    "key" TEXT NOT NULL,
    "fails" INTEGER NOT NULL DEFAULT 0,
    "windowStart" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "LoginThrottle_pkey" PRIMARY KEY ("key")
);
