// A saved advisor conversation, read-only: the student's questions and the advisor's answers with their dates.
// Used on the student's chat history (/chats/…) and the admin's (/admin/advisor/chats/…). Server component.
import { Flag } from "lucide-react";
import { renderMarkdownWithMath } from "@/lib/render-markdown";
import type { TranscriptMessage } from "@/server/chat-history";

const dayFmt = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", weekday: "short", day: "numeric", month: "short", year: "numeric" });
const timeFmt = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit" });

export function ChatTranscript({ messages, studentLabel, admin = false }: { messages: TranscriptMessage[]; studentLabel: string; admin?: boolean }) {
  const days = messages.map((m) => dayFmt.format(m.createdAt));
  return (
    <ol className="space-y-4">
      {messages.map((m, i) => {
        const day = days[i];
        const showDay = i === 0 || day !== days[i - 1];
        const mine = m.role === "user";
        return (
          <li key={m.id}>
            {showDay && (
              <div className="flex items-center gap-3 my-5">
                <span className="h-px flex-1 bg-gray-200" />
                <span className="text-sm font-semibold text-gray-600">{day}</span>
                <span className="h-px flex-1 bg-gray-200" />
              </div>
            )}
            <div className={`flex ${mine ? "justify-end" : "justify-start"}`}>
              <div
                className={`max-w-[92%] px-5 py-3.5 sm:max-w-[80%] ${mine ? "rounded-3xl rounded-br-lg bg-exam-primary text-white" : "rounded-3xl rounded-bl-lg bg-gray-100 text-gray-900"}`}
              >
                <p className={`mb-1 text-sm ${mine ? "text-white/85" : "text-gray-600"}`}>
                  {mine ? studentLabel : "Advisor"} · {timeFmt.format(m.createdAt)}
                </p>
                {mine ? (
                  <p className="whitespace-pre-line break-words">{m.content}</p>
                ) : (
                  <div className="prose max-w-none text-gray-900 break-words" dangerouslySetInnerHTML={{ __html: renderMarkdownWithMath(m.content) }} />
                )}
                {m.reported && (
                  <p className="mt-2 flex items-start gap-1.5 rounded-xl bg-amber-100 px-3 py-2 text-sm text-amber-900">
                    <Flag className="w-3.5 h-3.5 mt-0.5 shrink-0" aria-hidden />
                    <span>
                      Reported as a possible mistake{m.reportNote ? `: “${m.reportNote}”` : ""}
                      {m.reviewedAt ? " · checked by an admin" : " · waiting for an admin"}
                    </span>
                  </p>
                )}
                {admin && !mine && (m.inputTokens || m.outputTokens) ? (
                  <p className="mt-1.5 text-xs text-gray-600 tabular-nums">
                    {m.inputTokens?.toLocaleString("en-IN")} in · {m.outputTokens?.toLocaleString("en-IN")} out tokens
                  </p>
                ) : null}
              </div>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
