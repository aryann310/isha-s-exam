import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getSession } from "@/lib/auth/session";
import { SiteHeader } from "@/components/site/site-header";
import { ChatTranscript } from "@/components/advisor/chat-transcript";
import { continueHref, getConversation } from "@/server/chat-history";
import { formatDateTime } from "@/lib/admin-format";

export const dynamic = "force-dynamic";

/** One saved advisor chat, read-only, with a link to carry on chatting. */
export default async function ChatPage({ params }: { params: Promise<{ key: string }> }) {
  const session = await getSession();
  if (!session) redirect("/login");
  const { key } = await params;
  const convo = await getConversation(session.userId as string, key);
  if (!convo) return notFound();
  const { summary: c, messages } = convo;
  const name = (session.username as string) || (session.name as string) || "Student";
  const next = continueHref(c);

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col">
      <SiteHeader name={name} isAdmin={session.role === "ADMIN"} back={{ href: "/chats", label: "All my chats" }} />
      <main className="flex-1 max-w-3xl w-full mx-auto px-4 sm:px-6 py-10 space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-sm text-gray-600">Advisor chat{c.testDeleted ? " · this test has been removed" : ""}</p>
            <h1 className="font-heading text-3xl font-semibold text-gray-900">{c.kind === "general" ? "All my tests" : c.title}</h1>
            <p className="text-sm text-gray-600 mt-1">
              {c.questions} question{c.questions === 1 ? "" : "s"} · {formatDateTime(c.firstAt)} to {formatDateTime(c.lastAt)}
            </p>
          </div>
          {next && (
            <Link href={next} className="text-sm font-semibold bg-gray-900 hover:bg-gray-800 text-white px-4 h-10 inline-flex items-center rounded-lg">
              Continue this chat
            </Link>
          )}
        </div>

        {c.closed ? (
          <div className="bg-white border border-gray-200 rounded-2xl p-6 text-gray-700">
            This chat is about a surprise test. Its solutions, and the advisor chat that explains them, are removed 24 hours after the test.
          </div>
        ) : (
          <ChatTranscript messages={messages} studentLabel="You" />
        )}
      </main>
    </div>
  );
}
