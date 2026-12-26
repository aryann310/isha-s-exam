import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getSession } from "@/lib/auth/session";
import { BackLink } from "@/components/ui/omr";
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
  const next = continueHref(c);

  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-4 pb-16 pt-4 sm:px-6">
      <BackLink href="/chats">All my chats</BackLink>
      <div className="mb-8 mt-4 flex flex-wrap items-end justify-between gap-5">
        <div>
          <h1 className="font-heading text-4xl font-bold leading-[1.05] text-gray-900">{c.kind === "general" ? "All my tests" : c.title}</h1>
          <p className="mt-2 text-gray-600">
            {c.questions} question{c.questions === 1 ? "" : "s"} · {formatDateTime(c.firstAt)} to {formatDateTime(c.lastAt)}
            {c.testDeleted ? " · this test has been removed" : ""}
          </p>
        </div>
        {next && (
          <Link href={next} className="btn btn-solid">
            Continue this chat
          </Link>
        )}
      </div>

      {c.closed ? (
        <p className="panel p-6 text-gray-700">This chat is about a surprise test. Its solutions, and the advisor chat that explains them, are removed 24 hours after the test.</p>
      ) : (
        <ChatTranscript messages={messages} studentLabel="You" />
      )}
    </main>
  );
}
