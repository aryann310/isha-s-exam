import { getSession } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import Link from "next/link";
import { redirect, notFound } from "next/navigation";
import { startExamAction } from "@/server/actions/exam";
import { getPattern, resolvePaperSections } from "@/lib/exam-patterns";
import { themeForPaper } from "@/lib/exam-theme";
import { BackLink, Meter } from "@/components/ui/omr";
import { ArrowRight, PencilLine, Timer } from "lucide-react";
import { isSurprisePaper } from "@/lib/surprise";
import { isPaperUpcoming, isPaperExpired, isPaperClosed } from "@/server/paper-expiry";

export const dynamic = "force-dynamic";

export default async function PaperInfoPage({
  params,
}: {
  params: Promise<{ paperId: string }>;
}) {
  const session = await getSession();
  if (!session) redirect("/login");

  const resolvedParams = await params;
  const isAdmin = session.role === "ADMIN";

  const param = decodeURIComponent(resolvedParams.paperId).trim();
  const words = param.toLowerCase().split(/[\s-]+/).filter(Boolean);

  let paper = await prisma.paper.findFirst({
    where: {
      OR: [
        { id: param },
        { title: { contains: param, mode: "insensitive" } },
      ],
      ...(isAdmin ? {} : { isActive: true, exam: { isActive: true } }),
    },
    include: {
      exam: true,
      questions: {
        select: { section: true, questionNumber: true },
      },
    },
  });

  // Smart fallback: match by word tokens (e.g. "snap", "2024", "pyq")
  if (!paper && words.length > 0) {
    const allPapers = await prisma.paper.findMany({
      where: isAdmin ? {} : { isActive: true, exam: { isActive: true } },
      include: {
        exam: true,
        questions: { select: { section: true, questionNumber: true } },
      },
    });
    paper =
      allPapers.find((p) => {
        const fullText = `${p.title} ${p.exam.name} ${p.exam.slug}`.toLowerCase();
        return words.every((w) => fullText.includes(w));
      }) || null;
  }

  if (!paper) return notFound();
  // A paper past its delete time is gone; a closed one shows its solutions instead of a start button.
  if (!isAdmin && isPaperExpired(paper)) return notFound();
  if (!isAdmin && isPaperClosed(paper)) redirect(`/papers/${paper.id}/solutions`);
  // Not open yet: the Surprise Test tab shows the countdown.
  if (!isAdmin && isPaperUpcoming(paper)) redirect(paper.examPattern === "SURPRISE" ? "/surprise" : "/exams");
  // A surprise test is taken once; afterwards the Surprise tab shows the result (for 24 hours).
  if (!isAdmin && paper.examPattern === "SURPRISE") {
    const done = await prisma.attempt.count({ where: { userId: session.userId as string, paperId: paper.id, status: { not: "IN_PROGRESS" } } });
    if (done > 0) redirect("/surprise");
  }

  const pattern = getPattern(paper.examPattern);
  const sections = resolvePaperSections(paper, paper.questions);
  const counts = new Map<string, number>();
  for (const q of paper.questions) {
    const k = q.section && q.section.trim() ? q.section.trim() : "General";
    counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  const mockMinutes =
    pattern.timing === "sectional"
      ? Math.round(sections.reduce((t, s) => t + (s.durationSeconds ?? 0), 0) / 60)
      : Math.round(paper.durationSeconds / 60);

  const surprise = isSurprisePaper(paper);
  // Some papers are only taken as a timed mock (Surprise Test, CAT RC sets).
  const mockOnly = !!pattern.mockOnly;
  // A practice the student left part-way: the Practice button resumes it.
  const runningPractice = mockOnly
    ? null
    : await prisma.attempt.findFirst({
        where: { userId: session.userId as string, paperId: paper.id, status: "IN_PROGRESS", mode: "PRACTICE" },
        select: { _count: { select: { answers: { where: { selectedAnswer: { not: null } } } } } },
      });

  const back = surprise
    ? { href: "/surprise", label: "Surprise Test" }
    : pattern.tab
      ? { href: `/exams/${paper.exam.slug}?tab=${pattern.tab.key}`, label: `${paper.exam.name} ${pattern.tab.label}` }
      : { href: `/exams/${paper.exam.slug}`, label: `${paper.exam.name} papers` };

  return (
    <main data-exam-theme={themeForPaper(paper, paper.exam.name)} className="mx-auto w-full max-w-5xl flex-1 px-4 pb-16 pt-4 sm:px-6">
      <BackLink href={back.href}>{back.label}</BackLink>

      {/* Set out like an admit card: the test on the main part, its numbers on the stub. */}
      <div className="mt-3 flex flex-col overflow-hidden rounded-3xl bg-exam-dark text-white lg:flex-row">
        <div className="flex-1 p-6 sm:p-9">
          <span className="inline-flex h-7 items-center rounded-full bg-white px-3 font-exam text-xs font-bold text-exam-dark">{pattern.label}</span>
          <h1 className="mt-5 font-exam text-4xl font-bold leading-[1.05] sm:text-5xl">{paper.title}</h1>
          <p className="mt-4 max-w-xl leading-relaxed text-exam-on-dark">{pattern.summary}</p>
        </div>
        <dl className="relative flex border-t-2 border-dashed border-white/35 lg:w-56 lg:flex-col lg:border-l-2 lg:border-t-0">
          <span aria-hidden className="absolute -left-4 -top-4 size-8 rounded-full bg-background" />
          <span aria-hidden className="absolute -right-4 -top-4 size-8 rounded-full bg-background lg:-bottom-4 lg:-left-4 lg:right-auto lg:top-auto" />
          <div className="flex-1 p-6 sm:px-9 lg:flex lg:flex-col lg:justify-end lg:px-7">
            <dd className="font-heading text-5xl font-extrabold leading-none tabular-nums">{paper.totalQuestions}</dd>
            <dt className="mt-1.5 text-exam-on-dark">questions</dt>
          </div>
          <div className="flex-1 p-6 sm:px-9 lg:flex lg:flex-col lg:justify-start lg:px-7">
            <dd className="font-heading text-5xl font-extrabold leading-none tabular-nums">{mockMinutes}</dd>
            <dt className="mt-1.5 text-exam-on-dark">minutes</dt>
          </div>
        </dl>
      </div>

      <section aria-labelledby="how" className="mt-12">
        <h2 id="how" className="font-heading text-3xl font-bold text-gray-900">
          {mockOnly ? "Taken as a mock test" : "How do you want to take it?"}
        </h2>
        <form action={startExamAction} className={`mt-5 grid gap-4 ${mockOnly ? "" : "sm:grid-cols-2"}`}>
          <input type="hidden" name="paperId" value={paper.id} />

          <Link href={`/papers/${paper.id}/instructions`} className="group flex flex-col rounded-3xl bg-exam-primary p-6 text-left text-white transition-colors hover:bg-exam-primary-hover sm:p-7">
            <Timer className="size-8" aria-hidden />
            <span className="mt-6 font-heading text-2xl font-bold">{surprise ? "Start the surprise test" : mockOnly ? "Start the mock test" : "Mock test"}</span>
            <span className="mt-2 leading-relaxed text-white/90">
              {surprise
                ? "One 60-minute timer, question palette, Mark for Review. Your result and every solution appear as soon as you submit."
                : mockOnly
                ? `${pattern.label} rules: ${mockMinutes}-minute timer, question palette, Mark for Review. Your result, the answers and a full solution for every question after the test.`
                : pattern.navigation === "linear"
                ? `Real ${pattern.label} conditions: timed sections, one question at a time, no going back. Answers and solutions after you submit.`
                : `Real ${pattern.label} conditions: timer, question palette, Mark for Review. Answers and solutions after you submit.`}
            </span>
            <span className="mt-auto inline-flex items-center gap-2 pt-6 font-semibold">
              Read the instructions <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" aria-hidden />
            </span>
          </Link>

          {!mockOnly && (
            <button type="submit" name="mode" value="PRACTICE" className="group flex flex-col rounded-3xl bg-exam-tint p-6 text-left text-gray-900 transition-shadow hover:ring-2 hover:ring-exam-primary sm:p-7">
              <PencilLine className="size-8 text-exam-ink" aria-hidden />
              <span className="mt-6 font-heading text-2xl font-bold">{runningPractice ? "Continue practice" : "Practice"}</span>
              <span className="mt-2 leading-relaxed text-gray-700">
                {runningPractice
                  ? `Pick up where you left off: ${runningPractice._count.answers} of ${paper.totalQuestions} answered. Leave and come back any time.`
                  : "Pick an answer, confirm it, and see the solution straight away. Jump to any question or section, and leave and come back any time."}
              </span>
              {runningPractice && <Meter className="mt-4 bg-exam-line!" value={(runningPractice._count.answers / Math.max(1, paper.totalQuestions)) * 100} />}
              <span className="mt-auto inline-flex items-center gap-2 pt-6 font-semibold text-exam-ink">
                {runningPractice ? "Carry on" : "Start practising"} <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" aria-hidden />
              </span>
            </button>
          )}
        </form>
      </section>

      {sections.length > 0 && (
        <section aria-labelledby="sections" className="mt-12">
          <h2 id="sections" className="font-heading text-3xl font-bold text-gray-900">
            Sections
          </h2>
          <ul className="mt-3 divide-y divide-gray-200">
            {sections.map((section) => {
              const n = counts.get(section.name) ?? 0;
              return (
                <li key={section.name} className="grid grid-cols-[1fr_auto] items-center gap-x-6 gap-y-2 py-4 sm:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_auto]">
                  <span className="font-semibold text-gray-900">{section.name}</span>
                  <Meter className="order-last col-span-2 sm:order-none sm:col-span-1" value={(n / Math.max(1, paper.totalQuestions)) * 100} />
                  <span className="text-right tabular-nums text-gray-600 sm:w-44">
                    {n} questions
                    {section.durationSeconds ? ` · ${Math.round(section.durationSeconds / 60)} min` : ""}
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </main>
  );
}
