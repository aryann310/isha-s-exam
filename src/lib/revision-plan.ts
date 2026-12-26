// What to revise today. A student can have hundreds of mistakes and only weeks left, so instead of a queue of
// everything there is a daily set: a fixed size, the next exam's mistakes first, then the same skills from other
// exams, with room kept for questions not revised yet. The exam date only decides which exam comes first: squeezing
// the gaps to fit it was simulated and left fewer questions learned. Pure functions, no database access.
import { istDayStart, LEARNED_BOX, type RevisionState } from "./revision.ts";

export const DAILY_GOAL = 20;
export const SITTING_SIZE = 10;
/** Share of a sitting kept for mistakes not revised yet, even when many reviews are due: for the next exam's, and others'. */
// Chosen by simulating 527 mistakes over 47 days: a bigger share for others leaves reviews piling up unanswered.
const NEW_SHARE = { own: 0.4, other: 0.1 };
const MAX_PER_TOPIC = 2;

export type Skill = "quant" | "logic" | "verbal" | "awareness" | "other";
/** Skills every MBA entrance exam tests: these mistakes are worth revising whichever exam they came from. */
const SHARED: ReadonlySet<Skill> = new Set<Skill>(["quant", "logic", "verbal"]);

export function skillOf(section: string): Skill {
  const s = section.toLowerCase();
  if (/logic|reasoning/.test(s)) return "logic";
  if (/quant|data (interpretation|sufficiency)|math/.test(s)) return "quant";
  if (/verbal|language|english|reading/.test(s)) return "verbal";
  if (/awareness|knowledge/.test(s)) return "awareness";
  return "other"; // Ethics, Innovation and Entrepreneurship: particular to one exam
}

export interface PlanItem {
  questionId: string;
  examSlug: string;
  section: string;
  topic: string | null;
  state: RevisionState;
  saved: boolean;
  box: number;
  dueAt: Date | null;
  lastReviewedAt: Date | null;
  lastWrongAt: Date | null;
}

const time = (d: Date | null) => d?.getTime() ?? 0;
const isReady = (i: PlanItem) => i.state === "due" || i.state === "new";

/** Mistakes worth revising for the exam being prepared for (all of them if there is none). */
export function relevantTo<T extends PlanItem>(items: T[], focus: string | null): T[] {
  if (!focus) return items;
  const own = new Set(items.filter((i) => i.examSlug === focus).map((i) => skillOf(i.section)));
  return items.filter((i) => {
    const skill = skillOf(i.section);
    return i.examSlug === focus || i.saved || SHARED.has(skill) || (skill !== "other" && own.has(skill));
  });
}

export const reviewedToday = <T extends PlanItem>(items: T[], now: Date) => items.filter((i) => i.lastReviewedAt && i.lastReviewedAt >= istDayStart(now));

/** Today's progress: questions done, still to do, and the size of the day's set. */
export function dailyProgress(items: PlanItem[], focus: string | null, now: Date): { done: number; left: number; goal: number } {
  const done = reviewedToday(items, now).length;
  const left = Math.min(Math.max(0, DAILY_GOAL - done), relevantTo(items, focus).filter(isReady).length);
  return { done, left, goal: done >= DAILY_GOAL ? DAILY_GOAL : done + left };
}

/** One question from each skill in turn; within a skill, saved questions first, then the latest mistakes. */
function inTurn<T extends PlanItem>(items: T[]): T[] {
  const bySkill = new Map<Skill, T[]>();
  for (const i of [...items].sort((a, b) => Number(b.saved) - Number(a.saved) || time(b.lastWrongAt) - time(a.lastWrongAt))) {
    const skill = skillOf(i.section);
    bySkill.set(skill, [...(bySkill.get(skill) ?? []), i]);
  }
  const lists = [...bySkill.values()].sort((a, b) => b.length - a.length);
  const out: T[] = [];
  for (let n = 0; out.length < items.length; n++) for (const list of lists) if (list[n]) out.push(list[n]);
  return out;
}

