import { getSession } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, Check, Library, Sparkles } from "lucide-react";
import { Booklet, BookletBubbles } from "@/components/site/booklet";
import { Countdown } from "@/components/site/countdown";
import { ExamBadge } from "@/components/site/exam-badge";
import { ExamHero } from "@/components/site/exam-hero";
import { BubbleRow, Empty, Meter } from "@/components/ui/omr";
import { themeForExam, themeForPaper } from "@/lib/exam-theme";
import { SURPRISE_EXAM_SLUG, surpriseReviewOver } from "@/lib/surprise";
import { isPaperUpcoming, notExpired, purgeExpiredPapers } from "@/server/paper-expiry";
import { examDayStatus } from "@/lib/exam-date";
import { dailyProgress } from "@/lib/revision-plan";
import { getRevision } from "@/server/revision";

export const dynamic = "force-dynamic";

export default async function ExamsPage() {
  const session = await getSession();
  if (!session) redirect("/login");
  const isAdmin = session.role === "ADMIN";
  await purgeExpiredPapers();

  const userId = session.userId as string;
  const [allExams, recentAttempts, open, revision, taken] = await Promise.all([
    prisma.exam.findMany({
      where: { isActive: true },
      include: {
        papers: {
          where: { isActive: true, ...notExpired() },
          select: { id: true, examPattern: true, opensAt: true },
        },
      },
      orderBy: { name: "asc" },
    }),
    prisma.attempt.findMany({
      where: { userId },
      orderBy: { startedAt: "desc" },
      take: 20,
      include: {
        paper: {
          include: { exam: true },
        },
      },
    }),
    // Tests that can be picked up again: any open practice, and mocks with time left.
    prisma.attempt.findMany({
      where: {
        userId,
        status: "IN_PROGRESS",
        paper: { isActive: true, exam: { isActive: true }, ...notExpired() },
        OR: [{ mode: "PRACTICE" }, { endsAt: { gt: new Date() } }, { pausedAt: { not: null } }],
      },
      orderBy: { startedAt: "desc" },
      select: {
        id: true,
        mode: true,
        paper: { select: { title: true, totalQuestions: true, examPattern: true, exam: { select: { name: true } } } },
        _count: { select: { answers: { where: { selectedAnswer: { not: null } } } } },
      },
    }),
    // An extra on this page: if it fails, the rest of the dashboard still opens.
    getRevision(userId)
      .then((r) => dailyProgress(r.items, r.focus?.slug ?? null, new Date()))
      .catch((err) => {
        console.error("dashboard: revision count failed:", err);
        return { done: 0, left: 0, goal: 0 };
      }),
    // Papers finished at least once, for the progress on each exam's cover.
    prisma.attempt.findMany({ where: { userId, status: { not: "IN_PROGRESS" } }, distinct: ["paperId"], select: { paperId: true } }),
  ]);
  const takenIds = new Set(taken.map((t) => t.paperId));
  // The latest few; a practice opened but never answered is not worth coming back to.
  const running = open.filter((r) => r.mode === "MOCK" || r._count.answers > 0).slice(0, 3);
  const hasToday = running.length > 0 || revision.goal > 0;
  const runningIds = new Set(running.map((r) => r.id));
  const myAttempts = recentAttempts.filter((a) => !runningIds.has(a.id)).slice(0, 6);
  // Students only see exams that have at least one published paper.
  // The Surprise Test has its own tab, so it is left out of the exam grid.
  const surprise = allExams.find((e) => e.slug === SURPRISE_EXAM_SLUG);
  const nextSurprise = surprise?.papers
    .filter((p) => isPaperUpcoming(p))
    .sort((a, b) => a.opensAt!.getTime() - b.opensAt!.getTime())[0];
  const exams = (isAdmin ? allExams : allExams.filter((e) => e.papers.length > 0)).filter((e) => e.slug !== SURPRISE_EXAM_SLUG);
  const name = (session.username as string) || (session.name as string) || "Student";
  // Countdowns to real exams (set per exam in admin), nearest first; gone the day after the exam.
  const now = new Date();
  const examDays = allExams
    .filter((e) => e.examDate && e.slug !== SURPRISE_EXAM_SLUG && examDayStatus(e.examDate, now) !== "past")
    .sort((a, b) => a.examDate!.getTime() - b.examDate!.getTime());

  return (
    <main className="flex-1">
      <ExamHero
        exams={examDays.map((e) => ({ name: e.name, slug: e.slug, theme: themeForExam(e), examDate: e.examDate!, mockCount: e.papers.filter((p) => !isPaperUpcoming(p)).length }))}
        studentName={(session.name as string) || name}
        now={now}
      />

      <div className="mx-auto max-w-6xl space-y-16 px-4 py-10 sm:px-6 sm:py-14">
        {(hasToday || (surprise && surprise.papers.length > 0)) && (
          <section aria-labelledby="today">
            <h2 id="today" className="font-heading text-3xl font-bold text-gray-900">
              {hasToday ? "Today" : "Try something new"}
            </h2>
            <div className="mt-5 grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
              {hasToday && (
                <div className="flex min-w-0 flex-col gap-4">
                  {revision.goal > 0 && (
                    <div className="flex flex-1 flex-col justify-between gap-6 rounded-3xl bg-exam-tint p-6 sm:p-7">
                      <div className="flex flex-wrap items-start justify-between gap-4">
                        <div>
                          <h3 className="font-heading text-2xl font-bold text-gray-900">Revise your mistakes</h3>
                          <p className="mt-1 text-gray-700">
                            {revision.left === 0 ? "Done for today. The next set is ready tomorrow." : `${revision.done} of ${revision.goal} questions done`}
                          </p>
                        </div>
                        {revision.left > 0 ? (
                          <Link href="/revise/session" className="btn btn-exam">
                            {revision.done > 0 ? "Continue" : "Start"} <ArrowRight className="size-4" aria-hidden />
                          </Link>
                        ) : (
                          <span className="flex size-11 items-center justify-center rounded-full bg-st-answered text-white">
                            <Check className="size-5" aria-hidden />
                          </span>
                        )}
                      </div>
                      <BubbleRow total={revision.goal} done={revision.done} size="aspect-square w-full" className="grid! grid-cols-10 gap-2! text-exam-ink sm:grid-cols-20 sm:gap-1.5!" />
                    </div>
                  )}
                  {running.length > 0 && (
                    <ul className="panel divide-y divide-gray-200 px-6">
                      {running.map((r) => (
                        <li key={r.id} data-exam-theme={themeForPaper(r.paper, r.paper.exam.name)} className="flex items-center justify-between gap-4 py-4">
                          <span className="min-w-0 flex-1">
                            <span className="block truncate font-semibold text-gray-900">{r.paper.title}</span>
                            <span className="mt-0.5 block text-sm text-gray-600">
                              {r.mode === "MOCK" ? "Mock test" : "Practice"} · {r._count.answers} of {r.paper.totalQuestions} answered
                            </span>
                            <Meter className="mt-2.5 max-w-sm" value={(r._count.answers / Math.max(1, r.paper.totalQuestions)) * 100} />
                          </span>
                          <Link href={`/exam/${r.id}`} aria-label={`Continue ${r.paper.title}`} className="btn btn-line btn-sm">
                            Continue
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              {surprise && surprise.papers.length > 0 && (
                <Link href="/surprise" data-exam-theme="surprise" className="group relative flex min-h-60 flex-col justify-between overflow-hidden rounded-3xl bg-exam-dark p-6 text-white sm:p-7">
                  <BookletBubbles seed={4} className="-right-14 -top-20 sm:-right-8 sm:-top-8" />
                  <span className="relative">
                    <Sparkles className="size-7 text-exam-pop" aria-hidden />
                    <span className="mt-4 block font-heading text-2xl font-bold">Surprise Test</span>
                    <span className="mt-1.5 block max-w-xs text-exam-on-dark">30 unseen questions, 60 minutes, solutions the moment you submit.</span>
                    {nextSurprise?.opensAt && (
                      <span className="mt-3 block text-sm">
                        The next one opens in <Countdown target={nextSurprise.opensAt.toISOString()} />
                      </span>
                    )}
                  </span>
                  <span className="btn btn-paper relative mt-6 self-start">
                    See surprise tests <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" aria-hidden />
                  </span>
                </Link>
              )}
            </div>
          </section>
        )}

        <section aria-labelledby="exams">
          <h2 id="exams" className="font-heading text-3xl font-bold text-gray-900">
            Choose an exam
          </h2>
          <p className="mt-2 max-w-xl text-gray-600">Mock tests follow each exam&apos;s real rules and timing. Practice shows the answer after every question.</p>
          {exams.length === 0 ? (
            <div className="mt-6">
              <Empty
                icon={Library}
                title="No exams are available right now"
                action={
                  isAdmin && (
                    <Link href="/admin/exams" className="btn btn-solid">
                      Create the first exam
                    </Link>
                  )
                }
              />
            </div>
          ) : (
            <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {exams.map((exam) => (
                <Booklet
                  key={exam.id}
                  exam={{
                    name: exam.name,
                    slug: exam.slug,
                    description: exam.description,
                    theme: themeForExam(exam),
                    papers: exam.papers.length,
                    done: exam.papers.filter((p) => takenIds.has(p.id)).length,
                  }}
                />
              ))}
            </div>
          )}
        </section>

        {myAttempts.length > 0 && (
          <section aria-labelledby="recent">
            <h2 id="recent" className="font-heading text-3xl font-bold text-gray-900">
              Your recent tests
            </h2>
            <ul className="mt-4 divide-y divide-gray-200">
              {myAttempts.map((att) => {
                const done = att.status === "SUBMITTED" || att.status === "AUTO_SUBMITTED";
                const theme = att.paper ? themeForPaper(att.paper, att.paper.exam?.name) : "main";
                return (
                  <li key={att.id} data-exam-theme={theme} className="flex flex-col gap-4 py-5 sm:flex-row sm:items-center">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
                        <ExamBadge theme={theme}>{att.paper?.exam?.name || "Exam"}</ExamBadge>
                        <span className="text-lg font-semibold text-gray-900">{att.paper?.title || "Paper"}</span>
                      </div>
                      <p suppressHydrationWarning className="mt-1 text-sm text-gray-600">
                        {att.mode === "MOCK" ? "Mock test" : "Practice"} ·{" "}
                        {new Date(att.startedAt).toLocaleDateString("en-IN", { month: "short", day: "numeric", year: "numeric", timeZone: "Asia/Kolkata" })}
                        {done ? "" : " · In progress"}
                      </p>
                    </div>
                    {done ? (
                      <div className="flex items-center justify-between gap-6">
                        <dl className="flex gap-6">
                          <div>
                            <dd className="font-heading text-2xl font-bold leading-none tabular-nums text-gray-900">{att.score}</dd>
                            <dt className="mt-1 text-xs text-gray-600">marks</dt>
                          </div>
                          <div>
                            <dd className="font-heading text-2xl font-bold leading-none tabular-nums text-gray-900">{Math.round(att.accuracy || 0)}%</dd>
                            <dt className="mt-1 text-xs text-gray-600">accuracy</dt>
                          </div>
                        </dl>
                        <div className="flex gap-2">
                          <Link href={`/results/${att.id}`} className="btn btn-line btn-sm">
                            Result
                          </Link>
                          {!surpriseReviewOver(att) && (
                            <Link href={`/solutions/${att.id}`} className="btn btn-exam btn-sm">
                              Solutions
                            </Link>
                          )}
                        </div>
                      </div>
                    ) : (
                      <Link href={`/exam/${att.id}`} className="btn btn-exam btn-sm self-start sm:self-auto">
                        Resume
                      </Link>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        )}
      </div>
    </main>
  );
}
