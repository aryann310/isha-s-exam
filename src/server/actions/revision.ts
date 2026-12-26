"use server";

import { getSession } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { isAnswerCorrect } from "@/lib/exam-patterns";
import { istDayStart, LEARNED_BOX, nextReview } from "@/lib/revision";
import { cleanResponse } from "@/server/fast-save";
import { canKeepForRevision, canSaveFromPaper, getRevisionItem } from "@/server/revision";

type Fail = { ok: false; error: string };
export type RevisionOutcome = {
  ok: true;
  isCorrect: boolean;
  correctAnswer: string;
  explanation: string | null;
  /** Days until it comes back. */
  days: number;
  learned: boolean;
};

async function requireUserId() {
  const session = await getSession();
  if (!session) throw new Error("Unauthorized");
  return session.userId as string;
}

/** Checks a revision answer, moves the question to its next date and returns the solution. */
export async function answerRevisionAction(questionId: string, answer: string): Promise<RevisionOutcome | Fail> {
  const userId = await requireUserId();
  // A second try only if another tab or a repeated click answered this question at the same moment.
  const first = await gradeRevision(userId, String(questionId), String(answer));
  const res = first ?? (await gradeRevision(userId, String(questionId), String(answer)));
  return res ?? { ok: false, error: "Could not save that. Please try again." };
}

/** Returns null when the question was answered elsewhere in the meantime. */
async function gradeRevision(userId: string, questionId: string, answer: string): Promise<RevisionOutcome | Fail | null> {
  const item = await getRevisionItem(userId, questionId);
  if (!item) return { ok: false, error: "This question is no longer in your revision list." };
  const q = await prisma.question.findUnique({
    where: { id: item.questionId },
    select: { questionType: true, options: true, correctAnswer: true, explanation: true },
  });
  if (!q) return { ok: false, error: "This question is no longer in your revision list." };
  const clean = cleanResponse(q, answer);
  if (!clean) return { ok: false, error: "That answer is not valid for this question." };

  const now = new Date();
  const isCorrect = isAnswerCorrect(q.questionType, q.correctAnswer, clean);
  const next = nextReview(item.box, isCorrect, now, item.state === "waiting" || item.state === "learned" ? item.dueAt : null);
  const state = { box: next.box, dueAt: next.dueAt, lastReviewedAt: now, lastCorrect: isCorrect };
  // Make sure the card exists, then change it only if nobody else has since it was read.
  await prisma.revisionCard.createMany({ data: [{ userId, questionId: item.questionId }], skipDuplicates: true });
  const { count } = await prisma.revisionCard.updateMany({
    where: { userId, questionId: item.questionId, lastReviewedAt: item.lastReviewedAt },
    data: { ...state, ...(isCorrect ? { timesRight: { increment: 1 } } : { timesWrong: { increment: 1 } }) },
  });
  if (!count) return null;
  return { ok: true, isCorrect, correctAnswer: q.correctAnswer, explanation: q.explanation, days: next.days, learned: next.box >= LEARNED_BOX };
}

/** "I guessed": a right answer that was luck comes back tomorrow, from the start. */
export async function markGuessedAction(questionId: string): Promise<{ ok: boolean }> {
  const userId = await requireUserId();
  const { count } = await prisma.revisionCard.updateMany({
    where: { userId, questionId: String(questionId), lastCorrect: true },
    data: { box: 0, dueAt: istDayStart(new Date(), 1), lastCorrect: false },
  });
  return { ok: count > 0 };
}

/** Adds a question to the Revise tab from the solutions page, or takes it off again. */
export async function saveForRevisionAction(questionId: string, saved: boolean): Promise<{ ok: true; saved: boolean } | Fail> {
  const userId = await requireUserId();
  const q = await prisma.question.findUnique({ where: { id: String(questionId) }, select: { id: true, paperId: true, paper: { select: { examPattern: true } } } });
  if (!q) return { ok: false, error: "Question not found." };
  if (!saved) {
    // Not revised yet: nothing to remember. Otherwise keep its history (it may also be a mistake).
    await prisma.revisionCard.deleteMany({ where: { userId, questionId: q.id, lastReviewedAt: null } });
    await prisma.revisionCard.updateMany({ where: { userId, questionId: q.id }, data: { saved: false } });
    return { ok: true, saved: false };
  }
  if (!canKeepForRevision(q.paper)) return { ok: false, error: "Surprise test questions can't be saved." };
  if (!(await canSaveFromPaper(userId, q.paperId))) return { ok: false, error: "Finish this test first." };
  await prisma.revisionCard.upsert({
    where: { userId_questionId: { userId, questionId: q.id } },
    create: { userId, questionId: q.id, saved: true },
    update: { saved: true },
  });
  return { ok: true, saved: true };
}
