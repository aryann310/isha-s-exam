// The Revise tab: a student's wrong answers (and questions they saved), brought back until they stick.
// Only questions whose solution the student may already see are used, so revising never reveals an answer early:
// not from a mock that is still running or waiting for its untimed phase, and not from a surprise test whose
// solutions were removed.
import { cache } from "react";
import { prisma } from "@/lib/prisma";
import { isAnswerCorrect, isAnswered, sectionKey } from "@/lib/exam-patterns";
import { hasRelapsed, revisionState, type RevisionState } from "@/lib/revision";
import { isSurprisePaper, surpriseReviewOver } from "@/lib/surprise";
import { isPaperExpired } from "@/server/paper-expiry";
import { untimedPending } from "@/server/untimed";

export interface RevisionItem {
  questionId: string;
  paperTitle: string;
  examName: string;
  examSlug: string;
  examPattern: string;
  section: string;
  topic: string | null;
  state: RevisionState;
  saved: boolean;
  /** Box to count from for the next answer (0 again when it was missed in a newer test). */
  box: number;
  dueAt: Date | null;
  lastReviewedAt: Date | null;
  /** Last time it was answered wrong in a test. */
  lastWrongAt: Date | null;
}

export interface RevisionFilter {
  exam?: string | null;
  section?: string | null;
  topic?: string | null;
}

type Scope = { userId: string; paperId?: string };

async function loadAttempts({ userId, paperId }: Scope) {
  const now = new Date();
  const attempts = await prisma.attempt.findMany({
    where: { userId, ...(paperId ? { paperId } : {}), paper: { isActive: true, exam: { isActive: true } } },
    select: {
      mode: true,
      status: true,
      endsAt: true,
      pausedAt: true,
      unattempted: true,
      untimedEndedAt: true,
      startedAt: true,
      submittedAt: true,
      paperId: true,
      paper: { select: { title: true, examPattern: true, closedAt: true, deleteAt: true, exam: { select: { name: true, slug: true } } } },
      answers: { where: { selectedAnswer: { not: null } }, select: { questionId: true, selectedAnswer: true, answeredAt: true } },
      untimedAnswers: { select: { questionId: true, selectedAnswer: true, answeredAt: true } },
    },
  });
  // Papers being taken as a mock right now: their questions stay out until the test (and its untimed phase) is over.
  // Only the latest finished mock's untimed phase counts: an older one left open must not hold the paper back forever.
  const endedAt = (a: (typeof attempts)[number]) => (a.submittedAt ?? a.startedAt).getTime();
  const latestMock = new Map<string, (typeof attempts)[number]>();
  for (const a of attempts) {
    if (a.mode !== "MOCK" || a.status === "IN_PROGRESS") continue;
    const cur = latestMock.get(a.paperId);
    if (!cur || endedAt(a) > endedAt(cur)) latestMock.set(a.paperId, a);
  }
  const busy = new Set(
    attempts
      .filter((a) => a.mode === "MOCK" && a.status === "IN_PROGRESS" && (!!a.pausedAt || !a.endsAt || a.endsAt > now))
      .concat([...latestMock.values()].filter(untimedPending))
      .map((a) => a.paperId)
  );
  return attempts.filter((a) => {
    if (busy.has(a.paperId) || isPaperExpired(a.paper, now)) return false;
    // Practice shows each solution as it goes, so an unfinished one counts too.
    if (a.status === "IN_PROGRESS") return a.mode === "PRACTICE";
    return !surpriseReviewOver(a, now);
  });
}

async function buildPool(scope: Scope): Promise<RevisionItem[]> {
  const now = new Date();
  const attempts = await loadAttempts(scope);
  if (!attempts.length) return [];
  const paperIds = [...new Set(attempts.map((a) => a.paperId))];
  const [questions, cards] = await Promise.all([
    prisma.question.findMany({
      where: { paperId: { in: paperIds } },
      select: { id: true, paperId: true, section: true, topic: true, questionType: true, correctAnswer: true },
    }),
    prisma.revisionCard.findMany({
      where: { userId: scope.userId, ...(scope.paperId ? { question: { paperId: scope.paperId } } : {}) },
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

/** Everything the student can revise. Loaded once per request. */
export const getRevisionPool = cache((userId: string) => buildPool({ userId }));

/** One question, if this student may revise it now. */
export async function getRevisionItem(userId: string, questionId: string): Promise<RevisionItem | null> {
  const q = await prisma.question.findUnique({ where: { id: questionId }, select: { paperId: true } });
  if (!q) return null;
  return (await buildPool({ userId, paperId: q.paperId })).find((i) => i.questionId === questionId) ?? null;
}

/** May the student save this paper's questions for revision (they have finished it and may see its solutions)? */
export async function canSaveFromPaper(userId: string, paperId: string): Promise<boolean> {
  return (await loadAttempts({ userId, paperId })).length > 0;
}

/** Surprise tests lose their solutions after 24 hours, so their questions can't be kept for revision. */
export const canKeepForRevision = (paper: { examPattern?: string | null }) => !isSurprisePaper(paper);

export function countStates(items: RevisionItem[]): Record<RevisionState, number> & { ready: number } {
  const c = { due: 0, new: 0, waiting: 0, learned: 0 };
  for (const i of items) c[i.state]++;
  return { ...c, ready: c.due + c.new };
}

export function filterPool(items: RevisionItem[], f: RevisionFilter): RevisionItem[] {
  return items.filter((i) => (!f.exam || i.examSlug === f.exam) && (!f.section || i.section === f.section) && (!f.topic || i.topic === f.topic));
}

/** Questions for one sitting: due ones first (longest overdue first), then mistakes not revised yet, newest first. */
export function pickQueue(items: RevisionItem[], size: number, ahead = false): RevisionItem[] {
  const at = (d: Date | null) => d?.getTime() ?? 0;
  const due = items.filter((i) => i.state === "due").sort((a, b) => at(a.dueAt) - at(b.dueAt));
  const fresh = items.filter((i) => i.state === "new").sort((a, b) => at(b.lastWrongAt) - at(a.lastWrongAt));
  const later = ahead ? items.filter((i) => i.state === "waiting" || i.state === "learned").sort((a, b) => at(a.dueAt) - at(b.dueAt)) : [];
  return [...due, ...fresh, ...later].slice(0, size);
}

/** Question ids the student saved, among these. */
export async function savedAmong(userId: string, questionIds: string[]): Promise<string[]> {
  const rows = await prisma.revisionCard.findMany({ where: { userId, saved: true, questionId: { in: questionIds } }, select: { questionId: true } });
  return rows.map((r) => r.questionId);
}
