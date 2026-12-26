// The day-by-day plan to a real exam. Each day has one main job: take a paper, go through the paper just taken, or
// revise. Nothing is stored: the plan is worked out again from what the student has done, so a missed day moves the
// rest along instead of leaving a list of failures. Pure functions, no database access.
import { DAY_MS, istDayStart } from "./revision.ts";

/** Questions to revise a day. Fewer when a full paper is the main job, unless it has been put off since an earlier day. */
export const GOAL_REVISE_DAY = 30;
export const GOAL_PAPER_DAY = 10;
/** Days kept free of new papers just before the exam. */
const LIGHT_DAYS = 2;
const MIN_GAP = 2; // a paper, then a day to go through it
const MAX_GAP = 7;
/** A finished paper is worth going through for this many days. */
const REVIEW_WINDOW = 3;

export interface PlanPaper {
  id: string;
  title: string;
  /** 0 for original mocks (no exam year). */
  year: number;
  minutes: number;
  /** An attempt well under way that can be continued. */
  openAttemptId: string | null;
}

export interface PlanFinish {
  attemptId: string;
  paperId: string;
  title: string;
  endedAt: Date;
  /** Its unanswered questions are still open, so its mistakes can't be shown yet. */
  pending: boolean;
  /** Mistakes from it in revision, and how many were redone since. */
  mistakes: number;
  redone: number;
}

export type Job =
  | { kind: "paper"; done: boolean; paper: PlanPaper }
  | { kind: "review"; done: boolean; finish: PlanFinish; target: number }
  | { kind: "revise" }
  | { kind: "light" };

export interface PlanDay {
  date: Date;
  kind: "paper" | "review" | "revise" | "light" | "exam";
  /** Last day of a run of revision days. */
  until: Date | null;
  title: string | null;
}

export interface StudyPlan {
  daysLeft: number;
  today: Job;
  goal: number;
  days: PlanDay[];
  papersPlanned: number;
}

/** Oldest exam years first, so the papers closest to the real one come last. Original mocks go just before the newest year. */
export function paperOrder(papers: PlanPaper[]): PlanPaper[] {
  const newest = Math.max(0, ...papers.map((p) => p.year));
  const key = (p: PlanPaper) => (p.openAttemptId ? -1 : p.year || newest - 0.5);
  return [...papers].sort((a, b) => key(a) - key(b) || a.title.localeCompare(b.title));
}

export function buildPlan({ examDate, now, papers, finished }: { examDate: Date; now: Date; papers: PlanPaper[]; finished: PlanFinish[] }): StudyPlan | null {
  const today = istDayStart(now);
  const offset = (d: Date) => Math.round((istDayStart(d).getTime() - today.getTime()) / DAY_MS);
  const daysLeft = offset(examDate);
  if (daysLeft <= 0) return null;

  const latest = [...finished].sort((a, b) => b.endedAt.getTime() - a.endedAt.getTime())[0] ?? null;
  const usedUp = new Set(finished.map((f) => f.paperId));
  const todo = paperOrder(papers.filter((p) => !usedUp.has(p.id)));
  const lastSlot = daysLeft - LIGHT_DAYS - 1;

  // When the next paper falls: spread over the days left, counted from the last one taken.
  let next = 0;
  let overdue = false;
  if (latest) {
    const since = offset(latest.endedAt);
    const gap = Math.min(MAX_GAP, Math.max(MIN_GAP, Math.floor((lastSlot - since) / Math.max(1, todo.length))));
    next = Math.max(0, since + gap);
    overdue = since + gap < 0;
  }

  let job: Job | null = null;
  if (latest && offset(latest.endedAt) === 0) {
    const paper = papers.find((p) => p.id === latest.paperId);
    if (paper) job = { kind: "paper", done: true, paper };
    next = Math.max(next, MIN_GAP);
  } else if (latest && offset(latest.endedAt) >= -REVIEW_WINDOW && (latest.pending || latest.mistakes > 0)) {
    const dayAfter = offset(latest.endedAt) === -1;
    const target = Math.min(GOAL_REVISE_DAY, latest.mistakes);
    const done = !latest.pending && latest.redone >= target;
    // The day after the paper is for going through it. Left undone, it is offered again until the next paper is due.
    if (dayAfter || (!done && next > 0)) {
      job = { kind: "review", done, finish: latest, target };
      next = Math.max(next, 1);
    }
  }

  // Room for one every other day at most. If they don't all fit, the oldest are left out.
  const fit = next > lastSlot ? 0 : Math.min(todo.length, Math.floor((lastSlot - next) / MIN_GAP) + 1);
  const underWay = todo.filter((p) => p.openAttemptId).slice(0, fit);
  const rest = todo.filter((p) => !p.openAttemptId);
  const chosen = [...underWay, ...rest.slice(rest.length - Math.max(0, fit - underWay.length))].slice(0, fit);
  const step = fit > 1 ? Math.min(MAX_GAP, (lastSlot - next) / (fit - 1)) : 0;
  const slots = new Map(chosen.map((p, i) => [next + Math.floor(i * step), p]));

  const now0 = slots.get(0);
  if (!job && now0) job = { kind: "paper", done: false, paper: now0 };
  if (!job) job = daysLeft <= LIGHT_DAYS ? { kind: "light" } : { kind: "revise" };

  const kinds: Array<{ kind: PlanDay["kind"]; title: string | null }> = [];
  for (let d = 0; d < daysLeft; d++) {
    const paper = slots.get(d);
    const before = d === 1 && job.kind === "paper" ? job.paper : slots.get(d - 1);
    if (d === 0) kinds.push({ kind: job.kind, title: job.kind === "paper" ? job.paper.title : job.kind === "review" ? job.finish.title : null });
    else if (paper) kinds.push({ kind: "paper", title: paper.title });
    else if (before) kinds.push({ kind: "review", title: before.title });
    else kinds.push({ kind: d >= daysLeft - LIGHT_DAYS ? "light" : "revise", title: null });
  }
  const at = (d: number) => new Date(today.getTime() + d * DAY_MS);
  const days: PlanDay[] = [];
  kinds.forEach((k, d) => {
    const run = days.at(-1);
    if (run && d > 1 && !k.title && run.kind === k.kind) run.until = at(d);
    else days.push({ date: at(d), kind: k.kind, title: k.title, until: null });
  });
  days.push({ date: at(daysLeft), kind: "exam", title: null, until: null });

  return { daysLeft, today: job, goal: job.kind === "paper" && (job.done || !overdue) ? GOAL_PAPER_DAY : GOAL_REVISE_DAY, days, papersPlanned: slots.size };
}
