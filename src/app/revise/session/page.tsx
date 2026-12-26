import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { parseQuestionOptions } from "@/lib/parse-markdown-questions";
import { themeForPaper } from "@/lib/exam-theme";
import { SiteHeader } from "@/components/site/site-header";
import { RevisionSession, type RevisionQuestion } from "@/components/revise/revision-session";
import { canHideOptions, dailyProgress, pickAhead, pickChosen, pickSitting, SITTING_SIZE, splitPassage } from "@/lib/revision-plan";
import { DAY_MS, inDays, istDayStart } from "@/lib/revision";
import { countItems, filterPool, getRevision } from "@/server/revision";

export const dynamic = "force-dynamic";

function NothingReady({ title, count, days, dailyLeft }: { title: string; count: number; days: number | null; dailyLeft: number }) {
  return (
    <section className="bg-white border border-gray-200 rounded-2xl p-6 sm:p-8 text-center">
      <h1 className="font-heading text-3xl font-semibold text-gray-900">Up to date</h1>
      <p className="mt-3 text-gray-700">
        You have revised every mistake from {title} for now ({count}).{days ? ` The next ones come back ${inDays(days)}.` : ""}
      </p>
      <div className="mt-6 flex flex-col sm:flex-row justify-center gap-3">
        {dailyLeft > 0 && (
          <Link href="/revise/session" className="inline-flex items-center justify-center bg-gray-900 hover:bg-gray-800 text-white font-semibold px-6 h-11 rounded-lg">
            Continue today&apos;s set &rarr;
          </Link>
        )}
        <Link href="/revise" className="inline-flex items-center justify-center border border-gray-300 bg-white hover:bg-gray-100 text-gray-900 font-semibold px-6 h-11 rounded-lg">
          Back to Revise
        </Link>
      </div>
    </section>
  );
}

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
  const { items: all, focus, goal } = await getRevision(session.userId as string);
  const items = filterPool(all, filter);
  const today = dailyProgress(all, focus?.slug ?? null, now, goal);
  let queue;
  if (chosen) queue = pickChosen(items, SITTING_SIZE);
  else {
    queue = pickSitting(all, focus?.slug ?? null, now, extra ? SITTING_SIZE : Math.min(SITTING_SIZE, today.left), goal);
    if (extra && !queue.length) queue = pickAhead(all, now, SITTING_SIZE);
  }
  if (!queue.length && chosen && items.length) {
    // Nothing of what was picked is ready: say so, and when it comes back.
    const back = items.flatMap((i) => (i.dueAt ? [i.dueAt.getTime()] : [])).sort((a, b) => a - b)[0];
    return (
      <div className="min-h-screen bg-gray-50 flex flex-col">
        <SiteHeader name={(session.username as string) || (session.name as string) || "Student"} isAdmin={session.role === "ADMIN"} back={{ href: "/revise", label: "Revise" }} />
        <main className="flex-1 max-w-3xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8">
          <NothingReady title={filter.paper ? items[0].paperTitle : filter.topic ?? filter.section ?? items[0].examName} count={items.length} days={back ? Math.max(1, Math.round((back - istDayStart(now).getTime()) / DAY_MS)) : null} dailyLeft={today.left} />
        </main>
      </div>
    );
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
