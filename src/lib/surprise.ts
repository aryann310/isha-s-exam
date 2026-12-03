// Surprise Test: short mixed papers (30 questions, 60 minutes) drawn from every subject and exam style.
// They live in their own exam (slug "surprise") and use the SURPRISE pattern; students reach them from the
// Surprise Test tab, not the exam list.

export const SURPRISE_EXAM_SLUG = "surprise";
export const SURPRISE_PATTERN = "SURPRISE";

export function isSurprisePaper(paper: { examPattern?: string | null }): boolean {
  return (paper.examPattern ?? "").toUpperCase() === SURPRISE_PATTERN;
}

// Each student may look at the solutions of their surprise test for 24 hours after finishing. After that the
// solutions (and the advisor, which knows them) are removed for that attempt, for the student and admins alike.
// The result (score, sections) always stays. A finished surprise test cannot be retaken.
// When a surprise test is closed, its solutions are removed for everyone at once (results only).
// The clock starts when the solutions opened (Attempt.untimedEndedAt, set when a surprise test ends).
export const SURPRISE_REVIEW_HOURS = 24;
// The rule started on 30 Nov 2026 at 5:30 pm IST: tests finished before then get their 24 hours from that moment.
export const SURPRISE_REVIEW_SINCE = new Date("2026-11-30T12:00:00Z");

interface ReviewAttempt {
  status: string;
  untimedEndedAt: Date | null;
  submittedAt: Date | null;
  paper: { examPattern?: string | null; closedAt?: Date | null };
}

/** When this student's 24-hour window ends; null when the attempt is not a finished surprise test. */
export function surpriseReviewEndsAt(a: ReviewAttempt): Date | null {
  if (!isSurprisePaper(a.paper) || a.status === "IN_PROGRESS") return null;
  const finished = a.untimedEndedAt ?? a.submittedAt;
  if (!finished) return null;
  const start = Math.max(finished.getTime(), SURPRISE_REVIEW_SINCE.getTime());
  return new Date(start + SURPRISE_REVIEW_HOURS * 3600_000);
}

export function surpriseReviewOver(a: ReviewAttempt, now = new Date()): boolean {
  // Once a surprise test is closed, its solutions are gone for everyone straight away; results stay.
  if (isSurprisePaper(a.paper) && a.status !== "IN_PROGRESS" && a.paper.closedAt && a.paper.closedAt.getTime() <= now.getTime()) return true;
  const end = surpriseReviewEndsAt(a);
  return !!end && end.getTime() <= now.getTime();
}

/** Prisma filter that leaves out surprise attempts whose solutions are gone. */
export function withoutExpiredSurprise(now = new Date()) {
  const cutoff = new Date(now.getTime() - SURPRISE_REVIEW_HOURS * 3600_000);
  // Until 24 hours after the rule started, nothing has expired yet.
  if (cutoff.getTime() <= SURPRISE_REVIEW_SINCE.getTime()) return {};
  return { NOT: { paper: { examPattern: SURPRISE_PATTERN }, untimedEndedAt: { lte: cutoff } } };
}
