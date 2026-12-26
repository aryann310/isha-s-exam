import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, Lock, MessagesSquare } from "lucide-react";
import { getSession } from "@/lib/auth/session";
import { Empty, PageTitle } from "@/components/ui/omr";
import { continueHref, listConversations } from "@/server/chat-history";
import { formatDateTime } from "@/lib/admin-format";

export const dynamic = "force-dynamic";

/** The student's advisor chats: every conversation, saved, to read again any time. */
export default async function ChatsPage() {
  const session = await getSession();
  if (!session) redirect("/login");
  const chats = await listConversations(session.userId as string);

  return (
    <main className="mx-auto w-full max-w-4xl flex-1 space-y-8 px-4 pb-16 pt-10 sm:px-6 sm:pt-14">
      <PageTitle title="Advisor chats">Every conversation with your advisor is saved here. Open one to read it again, or carry on where you left off.</PageTitle>

      {chats.length === 0 ? (
        <Empty
          icon={MessagesSquare}
          title="No chats yet"
          action={
            <Link href="/analytics#advisor-chat" className="btn btn-solid">
              Open My analytics <ArrowRight className="size-4" aria-hidden />
            </Link>
          }
        >
          Talk to your advisor from My analytics, or from a test&apos;s result. Your chats will be kept here.
        </Empty>
      ) : (
        <ul className="divide-y divide-gray-200">
          {chats.map((c) => {
            const next = continueHref(c);
            return (
              <li key={c.key} className="flex flex-col gap-4 py-6 sm:flex-row sm:items-start sm:justify-between sm:gap-8">
                <div className="min-w-0">
                  <h2 className="flex flex-wrap items-center gap-2 text-lg font-semibold text-gray-900">
                    {c.kind === "general" ? "All my tests" : c.title}
                    {c.testDeleted && <span className="chip">Test removed</span>}
                  </h2>
                  <p className="mt-0.5 text-sm text-gray-600">
                    {c.questions} question{c.questions === 1 ? "" : "s"} · last message {formatDateTime(c.lastAt)}
                  </p>
                  {c.closed ? (
                    <p className="mt-2.5 flex items-start gap-2 text-gray-600">
                      <Lock className="mt-1 size-4 shrink-0" aria-hidden />
                      Closed. A surprise test&apos;s solutions, and its advisor chat, are removed 24 hours after the test.
                    </p>
                  ) : (
                    <p className="mt-2.5 line-clamp-2 text-gray-700">
                      <span className="font-semibold text-gray-900">{c.lastRole === "assistant" ? "Advisor: " : "You: "}</span>
                      {c.lastPreview}
                    </p>
                  )}
                </div>
                {!c.closed && (
                  <div className="flex shrink-0 items-center gap-2">
                    <Link href={`/chats/${c.key}`} className="btn btn-line btn-sm">
                      Read
                    </Link>
                    {next && (
                      <Link href={next} className="btn btn-solid btn-sm">
                        Continue
                      </Link>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </main>
  );
}
