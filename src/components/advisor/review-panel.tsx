"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { Sparkles } from "lucide-react";
import { Findings, Focus, H3, Notice, Steps } from "@/components/advisor/parts";
import { generateReviewAction } from "@/server/actions/test-advisor";
import type { TestReview } from "@/server/test-advisor";

interface Props {
  attemptId: string;
  configured: boolean;
  canGenerate: boolean;
  /** Start writing the review straight away (the student chose "Yes, guide me"). */
  autoStart?: boolean;
  initial: { review: TestReview; createdAt: string } | null;
}

export function ReviewPanel({ attemptId, configured, canGenerate, autoStart, initial }: Props) {
  const [state, setState] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const r = state?.review;

  const run = () =>
    start(async () => {
      setError(null);
      try {
        const res = await generateReviewAction(attemptId);
        if (res.ok) setState({ review: res.review, createdAt: res.createdAt });
        else setError(res.error);
      } catch {
        setError("Could not reach the server. Check your connection and try again.");
      }
    });

  const started = useRef(false);
  useEffect(() => {
    if (!autoStart || started.current || state || !configured || !canGenerate) return;
    started.current = true;
    run();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoStart]);

  return (
    <section aria-labelledby="review" className="panel p-6 sm:p-9">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-2xl">
          <h2 id="review" className="font-heading text-3xl font-bold text-gray-900">
            Test review
          </h2>
          {!r && (
            <p className="mt-1.5 text-gray-600">
              Your advisor goes through every question, your time on each, the options you clicked and the answers you changed, then tells you what cost you marks and how to do better next time.
            </p>
          )}
        </div>
        {!r && configured && canGenerate && (
          <button type="button" onClick={run} disabled={pending} className="btn btn-exam">
            <Sparkles className="size-4" aria-hidden />
            {pending ? "Reviewing your test…" : "Review my test"}
          </button>
        )}
      </div>
      {pending && <Notice>Going through every question of your test. This takes up to a minute.</Notice>}
      {error && <Notice tone="bad">{error}</Notice>}
      {!configured && !r && <Notice>The advisor is not switched on yet. The admin needs to add the Anthropic API key.</Notice>}

      {r && (
        <div className="mt-6 space-y-10">
          <div className="max-w-3xl">
            <p className="font-heading text-2xl font-bold leading-snug text-gray-900">{r.verdict}</p>
            <p className="mt-2 leading-relaxed text-gray-700">{r.summary}</p>
          </div>
          {r.timeManagement && (
            <div className="max-w-3xl">
              <H3>Your time</H3>
              <p className="leading-relaxed text-gray-700">{r.timeManagement}</p>
            </div>
          )}
          {r.mistakes.length > 0 && (
            <div>
              <H3>Mistakes that cost marks</H3>
              <Findings items={r.mistakes.map((m) => ({ ...m, note: m.questions.length ? `Q${m.questions.join(", Q")}` : undefined }))} fixLabel="Fix:" />
            </div>
          )}
          {r.habits.length > 0 && (
            <div>
              <H3>Habits to change</H3>
              <Findings items={r.habits} fixLabel="Instead:" />
            </div>
          )}
          {r.revisit.length > 0 && (
            <div>
              <H3>Questions to study again</H3>
              <ul className="space-y-5">
                {r.revisit.map((q, i) => (
                  <li key={i} className="flex gap-4">
                    <span className="flex h-9 min-w-9 shrink-0 items-center justify-center rounded-full border-2 border-st-not-answered px-1.5 text-sm font-bold tabular-nums text-st-not-answered-text">
                      <span className="sr-only">Question </span>
                      {q.question}
                    </span>
                    <span>
                      <span className="block text-gray-700">{q.whatWentWrong}</span>
                      <span className="mt-1 block text-gray-900">
                        <strong className="font-semibold">Key idea:</strong> {q.keyIdea}
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {r.nextTestPlan.length > 0 && (
            <div>
              <H3>Plan for your next test</H3>
              <Steps items={r.nextTestPlan} />
            </div>
          )}
          {r.practiceFocus.length > 0 && (
            <div>
              <H3>Practise before then</H3>
              <Focus items={r.practiceFocus} />
            </div>
          )}
          <p className="text-sm text-gray-600">Written by AI from your test record and the official solutions. Ask your advisor below about any point.</p>
        </div>
      )}
    </section>
  );
}
