import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, Lock, MessageCircle, MessagesSquare } from "lucide-react";
import { getSession } from "@/lib/auth/session";
import { SiteHeader } from "@/components/site/site-header";
import { continueHref, listConversations } from "@/server/chat-history";
import { formatDateTime } from "@/lib/admin-format";

export const dynamic = "force-dynamic";

/** The student's advisor chats: every conversation, saved, to read again any time. */
export default async function ChatsPage() {
  const session = await getSession();
  if (!session) redirect("/login");
  const name = (session.username as string) || (session.name as string) || "Student";
  const chats = await listConversations(session.userId as string);

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col">
      <SiteHeader name={name} isAdmin={session.role === "ADMIN"} />
      <main className="flex-1 max-w-3xl w-full mx-auto px-4 sm:px-6 py-10 space-y-6">
        <div>
          <h1 className="font-heading text-3xl sm:text-4xl font-semibold text-gray-900">My advisor chats</h1>
          <p className="text-gray-600 mt-2">Every conversation with your advisor is saved here. Open one to read it again, or carry on where you left off.</p>
        </div>

        {chats.length === 0 ? (
          <div className="bg-white border border-gray-200 rounded-2xl p-8 text-center space-y-3">
            <MessagesSquare className="w-8 h-8 mx-auto text-gray-400" aria-hidden />
            <p className="font-semibold text-gray-900">No chats yet</p>
            <p className="text-sm text-gray-600">Talk to your advisor from My analytics, or from a test&apos;s result. Your chats will be kept here.</p>
            <Link href="/analytics#advisor-chat" className="inline-flex items-center gap-1.5 bg-gray-900 text-white font-semibold text-sm px-4 h-10 rounded-lg">
              Open My analytics <ArrowRight className="w-4 h-4" aria-hidden />
            </Link>
          </div>
        ) : (
          <ul className="space-y-3">
            {chats.map((c) => {
              const next = continueHref(c);
              return (
                <li key={c.key} className="bg-white border border-gray-200 rounded-2xl p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="flex flex-wrap items-center gap-2 font-semibold text-gray-900">
                        <MessageCircle className="w-4 h-4 text-gray-500 shrink-0" aria-hidden />
                        {c.kind === "general" ? "General chat · all my tests" : c.title}
                        {c.testDeleted && <span className="text-xs font-medium text-gray-600 bg-gray-100 px-2 py-0.5 rounded">Test removed</span>}
                      </p>
                      <p className="text-xs text-gray-500 mt-1">
                        {c.questions} question{c.questions === 1 ? "" : "s"} · last message {formatDateTime(c.lastAt)}
                      </p>
                    </div>
                    {!c.closed && (
                      <div className="flex items-center gap-2">
                        <Link href={`/chats/${c.key}`} className="text-sm font-semibold border border-gray-300 hover:bg-gray-100 text-gray-900 px-3.5 h-9 inline-flex items-center rounded-lg">
                          Read
                        </Link>
                        {next && (
                          <Link href={next} className="text-sm font-semibold bg-gray-900 hover:bg-gray-800 text-white px-3.5 h-9 inline-flex items-center rounded-lg">
                            Continue
                          </Link>
                        )}
                      </div>
                    )}
                  </div>
                  {c.closed ? (
                    <p className="mt-3 flex items-start gap-2 text-sm text-gray-600">
                      <Lock className="w-4 h-4 mt-0.5 shrink-0" aria-hidden />
                      Closed: a surprise test&apos;s solutions, and its advisor chat, are removed 24 hours after the test.
                    </p>
                  ) : (
                    <p className="mt-3 text-sm text-gray-700 line-clamp-2">
                      <span className="font-semibold text-gray-900">{c.lastRole === "assistant" ? "Advisor: " : "You: "}</span>
                      {c.lastPreview}
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </main>
    </div>
  );
}
