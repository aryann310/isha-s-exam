import { getSession } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import Link from "next/link";
import { redirect, notFound } from "next/navigation";
import { getPattern, hasSectionMarks } from "@/lib/exam-patterns";
import { themeForExam } from "@/lib/exam-theme";
import { paperProgress } from "@/server/untimed";
import { SURPRISE_EXAM_SLUG } from "@/lib/surprise";
import { BookletBubbles } from "@/components/site/booklet";
import { Empty } from "@/components/ui/omr";
import { ViewTransition } from "react";
import { ArrowLeft, Check, FileText, Plus } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function ExamPapersPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ tab?: string }>;
}) {
  const session = await getSession();
  if (!session) redirect("/login");

  const resolvedParams = await params;
  if (resolvedParams.slug === SURPRISE_EXAM_SLUG) redirect("/surprise");
  const isAdmin = session.role === "ADMIN";

  // ponytail: findFirst avoids Prisma compound unique constraint error with isActive
  const exam = await prisma.exam.findFirst({
    where: {
      slug: resolvedParams.slug,
      ...(isAdmin ? {} : { isActive: true }),
    },
    include: {
      papers: {
        where: isAdmin ? {} : { isActive: true },
        orderBy: [{ year: "desc" }, { title: "asc" }],
      },
    },
  });

  if (!exam) return notFound();
  const theme = themeForExam(exam);

  // Papers whose pattern has its own tab (e.g. CAT Reading Comprehension sets) are listed apart from the full papers.
  const tabOf = (p: { examPattern: string }) => getPattern(p.examPattern).tab ?? null;
  const extraTabs = [...new Map(exam.papers.map(tabOf).filter((t) => t !== null).map((t) => [t.key, t])).values()];
  const { tab: tabParam } = await searchParams;
  const activeTab = extraTabs.find((t) => t.key === tabParam) ?? null;
  const papers = exam.papers.filter((p) => (tabOf(p)?.key ?? null) === (activeTab?.key ?? null));
  const tabs = extraTabs.length
    ? [
        { key: null as string | null, label: "Full papers", count: exam.papers.filter((p) => !tabOf(p)).length },
        ...extraTabs.map((t) => ({ key: t.key as string | null, label: t.label, count: exam.papers.filter((p) => tabOf(p)?.key === t.key).length })),
      ]
    : [];

  // This student's progress per paper: DONE once a test (mock or practice) is finished, CONTINUE while a
  // finished mock still has unanswered questions waiting in the untimed phase.
  const myAttempts = await prisma.attempt.findMany({
    where: { userId: session.userId as string, paperId: { in: exam.papers.map((p) => p.id) } },
    select: { id: true, paperId: true, mode: true, status: true, unattempted: true, untimedEndedAt: true, submittedAt: true, startedAt: true },
  });
  const progress = new Map(exam.papers.map((p) => [p.id, paperProgress(myAttempts.filter((a) => a.paperId === p.id))]));

  const finished = exam.papers.filter((p) => progress.get(p.id)).length;
  return (
    <main data-exam-theme={theme} className="flex-1">
      <ViewTransition name={`exam-${exam.slug}`} share="morph" default="none">
        <div className="relative overflow-hidden bg-exam-dark text-white">
          <div className="relative mx-auto max-w-6xl px-4 pb-10 pt-4 sm:px-6 sm:pb-14">
            <BookletBubbles seed={exam.slug.length + exam.name.charCodeAt(0)} className="right-0 top-0 hidden size-72! sm:block" />
            <Link href="/exams" className="-ml-2 inline-flex h-10 items-center gap-1.5 rounded-full px-2 text-sm font-semibold text-exam-on-dark hover:text-white">
              <ArrowLeft className="size-4" aria-hidden /> All exams
            </Link>
            <h1 className="mt-6 font-exam text-6xl font-bold leading-none sm:text-8xl">{exam.name}</h1>
            <p className="mt-4 max-w-xl text-lg leading-relaxed text-exam-on-dark">{activeTab ? activeTab.description : exam.description || "Past papers and full mock tests."}</p>
            <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3">
              {exam.papers.length > 0 && (
                <p className="font-semibold">
                  {finished} of {exam.papers.length} done
                </p>
              )}
              {isAdmin && (
                <Link href={`/admin/papers?examId=${exam.id}`} className="btn btn-sm btn-ghost-paper">
                  <Plus className="size-4" aria-hidden /> Add a paper
                </Link>
              )}
            </div>
          </div>
        </div>
      </ViewTransition>

      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
        {tabs.length > 0 && (
          <nav aria-label={`${exam.name} paper types`} className="seg mb-6">
            {tabs.map((t) => (
              <Link
                key={t.key ?? "papers"}
                href={t.key ? `/exams/${exam.slug}?tab=${t.key}` : `/exams/${exam.slug}`}
                aria-current={t.key === (activeTab?.key ?? null) ? "page" : undefined}
              >
                {t.label}
                <span className="text-xs tabular-nums text-gray-500">{t.count}</span>
              </Link>
            ))}
          </nav>
        )}

        {papers.length === 0 ? (
          <Empty
            icon={FileText}
            title={`No ${exam.name} papers yet`}
            action={
              isAdmin && (
                <Link href={`/admin/papers?examId=${exam.id}`} className="btn btn-solid">
                  Add the first paper
                </Link>
              )
            }
          >
            Papers and mock tests for this exam will appear here once published.
          </Empty>
        ) : (
          <ul className="divide-y divide-gray-200">
            {papers.map((paper) => {
              const state = progress.get(paper.id);
              return (
                <li key={paper.id} className="flex flex-col gap-4 py-5 sm:flex-row sm:items-center sm:gap-6">
                  {/* The paper's own bubble: filled in once it is done. */}
                  <span
                    aria-hidden
                    className={`hidden size-12 shrink-0 items-center justify-center rounded-full border-2 sm:flex ${
                      state?.kind === "done" ? "border-exam-primary bg-exam-primary text-white" : state ? "border-exam-primary text-exam-ink" : "border-gray-300 text-transparent"
                    }`}
                  >
                    {state?.kind === "done" ? <Check className="size-6" strokeWidth={3} /> : state ? <span className="text-sm font-bold tabular-nums">{state.left}</span> : null}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-lg font-semibold text-gray-900 sm:text-xl">{paper.title}</h2>
                      {paper.shift && <span className="chip">{paper.shift}</span>}
                      {state?.kind === "done" && (
                        <span className="chip bg-emerald-50! text-emerald-700!">
                          <Check className="size-3" strokeWidth={3} aria-hidden /> Done
                        </span>
                      )}
                      {state?.kind === "continue" && <span className="chip bg-amber-100! text-amber-800!">{state.left} unanswered</span>}
                      {!paper.isActive && <span className="chip bg-amber-100! text-amber-800!">Hidden from students</span>}
                    </div>
                    <p className="mt-1 text-gray-600">
                      {paper.totalQuestions} questions · {Math.round(paper.durationSeconds / 60)} min · <span className="text-st-answered-text">+{paper.correctMarks}</span> right,{" "}
                      <span className="text-st-not-answered-text">{paper.incorrectMarks}</span> wrong
                      {(hasSectionMarks(paper) || (paper.titaCorrectMarks != null && paper.titaCorrectMarks !== paper.correctMarks)) && " (some carry more; see the instructions)"}
                    </p>
                    {paper.description && <p className="mt-1 line-clamp-1 text-sm text-gray-500">{paper.description}</p>}
                  </div>
                  <div className="flex shrink-0 flex-wrap gap-2">
                    {state?.kind === "continue" && (
                      <Link href={`/exam/${state.attemptId}/continue`} className="btn btn-exam">
                        Continue unanswered
                      </Link>
                    )}
                    <Link href={`/papers/${paper.id}`} className={`btn ${state ? "btn-line" : "btn-exam"}`}>
                      {state ? "Take again" : "Open paper"}
                    </Link>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </main>
  );
}
