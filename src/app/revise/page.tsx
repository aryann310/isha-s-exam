import Link from "next/link";
import { redirect } from "next/navigation";
import { RotateCcw } from "lucide-react";
import { getSession } from "@/lib/auth/session";
import { dailyProgress, pickAhead, pickSitting, relevantTo } from "@/lib/revision-plan";
import { SiteHeader } from "@/components/site/site-header";
import { countItems, filterPool, getRevision } from "@/server/revision";

export const dynamic = "force-dynamic";

export default async function RevisePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const session = await getSession();
  if (!session) redirect("/login");
  const sp = await searchParams;
  const { items: pool, waiting, focus, goal, plan } = await getRevision(session.userId as string);
  const now = new Date();
  const today = dailyProgress(pool, focus?.slug ?? null, now, goal);
  const extra = pickSitting(pool, focus?.slug ?? null, now, 10, goal).length || pickAhead(pool, now, 10).length;
  const ownExam = !!focus && pool.some((i) => i.examSlug === focus.slug);
  const others = focus ? [...new Set(relevantTo(pool, focus.slug).filter((i) => i.examSlug !== focus.slug).map((i) => i.examName))].sort() : [];

  const exams = [...new Map(pool.map((i) => [i.examSlug, i.examName])).entries()].map(([slug, name]) => ({ slug, name })).sort((a, b) => a.name.localeCompare(b.name));
  const exam = exams.find((e) => e.slug === sp.exam) ?? null;
  const items = filterPool(pool, { exam: exam?.slug });
  const c = countItems(items);

  const sessionHref = (p: { exam?: string; section?: string; topic?: string }) => {
    const q = new URLSearchParams();
    const e = p.exam ?? exam?.slug;
    if (e) q.set("exam", e);
    if (p.section) q.set("section", p.section);
    if (p.topic) q.set("topic", p.topic);
    const s = q.toString();
    return `/revise/session${s ? `?${s}` : ""}`;
  };

  // Sections, and topics missed more than once, with the most questions left first.
  const group = (key: (i: (typeof items)[number]) => string | null) => {
    const m = new Map<string, typeof items>();
    for (const i of items) {
      const k = key(i);
      if (k) m.set(k, [...(m.get(k) ?? []), i]);
    }
    return [...m.values()].map((list) => ({ first: list[0], ...countItems(list) })).sort((a, b) => b.ready - a.ready || b.total - a.total);
  };
  const sections = group((i) => `${i.examSlug}\n${i.section}`);
  const topics = group((i) => (i.topic ? `${i.examSlug}\n${i.topic}` : null)).filter((t) => t.ready >= 2).slice(0, 10);

  const heldBack = waiting.length > 0 && (
    <section aria-labelledby="held-back" className="bg-amber-50 border border-amber-200 rounded-2xl p-5 text-sm text-gray-900">
      <h2 id="held-back" className="font-semibold">
        Some mistakes are not here yet
      </h2>
      <p className="mt-1 text-gray-700">These tests still have unanswered questions open. Finish or skip them, and their mistakes join your revision.</p>
      <ul className="mt-2 flex flex-wrap gap-x-5 gap-y-1">
        {waiting.map((w) => (
          <li key={w.attemptId}>
            <Link href={`/results/${w.attemptId}`} className="inline-flex items-center min-h-9 font-semibold underline underline-offset-2">
              {w.title} ({w.wrong})
            </Link>
          </li>
        ))}
      </ul>
    </section>

  );

  const pill = (active: boolean) =>
    `inline-flex items-center h-9 px-3 rounded-lg text-sm font-semibold border ${active ? "bg-gray-900 text-white border-gray-900" : "bg-white text-gray-700 border-gray-200 hover:bg-gray-100"}`;

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col">
      <SiteHeader name={(session.username as string) || (session.name as string) || "Student"} isAdmin={session.role === "ADMIN"} />
      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 py-10 space-y-6">
        <div>
          <h1 className="font-heading text-3xl sm:text-4xl font-semibold text-gray-900">Revise your mistakes</h1>
          <p className="text-gray-600 mt-2 max-w-2xl leading-relaxed">
            Questions you got wrong come back, days apart, until you get them right three times in a row. You can also save any question from a test&apos;s solutions.
          </p>
        </div>

        {pool.length === 0 && heldBack}
        {pool.length === 0 ? (
          <div className="bg-white border border-gray-200 rounded-2xl p-10 text-center space-y-3">
            <RotateCcw className="w-8 h-8 mx-auto text-gray-400" aria-hidden />
            <p className="font-semibold text-gray-900">Nothing to revise yet.</p>
            <p className="text-sm text-gray-600">Finish a mock or practice test and the questions you miss will appear here.</p>
            <Link href="/exams" className="inline-flex bg-gray-900 text-white text-sm font-semibold px-4 h-10 items-center rounded-lg hover:bg-gray-800">
              Choose an exam
            </Link>
          </div>
        ) : (
          <>
            <section aria-labelledby="todays-set" className="bg-gray-900 text-white rounded-2xl p-6 sm:p-8">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-6">
                <div>
                  <h2 id="todays-set" className="font-semibold text-gray-300">
                    Today&apos;s set
                  </h2>
                  <p className="mt-1 text-4xl sm:text-5xl font-bold tabular-nums">{today.left === 0 ? "Done for today" : `${today.done} of ${today.goal}`}</p>
                  <p className="mt-2 text-gray-300 max-w-md">
                    {today.left === 0
                      ? `${today.done > 0 ? `${today.done} ${today.done === 1 ? "question" : "questions"} revised. ` : ""}Come back tomorrow for the next set.`
                      : ownExam
                      ? `${focus!.name} mistakes first${others.length ? `, then the same skills from ${others.join(" and ")}` : ""}.`
                      : "A mix of your mistakes, with the ones due again first."}
                  </p>
                </div>
                {today.left > 0 ? (
                  <Link href="/revise/session" className="inline-flex items-center justify-center bg-white text-gray-900 hover:bg-gray-100 font-semibold px-6 h-12 rounded-lg shrink-0">
                    {today.done > 0 ? "Continue" : "Start"} &rarr;
                  </Link>
                ) : extra > 0 ? (
                  <Link href="/revise/session?extra=1" className="inline-flex items-center justify-center border border-gray-500 hover:bg-gray-800 font-semibold px-6 h-12 rounded-lg shrink-0">
                    Do {extra} more
                  </Link>
                ) : null}
              </div>
              <div className="mt-6 h-2 rounded-full bg-gray-700 overflow-hidden" aria-hidden>
                <div className="h-full bg-white" style={{ width: `${today.goal ? (Math.min(today.done, today.goal) / today.goal) * 100 : 100}%` }} />
              </div>
            </section>

            {plan && (
              <p className="text-sm text-gray-700">
                {plan.today.kind === "paper" ? "A short set today, because a full paper is the main job. " : ""}
                <Link href="/plan" className="inline-flex items-center min-h-9 font-semibold text-gray-900 underline underline-offset-4">
                  See your {focus!.name} plan
                </Link>
              </p>
            )}

            {heldBack}

            <div className="pt-4 space-y-4">
              <h2 className="font-heading text-2xl font-semibold text-gray-900">All your mistakes</h2>
              <p className="text-gray-700 max-w-2xl">
                {c.total} {exam ? `in ${exam.name}` : "in all"}: <strong>{c.learned} learned</strong>, {c.started} on the way, {c.fresh} not revised yet.
                {!exam && c.fresh > 100 && " You don't need to finish them all. Each day's set picks the most useful ones."}
              </p>
              {exams.length > 1 && (
              <nav aria-label="Exam" className="flex flex-wrap gap-2">
                <Link href="/revise" className={pill(!exam)} aria-current={!exam ? "page" : undefined}>
                  All exams
                </Link>
                {exams.map((e) => (
                  <Link key={e.slug} href={`/revise?exam=${encodeURIComponent(e.slug)}`} className={pill(exam?.slug === e.slug)} aria-current={exam?.slug === e.slug ? "page" : undefined}>
                    {e.name}
                  </Link>
                ))}
              </nav>
            )}

            </div>

            <section aria-labelledby="by-section" className="bg-white border border-gray-200 rounded-2xl p-5 sm:p-8">
              <h2 id="by-section" className="font-heading text-2xl font-semibold text-gray-900 mb-3">By section</h2>
              <ul className="divide-y divide-gray-100">
                {sections.map((s) => (
                  <li key={`${s.first.examSlug} ${s.first.section}`} className="py-3 flex items-center justify-between gap-4">
                    <span className="min-w-0">
                      <span className="block font-semibold text-gray-900">{s.first.section}</span>
                      <span className="block text-sm text-gray-600">
                        {exam ? "" : `${s.first.examName} · `}
                        {s.learned} of {s.total} learned
                      </span>
                    </span>
                    {s.ready > 0 ? (
                      <Link
                        href={sessionHref({ exam: s.first.examSlug, section: s.first.section })}
                        aria-label={`Revise ${s.first.examName} ${s.first.section}`}
                        className="shrink-0 inline-flex items-center h-10 px-4 rounded-lg border border-gray-300 bg-white hover:bg-gray-100 text-sm font-semibold text-gray-900"
                      >
                        Revise ({s.ready})
                      </Link>
                    ) : (
                      <span className="shrink-0 text-sm text-gray-500">Up to date</span>
                    )}
                  </li>
                ))}
              </ul>
            </section>

            {topics.length > 0 && (
              <section aria-labelledby="by-topic" className="bg-white border border-gray-200 rounded-2xl p-5 sm:p-8">
                <h2 id="by-topic" className="font-heading text-2xl font-semibold text-gray-900">Topics missed more than once</h2>
                <ul className="mt-4 flex flex-wrap gap-2">
                  {topics.map((t) => (
                    <li key={`${t.first.examSlug} ${t.first.topic}`}>
                      <Link
                        href={sessionHref({ exam: t.first.examSlug, topic: t.first.topic! })}
                        className="inline-flex items-center gap-2 border border-gray-200 bg-gray-50 hover:bg-gray-100 rounded-full px-3.5 py-2 text-sm text-gray-900"
                      >
                        {t.first.topic}
                        <span className="text-gray-600 tabular-nums">
                          {exam ? "" : `${t.first.examName} · `}
                          {t.ready}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </>
        )}
      </main>
    </div>
  );
}
