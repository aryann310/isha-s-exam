// The Revise tab: a student's wrong answers (and questions they saved), brought back until they stick.
// Only questions whose solution the student may already see are used, so revising never reveals an answer early:
// not from a mock that is still running or waiting for its untimed phase, and not from a surprise test whose
// solutions were removed.
import { cache } from "react";
import { prisma } from "@/lib/prisma";
import { isAnswerCorrect, isAnswered, sectionKey } from "@/lib/exam-patterns";
import { examDayStatus } from "@/lib/exam-date";
import { hasRelapsed, LEARNED_BOX, revisionState } from "@/lib/revision";
import { DAILY_GOAL, heldBack, type PlanItem } from "@/lib/revision-plan";
import { buildPlan, type PlanFinish, type PlanPaper, type StudyPlan } from "@/lib/study-plan";
import { isSurprisePaper, surpriseReviewOver } from "@/lib/surprise";
import { isPaperClosed, isPaperExpired, isPaperUpcoming, notExpired } from "@/server/paper-expiry";
import { untimedPending } from "@/server/untimed";

export interface RevisionItem extends PlanItem {
  paperId: string;
  paperTitle: string;
  examName: string;
  examPattern: string;
  /** The student already has a revision card for it. */
  hasCard: boolean;
}

/** A finished mock whose mistakes can't be revised yet, because its unanswered questions are still open. */
export interface WaitingTest {
  attemptId: string;
  title: string;
  wrong: number;
}

export interface Revision {
  items: RevisionItem[];
  waiting: WaitingTest[];
  /** The exam being prepared for: the next one with a date, else the one practised last. */
  focus: { slug: string; name: string } | null;
  /** The day-by-day plan to that exam, when it has a date. */
  plan: StudyPlan | null;
  /** Questions to revise today. */
  goal: number;
}

export interface RevisionFilter {
  exam?: string | null;
  section?: string | null;
  topic?: string | null;
  paper?: string | null;
}

type Scope = { userId: string; paperId?: string; questionId?: string };

async function loadAttempts({ userId, paperId, questionId }: Scope) {
  const now = new Date();
  const attempts = await prisma.attempt.findMany({
    where: { userId, ...(paperId ? { paperId } : {}), paper: { isActive: true, exam: { isActive: true } } },
    select: {
      id: true,
      mode: true,
      status: true,
      endsAt: true,
      pausedAt: true,
      unattempted: true,
      untimedEndedAt: true,
      startedAt: true,
      submittedAt: true,
      paperId: true,
      paper: { select: { title: true, examPattern: true, closedAt: true, deleteAt: true, exam: { select: { name: true, slug: true, examDate: true } } } },
      answers: { where: { selectedAnswer: { not: null }, ...(questionId ? { questionId } : {}) }, select: { questionId: true, selectedAnswer: true, answeredAt: true } },
      untimedAnswers: { where: questionId ? { questionId } : undefined, select: { questionId: true, selectedAnswer: true, answeredAt: true } },
    },
  });
  const gates = attempts
    .filter((a) => !isPaperExpired(a.paper, now))
    .map((a) => ({
      attempt: a,
      paperId: a.paperId,
      mode: a.mode,
      status: a.status,
      endedAt: a.submittedAt ?? a.startedAt,
      live: a.mode === "MOCK" && a.status === "IN_PROGRESS" && (!!a.pausedAt || !a.endsAt || a.endsAt > now),
      pending: untimedPending(a),
    }));
  const held = heldBack(gates);
  const open = gates
    .filter((g) => {
      if (held.papers.has(g.paperId)) return false;
      // Practice shows each solution as it goes, so an unfinished one counts too.
      if (g.status === "IN_PROGRESS") return g.mode === "PRACTICE";
      return !surpriseReviewOver(g.attempt, now);
    })
    .map((g) => g.attempt);
  return { all: gates.map((g) => g.attempt), open, waiting: held.waiting.map((g) => g.attempt), live: new Set(gates.filter((g) => g.live).map((g) => g.attempt.id)) };
}

type Loaded = Awaited<ReturnType<typeof loadAttempts>>;

/**
 * How many different questions were missed in papers held back, over all their tries. Answers of the untimed phase are
 * left out: a count that moves with them would tell whether they are right while they can still be changed.
 */
