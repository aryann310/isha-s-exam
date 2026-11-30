-- Date of the real exam (e.g. NMAT on 11 Dec 2026); the students' dashboard shows a countdown to it.
-- Additive and nullable: existing exams are unaffected.
ALTER TABLE "Exam" ADD COLUMN IF NOT EXISTS "examDate" TIMESTAMP(3);
