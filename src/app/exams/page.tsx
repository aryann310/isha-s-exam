import { getSession } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import Link from "next/link";
import { redirect } from "next/navigation";
import { SiteHeader } from "@/components/site/site-header";
import { ExamBadge } from "@/components/site/exam-badge";
import { themeForExam, themeForPaper } from "@/lib/exam-theme";
import { SURPRISE_EXAM_SLUG, surpriseReviewOver } from "@/lib/surprise";
import { Sparkles } from "lucide-react";
import { isPaperUpcoming, notExpired, purgeExpiredPapers } from "@/server/paper-expiry";
import { Countdown } from "@/components/site/countdown";
import { ExamDayCard } from "@/components/site/exam-day-card";
import { examDayStatus } from "@/lib/exam-date";
import { dailyProgress } from "@/lib/revision-plan";
import { getRevision } from "@/server/revision";
import { TodayJob } from "@/components/plan/today-job";

export const dynamic = "force-dynamic";

export default async function ExamsPage() {
  const session = await getSession();
  if (!session) redirect("/login");
  const isAdmin = session.role === "ADMIN";
  await purgeExpiredPapers();

  const userId = session.userId as string;
  const [allExams, recentAttempts, open, revision] = await Promise.all([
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
      .then((r) => ({ ...dailyProgress(r.items, r.focus?.slug ?? null, new Date(), r.goal), plan: r.plan, exam: r.focus }))
      .catch((err) => {
        console.error("dashboard: revision count failed:", err);
        return { done: 0, left: 0, goal: 0, plan: null, exam: null };
      }),
  ]);
  // The latest few; a practice opened but never answered is not worth coming back to.
  const planned = revision.plan?.today.kind === "paper" && !revision.plan.today.done ? revision.plan.today.paper.openAttemptId : null; // shown as the day's main job
  // Going through the last paper is that day's revision: the general set waits until it is done.
  const reviewing = revision.plan?.today.kind === "review" && !revision.plan.today.done && !revision.plan.today.finish.pending;
  const running = open.filter((r) => r.id !== planned && (r.mode === "MOCK" || r._count.answers > 0)).slice(0, 3);
  const hasToday = running.length > 0 || revision.goal > 0 || !!revision.plan;
  const ExamHeading = hasToday ? "h2" : "h1"; // the page's main heading is "Today" when there is something to do
  const runningIds = new Set([...running.map((r) => r.id), planned]);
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
    <div className="min-h-screen bg-gray-50 flex flex-col">
      <SiteHeader name={name} isAdmin={isAdmin} />

      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 py-10 space-y-10">
        {examDays.map((e) => (
          <ExamDayCard
            key={e.id}
            exam={{ name: e.name, slug: e.slug, theme: themeForExam(e), examDate: e.examDate!, mockCount: e.papers.filter((p) => !isPaperUpcoming(p)).length }}
            studentName={(session.name as string) || name}
            now={now}
          />
        ))}

        {hasToday && (
          <section aria-labelledby="today" className="space-y-3">
            <h1 id="today" className="font-heading text-3xl sm:text-4xl font-semibold text-gray-900">
              Today
            </h1>
            <ul className="bg-white border border-gray-200 rounded-2xl divide-y divide-gray-200">
              {revision.plan && <TodayJob plan={revision.plan} examName={revision.exam!.name} />}
              {revision.goal > 0 && !reviewing && (
                <li className="px-5 py-4 flex items-center justify-between gap-4">
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold text-gray-900">Revise your mistakes</span>
                    <span className="block text-sm text-gray-600">{revision.left === 0 ? "Done for today" : `${revision.done} of ${revision.goal} questions done`}</span>
                    <span className="mt-2 block h-1.5 max-w-xs rounded-full bg-gray-100 overflow-hidden" aria-hidden>
                      <span className="block h-full bg-gray-900" style={{ width: `${(Math.min(revision.done, revision.goal) / revision.goal) * 100}%` }} />
                    </span>
                  </span>
                  {revision.left > 0 && (
                    <Link href="/revise/session" className="shrink-0 text-sm font-semibold bg-gray-900 hover:bg-gray-800 text-white px-4 h-10 inline-flex items-center rounded-lg">
                      {revision.done > 0 ? "Continue" : "Start"} &rarr;
                    </Link>
                  )}
                </li>
              )}
              {running.map((r) => (
                <li key={r.id} data-exam-theme={themeForPaper(r.paper, r.paper.exam.name)} className="px-5 py-4 flex items-center justify-between gap-4">
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold text-gray-900">{r.paper.title}</span>
                    <span className="block text-sm text-gray-600">
                      {r.mode === "MOCK" ? "Mock test" : "Practice"} · {r._count.answers} of {r.paper.totalQuestions} answered
                    </span>
                    <span className="mt-2 block h-1.5 max-w-xs rounded-full bg-gray-100 overflow-hidden" aria-hidden>
                      <span className="block h-full bg-exam-primary" style={{ width: `${Math.min(100, (r._count.answers / Math.max(1, r.paper.totalQuestions)) * 100)}%` }} />
                    </span>
                  </span>
                  <Link
                    href={`/exam/${r.id}`}
                    aria-label={`Continue ${r.paper.title}`}
                    className="shrink-0 text-sm font-semibold bg-exam-primary hover:bg-exam-primary-hover text-white px-4 h-10 inline-flex items-center rounded-lg"
                  >
                    Continue &rarr;
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        <div>
          <ExamHeading className="font-heading text-3xl sm:text-4xl font-semibold text-gray-900">Choose an exam</ExamHeading>
          <p className="text-gray-600 mt-2 max-w-xl leading-relaxed">
            Mock tests follow each exam&apos;s real rules and timing. Practice shows the answer after every question.
          </p>
        </div>

        {surprise && surprise.papers.length > 0 && (
          <Link
            href="/surprise"
            data-exam-theme="surprise"
            className="group flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-exam-dark text-white rounded-2xl px-6 py-5 hover:shadow-md transition-shadow"
          >
            <span className="flex items-start gap-4">
              <Sparkles className="w-8 h-8 shrink-0 mt-0.5" aria-hidden />
              <span>
                <span className="block font-semibold text-lg">Surprise Test</span>
                <span className="block text-sm text-exam-on-dark mt-0.5">
                  30 questions in NMAT, SNAP and CMAT style · 60 minutes · solutions right after you submit
                </span>
                {nextSurprise?.opensAt && (
                  <span className="block text-sm text-white mt-1.5">
                    Next surprise test opens in <Countdown target={nextSurprise.opensAt.toISOString()} />
                  </span>
                )}
              </span>
            </span>
            <span className="shrink-0 inline-flex items-center justify-center bg-white text-exam-dark font-semibold text-sm px-4 h-10 rounded-lg group-hover:bg-exam-tint">
              Take the surprise test &rarr;
            </span>
          </Link>
        )}

        {exams.length === 0 ? (
          <div className="text-center text-gray-600 bg-white p-8 rounded-2xl border border-gray-200">
            <p className="font-semibold text-gray-900">No exams are available right now.</p>
            {isAdmin && (
              <Link href="/admin/exams" className="mt-3 inline-block text-sm font-semibold text-gray-900 underline underline-offset-4">
                Create your first exam in Admin
              </Link>
            )}
          </div>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {exams.map((exam) => (
              <Link
                key={exam.id}
                href={`/exams/${exam.slug}`}
                data-exam-theme={themeForExam(exam)}
                className="group flex flex-col bg-white border border-gray-200 rounded-2xl overflow-hidden hover:border-exam-primary hover:shadow-md transition-all"
              >
                <span className="bg-exam-dark text-white font-exam font-bold text-3xl px-5 py-6 leading-none">{exam.name}</span>
                <span className="flex flex-col gap-1.5 px-5 py-4 flex-1">
                  <span className="text-sm font-semibold text-gray-900">
                    {exam.papers.length} {exam.papers.length === 1 ? "paper" : "papers"}
                  </span>
                  <span className="text-sm text-gray-600 line-clamp-2">
                    {exam.description || "Previous year papers and full-length mock tests."}
                  </span>
                  <span className="mt-auto pt-3 text-sm font-semibold text-exam-primary group-hover:underline underline-offset-4">
                    View papers &rarr;
                  </span>
                </span>
              </Link>
            ))}
          </div>
        )}

        {myAttempts.length > 0 && (
          <section aria-labelledby="recent" className="space-y-4">
            <div>
              <h2 id="recent" className="font-heading text-2xl font-semibold text-gray-900">
                Your recent tests
              </h2>
              <p className="text-sm text-gray-600 mt-1">Results and solutions for the tests you have taken.</p>
            </div>

            <div className="bg-white border border-gray-200 rounded-2xl divide-y divide-gray-200">
              {myAttempts.map((att) => {
                const done = att.status === "SUBMITTED" || att.status === "AUTO_SUBMITTED";
                return (
                  <div key={att.id} className="px-5 py-4 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <ExamBadge theme={att.paper ? themeForPaper(att.paper, att.paper.exam?.name) : "main"}>
                          {att.paper?.exam?.name || "Exam"}
                        </ExamBadge>
                        <span className="font-semibold text-gray-900">{att.paper?.title || "Paper"}</span>
                        <span className="text-xs font-medium text-gray-600 bg-gray-100 px-2 py-0.5 rounded">
                          {att.mode === "MOCK" ? "Mock test" : "Practice"}
                        </span>
                      </div>
                      <p suppressHydrationWarning className="text-sm text-gray-600 mt-1">
                        {new Date(att.startedAt).toLocaleDateString("en-IN", {
                          month: "short",
                          day: "numeric",
                          year: "numeric",
                          timeZone: "Asia/Kolkata",
                        })}
                        {done ? ` · Accuracy ${Math.round(att.accuracy || 0)}%` : " · In progress"}
                      </p>
                    </div>

                    <div className="flex items-center gap-4 w-full sm:w-auto justify-between sm:justify-end">
                      {done ? (
                        <>
                          <div className="text-right">
                            <span className="text-lg font-bold text-gray-900 tabular-nums">{att.score}</span>
                            <span className="text-sm text-gray-600"> marks</span>
                          </div>
                          <div className="flex gap-2">
                            <Link
                              href={`/results/${att.id}`}
                              className="text-sm font-semibold border border-gray-300 hover:bg-gray-100 text-gray-900 px-3.5 h-9 inline-flex items-center rounded-lg"
                            >
                              Result
                            </Link>
                            {!surpriseReviewOver(att) && (
                              <Link
                              href={`/solutions/${att.id}`}
                              className="text-sm font-semibold bg-gray-900 hover:bg-gray-800 text-white px-3.5 h-9 inline-flex items-center rounded-lg"
                            >
                              Solutions
                            </Link>
                            )}
                          </div>
                        </>
                      ) : (
                        <Link
                          href={`/exam/${att.id}`}
                          className="text-sm font-semibold bg-gray-900 hover:bg-gray-800 text-white px-4 h-10 inline-flex items-center rounded-lg"
                        >
                          Resume test &rarr;
                        </Link>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
