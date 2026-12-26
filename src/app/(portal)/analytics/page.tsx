import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowRight, BarChart3, MessageCircle } from "lucide-react";
import { getSession } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { BackLink, Empty, Meter, PageTitle } from "@/components/ui/omr";
import { TrendChart } from "@/components/analytics/trend-chart";
import { AdvicePanel } from "@/components/analytics/advice-panel";
import { AdvisorChat } from "@/components/advisor/advisor-chat";
import { chatAllowance } from "@/server/test-advisor";
import { untimedPending } from "@/server/untimed";
import { advisorConfigured, getStoredAdvice } from "@/server/advisor";
import {
  accuracyOf,
  getStudentAnalytics,
  KIND_LABEL,
  strongestTopics,
  TEST_KINDS,
  weakestTopics,
  type Bucket,
  type TestKind,
} from "@/server/student-analytics";

export const dynamic = "force-dynamic";
// Writing the AI advice can take up to a minute.
export const maxDuration = 120;

const fmtPct = (n: number | null) => (n === null ? "–" : `${Math.round(n)}%`);

export default async function AnalyticsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const session = await getSession();
  if (!session) redirect("/login");
  const isAdmin = session.role === "ADMIN";
  const sp = await searchParams;
  const one = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : null);

  // Admins can open any student's analytics (?student=<id>); students see their own.
  const studentParam = isAdmin ? one("student") : null;
  const student = studentParam
    ? await prisma.user.findUnique({ where: { id: studentParam }, select: { id: true, name: true, username: true } })
    : null;
  if (studentParam && !student) return notFound();
  const userId = student?.id ?? (session.userId as string);

  const kindParam = one("type");
  const kind = TEST_KINDS.includes(kindParam as TestKind) ? (kindParam as TestKind) : null;
  const examParam = one("exam");

  const unfiltered = await getStudentAnalytics(userId, { exam: null, kind: null });
  const exam = unfiltered.exams.find((e) => e.slug === examParam) ?? null;
  const a = exam || kind ? await getStudentAnalytics(userId, { exam: exam?.slug ?? null, kind }) : unfiltered;

  // Advice covers every test type of the chosen exam (or all exams); the type filter only changes the numbers.
  const scope = exam?.slug ?? "all";
  const scopeBasis = exam ? (kind ? (await getStudentAnalytics(userId, { exam: exam.slug, kind: null })).basis : a.basis) : unfiltered.basis;
  const stored = await getStoredAdvice(userId, scope, scopeBasis);

  // Advisor chat about all tests (attemptId null), the chats left today, and each test's own advisor.
  const own = !student;
  const [generalMessages, allowance, unlocked] = await Promise.all([
    prisma.coachMessage.findMany({
      where: { userId, attemptId: null, attemptRef: null },
      orderBy: { createdAt: "asc" },
      select: { id: true, role: true, content: true, reported: true },
    }),
    own ? chatAllowance(userId) : Promise.resolve(null),
    prisma.attempt.findMany({
      where: { id: { in: unfiltered.tests.map((t) => t.attemptId) } },
      select: { id: true, mode: true, status: true, unattempted: true, untimedEndedAt: true },
    }),
  ]);
  const openForAdvisor = new Set(unlocked.filter((x) => !untimedPending(x)).map((x) => x.id));
  const testAdvisors = [...unfiltered.tests].reverse().filter((t) => openForAdvisor.has(t.attemptId) && !t.solutionsGone).slice(0, 8);
  const firstName = ((session.name as string) || (session.username as string) || "").split(" ")[0] || "there";
  const lastGeneral = generalMessages[generalMessages.length - 1];
  const who = student ? student.name || student.username || "Student" : null;
  const href = (p: { exam?: string | null; type?: string | null }) => {
    const q = new URLSearchParams();
    if (student) q.set("student", student.id);
    const e = p.exam === undefined ? exam?.slug : p.exam;
    const t = p.type === undefined ? kind : p.type;
    if (e) q.set("exam", e);
    if (t) q.set("type", t);
    const s = q.toString();
    return `/analytics${s ? `?${s}` : ""}`;
  };

  const o = a.overall;
  const easy = a.difficulty.find((d) => d.key === "Easy");
  const weak = weakestTopics(a.topics);
  const strong = strongestTopics(a.topics);
  const recent = [...a.tests].reverse();

  const day = (d: Date) => d.toLocaleDateString("en-IN", { day: "numeric", month: "short" });

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 space-y-14 px-4 pb-16 pt-10 sm:px-6 sm:pt-14">
      <div className="space-y-7">
        <div>
          {student && <BackLink href="/admin/users">Students</BackLink>}
          <PageTitle title={who ? `${who}'s performance` : "Your performance"}>Every finished test, with what is costing you marks and how to improve.</PageTitle>
        </div>
        {unfiltered.tests.length > 0 && (
          <nav aria-label="Filters" className="flex flex-wrap gap-2.5">
            <span className="seg">
              <Link href={href({ exam: null })} aria-current={!exam ? "page" : undefined}>
                All exams
              </Link>
              {unfiltered.exams.map((e) => (
                <Link key={e.slug} href={href({ exam: e.slug })} aria-current={exam?.slug === e.slug ? "page" : undefined}>
                  {e.name}
                </Link>
              ))}
            </span>
            <span className="seg">
              <Link href={href({ type: null })} aria-current={!kind ? "page" : undefined}>
                All tests
              </Link>
              {TEST_KINDS.map((k) => (
                <Link key={k} href={href({ type: k })} aria-current={kind === k ? "page" : undefined}>
                  {KIND_LABEL[k]}
                </Link>
              ))}
            </span>
          </nav>
        )}
      </div>

      {unfiltered.tests.length === 0 ? (
        <Empty
          icon={BarChart3}
          title="No finished tests yet"
          action={
            !student && (
              <Link href="/exams" className="btn btn-solid">
                Choose an exam
              </Link>
            )
          }
        >
          Take a mock or practice test and your analytics and coaching will appear here.
        </Empty>
      ) : a.tests.length === 0 ? (
        <p className="panel px-6 py-12 text-center text-gray-700">No finished tests match these filters.</p>
      ) : (
        <>
          <section aria-label="Summary" className="grid gap-10 lg:grid-cols-[17rem_minmax(0,1fr)] lg:gap-14">
            <div>
              <p className="text-gray-600">Average score</p>
              <p className="mt-1 font-heading text-[6.5rem] font-extrabold leading-[0.85] tabular-nums text-exam-ink">{fmtPct(o.avgPercent)}</p>
              <p className="mt-4 text-gray-600">
                of the maximum marks over {a.tests.length} {a.tests.length === 1 ? "test" : "tests"}. Your best is{" "}
                <strong className="font-semibold text-gray-900">{fmtPct(o.bestPercent)}</strong>.
              </p>
            </div>
            <TrendChart
              points={a.tests
                .filter((t) => t.percent !== null)
                .map((t) => ({ id: t.attemptId, title: t.paperTitle, kind: t.kind, kindLabel: KIND_LABEL[t.kind], date: day(t.date), score: t.score, max: t.maxMarks, percent: t.percent! }))}
            />
          </section>

          <dl className="grid grid-cols-2 gap-x-8 gap-y-8 border-y border-gray-200 py-8 lg:grid-cols-4">
            <Stat label="Accuracy" value={fmtPct(o.accuracy)} note={`${o.correct} right of ${o.attempted} attempted`} />
            <Stat label="Questions attempted" value={fmtPct(o.attemptRate)} note={`${o.attempted} of ${o.total}`} />
            <Stat label="Marks lost to wrong answers" value={o.lost ? `−${o.lost}` : "0"} note={`${o.wrong} wrong answers`} />
            <Stat label="Easy questions wrong" value={easy ? String(easy.wrong) : "–"} note={easy ? `of ${easy.attempted} easy ones attempted` : "difficulty not tagged"} />
          </dl>

          {a.untimed.answered > 0 && (
            <section aria-labelledby="time" className="flex flex-col gap-4 rounded-3xl bg-exam-dark p-6 text-white sm:flex-row sm:items-center sm:gap-9 sm:p-8">
              <p className="font-heading text-6xl font-extrabold leading-none tabular-nums text-exam-pop">+{a.untimed.marksMissed}</p>
              <div>
                <h2 id="time" className="font-heading text-2xl font-bold">
                  Marks you knew but ran out of time for
                </h2>
                <p className="mt-1.5 max-w-2xl text-exam-on-dark">
                  You skipped questions in your tests, then answered {a.untimed.answered} of them afterwards with no time limit and got {a.untimed.correct} right. Better pacing would win these back.
                </p>
              </div>
            </section>
          )}

          <BucketTable id="sections" title="By section" first="Section" rows={a.sections} />

          <div className="grid gap-14 lg:grid-cols-2">
            {a.difficulty.length > 0 && <BucketTable id="difficulty" title="By difficulty" first="Level" rows={a.difficulty} compact />}
            <BucketTable id="types" title="By question type" first="Type" rows={a.types} compact />
          </div>

          <section aria-labelledby="topics">
            <h2 id="topics" className="font-heading text-3xl font-bold text-gray-900">
              Topics
            </h2>
            {weak.length + strong.length === 0 ? (
              <p className="mt-2 text-gray-600">
                {a.topics.length === 0
                  ? "These papers are not tagged by topic (CAT papers are grouped by section only)."
                  : "Not enough answers per topic yet. Topics show once you have attempted at least 3 questions in them."}
              </p>
            ) : (
              <>
                <p className="mb-6 mt-1.5 text-gray-600">Where you attempted at least 3 questions. Under 60% accuracy needs work.</p>
                <div className="grid gap-10 lg:grid-cols-2 lg:gap-14">
                  <TopicList title="Needs work" tone="bad" rows={weak} />
                  <TopicList title="Strongest" tone="good" rows={strong} />
                </div>
              </>
            )}
          </section>

          <AdvicePanel
            key={`${scope}:${stored?.createdAt.toISOString() ?? "none"}`}
            scope={scope}
            scopeLabel={exam ? `${exam.name} tests` : "All tests"}
            studentId={student?.id ?? null}
            configured={advisorConfigured()}
            hasTests={a.tests.length > 0}
            initial={stored ? { advice: stored.advice, createdAt: stored.createdAt.toISOString(), stale: stored.stale } : null}
          />

          <div id="advisor-chat" className="space-y-5">
            <AdvisorChat
              key={lastGeneral?.id ?? "empty"}
              endpoint="/api/advisor/general/chat"
              description="Your advisor sees all your finished tests: scores, sections, topics, habits and recent mistakes. For one particular question, open that test's advisor below."
              greeting={`Hi ${firstName}! I have all ${unfiltered.tests.length} of your finished tests in front of me. Ask me what is costing you marks, which section to work on, or how to plan your next test.`}
              emptyReadOnly="No general conversation yet."
              messages={generalMessages.map((m) => ({ id: m.id, role: m.role === "assistant" ? "assistant" : "user", content: m.content, reported: m.reported }))}
              configured={advisorConfigured()}
              readOnly={!own}
              allowance={allowance ? { limit: allowance.limit, left: allowance.left, requested: !!allowance.requestedAt } : null}
              suggestions={[
                "What is costing me the most marks?",
                "Which section should I work on first?",
                "What habits should I change in my next test?",
                "Make me a plan for my next mock test.",
              ]}
            />
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
              {testAdvisors.length > 0 && (
                <div>
                  <h3 className="mb-2.5 font-semibold text-gray-900">Talk about one test</h3>
                  <ul className="flex flex-wrap gap-2">
                    {testAdvisors.map((t) => (
                      <li key={t.attemptId}>
                        <Link href={`/results/${t.attemptId}/advisor`} className="btn btn-line btn-sm font-medium">
                          <MessageCircle className="size-4" aria-hidden /> {t.paperTitle}
                          <span className="font-normal text-gray-600">{day(t.date)}</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              <Link href={own ? "/chats" : `/admin/advisor/chats?student=${userId}`} className="btn btn-sm text-gray-900 hover:bg-gray-100">
                {own ? "All my saved chats" : "All chats of this student"} <ArrowRight className="size-4" aria-hidden />
              </Link>
            </div>
          </div>

          <section aria-labelledby="tests">
            <h2 id="tests" className="mb-5 font-heading text-3xl font-bold text-gray-900">
              {recent.length > 10 ? "Last 10 tests" : "Tests"}
            </h2>
            <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
              <table className="table-plain min-w-[36rem] text-[15px]!">
                <thead>
                  <tr>
                    <th scope="col">Test</th>
                    <th scope="col">Date</th>
                    <th scope="col" className="text-right">Score</th>
                    <th scope="col" className="text-right">Accuracy</th>
                    <th scope="col" className="text-right">Attempted</th>
                  </tr>
                </thead>
                <tbody>
                  {recent.slice(0, 10).map((t) => (
                    <tr key={t.attemptId}>
                      <td>
                        <Link href={`/results/${t.attemptId}`} className="font-semibold text-gray-900 underline-offset-4 hover:underline">
                          {t.paperTitle}
                        </Link>
                        <span className="block text-sm text-gray-600">
                          {t.examName} · {KIND_LABEL[t.kind]}
                        </span>
                      </td>
                      <td className="whitespace-nowrap text-gray-700">{day(t.date)}</td>
                      <td className="text-right">
                        <span className="font-semibold text-gray-900">{t.score}</span>
                        <span className="text-gray-500"> / {t.maxMarks}</span>
                      </td>
                      <td className="text-right">{fmtPct(t.accuracy)}</td>
                      <td className="text-right">
                        {t.attempted}/{t.total}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </main>
  );
}

function Stat({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="flex flex-col">
      <dt className="text-gray-600">{label}</dt>
      <dd className="mt-1 font-heading text-4xl font-bold tabular-nums text-gray-900">{value}</dd>
      {note && <dd className="mt-1 text-sm text-gray-600">{note}</dd>}
    </div>
  );
}

const toneOf = (v: number) => (v >= 70 ? "good" : v >= 45 ? "careful" : "bad") as "good" | "careful" | "bad";

function BucketTable({ id, title, first, rows: all, compact }: { id: string; title: string; first: string; rows: Bucket[]; compact?: boolean }) {
  if (!all.length) return null;
  // Rows with no answers have nothing to show: they are only named, under the table.
  const rows = all.filter((b) => b.attempted > 0);
  const untouched = all.filter((b) => b.attempted === 0);
  return (
    <section aria-labelledby={id}>
      <h2 id={id} className="mb-5 font-heading text-3xl font-bold text-gray-900">
        {title}
      </h2>
      <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
        <table className={`table-plain text-[15px]! ${compact ? "" : "min-w-[42rem]"}`}>
          <thead>
            <tr>
              <th scope="col">{first}</th>
              <th scope="col">Accuracy</th>
              <th scope="col" className="text-right">Attempted</th>
              {!compact && <th scope="col" className="text-right">Right</th>}
              {!compact && <th scope="col" className="text-right">Wrong</th>}
              <th scope="col" className="text-right">Net marks</th>
              {!compact && <th scope="col" className="text-right">Lost to wrong</th>}
            </tr>
          </thead>
          <tbody>
            {rows.map((b) => {
              const acc = accuracyOf(b);
              return (
                <tr key={b.key}>
                  <td className="font-semibold text-gray-900">{b.key}</td>
                  <td>
                    <span className="flex items-center gap-3">
                      <Meter value={acc ?? 0} tone={toneOf(acc ?? 0)} className={compact ? "hidden sm:block" : "min-w-24"} />
                      <span className="w-10 shrink-0 text-right">{fmtPct(acc)}</span>
                    </span>
                  </td>
                  <td className="whitespace-nowrap text-right">
                    {b.attempted} <span className="text-gray-500">/ {b.total}</span>
                  </td>
                  {!compact && <td className="text-right">{b.correct}</td>}
                  {!compact && <td className="text-right">{b.wrong}</td>}
                  <td className="text-right font-semibold text-gray-900">{b.marks}</td>
                  {!compact && <td className="text-right">{b.lost ? `−${b.lost}` : "0"}</td>}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {untouched.length > 0 && (
        <p className="mt-5 text-sm leading-relaxed text-gray-600">
          <span className="font-semibold text-gray-900">Nothing answered yet:</span> {untouched.map((b) => b.key).join(", ")}.
        </p>
      )}
    </section>
  );
}

function TopicList({ title, tone, rows }: { title: string; tone: "good" | "bad"; rows: Bucket[] }) {
  return (
    <div>
      <h3 className="mb-4 font-heading text-xl font-bold text-gray-900">{title}</h3>
      {rows.length === 0 && <p className="text-gray-600">{tone === "good" ? "None at 60% accuracy yet." : "None below 60% accuracy."}</p>}
      <ul className="space-y-4">
        {rows.map((t) => (
          <li key={t.key}>
            <span className="mb-1.5 flex items-baseline justify-between gap-4">
              <span className="min-w-0 truncate font-medium text-gray-900" title={t.key}>
                {t.key}
              </span>
              <span className="shrink-0 tabular-nums text-gray-600">
                {t.correct} of {t.attempted}
              </span>
            </span>
            <Meter value={accuracyOf(t) ?? 0} tone={tone} />
          </li>
        ))}
      </ul>
    </div>
  );
}
