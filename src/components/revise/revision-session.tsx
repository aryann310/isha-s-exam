"use client";

// One revision sitting: a question at a time, checked straight away, with its solution and when it comes back.
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, Check, X } from "lucide-react";
import { answerRevisionAction, markGuessedAction, type RevisionOutcome } from "@/server/actions/revision";
import { AnswerKeys } from "@/components/exam/answer-keys";
import { HintBox } from "@/components/exam/hint-box";
import { checkedState, optionBox, OptionBody, type OptionState } from "@/components/exam/option";
import { BubbleRow } from "@/components/ui/omr";
import { renderMarkdownWithMath } from "@/lib/render-markdown";
import { inDays } from "@/lib/revision";
import type { ExamTheme } from "@/lib/exam-theme";

export interface RevisionQuestion {
  id: string;
  theme: ExamTheme;
  examName: string;
  paperTitle: string;
  section: string;
  topic: string | null;
  difficulty: string | null;
  typed: boolean;
  /** A long passage, shown in its own scrolling box above the question. */
  passage: string | null;
  ask: string;
  /** Seen before: work it out first, then look at the options. */
  hideOptions: boolean;
  /** Time the exam allows for a question, on average. */
  paceSeconds: number;
  options: Array<{ key: string; text: string }>;
  hint: string | null;
}

