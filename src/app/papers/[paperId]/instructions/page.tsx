import { getSession } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { startExamAction } from "@/server/actions/exam";
import { getPattern, marksFor, patternInstructions, resolvePaperSections, sectionKey } from "@/lib/exam-patterns";
import { PALETTE_LABELS, PALETTE_ORDER, PaletteSymbol } from "@/components/exam/palette-symbol";
import { SectionOrderPicker } from "@/components/exam/section-order-picker";
import { themeForPaper } from "@/lib/exam-theme";
import { isPaperUpcoming, isPaperExpired, isPaperClosed } from "@/server/paper-expiry";

export const dynamic = "force-dynamic";

const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${Math.abs(n)}` : "0");
const markText = (m: { correct: number; incorrect: number }) => `${signed(m.correct)} / ${signed(m.incorrect)}`;

function permutations<T>(items: T[]): T[][] {
  if (items.length <= 1) return [items];
  return items.flatMap((item, i) => permutations([...items.slice(0, i), ...items.slice(i + 1)]).map((rest) => [item, ...rest]));
}

export default async function InstructionsPage({ params }: { params: Promise<{ paperId: string }> }) {
  const session = await getSession();
  if (!session) redirect("/login");
  const { paperId } = await params;
  const isAdmin = session.role === "ADMIN";

  const paper = await prisma.paper.findFirst({
    where: { id: paperId, ...(isAdmin ? {} : { isActive: true, exam: { isActive: true } }) },
    include: { exam: true, questions: { select: { section: true, questionNumber: true, questionType: true } } },
  });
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

  const running = await prisma.attempt.findFirst({
    where: { userId: session.userId as string, paperId: paper.id, status: "IN_PROGRESS" },
    select: { id: true },
  });
  if (running) redirect(`/exam/${running.id}`);

  const pattern = getPattern(paper.examPattern);
  const sections = resolvePaperSections(paper, paper.questions);
  const counts = new Map<string, number>();
  for (const q of paper.questions) counts.set(sectionKey(q.section), (counts.get(sectionKey(q.section)) ?? 0) + 1);
  // Marking per section (correct / wrong), with typed-answer questions listed separately when they differ.
  const sectionMarks = new Map<string, string>();
  let maxMarks = 0;
  for (const s of sections) {
    const qs = paper.questions.filter((q) => sectionKey(q.section) === s.name);
    const mcq = qs.filter((q) => q.questionType !== "TITA");
    const tita = qs.filter((q) => q.questionType === "TITA");
    const parts: string[] = [];
    if (mcq.length) parts.push(markText(marksFor(paper, "MCQ", s.name)));
    if (tita.length) parts.push(`${mcq.length ? "typed answers " : ""}${markText(marksFor(paper, "TITA", s.name))}`);
    sectionMarks.set(s.name, parts.join("; "));
    for (const q of qs) maxMarks += marksFor(paper, q.questionType, q.section).correct;
  }
  const sectional = pattern.timing === "sectional";
  const totalMinutes = sectional
    ? Math.round(sections.reduce((t, s) => t + (s.durationSeconds ?? 0), 0) / 60)
    : Math.round(paper.durationSeconds / 60);
  const chooseOrder = sectional && pattern.sectionOrder === "candidate" && sections.length > 1 && sections.length <= 4;
  const orders = chooseOrder ? permutations(sections.map((s) => s.name)) : [];
  const candidate = (session.name as string) || (session.username as string) || "Candidate";

  return (
    <div data-exam-theme={themeForPaper(paper)} className="light flex min-h-dvh flex-col font-exam">
      <header className="bg-exam-dark text-white">
        <div className="max-w-4xl mx-auto px-4 md:px-8 py-3 flex flex-wrap justify-between items-center gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <span className="shrink-0 px-2.5 py-1.5 rounded-full bg-white text-exam-dark text-xs font-bold leading-none">{pattern.label}</span>
            <h1 className="font-semibold truncate">{paper.title}</h1>
          </div>
          <div className="flex items-center gap-3">
            <div className="text-right text-sm">
              <p className="text-exam-on-dark text-xs">Candidate</p>
              <p className="font-semibold">{candidate}</p>
            </div>
            <div className="size-10 rounded-full bg-white/15 flex items-center justify-center text-lg font-bold">
              {candidate.slice(0, 1).toUpperCase()}
            </div>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-4xl w-full mx-auto p-4 md:p-8">
        <div>
          <h2 className="mb-6 mt-2 text-3xl font-bold text-gray-900 md:text-4xl">General instructions</h2>
          <div className="space-y-8 text-base leading-relaxed text-gray-800">
            <div className="overflow-x-auto">
              <table className="table-plain min-w-[34rem] text-base!">
                <thead>
                  <tr>
                    <th>Section</th>
                    <th className="w-28">Questions</th>
                    {sectional && <th className="w-28">Time</th>}
                    <th>Marks (correct / wrong)</th>
                  </tr>
                </thead>
                <tbody>
                  {sections.map((s) => (
                    <tr key={s.name}>
                      <td>{s.name}</td>
                      <td>{counts.get(s.name) ?? 0}</td>
                      {sectional && <td>{Math.round((s.durationSeconds ?? 0) / 60)} min</td>}
                      <td>{sectionMarks.get(s.name)}</td>
                    </tr>
                  ))}
                  <tr className="font-bold">
                    <td>Total</td>
                    <td>{paper.questions.length}</td>
                    {sectional && <td>{totalMinutes} min</td>}
                    <td>{maxMarks} marks</td>
                  </tr>
                </tbody>
              </table>
            </div>
            {!sectional && (
              <p>
                <strong>Total time: {totalMinutes} minutes.</strong>
              </p>
            )}

            <ol className="list-decimal pl-5 space-y-2">
              {patternInstructions(pattern).map((line, i) => (
                <li key={i}>{line}</li>
              ))}
            </ol>

            <div>
              <p className="font-bold mb-3">
                {pattern.navigation === "linear" ? "The progress panel uses these symbols:" : "The question palette uses these symbols:"}
              </p>
              <ul className="grid sm:grid-cols-2 gap-3">
                {/* One-way papers have no marking for review. */}
                {PALETTE_ORDER.filter((st) => pattern.navigation !== "linear" || st === "answered" || st === "notAnswered" || st === "notVisited").map((st, i) => (
                  <li key={st} className="flex items-center gap-3">
                    <PaletteSymbol status={st} label={i + 1} size="sm" />
                    <span>{PALETTE_LABELS[st]}</span>
                  </li>
                ))}
              </ul>
            </div>

            <form action={startExamAction} className="space-y-6 border-t border-gray-200 pt-8">
              <input type="hidden" name="paperId" value={paper.id} />
              <input type="hidden" name="mode" value="MOCK" />

              {chooseOrder && <SectionOrderPicker orders={orders} />}

              <label className="flex cursor-pointer items-start gap-3.5 rounded-2xl bg-exam-tint p-5">
                <input type="checkbox" name="acceptInstructions" required className="mt-0.5 size-5 shrink-0 accent-exam-primary" />
                <span>
                  I have read and understood the instructions. I agree that the test timer starts as soon as I click{" "}
                  <strong>I am ready to begin</strong>.
                </span>
              </label>

              <div className="flex justify-between items-center gap-3">
                <Link href={`/papers/${paper.id}`} className="btn btn-line">
                  Back
                </Link>
                <button type="submit" className="btn btn-exam btn-lg">
                  I am ready to begin
                </button>
              </div>
            </form>
          </div>
        </div>
      </main>
    </div>
  );
}
