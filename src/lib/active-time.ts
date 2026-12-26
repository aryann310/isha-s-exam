// Time spent on a practice test. Practice has no clock and may be left open for days, so the time between start
// and submission says nothing. Instead the gaps between answers are added up, and a long gap (a break) counts
// only up to a limit.

export const MAX_ANSWER_GAP_SECONDS = 600;

export function activeSeconds(startedAt: Date, answeredAt: Date[], maxGap = MAX_ANSWER_GAP_SECONDS): number {
  let prev = startedAt.getTime();
  let total = 0;
  for (const t of answeredAt.map((d) => d.getTime()).sort((a, b) => a - b)) {
    total += Math.min(Math.max(0, (t - prev) / 1000), maxGap);
    prev = Math.max(prev, t);
  }
  return Math.round(total);
}

/** Time taken to show for a finished attempt: the recorded time for mocks, time spent answering for practice. */
export function timeTakenOf(a: { mode: string; startedAt: Date; timeTaken: number | null; answers: Array<{ answeredAt: Date; selectedAnswer: string | null }> }): number | null {
  if (a.mode !== "PRACTICE") return a.timeTaken;
  return activeSeconds(a.startedAt, a.answers.filter((x) => x.selectedAnswer).map((x) => x.answeredAt));
}
