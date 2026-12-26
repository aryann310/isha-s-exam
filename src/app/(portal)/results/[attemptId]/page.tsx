import { getSession } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { isAnswerCorrect, isAnswered, marksFor, resolvePaperSections, sectionKey } from "@/lib/exam-patterns";
import { loadAttemptContext } from "@/server/attempts";
import { untimedPending, untimedSummary } from "@/server/untimed";
import { skipUntimedFormAction } from "@/server/actions/untimed";
import { themeForPaper } from "@/lib/exam-theme";
import { BackLink, Meter, OutcomeBar } from "@/components/ui/omr";
import { isSurprisePaper, surpriseReviewEndsAt, surpriseReviewOver } from "@/lib/surprise";
import { ArrowRight, MessageCircle } from "lucide-react";
import { AdvisorInvite } from "@/components/advisor/advisor-invite";
import { advisorConfigured, chatAllowance } from "@/server/test-advisor";
import { Countdown } from "@/components/site/countdown";
import { timeTakenOf } from "@/lib/active-time";

export const dynamic = "force-dynamic";

export default async function ResultPage({
  params,
}: {
  params: Promise<{ attemptId: string }>;
}) {
  const session = await getSession();
  if (!session) redirect("/login");

  const resolvedParams = await params;
  const isAdmin = session.role === "ADMIN";

  // Closes the attempt first if its time ran out while the candidate was away.
  await loadAttemptContext(resolvedParams.attemptId, session);

  const attempt = await prisma.attempt.findFirst({
    where: isAdmin
      ? { id: resolvedParams.attemptId }
      : { id: resolvedParams.attemptId, userId: session.userId as string },
    include: {
      paper: {
        include: {
          exam: true,
          questions: true,
        },
      },
      answers: true,
      untimedAnswers: { select: { questionId: true, selectedAnswer: true } },
    },
  });

  if (!attempt || (attempt.status === "IN_PROGRESS" && !isAdmin)) return notFound();
  // Solutions (and the advisor) of a surprise test go 24 hours after it ends; the result itself always stays.
  const reviewEndsAt = surpriseReviewEndsAt(attempt);
  const solutionsGone = surpriseReviewOver(attempt);

  const formatTime = (seconds: number) => {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m}:${s.toString().padStart(2, "0")}`;
  };

  // Section-wise analysis
  const sectionStats: Record<
    string,
    { total: number; correct: number; incorrect: number; unattempted: number; score: number }
  > = {};
  // Sections in exam order, so the table reads like the paper.
  for (const s of resolvePaperSections(attempt.paper, attempt.paper.questions)) {
    sectionStats[s.name] = { total: 0, correct: 0, incorrect: 0, unattempted: 0, score: 0 };
  }

  // ponytail: O(N) map instead of O(N^2) find
  const ansByQ = Object.fromEntries(attempt.answers.map(a => [a.questionId, a]));

  attempt.paper.questions.forEach((q) => {
    const sec = sectionKey(q.section);
    if (!sectionStats[sec]) {
      sectionStats[sec] = { total: 0, correct: 0, incorrect: 0, unattempted: 0, score: 0 };
    }
    sectionStats[sec].total++;

    const ans = ansByQ[q.id];
    const marks = marksFor(attempt.paper, q.questionType, q.section);
    if (!ans || !isAnswered(ans.selectedAnswer)) {
      sectionStats[sec].unattempted++;
      sectionStats[sec].score += attempt.paper.unattemptedMarks;
    } else if (isAnswerCorrect(q.questionType, q.correctAnswer, ans.selectedAnswer)) {
      sectionStats[sec].correct++;
      sectionStats[sec].score += marks.correct;
    } else {
      sectionStats[sec].incorrect++;
      sectionStats[sec].score += marks.incorrect;
    }
  });

  // The answer sheet: every question in section order, with how it went.
  const order = Object.keys(sectionStats);
  const sheet = [...attempt.paper.questions]
    .sort((a, b) => order.indexOf(sectionKey(a.section)) - order.indexOf(sectionKey(b.section)) || a.questionNumber - b.questionNumber)
    .map((q) => {
      const given = ansByQ[q.id]?.selectedAnswer;
      const mark: "right" | "wrong" | "skipped" = !isAnswered(given) ? "skipped" : isAnswerCorrect(q.questionType, q.correctAnswer, given) ? "right" : "wrong";
      return { id: q.id, number: q.questionNumber, section: sectionKey(q.section), mark };
    });
  const outOf = Math.round(attempt.paper.questions.reduce((t, q) => t + marksFor(attempt.paper, q.questionType, q.section).correct, 0) * 100) / 100;

  const sectionsList = Object.entries(sectionStats).filter(([, stat]) => stat.total > 0);

  // Untimed phase: questions left in the test can still be answered (score unchanged); solutions wait for it.
  const pending = untimedPending(attempt);
  const ownAttempt = attempt.userId === session.userId;
  const extra = untimedSummary(attempt.paper, attempt.paper.questions, attempt.untimedAnswers);

  const theme = themeForPaper(attempt.paper, attempt.paper.exam?.name);
  const statusText =
    attempt.status === "AUTO_SUBMITTED" ? "Submitted when time ran out" : attempt.status === "SUBMITTED" ? "Submitted" : "In progress";

  const surprise = isSurprisePaper(attempt.paper);
  const canSeeSolutions = (!pending || isAdmin) && !solutionsGone;
  const answered = (attempt.correct || 0) + (attempt.incorrect || 0);

  return (
    <main data-exam-theme={theme} className="mx-auto w-full max-w-5xl flex-1 space-y-12 px-4 pb-16 pt-4 sm:px-6">
      <div>
        <BackLink href={surprise ? "/surprise" : "/exams"}>{surprise ? "Surprise Test" : "All exams"}</BackLink>

        <section aria-label="Score" className="mt-3 overflow-hidden rounded-3xl bg-exam-dark text-white">
          <div className="flex flex-col gap-8 p-6 sm:p-9 lg:flex-row lg:items-end lg:justify-between">
            <div className="min-w-0">
              <h1 className="font-exam text-2xl font-bold leading-tight sm:text-3xl">{attempt.paper?.title || "Paper"}</h1>
              <p className="mt-1.5 text-exam-on-dark">
                {attempt.mode === "MOCK" ? "Mock test" : "Practice"} · {statusText}
              </p>
              <p className="mt-8 flex flex-wrap items-baseline gap-x-3">
                <span className="font-heading text-[5.5rem] font-extrabold leading-[0.85] tabular-nums sm:text-[8rem]">{attempt.score}</span>
                <span className="text-xl text-exam-on-dark sm:text-2xl">of {outOf} marks</span>
              </p>
            </div>
            <dl className="grid grid-cols-3 gap-x-8 gap-y-5 sm:gap-x-12">
              {[
                ["Accuracy", `${Math.round(attempt.accuracy || 0)}%`],
                ["Time taken", formatTime(timeTakenOf(attempt) || 0)],
                ["Attempted", `${answered}/${attempt.paper.totalQuestions}`],
              ].map(([label, value]) => (
                <div key={label}>
                  <dd className="font-heading text-2xl font-bold tabular-nums sm:text-3xl">{value}</dd>
                  <dt className="mt-0.5 text-sm text-exam-on-dark">{label}</dt>
                </div>
              ))}
            </dl>
          </div>
        </section>

        <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-6">
          <OutcomeBar className="h-3! sm:flex-1" correct={attempt.correct ?? 0} wrong={attempt.incorrect ?? 0} skipped={attempt.unattempted ?? 0} />
          <ul className="flex flex-wrap gap-x-6 gap-y-1 text-gray-700">
            {[
              ["bg-st-answered", attempt.correct, "right"],
              ["bg-st-not-answered", attempt.incorrect, "wrong"],
              ["bg-gray-300", attempt.unattempted, "skipped"],
            ].map(([dot, n, label]) => (
              <li key={label} className="flex items-center gap-2">
                <span className={`size-3 rounded-full ${dot}`} aria-hidden />
                <span>
                  <strong className="tabular-nums text-gray-900">{n}</strong> {label}
                </span>
              </li>
            ))}
          </ul>
        </div>

        <div className="mt-7 flex flex-wrap gap-2.5">
          {canSeeSolutions && (
            <Link href={`/solutions/${attempt.id}`} className="btn btn-exam">
              See all solutions <ArrowRight className="size-4" aria-hidden />
            </Link>
          )}
          {ownAttempt && !pending && !solutionsGone && (attempt.incorrect ?? 0) > 0 && (
            <Link href={`/revise/session?paper=${encodeURIComponent(attempt.paperId)}`} className="btn btn-line">
              Revise these mistakes
            </Link>
          )}
          <Link href={surprise ? "/surprise" : `/papers/${attempt.paperId}`} className="btn btn-line">
            {surprise ? "Back to Surprise Test" : "Take this paper again"}
          </Link>
        </div>

        {reviewEndsAt && !solutionsGone && (
          <p data-exam-theme="surprise" className="mt-6 rounded-2xl bg-exam-tint px-5 py-3.5 text-gray-900">
            The solutions for this surprise test are removed in <Countdown target={reviewEndsAt.toISOString()} />. Your result stays.
          </p>
        )}
        {solutionsGone && <p className="mt-6 rounded-2xl bg-gray-100 px-5 py-3.5 text-gray-700">The solutions for this surprise test have been removed. The result below stays.</p>}
      </div>

      {pending && ownAttempt && (
        <section aria-labelledby="untimed-next" className="rounded-3xl bg-exam-tint p-6 sm:p-8">
          <h2 id="untimed-next" className="font-heading text-3xl font-bold text-gray-900">
            {attempt.unattempted} question{attempt.unattempted === 1 ? "" : "s"} left unanswered
          </h2>
          <p className="mb-5 mt-2 text-gray-700">Continue them now with no time limit. Your score above stays as it is. Solutions open when you finish.</p>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <Link href={`/exam/${attempt.id}/continue`} className="btn btn-exam">
              Continue unanswered questions <ArrowRight className="size-4" aria-hidden />
            </Link>
            <form action={skipUntimedFormAction}>
              <input type="hidden" name="attemptId" value={attempt.id} />
              <button type="submit" className="btn w-full text-gray-900 hover:bg-exam-line sm:w-auto">
                Skip and show solutions
              </button>
            </form>
          </div>
        </section>
      )}

      {(!pending || isAdmin) && sheet.length > 0 && (
        <section aria-labelledby="sheet">
          <h2 id="sheet" className="font-heading text-3xl font-bold text-gray-900">
            Your answer sheet
          </h2>
          {canSeeSolutions && <p className="mt-1.5 text-gray-600">Choose a question to open its solution.</p>}
          <div className="mt-6 space-y-7">
            {sectionsList.map(([secName, stat]) => (
              <div key={secName} className="grid gap-3 md:grid-cols-[13rem_minmax(0,1fr)] md:gap-6">
                <h3 className="font-semibold leading-snug text-gray-900 md:pt-2">
                  {secName}
                  <span className="block text-sm font-normal text-gray-600">
                    {stat.correct} of {stat.total} right
                  </span>
                </h3>
                <ol className="flex flex-wrap gap-1.5 sm:gap-2">
                  {sheet
                    .filter((q) => q.section === secName)
                    .map((q) => {
                      const look = `flex size-10 items-center justify-center rounded-full text-sm font-bold tabular-nums ${
                        q.mark === "right"
                          ? "bg-st-answered text-white"
                          : q.mark === "wrong"
                          ? "border-2 border-st-not-answered bg-rose-50 text-st-not-answered-text"
                          : "border-[1.5px] border-gray-300 text-gray-500"
                      }`;
                      const label = `Question ${q.number}: ${q.mark}`;
                      return (
                        <li key={q.id}>
                          {canSeeSolutions ? (
                            <Link href={`/solutions/${attempt.id}#q-${q.number}`} prefetch={false} aria-label={label} title={label} className={`${look} transition-transform hover:scale-110`}>
                              {q.number}
                            </Link>
                          ) : (
                            <span role="img" aria-label={label} title={label} className={look}>
                              {q.number}
                            </span>
                          )}
                        </li>
                      );
                    })}
                </ol>
              </div>
            ))}
          </div>
        </section>
      )}

      {sectionsList.length > 0 && (
        <section aria-labelledby="by-section">
          <h2 id="by-section" className="mb-5 font-heading text-3xl font-bold text-gray-900">
            By section
          </h2>
          <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
            <table className="table-plain min-w-[38rem] text-[15px]!">
              <thead>
                <tr>
                  <th scope="col">Section</th>
                  <th scope="col" className="text-right">Marks</th>
                  <th scope="col" className="text-right">Right</th>
                  <th scope="col" className="text-right">Wrong</th>
                  <th scope="col" className="text-right">Skipped</th>
                  <th scope="col" className="w-44 pl-6! text-left">Accuracy</th>
                </tr>
              </thead>
              <tbody>
                {sectionsList.map(([secName, stat]) => {
                  const attemptedInSec = stat.correct + stat.incorrect;
                  const secAcc = attemptedInSec > 0 ? Math.round((stat.correct / attemptedInSec) * 100) : 0;
                  return (
                    <tr key={secName}>
                      <th scope="row" className="border-t border-gray-200 py-3.5! font-semibold! text-gray-900! whitespace-normal!">{secName}</th>
                      <td className="text-right font-heading text-xl font-bold">{Math.round(stat.score * 100) / 100}</td>
                      <td className="text-right">
                        {stat.correct} <span className="text-gray-500">/ {stat.total}</span>
                      </td>
                      <td className="text-right">{stat.incorrect}</td>
                      <td className="text-right">{stat.unattempted}</td>
                      <td className="pl-6!">
                        <span className="flex items-center gap-3">
                          <Meter value={secAcc} />
                          <span className="w-10 shrink-0 text-right">{secAcc}%</span>
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Untimed phase results: shown apart, never part of the score above */}
      {extra.answered > 0 && (
        <section aria-labelledby="untimed-result" className="panel p-6 sm:p-8">
          <h2 id="untimed-result" className="font-heading text-2xl font-bold text-gray-900">
            Untimed phase{pending ? " (in progress)" : ""}
          </h2>
          <p className="mb-6 mt-1.5 text-gray-600">Questions you answered after the test, with no time limit. Not included in your score.</p>
          <dl className="grid grid-cols-2 gap-5 sm:grid-cols-4">
            {[
              ["Answered", `${extra.answered} of ${attempt.unattempted ?? extra.answered}`],
              ...(pending
                ? []
                : [
                    ["Right", String(extra.correct)],
                    ["Wrong", String(extra.incorrect)],
                    ["Would have added", `${extra.marks > 0 ? "+" : ""}${extra.marks} marks`],
                  ]),
            ].map(([label, value]) => (
              <div key={label}>
                <dd className="font-heading text-2xl font-bold tabular-nums text-gray-900">{value}</dd>
                <dt className="mt-0.5 text-sm text-gray-600">{label}</dt>
              </div>
            ))}
            {pending && <p className="self-center text-sm text-gray-600 sm:col-span-3">Correct answers and marks show when you finish.</p>}
          </dl>
        </section>
      )}

      {ownAttempt && !solutionsGone && (
        <AdvisorInvite
          attemptId={attempt.id}
          paperTitle={attempt.paper?.title || "this paper"}
          firstName={((session.name as string) || (session.username as string) || "").split(" ")[0] || "there"}
          pendingUntimed={pending ? (attempt.unattempted ?? 0) : 0}
          configured={advisorConfigured()}
          allowance={await chatAllowance(attempt.userId).then((a) => ({ left: a.left, limit: a.limit }))}
        />
      )}

      {!pending && !solutionsGone && !ownAttempt && isAdmin && (
        <section aria-labelledby="advisor" className="panel flex flex-col justify-between gap-5 p-6 sm:flex-row sm:items-center sm:p-8">
          <div>
            <h2 id="advisor" className="flex items-center gap-2.5 font-heading text-2xl font-bold text-gray-900">
              <MessageCircle className="size-6" aria-hidden /> Advisor
            </h2>
            <p className="mt-1.5 text-gray-600">Read the review of this test (every question, the time spent and the answer changes) and this student&apos;s chat about it.</p>
          </div>
          <Link href={`/results/${attempt.id}/advisor`} className="btn btn-solid">
            Open the advisor <ArrowRight className="size-4" aria-hidden />
          </Link>
        </section>
      )}
    </main>
  );
}
