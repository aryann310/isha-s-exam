import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, Check, RotateCcw } from "lucide-react";
import { getSession } from "@/lib/auth/session";
import { dailyProgress, pickAhead, pickSitting, relevantTo } from "@/lib/revision-plan";
import { BubbleRow, Empty, Meter, PageTitle } from "@/components/ui/omr";
import { countItems, filterPool, getRevision } from "@/server/revision";

export const dynamic = "force-dynamic";

export default async function RevisePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const session = await getSession();
  if (!session) redirect("/login");
  const sp = await searchParams;
  const { items: pool, waiting, focus } = await getRevision(session.userId as string);
  const now = new Date();
  const today = dailyProgress(pool, focus?.slug ?? null, now);
  const extra = pickSitting(pool, focus?.slug ?? null, now, 10).length || pickAhead(pool, now, 10).length;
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
    <section aria-labelledby="held-back" className="rounded-3xl bg-amber-50 p-6 text-gray-900">
      <h2 id="held-back" className="font-heading text-xl font-bold">
        Some mistakes are not here yet
      </h2>
      <p className="mt-1 text-gray-700">These tests still have unanswered questions open. Finish or skip them, and their mistakes join your revision.</p>
      <ul className="mt-3 flex flex-wrap gap-2">
        {waiting.map((w) => (
          <li key={w.attemptId}>
            <Link href={`/results/${w.attemptId}`} className="btn btn-sm bg-amber-100 text-amber-900 hover:bg-amber-200">
              {w.title} ({w.wrong})
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 space-y-12 px-4 py-10 sm:px-6 sm:py-14">
      <PageTitle title="Revise your mistakes">
        Questions you got wrong come back, days apart, until you get them right three times in a row. You can also save any question from a test&apos;s solutions.
      </PageTitle>

      {pool.length === 0 && heldBack}
      {pool.length === 0 ? (
        <Empty
          icon={RotateCcw}
          title="Nothing to revise yet"
          action={
            <Link href="/exams" className="btn btn-solid">
              Choose an exam
            </Link>
          }
        >
          Finish a mock or practice test and the questions you miss will appear here.
        </Empty>
      ) : (
        <>
          <section aria-labelledby="todays-set" className="rounded-3xl bg-exam-dark p-6 text-white sm:p-9">
            <div className="flex flex-col gap-8 lg:flex-row lg:items-center lg:justify-between">
              <div className="min-w-0 lg:max-w-md">
                <h2 id="todays-set" className="text-lg text-exam-on-dark">
                  Today&apos;s set
                </h2>
                <p className="mt-1 font-heading text-6xl font-extrabold leading-none tabular-nums sm:text-7xl">
                  {today.left === 0 ? "Done" : today.done}
                  {today.left > 0 && <span className="text-3xl font-bold text-exam-on-dark sm:text-4xl"> of {today.goal}</span>}
                </p>
                <p className="mt-4 leading-relaxed text-exam-on-dark">
                  {today.left === 0
                    ? `${today.done > 0 ? `${today.done} ${today.done === 1 ? "question" : "questions"} revised. ` : ""}Come back tomorrow for the next set.`
                    : ownExam
                    ? `${focus!.name} mistakes first${others.length ? `, then the same skills from ${others.join(" and ")}` : ""}.`
                    : "A mix of your mistakes, with the ones due again first."}
                </p>
                {today.left > 0 ? (
                  <Link href="/revise/session" className="btn btn-paper btn-lg mt-6">
                    {today.done > 0 ? "Continue" : "Start"} <ArrowRight className="size-5" aria-hidden />
                  </Link>
                ) : extra > 0 ? (
                  <Link href="/revise/session?extra=1" className="btn btn-ghost-paper btn-lg mt-6">
                    Do {extra} more
                  </Link>
                ) : null}
              </div>
              {today.goal > 0 && <BubbleRow total={today.goal} done={today.done} size="aspect-square w-full" className="grid! w-full max-w-[33rem] grid-cols-10 gap-1.5! text-exam-pop sm:gap-3!" />}
            </div>
          </section>

          {heldBack}

          <section aria-labelledby="all" className="space-y-6">
            <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
              <div>
                <h2 id="all" className="font-heading text-3xl font-bold text-gray-900">
                  {c.total} {c.total === 1 ? "mistake" : "mistakes"} {exam ? `in ${exam.name}` : "in all"}
                </h2>
                {!exam && c.fresh > 100 && <p className="mt-1.5 max-w-xl text-gray-600">You don&apos;t need to finish them all. Each day&apos;s set picks the most useful ones.</p>}
              </div>
              {exams.length > 1 && (
                <nav aria-label="Exam" className="seg">
                  <Link href="/revise" aria-current={!exam ? "page" : undefined}>
                    All
                  </Link>
                  {exams.map((e) => (
                    <Link key={e.slug} href={`/revise?exam=${encodeURIComponent(e.slug)}`} aria-current={exam?.slug === e.slug ? "page" : undefined}>
                      {e.name}
                    </Link>
                  ))}
                </nav>
              )}
            </div>

            <div>
              <span aria-hidden className="flex h-7 gap-1 overflow-hidden rounded-xl">
                {[
                  { n: c.learned, k: "bg-exam-primary" },
                  { n: c.started, k: "bg-exam-primary/45" },
                  { n: c.fresh, k: "bg-gray-200" },
                ]
                  .filter((p) => p.n > 0)
                  .map((p) => (
                    <span key={p.k} className={`rounded-md ${p.k}`} style={{ flexGrow: p.n }} />
                  ))}
              </span>
              <ul className="mt-3 flex flex-wrap gap-x-7 gap-y-1.5 text-gray-700">
                {[
                  ["bg-exam-primary", c.learned, "learned"],
                  ["bg-exam-primary/45", c.started, "on the way"],
                  ["bg-gray-300", c.fresh, "not revised yet"],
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
          </section>

          <div className={`grid gap-12 ${topics.length > 0 ? "lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]" : ""}`}>
            <section aria-labelledby="by-section">
              <h2 id="by-section" className="font-heading text-2xl font-bold text-gray-900">
                By section
              </h2>
              <ul className="mt-2 divide-y divide-gray-200">
                {sections.map((s) => (
                  <li key={`${s.first.examSlug} ${s.first.section}`} className="flex items-center justify-between gap-5 py-4">
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold text-gray-900">{s.first.section}</span>
                      <span className="mt-0.5 block text-sm text-gray-600">
                        {exam ? "" : `${s.first.examName} · `}
                        {s.learned} of {s.total} learned
                      </span>
                      {s.learned > 0 && <Meter className="mt-2 max-w-xs" value={(s.learned / s.total) * 100} />}
                    </span>
                    {s.ready > 0 ? (
                      <Link href={sessionHref({ exam: s.first.examSlug, section: s.first.section })} aria-label={`Revise ${s.first.examName} ${s.first.section}`} className="btn btn-line btn-sm">
                        Revise {s.ready}
                      </Link>
                    ) : (
                      <span className="inline-flex shrink-0 items-center gap-1.5 text-sm text-gray-600">
                        <Check className="size-4 text-st-answered-text" aria-hidden /> Up to date
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            </section>

            {topics.length > 0 && (
              <section aria-labelledby="by-topic">
                <h2 id="by-topic" className="font-heading text-2xl font-bold text-gray-900">
                  Missed more than once
                </h2>
                <ul className="mt-4 flex flex-wrap gap-2">
                  {topics.map((t) => (
                    <li key={`${t.first.examSlug} ${t.first.topic}`}>
                      <Link
                        href={sessionHref({ exam: t.first.examSlug, topic: t.first.topic! })}
                        className="inline-flex min-h-10 items-center gap-2.5 rounded-full bg-exam-tint py-1.5 pl-4 pr-1.5 text-[15px] font-medium text-gray-900 transition-shadow hover:ring-2 hover:ring-exam-primary"
                      >
                        <span>
                          {t.first.topic}
                          {!exam && <span className="text-gray-600"> · {t.first.examName}</span>}
                        </span>
                        <span className="flex size-7 items-center justify-center rounded-full bg-exam-primary text-xs font-bold tabular-nums text-white">{t.ready}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>
        </>
      )}
    </main>
  );
}
