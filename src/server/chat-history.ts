// Advisor chat history: every conversation a student has had with the AI advisor, for the student (/chats) and
// for admins (/admin/advisor/chats). A conversation is either the general chat about all tests (key "general")
// or the chat about one test (key = the attempt id, kept in CoachMessage.attemptRef even if the test is deleted).
//
// Surprise tests: their solutions and advisor close 24 hours after the test, for students and admins alike, and
// the chat teaches those solutions, so such a chat is listed but closed.
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { surpriseReviewOver } from "@/lib/surprise";

export const GENERAL_KEY = "general";

export interface ConversationSummary {
  key: string;
  userId: string;
  student: string;
  kind: "general" | "test";
  title: string;
  /** The test still exists: its advisor page can be opened to keep chatting. */
  attemptId: string | null;
  testDeleted: boolean;
  /** A surprise test whose solutions (and so this chat) were closed 24 hours after it ended. */
  closed: boolean;
  messages: number;
  questions: number;
  firstAt: Date;
  lastAt: Date;
  lastRole: "user" | "assistant";
  lastPreview: string;
  reported: number;
  openReports: number;
  inputTokens: number;
  outputTokens: number;
}

interface Row {
  userId: string;
  key: string;
  testTitle: string | null;
  testSurprise: boolean;
  messages: number;
  questions: number;
  firstAt: Date;
  lastAt: Date;
  lastRole: string;
  lastContent: string;
  reported: number;
  openReports: number;
  inputTokens: number;
  outputTokens: number;
}

/** One line of plain text: markdown marks and LaTeX commands removed (\frac{3}{4} becomes 3/4). */
function preview(text: string) {
  const plain = text
    .replace(/\\[dt]?frac\{([^{}]*)\}\{([^{}]*)\}/g, "$1/$2")
    .replace(/\\(times|cdot)/g, "×")
    .replace(/\\[a-zA-Z]+/g, "")
    .replace(/[{}#*_`>$\\]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return plain.length > 160 ? `${plain.slice(0, 157)}…` : plain;
}

/** All conversations, newest activity first; one student's only when `userId` is given. */
export async function listConversations(userId?: string): Promise<ConversationSummary[]> {
  const where = userId ? Prisma.sql`WHERE m."userId" = ${userId}` : Prisma.empty;
  // One row per (student, conversation) with its counts and its latest message.
  const rows = await prisma.$queryRaw<Row[]>`
    WITH m AS (
      SELECT *, COALESCE("attemptRef", "attemptId", ${GENERAL_KEY}) AS key FROM "CoachMessage"
    ), latest AS (
      SELECT DISTINCT ON (m."userId", m.key) m."userId", m.key, m.role, m.content
        FROM m ${where}
       ORDER BY m."userId", m.key, m."createdAt" DESC
    )
    SELECT m."userId", m.key,
           MAX(m."testTitle") AS "testTitle",
           BOOL_OR(m."testSurprise") AS "testSurprise",
           COUNT(*)::int AS messages,
           COUNT(*) FILTER (WHERE m.role = 'user')::int AS questions,
           MIN(m."createdAt") AS "firstAt",
           MAX(m."createdAt") AS "lastAt",
           MAX(l.role) AS "lastRole",
           MAX(l.content) AS "lastContent",
           COUNT(*) FILTER (WHERE m.reported)::int AS reported,
           COUNT(*) FILTER (WHERE m.reported AND m."reviewedAt" IS NULL)::int AS "openReports",
           COALESCE(SUM(m."inputTokens"), 0)::int AS "inputTokens",
           COALESCE(SUM(m."outputTokens"), 0)::int AS "outputTokens"
      FROM m JOIN latest l ON l."userId" = m."userId" AND l.key = m.key
      ${where}
     GROUP BY m."userId", m.key
     ORDER BY MAX(m."createdAt") DESC`;
  if (rows.length === 0) return [];

  const testKeys = rows.filter((r) => r.key !== GENERAL_KEY).map((r) => r.key);
  const [attempts, users] = await Promise.all([
    prisma.attempt.findMany({
      where: { id: { in: testKeys } },
      select: { id: true, status: true, untimedEndedAt: true, submittedAt: true, paper: { select: { title: true, examPattern: true, exam: { select: { name: true } } } } },
    }),
    prisma.user.findMany({ where: { id: { in: [...new Set(rows.map((r) => r.userId))] } }, select: { id: true, name: true, username: true } }),
  ]);
  const attemptById = new Map(attempts.map((a) => [a.id, a]));
  const nameById = new Map(users.map((u) => [u.id, u.name || u.username || "Student"]));

  return rows.map((r) => {
    const general = r.key === GENERAL_KEY;
    const a = general ? undefined : attemptById.get(r.key);
    const paperTitle = a ? (a.paper.title.toLowerCase().includes(a.paper.exam.name.toLowerCase()) ? a.paper.title : `${a.paper.exam.name} · ${a.paper.title}`) : null;
    return {
      key: r.key,
      userId: r.userId,
      student: nameById.get(r.userId) ?? "Student",
      kind: general ? "general" : "test",
      title: general ? "All my tests" : paperTitle ?? r.testTitle ?? "A deleted test",
      attemptId: a ? a.id : null,
      testDeleted: !general && !a,
      closed: a ? surpriseReviewOver(a) : !general && r.testSurprise,
      messages: r.messages,
      questions: r.questions,
      firstAt: new Date(r.firstAt),
      lastAt: new Date(r.lastAt),
      lastRole: r.lastRole === "assistant" ? "assistant" : "user",
      lastPreview: preview(r.lastContent ?? ""),
      reported: r.reported,
      openReports: r.openReports,
      inputTokens: r.inputTokens,
      outputTokens: r.outputTokens,
    };
  });
}

export interface TranscriptMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  createdAt: Date;
  reported: boolean;
  reportNote: string | null;
  reviewedAt: Date | null;
  inputTokens: number | null;
  outputTokens: number | null;
}

/** One conversation in full, oldest first, with its summary. Null when it doesn't exist for this student. */
export async function getConversation(userId: string, key: string): Promise<{ summary: ConversationSummary; messages: TranscriptMessage[] } | null> {
  const summary = (await listConversations(userId)).find((c) => c.key === key);
  if (!summary) return null;
  const rows = await prisma.coachMessage.findMany({
    where:
      key === GENERAL_KEY
        ? { userId, attemptId: null, attemptRef: null }
        : { userId, OR: [{ attemptRef: key }, { attemptId: key }] },
    orderBy: { createdAt: "asc" },
    select: { id: true, role: true, content: true, createdAt: true, reported: true, reportNote: true, reviewedAt: true, inputTokens: true, outputTokens: true },
  });
  return { summary, messages: rows.map((m) => ({ ...m, role: m.role === "assistant" ? "assistant" : "user" })) };
}

/** Where the student keeps chatting: the analytics tab for the general chat, the test's advisor page otherwise. */
export function continueHref(c: ConversationSummary): string | null {
  if (c.closed) return null;
  if (c.kind === "general") return "/analytics#advisor-chat";
  return c.attemptId ? `/results/${c.attemptId}/advisor` : null;
}