interface Done {
  outcome: RevisionOutcome;
  chosen: string;
  guessed: boolean;
  seconds: number;
}

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s) % 60).padStart(2, "0")}`;

export function RevisionSession(props: { questions: RevisionQuestion[]; moreHref: string; more: number; daily: boolean; today: { done: number; goal: number } }) {
  // Fixed for this sitting: answering changes what is due, so a page refresh in the background must not reshuffle it.
  const [{ questions, moreHref, more, daily, today }] = useState(props);
  const [index, setIndex] = useState(0);
  const [chosen, setChosen] = useState("");
  const [done, setDone] = useState<Record<string, Done>>({});
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [shown, setShown] = useState(false);
  const shownAt = useRef(0);
  const top = useRef<HTMLDivElement>(null);

  const finished = index >= questions.length;
  const q = questions[Math.min(index, questions.length - 1)];
  const result = finished ? null : done[q.id] ?? null;
  const answered = Object.values(done);
  // The verdict sits under the options: bring it on screen, with the start of the solution.
  const verdict = useRef<HTMLDivElement>(null);
  const checked = !!result;
  useEffect(() => {
    if (checked) verdict.current?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [checked, index]);
  useEffect(() => {
    shownAt.current = Date.now();
    // The next question, or the summary, starts at its top.
    if (index > 0) top.current?.scrollIntoView({ block: "start" });
  }, [index]);
  const hidden = !finished && q.hideOptions && !shown && !result;
  const right = answered.filter((d) => d.outcome.isCorrect && !d.guessed).length;

  const check = async () => {
    if (!chosen.trim() || checking || result) return;
    const seconds = (Date.now() - shownAt.current) / 1000;
    setChecking(true);
    setError(null);
    try {
      const res = await answerRevisionAction(q.id, chosen);
      if (res.ok) setDone((d) => ({ ...d, [q.id]: { outcome: res, chosen, guessed: false, seconds } }));
      else setError(res.error);
    } catch {
      setError("Could not check your answer. Check your connection and try again.");
    } finally {
      setChecking(false);
    }
  };
  const next = () => {
    setIndex((i) => i + 1);
    setChosen("");
    setShown(false);
    setError(null);
  };
  const guessed = async () => {
    const id = q.id;
    try {
      if ((await markGuessedAction(id)).ok) setDone((d) => ({ ...d, [id]: { ...d[id], guessed: true } }));
    } catch {
      setError("Could not save that. Check your connection.");
    }
  };

  if (finished) {
    // Breaks are left out of the average.
    const timed = questions.filter((x) => done[x.id] && done[x.id].seconds < 600);
    const average = (f: (x: RevisionQuestion) => number) => timed.reduce((sum, x) => sum + f(x), 0) / Math.max(1, timed.length);
    const doneToday = today.done + answered.length;
    return (
      <div ref={top} className="scroll-mt-24 space-y-10">
        <section className="rounded-3xl bg-exam-dark p-7 text-white sm:p-10">
          <h1 className="text-lg text-exam-on-dark">Revision done</h1>
          <p className="mt-1 font-heading text-6xl font-extrabold leading-none tabular-nums sm:text-8xl">
            {right} <span className="text-3xl font-bold text-exam-on-dark sm:text-4xl">of {answered.length} right</span>
          </p>
          <BubbleRow total={answered.length} done={right} size="size-7 sm:size-9" className="mt-7 gap-2.5! text-exam-pop" />
          <p className="mt-7 max-w-xl leading-relaxed text-exam-on-dark">
            Questions you missed come back tomorrow. The others return after a longer gap.
            {timed.length > 0 && ` You took ${clock(average((x) => done[x.id].seconds))} a question on average; the exam allows about ${clock(average((x) => x.paceSeconds))}.`}
          </p>
          <p className="mt-4 font-semibold">{doneToday >= today.goal ? "Today's set is done." : `${doneToday} of ${today.goal} done today.`}</p>
          <div className="mt-6 flex flex-wrap gap-3">
            {more > 0 && (
              // A plain link: the next questions must be loaded fresh.
              <a href={moreHref} className="btn btn-paper">
                Revise {Math.min(more, 10)} more <ArrowRight className="size-4" aria-hidden />
              </a>
            )}
            {daily && more === 0 && (
              <a href="/revise/session?extra=1" className="btn btn-paper">
                Do a few more
              </a>
            )}
            <Link href="/revise" className="btn btn-ghost-paper">
              Back to Revise
            </Link>
          </div>
        </section>
        <ol className="divide-y divide-gray-200">
          {questions.map((x) => {
            const d = done[x.id];
            if (!d) return null;
            const ok = d.outcome.isCorrect && !d.guessed;
            return (
              <li key={x.id} className="flex items-center justify-between gap-4 py-3.5">
                <span className="flex min-w-0 items-center gap-4">
                  <span className={`flex size-8 shrink-0 items-center justify-center rounded-full ${ok ? "bg-st-answered text-white" : "border-2 border-st-not-answered text-st-not-answered-text"}`}>
                    {ok ? <Check className="size-4" strokeWidth={3} aria-label="Right" /> : <X className="size-4" strokeWidth={3} aria-label="To redo" />}
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate font-semibold text-gray-900">{x.topic ?? x.section}</span>
                    <span className="block truncate text-sm text-gray-600">{x.paperTitle}</span>
                  </span>
                </span>
                <span className="shrink-0 text-gray-600">{d.outcome.learned && ok ? "Learned" : `Back ${inDays(d.guessed ? 1 : d.outcome.days)}`}</span>
              </li>
            );
          })}
        </ol>
      </div>
    );
  }

  const o = result?.outcome;
  return (
    <div ref={top} data-exam-theme={q.theme} className="scroll-mt-24 space-y-7">
      <AnswerKeys
        options={hidden ? [] : q.options.map((x) => x.key)}
        onPick={(k) => !result && !checking && setChosen(k)}
        onEnter={() => (result ? next() : hidden ? setShown(true) : void check())}
      />
      <div>
        <div className="flex items-baseline justify-between gap-4 text-gray-600">
          <h1 className="font-heading text-2xl font-bold tabular-nums text-gray-900">
            Question {index + 1} <span className="text-gray-500">of {questions.length}</span>
          </h1>
          <span className="tabular-nums">{right} right so far</span>
        </div>
        {/* One bubble a question: filled if right, crossed if it comes back tomorrow. */}
        <ol className="mt-3 flex flex-wrap gap-2" aria-hidden>
          {questions.map((x, i) => {
            const d = done[x.id];
            const ok = d && d.outcome.isCorrect && !d.guessed;
            return (
              <li
                key={x.id}
                className={`flex size-6 items-center justify-center rounded-full ${
                  ok ? "bubble-filled bg-st-answered text-white" : d ? "border-2 border-st-not-answered text-st-not-answered-text" : i === index ? "border-[3px] border-exam-primary" : "border-[1.5px] border-gray-300"
                }`}
              >
                {ok ? <Check className="size-3.5" strokeWidth={3.5} /> : d ? <X className="size-3" strokeWidth={3.5} /> : null}
              </li>
            );
          })}
        </ol>
      </div>

      <article key={q.id} className="animate-rise font-exam">
        <p className="mb-5 flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-gray-600">
          <span className="rounded-full bg-exam-dark px-2.5 py-1 text-xs font-bold text-white">{q.examName}</span>
          {[q.section, q.topic, q.difficulty].filter(Boolean).join(" · ")}
        </p>
        {q.passage && (
          <div
            key={`passage ${q.id}`}
            tabIndex={0}
            role="region"
            aria-label="Passage"
            className="prose max-w-none text-gray-900 text-[17px] leading-relaxed mb-6 max-h-[45vh] overflow-auto rounded-2xl bg-gray-50 p-5"
            dangerouslySetInnerHTML={{ __html: renderMarkdownWithMath(q.passage) }}
          />
        )}
        <div className="prose max-w-none text-gray-900 text-[17px] leading-relaxed mb-6 overflow-x-auto" dangerouslySetInnerHTML={{ __html: renderMarkdownWithMath(q.ask) }} />
        {q.hint && !result && <HintBox key={q.id} hint={q.hint} className="mb-6" />}

        {q.typed ? (
          <div className="max-w-sm">
            <label htmlFor="revision-answer" className="mb-2 block font-semibold text-gray-900">
              Type your answer
            </label>
            <input
              id="revision-answer"
              data-answer-input
              value={chosen}
              disabled={!!result}
              autoComplete="off"
              onChange={(e) => setChosen(e.target.value.replace(/[^0-9a-zA-Z.\-/: ]/g, "").slice(0, 20))}
              className="field h-14! font-mono text-xl! disabled:bg-gray-50"
            />
          </div>
        ) : hidden ? (
          <div className="rounded-3xl bg-exam-tint p-6">
            <p className="text-gray-900">You have seen this one before. Work out your answer first, then look at the options.</p>
            <button type="button" onClick={() => setShown(true)} className="btn btn-exam mt-4">
              Show options
            </button>
          </div>
        ) : (
          <div key={q.id} role="group" aria-label="Options" className="space-y-3">
            {q.options.map((x) => {
              const picked = chosen === x.key;
              const correct = o?.correctAnswer === x.key;
              const state: OptionState = o ? checkedState(correct, picked) : picked ? "picked" : "idle";
              return (
                <button
                  key={x.key}
                  type="button"
                  data-option={picked || result ? "ready" : "choose"}
                  aria-pressed={picked}
                  disabled={!!result || checking}
                  onClick={() => setChosen(x.key)}
                  className={optionBox(state)}
                >
                  <OptionBody
                    letter={x.key}
                    state={state}
                    html={renderMarkdownWithMath(x.text)}
                    note={o ? (correct ? (picked ? "Your answer, correct" : "Correct answer") : picked ? "Your answer, wrong" : null) : null}
                  />
                </button>
              );
            })}
          </div>
        )}

        {error && (
          <p role="alert" className="mt-5 text-st-not-answered-text">
            {error}{" "}
            {!result && (
              <button type="button" onClick={next} className="font-semibold underline underline-offset-2">
                Skip this question
              </button>
            )}
          </p>
        )}

        {hidden ? null : !result ? (
          <div className="mt-6 flex flex-wrap items-center gap-4">
            <button
              type="button"
              onClick={check}
              disabled={!chosen.trim() || checking}
              className="btn btn-exam btn-lg"
            >
              {checking ? "Checking…" : "Check answer"}
            </button>
            <span className="hidden text-sm text-gray-600 md:inline">{q.typed ? "Enter to check" : `Keys: ${q.options[0]?.key}–${q.options.at(-1)?.key} to choose, Enter to check`}</span>
          </div>
        ) : (
          <div className="mt-6">
            <div ref={verdict} className={`flex flex-col justify-between gap-5 rounded-3xl p-5 sm:flex-row sm:items-center sm:p-6 ${o!.isCorrect ? "bg-emerald-50" : "bg-rose-50"}`}>
              <p role="status">
                <strong className={`font-heading text-2xl font-bold ${o!.isCorrect ? "text-st-answered-text" : "text-st-not-answered-text"}`}>{o!.isCorrect ? "Right" : "Wrong"}</strong>
                {q.typed && !o!.isCorrect && <span className="text-gray-900"> · answer: {o!.correctAnswer.split("|").join(" or ")}</span>}
                <span className="mt-0.5 block text-gray-700">
                  {result.guessed
                    ? "Marked as a guess. It comes back tomorrow."
                    : o!.learned
                    ? `Learned. One last check ${inDays(o!.days)}.`
                    : `This question comes back ${inDays(o!.days)}.`}{" "}
                  You took {clock(result.seconds)}; the exam allows about {clock(q.paceSeconds)}.
                </span>
              </p>
              <span className="flex items-center gap-3">
                {o!.isCorrect && !result.guessed && (
                  <button type="button" onClick={guessed} className="btn text-gray-900 hover:bg-black/5 dark:hover:bg-white/10">
                    I guessed
                  </button>
                )}
                <button type="button" onClick={next} className="btn btn-exam">
                  {index + 1 < questions.length ? "Next" : "Finish"} <ArrowRight className="size-4" aria-hidden />
                </button>
              </span>
            </div>
            {o!.explanation && (
              <div className="mt-4 rounded-3xl bg-exam-tint p-5 sm:p-6">
                <h2 className="mb-2 font-semibold text-exam-ink">Solution</h2>
                <div className="prose max-w-none text-gray-900 leading-relaxed overflow-x-auto" dangerouslySetInnerHTML={{ __html: renderMarkdownWithMath(o!.explanation) }} />
              </div>
            )}
          </div>
        )}
      </article>
    </div>
  );
}