/** The next sitting of today's set. */
export function pickSitting<T extends PlanItem>(all: T[], focus: string | null, now: Date, size: number): T[] {
  const items = relevantTo(all, focus);
  const own = (i: T) => Number(i.examSlug === focus);
  const due = items.filter((i) => i.state === "due").sort((a, b) => own(b) - own(a) || Number(a.box >= LEARNED_BOX) - Number(b.box >= LEARNED_BOX) || time(a.dueAt) - time(b.dueAt));

  const fresh = items.filter((i) => i.state === "new");
  const ordered = [...inTurn(fresh.filter((i) => own(i))), ...inTurn(fresh.filter((i) => !own(i)))];
  // Not more than two of a topic in a day, unless there is nothing else.
  const topicKey = (i: T) => (i.topic ? `${skillOf(i.section)}\n${i.topic.toLowerCase()}` : null);
  const used = new Map<string, number>();
  for (const i of reviewedToday(items, now)) {
    const k = topicKey(i);
    if (k) used.set(k, (used.get(k) ?? 0) + 1);
  }
  const first: T[] = [];
  const spare: T[] = [];
  for (const i of ordered) {
    const k = topicKey(i);
    const n = k ? used.get(k) ?? 0 : 0;
    if (n >= MAX_PER_TOPIC) spare.push(i);
    else {
      first.push(i);
      if (k) used.set(k, n + 1);
    }
  }
  const news = [...first, ...spare];

  // Seeing a question once is worth little without the repeats, so reviews come before other exams' new mistakes.
  const kept = Math.ceil(size * (!focus || fresh.some(own) ? NEW_SHARE.own : NEW_SHARE.other));
  const newSlots = Math.min(news.length, Math.max(kept, size - due.length));
  const a = due.slice(0, size - newSlots);
  const b = news.slice(0, newSlots);
  // Mixed evenly, so stopping early still covers both.
  return [...a.map((i, n) => ({ i, at: (n + 0.5) / a.length })), ...b.map((i, n) => ({ i, at: (n + 0.5) / b.length }))].sort((x, y) => x.at - y.at).map((x) => x.i);
}

/** Once nothing is ready: questions waiting for their date, soonest first, but none already done today. */
export function pickAhead<T extends PlanItem>(items: T[], now: Date, size: number): T[] {
  const today = new Set(reviewedToday(items, now).map((i) => i.questionId));
  return items.filter((i) => !isReady(i) && !today.has(i.questionId)).sort((a, b) => time(a.dueAt) - time(b.dueAt)).slice(0, size);
}

/** Questions the student picked by section, topic or paper: due ones first, then the latest mistakes. */
export function pickChosen<T extends PlanItem>(items: T[], size: number): T[] {
  const due = items.filter((i) => i.state === "due").sort((a, b) => time(a.dueAt) - time(b.dueAt));
  const fresh = items.filter((i) => i.state === "new").sort((a, b) => time(b.lastWrongAt) - time(a.lastWrongAt));
  return [...due, ...fresh].slice(0, size);
}

export interface AttemptGate {
  paperId: string;
  mode: string;
  status: string;
  /** When it ended (or started, if never submitted). */
  endedAt: Date;
  /** A mock that can still be continued. */
  live: boolean;
  /** Its untimed phase is still open. */
  pending: boolean;
}

/**
 * Papers whose questions must stay out of revision, because the student may still answer them: a mock is running,
 * or the latest finished mock still has its untimed phase open (an older one left open doesn't count).
 * `waiting` are those latest mocks, so the page can say why their mistakes are missing.
 */
export function heldBack<T extends AttemptGate>(attempts: T[]): { papers: Set<string>; waiting: T[] } {
  const running = new Set(attempts.filter((a) => a.live).map((a) => a.paperId));
  const latest = new Map<string, T>();
  for (const a of attempts) {
    if (a.mode !== "MOCK" || a.status === "IN_PROGRESS") continue;
    const cur = latest.get(a.paperId);
    if (!cur || a.endedAt > cur.endedAt) latest.set(a.paperId, a);
  }
  const pending = [...latest.values()].filter((a) => a.pending);
  return { papers: new Set([...running, ...pending.map((a) => a.paperId)]), waiting: pending.filter((a) => !running.has(a.paperId)) };
}

/** On a repeat, can the question be worked out before seeing the options? Not if it asks about the options themselves. */
export function canHideOptions(text: string): boolean {
  return !/\b(following|options?|choose|select|identify|pick|statements?|underlined|alternatives?|best|most|correct|incorrect|synonym|antonym|error)\b|_{2,}|\.{4,}/i.test(text.replace(/\]\([^)]*\)/g, "]"));
}

/** Splits a long passage from the question under it, so the passage can scroll on its own. Null if it is short or unclear. */
export function splitPassage(text: string): { passage: string; ask: string } | null {
  const body = text.trimEnd();
  const visible = body.replace(/\]\(data:[^)]*\)/g, "]");
  if (visible.length < 1200) return null;
  const cut = body.lastIndexOf("\n\n");
  if (cut < 0) return null;
  const ask = body.slice(cut).trim();
  if (!ask || ask.length > 500 || /^(\||>|[-*] |\d+[.)] |!\[|\()/.test(ask)) return null;
  return { passage: body.slice(0, cut), ask };
}
