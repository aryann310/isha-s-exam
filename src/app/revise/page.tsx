import Link from "next/link";
import { redirect } from "next/navigation";
import { RotateCcw } from "lucide-react";
import { getSession } from "@/lib/auth/session";
import { istDayStart } from "@/lib/revision";
import { SiteHeader } from "@/components/site/site-header";
import { countStates, filterPool, getRevisionPool } from "@/server/revision";

export const dynamic = "force-dynamic";

export default async function RevisePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const session = await getSession();
  if (!session) redirect("/login");
  const sp = await searchParams;
  const pool = await getRevisionPool(session.userId as string);

  const exams = [...new Map(pool.map((i) => [i.examSlug, i.examName])).entries()].map(([slug, name]) => ({ slug, name })).sort((a, b) => a.name.localeCompare(b.name));
  const exam = exams.find((e) => e.slug === sp.exam) ?? null;
  const items = filterPool(pool, { exam: exam?.slug });
  const c = countStates(items);

  const now = new Date();
  const nextDue = items.filter((i) => i.state === "waiting").map((i) => i.dueAt!.getTime()).sort((a, b) => a - b)[0];
  const nextDays = nextDue ? Math.max(1, Math.round((istDayStart(new Date(nextDue)).getTime() - istDayStart(now).getTime()) / 86_400_000)) : null;

  const sessionHref = (p: { exam?: string; section?: string; topic?: string; ahead?: boolean }) => {
    const q = new URLSearchParams();
    const e = p.exam ?? exam?.slug;
    if (e) q.set("exam", e);
    if (p.section) q.set("section", p.section);
    if (p.topic) q.set("topic", p.topic);
    if (p.ahead) q.set("ahead", "1");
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
    return [...m.values()].map((list) => ({ first: list[0], total: list.length, ...countStates(list) })).sort((a, b) => b.ready - a.ready || b.total - a.total);
  };
  const sections = group((i) => `${i.examSlug}\n${i.section}`);
  const topics = group((i) => (i.topic ? `${i.examSlug}\n${i.topic}` : null)).filter((t) => t.ready >= 2).slice(0, 10);

  const pill = (active: boolean) =>
    `inline-flex items-center h-9 px-3 rounded-lg text-sm font-semibold border ${active ? "bg-gray-900 text-white border-gray-900" : "bg-white text-gray-700 border-gray-200 hover:bg-gray-100"}`;

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col">
      <SiteHeader name={(session.username as string) || (session.name as string) || "Student"} isAdmin={session.role === "ADMIN"} />
      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 py-10 space-y-6">
        <div>
          <h1 className="font-heading text-3xl sm:text-4xl font-semibold text-gray-900">Revise your mistakes</h1>
          <p className="text-gray-600 mt-2 max-w-2xl leading-relaxed">
            Questions you got wrong come back here until you get them right several times, days apart. You can also save any question from a test&apos;s solutions.
          </p>
        </div>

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

            <section aria-label="Today" className="bg-gray-900 text-white rounded-2xl p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
              <div>
                <p className="text-5xl font-bold tabular-nums">{c.ready}</p>
                <p className="mt-1 text-gray-300">
                  {c.ready === 0
                    ? `All caught up.${nextDays ? ` The next question is due ${nextDays === 1 ? "tomorrow" : `in ${nextDays} days`}.` : ""}`
                    : `ready to revise${c.due ? `, ${c.due} of them due again today` : ""}`}
                </p>
              </div>
              <Link href={sessionHref({ ahead: c.ready === 0 })} className="inline-flex items-center justify-center bg-white text-gray-900 hover:bg-gray-100 font-semibold px-6 h-12 rounded-lg shrink-0">
                {c.ready === 0 ? "Practise ahead" : `Revise ${Math.min(10, c.ready)} now`} &rarr;
              </Link>
            </section>

            <dl className="grid grid-cols-3 gap-3">
              {[
                ["Not started", c.new],
                ["In progress", c.due + c.waiting],
                ["Learned", c.learned],
              ].map(([label, value]) => (
                <div key={label} className="bg-white border border-gray-200 rounded-2xl p-4 sm:p-5">
                  <dt className="text-sm text-gray-600">{label}</dt>
                  <dd className="text-2xl sm:text-3xl font-bold tabular-nums text-gray-900 mt-1">{value}</dd>
                </div>
              ))}
            </dl>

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
