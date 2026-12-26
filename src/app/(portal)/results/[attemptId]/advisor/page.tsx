import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getSession } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { ArrowRight, Lock } from "lucide-react";
import { BackLink, Empty } from "@/components/ui/omr";
import { ReviewPanel } from "@/components/advisor/review-panel";
import { AdvisorChat } from "@/components/advisor/advisor-chat";
import { loadAttemptContext } from "@/server/attempts";
import { advisorConfigured, chatAllowance, getStoredReview, loadTestContext } from "@/server/test-advisor";
import { SurpriseExpired } from "@/components/site/surprise-expired";

export const dynamic = "force-dynamic";
// The review can take up to a minute to write.
export const maxDuration = 120;

const SUGGESTIONS = [
  "Which mistakes cost me the most marks?",
  "Explain my first wrong answer step by step.",
  "Where did I waste time in this test?",
  "Which answers look like guesses?",
  "What should I do differently in my next test?",
];

export default async function AdvisorPage({
  params,
  searchParams,
}: {
  params: Promise<{ attemptId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const guide = (await searchParams).guide === "1";
  const session = await getSession();
  if (!session) redirect("/login");
  const { attemptId } = await params;
  const isAdmin = session.role === "ADMIN";

  // Closes the test first if its time ran out while the candidate was away.
  await loadAttemptContext(attemptId, session);
  const ctx = await loadTestContext(attemptId);
  if (!ctx) {
    const running = await prisma.attempt.findFirst({ where: { id: attemptId, userId: session.userId as string }, select: { id: true } });
    if (running) redirect(`/exam/${attemptId}`);
    return notFound();
  }
  const own = ctx.userId === session.userId;
  if (!own && !isAdmin) return notFound();
  if (ctx.reviewOver) {
    return <SurpriseExpired title={ctx.paperTitle} resultHref={`/results/${attemptId}`} />;
  }

  const firstName = ((session.name as string) || (session.username as string) || "").split(" ")[0] || "there";
  const back = <BackLink href={`/results/${attemptId}`}>Back to result</BackLink>;

  if (!ctx.unlocked && !isAdmin) {
    return (
      <main className="mx-auto w-full max-w-3xl flex-1 space-y-6 px-4 pb-16 pt-4 sm:px-6">
        {back}
        <Empty
          icon={Lock}
          title="Your advisor opens after the untimed phase"
          action={
            <Link href={`/results/${attemptId}`} className="btn btn-solid">
              Back to result
            </Link>
          }
        >
          Finish your unanswered questions (or skip them) first. Then your advisor can go through every answer with you.
        </Empty>
      </main>
    );
  }

  const [stored, messages, allowance, student] = await Promise.all([
    getStoredReview(ctx.userId, attemptId),
    prisma.coachMessage.findMany({ where: { attemptId }, orderBy: { createdAt: "asc" }, select: { id: true, role: true, content: true, reported: true } }),
    own ? chatAllowance(ctx.userId) : Promise.resolve(null),
    own ? Promise.resolve(null) : prisma.user.findUnique({ where: { id: ctx.userId }, select: { name: true, username: true } }),
  ]);
  const configured = advisorConfigured();
  const last = messages[messages.length - 1];

  return (
    <main className="mx-auto w-full max-w-4xl flex-1 space-y-8 px-4 pb-16 pt-4 sm:px-6">
        <div>
          {back}
          <h1 className="mt-4 font-heading text-4xl font-bold leading-[1.05] text-gray-900 sm:text-5xl">Your advisor</h1>
          <p className="mt-3 text-lg text-gray-600">
            {ctx.examName} · {ctx.paperTitle}
            {student ? ` · ${student.name || student.username}` : ""}
          </p>
          {!ctx.hasActivity && (
            <p className="mt-2 text-gray-600">This test was taken before activity tracking started, so the advisor can see your answers but not your time per question or clicks.</p>
          )}
        </div>

        <ReviewPanel
          attemptId={attemptId}
          configured={configured}
          canGenerate={own || isAdmin}
          autoStart={guide && own}
          initial={stored ? { review: stored.review, createdAt: stored.createdAt.toISOString() } : null}
        />

        <AdvisorChat
          key={last?.id ?? "empty"}
          endpoint={`/api/advisor/${attemptId}/chat`}
          greeting={`Hi ${firstName}! I have your whole ${ctx.paperTitle} test in front of me: every question, the official solutions${ctx.hasActivity ? ", your time on each question and every answer you changed" : " and your answers"}. Ask me about any question, or pick one of these to start.`}
          messages={messages.map((m) => ({ id: m.id, role: m.role === "assistant" ? "assistant" : "user", content: m.content, reported: m.reported }))}
          configured={configured}
          readOnly={!own}
          allowance={allowance ? { limit: allowance.limit, left: allowance.left, requested: !!allowance.requestedAt } : null}
          suggestions={SUGGESTIONS}
        />
        <p className="text-right">
          <Link href={own ? "/chats" : `/admin/advisor/chats?student=${ctx.userId}`} className="btn btn-sm text-gray-900 hover:bg-gray-100">
            {own ? "All my saved chats" : "All chats of this student"} <ArrowRight className="size-4" aria-hidden />
          </Link>
        </p>
    </main>
  );
}
