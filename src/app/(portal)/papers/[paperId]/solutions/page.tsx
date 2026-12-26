import { getSession } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { notFound, redirect } from "next/navigation";
import { SolutionClient } from "@/components/exam/solution-client";
import { themeForPaper } from "@/lib/exam-theme";
import { getPattern } from "@/lib/exam-patterns";
import { isPaperExpired, isPaperClosed, timeLeft } from "@/server/paper-expiry";
import { BackLink } from "@/components/ui/omr";
import { ExamBadge } from "@/components/site/exam-badge";
import { isSurprisePaper } from "@/lib/surprise";
import { SurpriseExpired } from "@/components/site/surprise-expired";

export const dynamic = "force-dynamic";

/** Solutions of a closed paper, open to every student whether or not they took it. */
export default async function PaperSolutionsPage({ params }: { params: Promise<{ paperId: string }> }) {
  const session = await getSession();
  if (!session) redirect("/login");
  const { paperId } = await params;
  const isAdmin = session.role === "ADMIN";
  const userId = session.userId as string;

  const paper = await prisma.paper.findFirst({
    where: { id: paperId, ...(isAdmin ? {} : { isActive: true, exam: { isActive: true } }) },
    include: { exam: true, questions: { orderBy: [{ questionNumber: "asc" }, { id: "asc" }] } },
  });
  if (!paper) return notFound();
  if (!isAdmin && isPaperExpired(paper)) return notFound();
  // A closed surprise test keeps results only: its solutions are removed for everyone.
  if (isSurprisePaper(paper) && isPaperClosed(paper)) {
    return <SurpriseExpired title={paper.title} />;
  }

  const mine = await prisma.attempt.findMany({
    where: { userId, paperId: paper.id },
    orderBy: { startedAt: "desc" },
    select: { id: true, status: true },
  });
  // A test still running is finished first; a student who took it sees their own answers marked.
  const running = mine.find((a) => a.status === "IN_PROGRESS");
  if (running) redirect(`/exam/${running.id}`);
  const finished = mine[0];
  if (finished) redirect(`/solutions/${finished.id}`);
  // Open papers keep their answers secret until the test is taken.
  if (!isPaperClosed(paper) && !isAdmin) redirect(`/papers/${paper.id}`);

  const theme = themeForPaper(paper, paper.exam.name);
  const surprise = paper.examPattern === "SURPRISE";
  const back = surprise ? { href: "/surprise", label: "Surprise Test" } : { href: `/exams/${paper.exam.slug}`, label: `${paper.exam.name} papers` };

  return (
    <main data-exam-theme={theme} className="mx-auto w-full max-w-4xl flex-1 px-4 pb-16 pt-4 sm:px-6">
      <BackLink href={back.href}>{back.label}</BackLink>
      <div className="mb-8 mt-4 space-y-3">
        <ExamBadge theme={theme}>{getPattern(paper.examPattern).label}</ExamBadge>
        <h1 className="font-heading text-4xl font-bold leading-[1.05] text-gray-900 sm:text-5xl">Solutions</h1>
        <p className="text-lg text-gray-600">{paper.title}</p>
        <p className="text-gray-600">
          This test is closed, so it can no longer be taken. Every question is shown with its answer and a worked solution.
          {paper.deleteAt ? ` It will be removed in ${timeLeft(paper.deleteAt)}.` : ""}
        </p>
      </div>
      <SolutionClient questions={paper.questions} answers={[]} viewOnly />
    </main>
  );
}
