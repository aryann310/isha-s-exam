// A saved advisor conversation, read-only: the student's questions and the advisor's answers with their dates.
// Used on the student's chat history (/chats/…) and the admin's (/admin/advisor/chats/…). Server component.
import { Flag, MessageCircle } from "lucide-react";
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
                <span className="text-xs font-semibold text-gray-500">{day}</span>
                <span className="h-px flex-1 bg-gray-200" />
              </div>
            )}
            <div className={`flex ${mine ? "justify-end" : "justify-start"}`}>
              <div
                className={`max-w-[92%] sm:max-w-[80%] rounded-2xl px-4 py-3 ${
                  mine ? "bg-gray-900 text-white rounded-br-md" : "bg-white border border-gray-200 text-gray-900 rounded-bl-md"
                }`}
              >
                <p className={`flex items-center gap-1.5 text-xs font-semibold mb-1 ${mine ? "text-white/70" : "text-gray-500"}`}>
                  {!mine && <MessageCircle className="w-3.5 h-3.5" aria-hidden />}
                  {mine ? studentLabel : "Advisor"} · {timeFmt.format(m.createdAt)}
                </p>
                {mine ? (
                  <p className="text-sm whitespace-pre-line break-words">{m.content}</p>
                ) : (
                  <div className="prose prose-sm max-w-none text-gray-900 break-words" dangerouslySetInnerHTML={{ __html: renderMarkdownWithMath(m.content) }} />
                )}
                {m.reported && (
                  <p className="mt-2 flex items-start gap-1.5 text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5">
                    <Flag className="w-3.5 h-3.5 mt-0.5 shrink-0" aria-hidden />
                    <span>
                      Reported as a possible mistake{m.reportNote ? `: “${m.reportNote}”` : ""}
                      {m.reviewedAt ? " · checked by an admin" : " · waiting for an admin"}
                    </span>
                  </p>
                )}
                {admin && !mine && (m.inputTokens || m.outputTokens) ? (
                  <p className="mt-1.5 text-[11px] text-gray-400 tabular-nums">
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
