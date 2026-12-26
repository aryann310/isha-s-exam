"use client";

import { useState, useTransition } from "react";
import { Check, Sparkles } from "lucide-react";
import { Findings, Focus, H3, Notice, Steps } from "@/components/advisor/parts";
import { generateAdviceAction } from "@/server/actions/advisor";
import type { Advice } from "@/server/advisor";

interface Props {
  scope: string;
  scopeLabel: string;
  studentId: string | null;
  configured: boolean;
  hasTests: boolean;
  initial: { advice: Advice; createdAt: string; stale: boolean } | null;
}

export function AdvicePanel({ scope, scopeLabel, studentId, configured, hasTests, initial }: Props) {
  const [state, setState] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const run = () =>
    start(async () => {
      setError(null);
      try {
        const res = await generateAdviceAction(scope, studentId);
        if (res.ok) setState({ advice: res.advice, createdAt: res.createdAt, stale: false });
        else setError(res.error);
      } catch {
        setError("Could not reach the server. Check your connection and try again.");
      }
    });

  const when = state ? new Date(state.createdAt).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) : null;
  const a = state?.advice;

  return (
    <section aria-labelledby="coach" className="panel p-6 sm:p-9">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-2xl">
          <h2 id="coach" className="font-heading text-3xl font-bold text-gray-900">
            Your coach
          </h2>
          <p className="mt-1.5 text-gray-600">
            AI-written guidance on your mistakes and your next test, based on {scopeLabel === "All tests" ? "all your tests" : `your ${scopeLabel}`}.
            {when && ` Written ${when}.`}
            {state?.stale && " You have finished new tests since then."}
          </p>
        </div>
        {configured && hasTests && (!state || state.stale) && (
          <button type="button" onClick={run} disabled={pending} className="btn btn-solid">
            <Sparkles className="size-4" aria-hidden />
            {pending ? "Writing your advice…" : state ? "Update with my latest tests" : "Get my advice"}
          </button>
        )}
      </div>

      {pending && <Notice>Reading your tests and mistakes. This takes about half a minute.</Notice>}
      {error && <Notice tone="bad">{error}</Notice>}
      {!configured && !a && <Notice>The AI coach is not switched on yet. The admin needs to add the Anthropic API key.</Notice>}
      {configured && !hasTests && !a && <Notice>Finish a test and your coach will review it here.</Notice>}

      {a && (
        <div className="mt-8 space-y-10">
          <div className="max-w-3xl">
            <p className="font-heading text-2xl font-bold leading-snug text-gray-900">{a.headline}</p>
            <p className="mt-2 leading-relaxed text-gray-700">{a.summary}</p>
          </div>
          {a.strengths.length > 0 && (
            <div>
              <H3>What&apos;s working</H3>
              <ul className="space-y-2 text-gray-800">
                {a.strengths.map((x, i) => (
                  <li key={i} className="flex gap-3">
                    <Check className="mt-1 size-4 shrink-0 text-st-answered-text" strokeWidth={3} aria-hidden />
                    {x}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {a.mistakes.length > 0 && (
            <div>
              <H3>Mistakes costing you marks</H3>
              <Findings items={a.mistakes} fixLabel="Fix:" />
            </div>
          )}
          {a.nextTestPlan.length > 0 && (
            <div>
              <H3>Plan for your next test</H3>
              <Steps items={a.nextTestPlan} />
            </div>
          )}
          {a.practiceFocus.length > 0 && (
            <div>
              <H3>Practise before then</H3>
              <Focus items={a.practiceFocus} />
            </div>
          )}
          <p className="text-sm text-gray-600">Written by AI from your test data. Check the solutions for the full working.</p>
        </div>
      )}
    </section>
  );
}
