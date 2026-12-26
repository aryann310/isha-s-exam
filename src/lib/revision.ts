// Rules of the Revise tab: when a question comes back. Pure functions, no database access.
// Each right answer moves a question one box up and it returns after a longer gap; a wrong answer sends it
// back to the start. Gaps are counted in whole India-time days, so a day's questions are all ready that morning.

export const DAY_MS = 86_400_000;
const IST_OFFSET_MS = 330 * 60_000;

/** Days until a question returns, by the box it is in after the answer. */
export const REVISION_GAP_DAYS = [1, 2, 5, 12, 30] as const;
/** Right this many times in a row, each on a later day (a week or more in all), counts as learned. */
export const LEARNED_BOX = 3;
/** Learned questions are still checked now and then, at the longest gap. */
const LAST_BOX = REVISION_GAP_DAYS.length - 1;

export interface CardState {
  box: number;
  dueAt: Date;
  lastReviewedAt: Date | null;
}

export type RevisionState = "due" | "new" | "waiting" | "learned";

/** Midnight (India time) at the start of the day `days` after `now`. */
export function istDayStart(now: Date, days = 0): Date {
  const day = Math.floor((now.getTime() + IST_OFFSET_MS) / DAY_MS) + days;
  return new Date(day * DAY_MS - IST_OFFSET_MS);
}

/**
 * Box and next date after an answer. `notDueUntil` is set when the question was answered before its date
 * (practising ahead, or the same question open twice): a right answer then proves nothing new and changes nothing.
 */
export function nextReview(box: number, right: boolean, now: Date, notDueUntil: Date | null = null): { box: number; dueAt: Date; days: number } {
  if (right && notDueUntil) return { box, dueAt: notDueUntil, days: Math.max(1, Math.round((notDueUntil.getTime() - istDayStart(now).getTime()) / DAY_MS)) };
  const next = right ? Math.min(Math.max(0, box) + 1, LAST_BOX) : 0;
  const days = REVISION_GAP_DAYS[next];
  return { box: next, dueAt: istDayStart(now, days), days };
}

/** The question was answered wrong in a test after it was last revised: it starts again. */
export function hasRelapsed(card: CardState, lastWrongAt: Date | null): boolean {
  return !!lastWrongAt && !!card.lastReviewedAt && lastWrongAt.getTime() > card.lastReviewedAt.getTime();
}

export function revisionState(card: CardState | null, lastWrongAt: Date | null, now: Date): RevisionState {
  if (!card || !card.lastReviewedAt) return "new";
  if (hasRelapsed(card, lastWrongAt) || card.dueAt.getTime() <= now.getTime()) return "due";
  return card.box >= LEARNED_BOX ? "learned" : "waiting";
}

/** "tomorrow", "in 5 days". */
export function inDays(days: number): string {
  return days <= 1 ? "tomorrow" : `in ${days} days`;
}