async function heldMistakes(loaded: Loaded): Promise<Map<string, number>> {
  const count = new Map<string, number>();
  const papers = loaded.waiting.map((a) => a.paperId);
  if (!papers.length) return count;
  const keys = new Map(
    (await prisma.question.findMany({ where: { paperId: { in: papers } }, select: { id: true, questionType: true, correctAnswer: true } })).map((q) => [q.id, q])
  );
  for (const paperId of papers) {
    const last = new Map<string, { at: Date; right: boolean }>();
    for (const x of loaded.all.filter((a) => a.paperId === paperId).flatMap((a) => a.answers)) {
      const q = keys.get(x.questionId);
      if (!q || !isAnswered(x.selectedAnswer)) continue;
      const cur = last.get(q.id);
      if (!cur || x.answeredAt > cur.at) last.set(q.id, { at: x.answeredAt, right: isAnswerCorrect(q.questionType, q.correctAnswer, String(x.selectedAnswer)) });
    }
    count.set(paperId, [...last.values()].filter((x) => !x.right).length);
  }
  return count;
}

/** A try counts as having taken the paper once this share of it was answered; a practice this far in is worth finishing. */
const TAKEN_SHARE = 0.3;
const UNDER_WAY_SHARE = 0.1;

interface DatedExam {
  slug: string;
  examDate: Date | null;
  papers: Array<{ id: string; title: string; year: number; totalQuestions: number; durationSeconds: number; opensAt: Date | null; closedAt: Date | null }>;
}

function planFor(exam: DatedExam, loaded: Loaded, items: RevisionItem[], now: Date): StudyPlan | null {
  if (!exam.examDate) return null;
  const byId = new Map(exam.papers.map((p) => [p.id, p]));
  const answered = (a: Loaded["all"][number]) => a.answers.length / Math.max(1, byId.get(a.paperId)?.totalQuestions ?? 1);
  const mine = loaded.all.filter((a) => byId.has(a.paperId));
  const underWay = new Map(
    mine.filter((a) => a.status === "IN_PROGRESS" && (loaded.live.has(a.id) || (a.mode === "PRACTICE" && answered(a) >= UNDER_WAY_SHARE))).map((a) => [a.paperId, a.id])
  );
  const held = new Map(loaded.waiting.map((a) => [a.paperId, a.id]));
  const papers: PlanPaper[] = exam.papers
    .filter((p) => !isPaperUpcoming(p, now) && !isPaperClosed(p, now))
    .map((p) => ({ id: p.id, title: p.title, year: p.year, minutes: Math.round(p.durationSeconds / 60), openAttemptId: underWay.get(p.id) ?? null }));
  const finished: PlanFinish[] = mine
    .filter((a) => a.status !== "IN_PROGRESS" && answered(a) >= TAKEN_SHARE)
    .map((a) => {
      const endedAt = a.submittedAt ?? a.startedAt;
      const missed = items.filter((i) => i.paperId === a.paperId && i.lastWrongAt);
      return {
        attemptId: held.get(a.paperId) ?? a.id, // the try whose questions are still open, if any
        paperId: a.paperId,
        title: byId.get(a.paperId)!.title,
        endedAt,
        pending: held.has(a.paperId),
        mistakes: missed.length,
        // Also those revised before the test ended and not due again yet: there is nothing to redo in them now.
        redone: missed.filter((i) => i.state === "waiting" || i.state === "learned" || (i.lastReviewedAt && i.lastReviewedAt > endedAt)).length,
      };
    });
  return buildPlan({ examDate: exam.examDate, now, papers, finished });
}

async function buildPool(scope: Scope, attempts: Awaited<ReturnType<typeof loadAttempts>>["open"]): Promise<RevisionItem[]> {
  const now = new Date();
  if (!attempts.length) return [];
  const paperIds = [...new Set(attempts.map((a) => a.paperId))];
  const [questions, cards] = await Promise.all([
    prisma.question.findMany({
      where: scope.questionId ? { id: scope.questionId } : { paperId: { in: paperIds } },
      select: { id: true, paperId: true, section: true, topic: true, questionType: true, correctAnswer: true },
    }),
    prisma.revisionCard.findMany({
      where: { userId: scope.userId, ...(scope.questionId ? { questionId: scope.questionId } : {}) },
    }),
  ]);
  const cardBy = new Map(cards.map((c) => [c.questionId, c]));
  const paperBy = new Map(attempts.map((a) => [a.paperId, a.paper]));

  // Every answer the student gave to a question, across their attempts.
  const given = new Map<string, Array<{ answer: string; at: Date }>>();
  for (const a of attempts) {
    for (const x of [...a.answers, ...a.untimedAnswers]) {
      if (!isAnswered(x.selectedAnswer)) continue;
      const list = given.get(x.questionId) ?? [];
      list.push({ answer: String(x.selectedAnswer), at: x.answeredAt });
      given.set(x.questionId, list);
    }
  }

  const items: RevisionItem[] = [];
  for (const q of questions) {
    const card = cardBy.get(q.id) ?? null;
    const answers = given.get(q.id) ?? [];
    let last: { right: boolean; at: Date } | null = null;
    let lastWrongAt: Date | null = null;
    for (const x of answers) {
      const right = isAnswerCorrect(q.questionType, q.correctAnswer, x.answer);
      if (!last || x.at > last.at) last = { right, at: x.at };
      if (!right && (!lastWrongAt || x.at > lastWrongAt)) lastWrongAt = x.at;
    }
    // In: saved by the student, or got wrong. A mistake put right in a later test needs no revising,
    // unless revision of it has already begun.
    const mistake = !!lastWrongAt && (last?.right === false || !!card?.lastReviewedAt);
    if (!card?.saved && !mistake) continue;
    const paper = paperBy.get(q.paperId)!;
    items.push({
      questionId: q.id,
      paperId: q.paperId,
      hasCard: !!card,
      paperTitle: paper.title,
      examName: paper.exam.name,
      examSlug: paper.exam.slug,
      examPattern: paper.examPattern,
      section: sectionKey(q.section),
      topic: q.topic?.trim() || null,
      state: revisionState(card, lastWrongAt, now),
      saved: !!card?.saved,
      box: card && !hasRelapsed(card, lastWrongAt) ? card.box : 0,
      dueAt: card?.lastReviewedAt ? card.dueAt : null,
      lastReviewedAt: card?.lastReviewedAt ?? null,
      lastWrongAt,
    });
  }
  return items;
}

