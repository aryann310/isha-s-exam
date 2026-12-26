"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Flag, Send } from "lucide-react";
import { Notice } from "@/components/advisor/parts";
import { renderMarkdownWithMath } from "@/lib/render-markdown";
import { reportAdvisorMessageAction, requestMoreAdvisorMessagesAction } from "@/server/actions/test-advisor";

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  reported: boolean;
}

interface Props {
  /** Where messages are sent: one test's chat, or the general chat on the analytics tab. */
  endpoint: string;
  /** The advisor's opening words, shown before the first message (not sent to the model, not counted). */
  greeting?: string;
  /** One line under the title. */
  description?: string;
  emptyReadOnly?: string;
  messages: ChatMessage[];
  configured: boolean;
  readOnly: boolean;
  allowance: { limit: number; left: number; requested: boolean } | null;
  suggestions: string[];
}

export function AdvisorChat({ endpoint, greeting, description, emptyReadOnly, messages: initial, configured, readOnly, allowance, suggestions }: Props) {
  const router = useRouter();
  const [messages, setMessages] = useState(initial);
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [requested, setRequested] = useState(allowance?.requested ?? false);
  const [reporting, setReporting] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [, start] = useTransition();
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // Follow a new message, but leave the page where it is when it first opens.
    if (messages !== initial) end.current?.scrollIntoView({ block: "nearest" });
  }, [messages, initial]);

  const left = allowance?.left ?? 0;
  const canSend = configured && !readOnly && !streaming && left > 0;

  const send = async (text: string) => {
    const message = text.trim();
    if (!message || !canSend) return;
    setError(null);
    setInput("");
    setStreaming(true);
    setMessages((m) => [...m, { id: `local-u-${m.length}`, role: "user", content: message, reported: false }, { id: "streaming", role: "assistant", content: "", reported: false }]);
    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message }),
      });
      if (!res.ok || !res.body) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(data.error ?? "The advisor could not answer. Please try again.");
      }
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let acc = "";
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        acc += decoder.decode(value, { stream: true });
        setMessages((m) => m.map((x) => (x.id === "streaming" ? { ...x, content: acc } : x)));
      }
      // Reload from the server: message ids (for Report) and the remaining allowance.
      start(() => router.refresh());
    } catch (err) {
      setMessages((m) => m.filter((x) => x.id !== "streaming"));
      setInput(message);
      setError(err instanceof Error ? err.message : "The advisor could not answer. Please try again.");
    } finally {
      setStreaming(false);
    }
  };

  const report = async (id: string) => {
    const res = await reportAdvisorMessageAction(id, note);
    if (res.ok) {
      setMessages((m) => m.map((x) => (x.id === id ? { ...x, reported: true } : x)));
      setReporting(null);
      setNote("");
    } else setError(res.error);
  };

  const askForMore = async () => {
    const res = await requestMoreAdvisorMessagesAction();
    if (res.ok) setRequested(true);
    else setError(res.error);
  };

  return (
    <section aria-labelledby="chat" className="overflow-hidden rounded-3xl border border-gray-200">
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3 p-6 pb-0 sm:p-9 sm:pb-0">
        <div className="max-w-2xl">
          <h2 id="chat" className="font-heading text-3xl font-bold text-gray-900">
            Talk to your advisor
          </h2>
          <p className="mt-1.5 text-gray-600">
            {description ?? "Ask about any question in this test, your timing, your mistakes or your next test. Answers follow the official solutions."}
          </p>
        </div>
        {allowance && !readOnly && (
          <span className={`chip h-8! px-3.5! text-sm! ${left > 0 ? "" : "bg-amber-100! text-amber-900!"}`}>
            {left} of {allowance.limit} chats left today
          </span>
        )}
      </div>

      <div className="space-y-4 p-6 sm:p-9" aria-live="polite">
        {greeting && !readOnly && configured && <p className="max-w-[92%] rounded-3xl rounded-bl-lg bg-gray-100 px-5 py-3.5 text-gray-900 sm:max-w-[80%]">{greeting}</p>}
        {messages.length === 0 && !readOnly && configured && (
          <div className="flex flex-wrap gap-2">
            {suggestions.map((x) => (
              <button
                key={x}
                type="button"
                disabled={!canSend}
                onClick={() => void send(x)}
                className="rounded-full border border-gray-300 px-4 py-2 text-left text-[15px] font-medium text-gray-900 transition-colors hover:border-exam-primary hover:bg-exam-tint disabled:opacity-50"
              >
                {x}
              </button>
            ))}
          </div>
        )}
        {messages.length === 0 && readOnly && <p className="text-gray-600">{emptyReadOnly ?? "No conversation for this test yet."}</p>}

        {messages.map((m) =>
          m.role === "user" ? (
            <div key={m.id} className="flex justify-end">
              <p className="max-w-[92%] whitespace-pre-wrap break-words rounded-3xl rounded-br-lg bg-exam-primary text-white px-5 py-3 sm:max-w-[80%]">{m.content}</p>
            </div>
          ) : (
            <div key={m.id} className="max-w-[92%] sm:max-w-[80%]">
              <div className="w-fit max-w-full rounded-3xl rounded-bl-lg bg-gray-100 text-gray-900 px-5 py-3.5">
                {m.content ? (
                  <div className="prose max-w-none overflow-x-auto break-words text-gray-900" dangerouslySetInnerHTML={{ __html: renderMarkdownWithMath(m.content) }} />
                ) : (
                  <p role="status" className="flex h-6 items-center gap-1.5">
                    <span className="sr-only">Your advisor is thinking</span>
                    {[0, 1, 2].map((i) => (
                      <span key={i} aria-hidden className="size-2.5 animate-pulse rounded-full bg-gray-500" style={{ animationDelay: `${i * 200}ms` }} />
                    ))}
                  </p>
                )}
              </div>
              {m.id !== "streaming" && !m.id.startsWith("local-") && (
                <div className="ml-2 mt-1.5 text-sm">
                  {m.reported ? (
                    <span className="text-gray-600">Reported. An admin will check this answer.</span>
                  ) : readOnly ? null : reporting === m.id ? (
                    <div className="mt-1 flex flex-col gap-2 sm:flex-row">
                      <label className="sr-only" htmlFor={`note-${m.id}`}>
                        What is wrong with this answer?
                      </label>
                      <input id={`note-${m.id}`} value={note} onChange={(e) => setNote(e.target.value)} placeholder="What is wrong? (optional)" className="field h-10! flex-1" maxLength={500} />
                      <div className="flex gap-2">
                        <button type="button" onClick={() => void report(m.id)} className="btn btn-solid btn-sm">
                          Send report
                        </button>
                        <button type="button" onClick={() => setReporting(null)} className="btn btn-line btn-sm">
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button type="button" onClick={() => setReporting(m.id)} className="inline-flex min-h-8 items-center gap-1.5 text-gray-600 hover:text-gray-900">
                      <Flag className="size-3.5" aria-hidden /> Report this answer
                    </button>
                  )}
                </div>
              )}
            </div>
          )
        )}
        <div ref={end} />

        {error && <Notice tone="bad">{error}</Notice>}
        {!readOnly && !configured && <Notice>The advisor is not switched on yet. The admin needs to add the Anthropic API key.</Notice>}
        {!readOnly && configured && left <= 0 && (
          <Notice tone="careful">
            <span className="flex flex-wrap items-center justify-between gap-3">
              You have no advisor chats left today. They reset at midnight.
              {requested ? (
                <strong className="font-semibold">Request sent to the admin.</strong>
              ) : (
                <button type="button" onClick={() => void askForMore()} className="btn btn-solid btn-sm">
                  Ask the admin for more
                </button>
              )}
            </span>
          </Notice>
        )}
      </div>

      {!readOnly && configured && left > 0 && (
        <form
          className="flex items-end gap-2 border-t border-gray-200 p-3 sm:p-4"
          onSubmit={(e) => {
            e.preventDefault();
            void send(input);
          }}
        >
          <label htmlFor="advisor-input" className="sr-only">
            Your question
          </label>
          <textarea
            id="advisor-input"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                void send(input);
              }
            }}
            rows={1}
            maxLength={1500}
            placeholder="Why is the answer to Q14 C and not B?"
            className="field h-auto! max-h-40 min-h-12 flex-1 resize-none rounded-3xl! py-3 [field-sizing:content]"
          />
          <button type="submit" disabled={!canSend || !input.trim()} aria-label="Send" className="btn btn-exam size-12! px-0!">
            <Send className="size-5" aria-hidden />
          </button>
        </form>
      )}
    </section>
  );
}
