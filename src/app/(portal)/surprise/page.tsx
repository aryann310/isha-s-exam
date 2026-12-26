import { getSession } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, Check, Clock, Sparkles } from "lucide-react";
import { BookletBubbles } from "@/components/site/booklet";
import { Empty, OutcomeBar } from "@/components/ui/omr";
import { getPattern } from "@/lib/exam-patterns";
import { SURPRISE_EXAM_SLUG, SURPRISE_PATTERN, surpriseReviewEndsAt, surpriseReviewOver } from "@/lib/surprise";
import { formatOpening, isPaperClosed, isPaperUpcoming, notExpired, purgeExpiredPapers } from "@/server/paper-expiry";
import { Countdown } from "@/components/site/countdown";

export const dynamic = "force-dynamic";

/** The Surprise Test tab: short mixed papers, newest first, with this student's result for each. */
export default async function SurprisePage() {
  const session = await getSession();
  if (!session) redirect("/login");
  const isAdmin = session.role === "ADMIN";
  const userId = session.userId as string;
  const pattern = getPattern(SURPRISE_PATTERN);
  await purgeExpiredPapers();

  const listed = await prisma.paper.findMany({
    where: {
      exam: { slug: SURPRISE_EXAM_SLUG, ...(isAdmin ? {} : { isActive: true }) },
      ...(isAdmin ? {} : { isActive: true }),
      ...notExpired(),
    },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      title: true,
      description: true,
      totalQuestions: true,
      durationSeconds: true,
      isActive: true,
      createdAt: true,
      closedAt: true,
      opensAt: true,
      deleteAt: true,
      attempts: {
        where: { userId },
        orderBy: { startedAt: "desc" },
        select: { id: true, status: true, score: true, correct: true, incorrect: true, startedAt: true, submittedAt: true, untimedEndedAt: true },
      },
    },
  });
  // A finished surprise test's solutions are removed 24 hours after it ends; the result stays.
  type Att = (typeof listed)[number]["attempts"][number];
  const reviewEnd = (a: Att) => surpriseReviewEndsAt({ ...a, paper: { examPattern: SURPRISE_PATTERN } });
  // A closed surprise test keeps results only.
  const solutionsGone = (a: Att, closedAt: Date | null) => surpriseReviewOver({ ...a, paper: { examPattern: SURPRISE_PATTERN, closedAt } });
  const papers = listed;
  const maxMarks = (p: { totalQuestions: number }) => p.totalQuestions * pattern.marks.correct;
  // "New" goes on the newest paper that can still be taken.
  const newestId = papers.find((p) => p.isActive && !isPaperClosed(p))?.id;
  // The next scheduled paper (soonest opening), shown with a big countdown at the top.
  const upcoming = papers
    .filter((p) => p.isActive && isPaperUpcoming(p))
    .sort((a, b) => a.opensAt!.getTime() - b.opensAt!.getTime())[0];

  return (
    <main data-exam-theme="surprise" className="flex-1">
      <div className="relative overflow-hidden bg-exam-dark text-white">
        <div className="relative mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16">
          <BookletBubbles seed={4} className="right-0 -top-6 hidden size-80! md:block" />
          <h1 className="max-w-xl font-heading text-5xl font-extrabold leading-[0.95] sm:text-7xl">Ready for a surprise?</h1>
          <p className="mt-5 max-w-xl text-lg leading-relaxed text-exam-on-dark">
            Thirty questions you have not seen, in the style of NMAT, SNAP and CMAT. Some tests mix every subject, others stay on one: you find out when you start.
            Solutions open the moment you submit, and stay open for 24 hours.
          </p>
          <dl className="mt-8 flex flex-wrap gap-x-10 gap-y-5">
            {[
              ["30", "questions"],
              ["60", "minutes"],
              [`+${pattern.marks.correct}`, "for a right answer"],
              [String(pattern.marks.incorrect), "for a wrong one"],
            ].map(([n, l]) => (
              <div key={l}>
                <dd className="font-heading text-4xl font-bold leading-none tabular-nums">{n}</dd>
                <dt className="mt-1.5 text-sm text-exam-on-dark">{l}</dt>
              </div>
            ))}
          </dl>
          {upcoming?.opensAt && (
            <div className="mt-10">
              <p suppressHydrationWarning className="text-exam-on-dark">
                <strong className="font-semibold text-white">{upcoming.title}</strong> opens on {formatOpening(upcoming.opensAt)}
              </p>
              <div className="mt-3">
                <Countdown target={upcoming.opensAt.toISOString()} size="lg" />
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-14">
        {papers.length === 0 ? (
          <Empty icon={Sparkles} title="No surprise test yet">
            A new one will appear here without warning. Check back soon.
          </Empty>
        ) : (
          <section aria-labelledby="surprise-papers">
            <h2 id="surprise-papers" className="font-heading text-3xl font-bold text-gray-900">
              Surprise tests
            </h2>
            <ul className="mt-3 divide-y divide-gray-200">
              {papers.map((paper) => {
                const running = paper.attempts.find((a) => a.status === "IN_PROGRESS");
                const finished = paper.attempts.find((a) => a.status !== "IN_PROGRESS");
                const closed = isPaperClosed(paper);
                const notYet = isPaperUpcoming(paper);
                const isNew = paper.id === newestId && !finished;
                return (
                  <li key={paper.id} className={`flex flex-col gap-4 sm:flex-row sm:items-center sm:gap-6 ${isNew ? "my-3 rounded-3xl bg-exam-tint p-6" : "py-5"}`}>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-lg font-semibold text-gray-900 sm:text-xl">{paper.title}</h3>
                        {isNew && <span className="chip bg-exam-primary! text-white!">New</span>}
                        {finished && (
                          <span className="chip bg-emerald-50! text-emerald-700!">
                            <Check className="size-3" strokeWidth={3} aria-hidden /> Done
                          </span>
                        )}
                        {closed && <span className="chip">Closed</span>}
                        {!paper.isActive && <span className="chip bg-amber-100! text-amber-800!">Hidden from students</span>}
                      </div>
                      <p suppressHydrationWarning className="mt-1 text-sm text-gray-600">
                        {paper.totalQuestions} questions · {Math.round(paper.durationSeconds / 60)} min · added{" "}
                        {new Date(paper.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" })}
                      </p>
                      {finished && !closed && reviewEnd(finished) && !solutionsGone(finished, paper.closedAt) && (
                        <p className="mt-1 text-sm font-semibold text-exam-ink">
                          Solutions are removed in <Countdown target={reviewEnd(finished)!.toISOString()} />
                        </p>
                      )}
                      {finished && !closed && solutionsGone(finished, paper.closedAt) && <p className="mt-1 text-sm text-gray-600">Solutions were removed 24 hours after you finished.</p>}
                      {closed && (
                        <p className="mt-1 text-sm text-gray-600">
                          Its solutions have been removed; results stay.
                          {paper.deleteAt && (
                            <>
                              {" "}It disappears in <Countdown target={paper.deleteAt.toISOString()} />.
                            </>
                          )}
                        </p>
                      )}
                      {notYet && paper.opensAt && (
                        <p suppressHydrationWarning className="mt-1 text-sm text-gray-900">
                          Opens {formatOpening(paper.opensAt)}, in <Countdown target={paper.opensAt.toISOString()} />
                        </p>
                      )}
                      {!finished && !closed && paper.description && <p className="mt-1 line-clamp-2 text-sm text-gray-600">{paper.description}</p>}
                    </div>
                    {finished && (
                      <div className="sm:w-44">
                        <p className="text-gray-600">
                          <strong className="font-heading text-2xl font-bold tabular-nums text-gray-900">{finished.score ?? 0}</strong> / {maxMarks(paper)}
                          <span className="float-right mt-2 text-xs">
                            {finished.correct ?? 0} right, {finished.incorrect ?? 0} wrong
                          </span>
                        </p>
                        <OutcomeBar
                          className="mt-1.5"
                          correct={finished.correct ?? 0}
                          wrong={finished.incorrect ?? 0}
                          skipped={Math.max(0, paper.totalQuestions - (finished.correct ?? 0) - (finished.incorrect ?? 0))}
                        />
                      </div>
                    )}
                    <div className="flex shrink-0 flex-wrap gap-2 sm:w-56 sm:justify-end">
                      {running ? (
                        <Link href={`/exam/${running.id}`} className="btn btn-exam">
                          Resume test
                        </Link>
                      ) : finished ? (
                        <>
                          <Link href={`/results/${finished.id}`} className="btn btn-line btn-sm">
                            Result
                          </Link>
                          {!solutionsGone(finished, paper.closedAt) && (
                            <Link href={`/solutions/${finished.id}`} className="btn btn-exam btn-sm">
                              Solutions
                            </Link>
                          )}
                        </>
                      ) : notYet ? (
                        <span aria-disabled="true" className="btn btn-line">
                          <Clock className="size-4" aria-hidden /> Not open yet
                        </span>
                      ) : closed ? null : (
                        <Link href={`/papers/${paper.id}/instructions`} className="btn btn-exam">
                          Start test <ArrowRight className="size-4" aria-hidden />
                        </Link>
                      )}
                    </div>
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
