import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { parseQuestionOptions } from "@/lib/parse-markdown-questions";
import { themeForPaper } from "@/lib/exam-theme";
import { SiteHeader } from "@/components/site/site-header";
import { RevisionSession, type RevisionQuestion } from "@/components/revise/revision-session";
import { countStates, filterPool, getRevisionPool, pickQueue } from "@/server/revision";

export const dynamic = "force-dynamic";

const SIZE = 10;

export default async function RevisionSessionPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const session = await getSession();
  if (!session) redirect("/login");
  const sp = await searchParams;
  const one = (k: string) => (typeof sp[k] === "string" && sp[k] ? (sp[k] as string) : null);
  const filter = { exam: one("exam"), section: one("section"), topic: one("topic") };
  const ahead = one("ahead") === "1";

  const items = filterPool(await getRevisionPool(session.userId as string), filter);
  const queue = pickQueue(items, SIZE, ahead);
  if (!queue.length) redirect(filter.exam ? `/revise?exam=${encodeURIComponent(filter.exam)}` : "/revise");

  const rows = await prisma.question.findMany({
    where: { id: { in: queue.map((i) => i.questionId) } },
    // The answer key and solution are left out on purpose: they are sent only after the student answers.
    select: { id: true, questionText: true, options: true, questionType: true, difficulty: true, hint: true },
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
        text: q.questionText,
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
        <RevisionSession questions={questions} moreHref={`/revise/session${qs ? `?${qs}` : ""}`} more={Math.max(0, countStates(items).ready - questions.length)} />
      </main>
    </div>
  );
}
