"use client";

// After a test ends, the advisor offers to guide the student through that paper: a dialog the first time the
// result opens (once per test), and a card on the result page that stays. While unanswered questions wait in
// the untimed phase, it offers to try them first or skip them and start.

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { MessageCircle, Sparkles } from "lucide-react";
import { skipUntimedFormAction } from "@/server/actions/untimed";

interface Props {
  attemptId: string;
  paperTitle: string;
  firstName: string;
  /** Unanswered questions still waiting in the untimed phase (0 when the advisor is open). */
  pendingUntimed: number;
  configured: boolean;
  allowance: { left: number; limit: number } | null;
}

const seenKey = (id: string) => `advisor-invite:${id}`;

export function AdvisorInvite({ attemptId, paperTitle, firstName, pendingUntimed, configured, allowance }: Props) {
  const [open, setOpen] = useState(false);
  const first = useRef<HTMLAnchorElement | HTMLButtonElement | null>(null);
  const guideHref = `/results/${attemptId}/advisor?guide=1`;

  // Once per test (remembered in this browser). Storage may be blocked: then it just shows each visit.
  useEffect(() => {
    if (!configured) return;
    let seen = false;
    try {
      seen = window.localStorage.getItem(seenKey(attemptId)) === "1";
    } catch {
      // storage blocked
    }
    if (seen) return;
    const t = setTimeout(() => setOpen(true), 600);
    return () => clearTimeout(t);
  }, [attemptId, configured]);

  const close = () => {
    setOpen(false);
    try {
      window.localStorage.setItem(seenKey(attemptId), "1");
    } catch {
      // storage blocked
    }
  };

  useEffect(() => {
    if (!open) return;
    first.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const remaining = allowance && (
    <p className="text-sm text-gray-600">
      <span className="font-semibold text-gray-900">{allowance.left}</span> of {allowance.limit} advisor chats left today
    </p>
  );

  const actions = (inDialog: boolean) =>
    pendingUntimed > 0 ? (
      <div className="flex flex-col sm:flex-row gap-2">
        <Link
          ref={inDialog ? (el) => void (first.current = el) : undefined}
          href={`/exam/${attemptId}/continue`}
          onClick={inDialog ? close : undefined}
          className="btn btn-exam"
        >
          Try them first
        </Link>
        <form action={skipUntimedFormAction} onSubmit={inDialog ? close : undefined}>
          <input type="hidden" name="attemptId" value={attemptId} />
          <input type="hidden" name="next" value="advisor" />
          <button type="submit" className="btn btn-line w-full">
            Skip them and guide me
          </button>
        </form>
      </div>
    ) : (
      <div className="flex flex-col sm:flex-row gap-2">
        <Link
          ref={inDialog ? (el) => void (first.current = el) : undefined}
          href={guideHref}
          onClick={inDialog ? close : undefined}
          className="btn btn-exam"
        >
          <Sparkles className="w-4 h-4" aria-hidden /> Yes, guide me
        </Link>
        <Link
          href={`/results/${attemptId}/advisor#chat`}
          onClick={inDialog ? close : undefined}
          className="btn btn-line"
        >
          I have a question
        </Link>
      </div>
    );

  const message =
    pendingUntimed > 0
      ? `Your test is done, ${firstName}. Before I guide you through ${paperTitle}, you have ${pendingUntimed} unanswered question${pendingUntimed === 1 ? "" : "s"}. Try them with no time limit, or skip them and I'll start.`
      : `Your test is done, ${firstName}. Shall I guide you through ${paperTitle}? I'll go through every question, your time on each and the answers you changed, then we can talk about anything in it.`;

  return (
    <>
      {/* While questions wait in the untimed phase, the result page's own Continue box is the lasting option. */}
      {pendingUntimed === 0 && (
        <section aria-labelledby="advisor" className="rounded-3xl bg-exam-tint p-6 sm:p-8">
          <h2 id="advisor" className="font-heading text-3xl font-bold text-gray-900">
            Go through it with your advisor
          </h2>
          <p className="mb-5 mt-2 max-w-2xl text-gray-700">{configured ? message : "Your advisor is not switched on yet. The admin needs to add the Anthropic API key."}</p>
          {configured && actions(false)}
          {configured && <div className="mt-4">{remaining}</div>}
        </section>
      )}

      {open && (
        <div className="fixed inset-0 z-50 flex animate-in items-end justify-center bg-black/55 fade-in sm:items-center sm:p-4" onClick={close}>
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="advisor-invite-title"
            className="w-full max-w-lg animate-sheet space-y-5 rounded-t-3xl bg-lift p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] shadow-lift sm:rounded-3xl sm:p-8"
            onClick={(e) => e.stopPropagation()}
          >
            <span className="flex size-14 items-center justify-center rounded-full bg-exam-primary text-white" aria-hidden>
              <MessageCircle className="size-7" />
            </span>
            <h2 id="advisor-invite-title" className="font-heading text-3xl font-bold text-gray-900">
              Want to go through it together?
            </h2>
            <p className="text-gray-700">{message}</p>
            {actions(true)}
            <div className="flex items-center justify-between gap-3">
              {remaining}
              <button type="button" onClick={close} className="btn btn-sm text-gray-700 hover:bg-gray-100">
                Not now
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
