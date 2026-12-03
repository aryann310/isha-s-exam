import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getSession } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { formatDateTime } from "@/lib/admin-format";
import { Badge, Card, PageHeader, btnCls } from "@/components/admin/ui";
import { ChatTranscript } from "@/components/advisor/chat-transcript";
import { getConversation } from "@/server/chat-history";

export const dynamic = "force-dynamic";

/** One student's saved advisor chat, read-only, for admins. */
export default async function AdminChatPage({ params }: { params: Promise<{ userId: string; key: string }> }) {
  const session = await getSession();
  if (!session || session.role !== "ADMIN") redirect("/login");
  const { userId, key } = await params;
  const [convo, student] = await Promise.all([
    getConversation(userId, key),
    prisma.user.findUnique({ where: { id: userId }, select: { name: true, username: true } }),
  ]);
  if (!convo || !student) return notFound();
  const { summary: c, messages } = convo;
  const tokensIn = messages.reduce((t, m) => t + (m.inputTokens ?? 0), 0);
  const tokensOut = messages.reduce((t, m) => t + (m.outputTokens ?? 0), 0);

  return (
    <>
      <PageHeader
        eyebrow={`Advisor chat · ${student.name}${student.username ? ` (@${student.username})` : ""}`}
        title={c.kind === "general" ? "All tests (analytics tab)" : c.title}
        description={`${c.questions} question${c.questions === 1 ? "" : "s"} · ${formatDateTime(c.firstAt)} to ${formatDateTime(c.lastAt)} · ${tokensIn.toLocaleString("en-IN")} input and ${tokensOut.toLocaleString("en-IN")} output tokens`}
        actions={
          <>
            <Link href={`/admin/advisor/chats?student=${userId}`} className={btnCls.secondary}>All chats of {student.name.split(" ")[0]}</Link>
            {c.attemptId && !c.closed && <Link href={`/results/${c.attemptId}/advisor`} className={btnCls.secondary}>Test&apos;s advisor page</Link>}
            <Link href={`/analytics?student=${userId}`} className={btnCls.secondary}>Student&apos;s analytics</Link>
          </>
        }
      />
      <div className="mb-4 flex flex-wrap gap-2">
        {c.testDeleted && <Badge>The test was removed; the chat is kept</Badge>}
        {c.openReports > 0 && <Badge tone="amber">{c.openReports} answer{c.openReports === 1 ? "" : "s"} reported, waiting for a check in AI advisor</Badge>}
      </div>
      {c.closed ? (
        <Card>
          <p className="text-sm text-slate-700">
            This chat is about a surprise test. Its solutions, and the advisor chat that explains them, were removed 24 hours after the test, for students and admins alike.
          </p>
        </Card>
      ) : (
        <div className="max-w-3xl">
          <ChatTranscript messages={messages} studentLabel={student.name.split(" ")[0] || "Student"} admin />
        </div>
      )}
    </>
  );
}
