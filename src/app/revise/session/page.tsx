import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { parseQuestionOptions } from "@/lib/parse-markdown-questions";
import { themeForPaper } from "@/lib/exam-theme";
import { SiteHeader } from "@/components/site/site-header";
import { RevisionSession, type RevisionQuestion } from "@/components/revise/revision-session";
import { canHideOptions, dailyProgress, pickAhead, pickChosen, pickSitting, SITTING_SIZE, splitPassage } from "@/lib/revision-plan";
import { countItems, filterPool, getRevision } from "@/server/revision";

export const dynamic = "force-dynamic";

export default async function RevisionSessionPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const session = await getSession();
  if (!session) redirect("/login");
  const sp = await searchParams;
  const one = (k: string) => (typeof sp[k] === "string" && sp[k] ? (sp[k] as string) : null);
  const filter = { exam: one("exam"), section: one("section"), topic: one("topic"), paper: one("paper") };
  const chosen = Object.values(filter).some(Boolean);
  const extra = one("extra") === "1";

  // Either the next part of today's set, or the section, topic or paper the student picked.
  const now = new Date();
  const { items: all, focus } = await getRevision(session.userId as string);
  const items = filterPool(all, filter);
  const today = dailyProgress(all, focus?.slug ?? null, now);
  let queue;
  if (chosen) queue = pickChosen(items, SITTING_SIZE);
  else {
    queue = pickSitting(all, focus?.slug ?? null, now, extra ? SITTING_SIZE : Math.min(SITTING_SIZE, today.left));
    if (extra && !queue.length) queue = pickAhead(all, now, SITTING_SIZE);
  }
  if (!queue.length) redirect(filter.exam ? `/revise?exam=${encodeURIComponent(filter.exam)}` : "/revise");

  const rows = await prisma.question.findMany({
    where: { id: { in: queue.map((i) => i.questionId) } },
    // The answer key and solution are left out on purpose: they are sent only after the student answers.
    select: { id: true, questionText: true, options: true, questionType: true, difficulty: true, hint: true, paper: { select: { durationSeconds: true, totalQuestions: true } } },
  });
  const byId = new Map(rows.map((r) => [r.id, r]));
  const questions: RevisionQuestion[] = queue.flatMap((i) => {
    const q = byId.get(i.questionId);
    if (!q) return [];
    const typed = q.questionType === "TITA";
    return [
      {
        id: q.id,
        theme: themeForPaper(i, i.examName),
        examName: i.examName,
        paperTitle: i.paperTitle,
        section: i.section,
        topic: i.topic,
        difficulty: q.difficulty,
        typed,
        ...(splitPassage(q.questionText) ?? { passage: null, ask: q.questionText }),
        hideOptions: !typed && !!i.lastReviewedAt && canHideOptions(q.questionText),
        paceSeconds: Math.round(q.paper.durationSeconds / Math.max(1, q.paper.totalQuestions)),
        options: typed ? [] : Object.entries(parseQuestionOptions(q.options)).map(([key, text]) => ({ key, text: String(text) })),
        hint: q.hint,
      },
    ];
  });

  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(filter)) if (v) params.set(k, v);
  const qs = params.toString();

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col">
      <SiteHeader name={(session.username as string) || (session.name as string) || "Student"} isAdmin={session.role === "ADMIN"} back={{ href: "/revise", label: "Revise" }} />
      <main className="flex-1 max-w-3xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8">
        <RevisionSession
          questions={questions}
          moreHref={`/revise/session${qs ? `?${qs}` : ""}`}
          more={extra ? 0 : Math.max(0, (chosen ? countItems(items).ready : today.left) - questions.length)}
          daily={!chosen}
          today={{ done: today.done, goal: today.goal }}
        />
      </main>
    </div>
  );
}