/** Everything the Revise tab needs. Loaded once per request. */
export const getRevision = cache(async (userId: string): Promise<Revision> => {
  const now = new Date();
  const [loaded, dated] = await Promise.all([
    loadAttempts({ userId }),
    prisma.exam.findMany({
      where: { isActive: true, examDate: { gt: now } },
      orderBy: { examDate: "asc" },
      take: 1,
      select: {
        slug: true,
        name: true,
        examDate: true,
        papers: { where: { isActive: true, ...notExpired() }, select: { id: true, title: true, year: true, totalQuestions: true, durationSeconds: true, opensAt: true, closedAt: true } },
      },
    }),
  ]);
  const last = loaded.all
    .filter((a) => !isSurprisePaper(a.paper) && (!a.paper.exam.examDate || examDayStatus(a.paper.exam.examDate, now) !== "past"))
    .sort((a, b) => b.startedAt.getTime() - a.startedAt.getTime())[0];
  const [items, missed] = await Promise.all([buildPool({ userId }, loaded.open), heldMistakes(loaded)]);
  const next = dated[0] ?? null;
  const plan = next && planFor(next, loaded, items, now);
  return {
    items,
    waiting: loaded.waiting.map((a) => ({ attemptId: a.id, title: a.paper.title, wrong: missed.get(a.paperId) ?? 0 })).filter((w) => w.wrong > 0),
    focus: next ? { slug: next.slug, name: next.name } : last ? { slug: last.paper.exam.slug, name: last.paper.exam.name } : null,
    plan,
    goal: plan?.goal ?? DAILY_GOAL,
  };
});

/** One question, if this student may revise it now. */
export async function getRevisionItem(userId: string, questionId: string, paperId: string): Promise<RevisionItem | null> {
  const scope = { userId, paperId, questionId };
  return (await buildPool(scope, (await loadAttempts(scope)).open))[0] ?? null;
}

/** May the student save this paper's questions for revision (they have finished it and may see its solutions)? */
export async function canSaveFromPaper(userId: string, paperId: string): Promise<boolean> {
  return (await loadAttempts({ userId, paperId })).open.length > 0;
}

/** Surprise tests lose their solutions after 24 hours, so their questions can't be kept for revision. */
export const canKeepForRevision = (paper: { examPattern?: string | null }) => !isSurprisePaper(paper);

/** `learned` includes learned questions that are due for a check, so it only goes down when one is missed again. */
export function countItems(items: RevisionItem[]) {
  const learned = items.filter((i) => i.box >= LEARNED_BOX).length;
  const fresh = items.filter((i) => i.state === "new").length;
  return { total: items.length, learned, fresh, started: items.length - learned - fresh, ready: items.filter((i) => i.state === "due" || i.state === "new").length };
}

export function filterPool(items: RevisionItem[], f: RevisionFilter): RevisionItem[] {
  return items.filter(
    (i) => (!f.exam || i.examSlug === f.exam) && (!f.section || i.section === f.section) && (!f.topic || i.topic === f.topic) && (!f.paper || i.paperId === f.paper)
  );
}

/** Question ids the student saved, among these. */
export async function savedAmong(userId: string, questionIds: string[]): Promise<string[]> {
  const rows = await prisma.revisionCard.findMany({ where: { userId, saved: true, questionId: { in: questionIds } }, select: { questionId: true } });
  return rows.map((r) => r.questionId);
}
