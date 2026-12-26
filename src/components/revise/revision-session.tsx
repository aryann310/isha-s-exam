"use client";

// One revision sitting: a question at a time, checked straight away, with its solution and when it comes back.
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Check, X } from "lucide-react";
import { answerRevisionAction, markGuessedAction, type RevisionOutcome } from "@/server/actions/revision";
import { AnswerKeys } from "@/components/exam/answer-keys";
import { HintBox } from "@/components/exam/hint-box";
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
      <div ref={top} className="space-y-6 scroll-mt-4">
        <section className="bg-white border border-gray-200 rounded-2xl p-6 sm:p-8 text-center">
          <h1 className="font-heading text-3xl font-semibold text-gray-900">Revision done</h1>
          <p className="mt-3 text-gray-700">
            <strong className="text-2xl tabular-nums text-gray-900">
              {right} of {answered.length}
            </strong>{" "}
            right this time.
          </p>
          <p className="mt-1 text-sm text-gray-600">Questions you missed come back tomorrow. The others return after a longer gap.</p>
          {timed.length > 0 && (
            <p className="mt-1 text-sm text-gray-600">
              {clock(average((x) => done[x.id].seconds))} a question on average. The exam allows about {clock(average((x) => x.paceSeconds))}.
            </p>
          )}
          <p className="mt-4 text-sm font-semibold text-gray-900">{doneToday >= today.goal ? "Today's set is done." : `${doneToday} of ${today.goal} done today.`}</p>
          <div className="mt-6 flex flex-col sm:flex-row justify-center gap-3">
            {more > 0 && (
              // A plain link: the next questions must be loaded fresh.
              <a href={moreHref} className="inline-flex items-center justify-center bg-gray-900 hover:bg-gray-800 text-white font-semibold px-6 h-11 rounded-lg">
                Revise {Math.min(more, 10)} more &rarr;
              </a>
            )}
            {daily && more === 0 && (
              <a href="/revise/session?extra=1" className="inline-flex items-center justify-center border border-gray-300 bg-white hover:bg-gray-100 text-gray-900 font-semibold px-6 h-11 rounded-lg">
                Do a few more
              </a>
            )}
            <Link href="/revise" className="inline-flex items-center justify-center border border-gray-300 bg-white hover:bg-gray-100 text-gray-900 font-semibold px-6 h-11 rounded-lg">
              Back to Revise
            </Link>
          </div>
        </section>
        <ol className="bg-white border border-gray-200 rounded-2xl divide-y divide-gray-200">
          {questions.map((x) => {
            const d = done[x.id];
            if (!d) return null;
            const ok = d.outcome.isCorrect && !d.guessed;
            return (
              <li key={x.id} className="px-5 py-3 flex items-center justify-between gap-3 text-sm">
                <span className="flex items-center gap-3 min-w-0">
                  {ok ? <Check className="w-4 h-4 shrink-0 text-st-answered" aria-label="Right" /> : <X className="w-4 h-4 shrink-0 text-st-not-answered" aria-label="To redo" />}
                  <span className="min-w-0">
                    <span className="block font-semibold text-gray-900 truncate">{x.topic ?? x.section}</span>
                    <span className="block text-gray-600 truncate">{x.paperTitle}</span>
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
    <div ref={top} data-exam-theme={q.theme} className="space-y-5 scroll-mt-4">
      <AnswerKeys
        options={hidden ? [] : q.options.map((x) => x.key)}
        onPick={(k) => !result && !checking && setChosen(k)}
        onEnter={() => (result ? next() : hidden ? setShown(true) : void check())}
      />
      <div>
        <div className="flex items-center justify-between text-sm text-gray-600">
          <h1 className="font-semibold text-gray-900">
            Question {index + 1} of {questions.length}
          </h1>
          <span className="tabular-nums">{right} right so far</span>
        </div>
        <div className="mt-2 h-1.5 rounded-full bg-gray-200 overflow-hidden" aria-hidden>
          <div className="h-full bg-exam-primary transition-[width]" style={{ width: `${((index + (result ? 1 : 0)) / questions.length) * 100}%` }} />
        </div>
      </div>

      <article className="bg-white border border-gray-200 rounded-2xl p-5 sm:p-8 font-exam">
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-gray-600 pb-4 mb-5 border-b border-gray-200">
          <span className="bg-exam-dark text-white text-xs font-bold px-2 py-1 rounded">{q.examName}</span>
          <span>{q.section}</span>
          {q.topic && <span>· {q.topic}</span>}
          {q.difficulty && <span>· {q.difficulty}</span>}
        </p>
        {q.passage && (
          <div
            key={`passage ${q.id}`}
            tabIndex={0}
            role="region"
            aria-label="Passage"
            className="prose max-w-none text-gray-900 text-[17px] leading-relaxed mb-5 max-h-[45vh] overflow-auto border border-gray-200 bg-gray-50 rounded-xl p-4"
            dangerouslySetInnerHTML={{ __html: renderMarkdownWithMath(q.passage) }}
          />
        )}
        <div className="prose max-w-none text-gray-900 text-[17px] leading-relaxed mb-6 overflow-x-auto" dangerouslySetInnerHTML={{ __html: renderMarkdownWithMath(q.ask) }} />
        {q.hint && !result && <HintBox key={q.id} hint={q.hint} className="mb-6" />}

        {q.typed ? (
          <div className="max-w-sm">
            <label htmlFor="revision-answer" className="block text-sm font-semibold text-gray-700 mb-2">
              Type your answer
            </label>
            <input
              id="revision-answer"
              data-answer-input
              value={chosen}
              disabled={!!result}
              autoComplete="off"
              onChange={(e) => setChosen(e.target.value.replace(/[^0-9a-zA-Z.\-/: ]/g, "").slice(0, 20))}
              className="w-full border-2 border-gray-300 focus:border-exam-primary outline-none rounded-xl px-4 py-3 font-mono text-lg disabled:bg-gray-50"
            />
          </div>
        ) : hidden ? (
          <div className="border border-gray-200 rounded-xl p-5">
            <p className="text-gray-900">You have seen this one before. Work out your answer first, then look at the options.</p>
            <button type="button" onClick={() => setShown(true)} className="mt-4 bg-exam-primary hover:bg-exam-primary-hover text-white font-bold text-sm px-8 h-11 rounded-lg">
              Show options
            </button>
          </div>
        ) : (
          <div key={q.id} role="group" aria-label="Options" className="space-y-3">
            {q.options.map((x) => {
              const picked = chosen === x.key;
              const correct = o?.correctAnswer === x.key;
              const box = o
                ? correct
                  ? "bg-emerald-50 border-emerald-500 text-emerald-950"
                  : picked
                  ? "bg-rose-50 border-rose-500 text-rose-950"
                  : "bg-white border-gray-200 text-gray-600"
                : picked
                ? "bg-exam-tint border-exam-primary text-gray-900"
                : "bg-white border-gray-200 hover:border-gray-400 text-gray-900";
              return (
                <button
                  key={x.key}
                  type="button"
                  data-option={picked || result ? "ready" : "choose"}
                  aria-pressed={picked}
                  disabled={!!result || checking}
                  onClick={() => setChosen(x.key)}
                  className={`w-full flex items-start gap-4 text-left border-2 rounded-xl p-4 transition-colors ${box}`}
                >
                  <span className="shrink-0 w-8 h-8 rounded-lg border-2 border-current flex items-center justify-center font-bold text-sm">{x.key}</span>
                  <span className="pt-1 flex-1 min-w-0">
                    <span dangerouslySetInnerHTML={{ __html: renderMarkdownWithMath(x.text) }} />
                    {o && (correct || picked) && <strong className="block text-xs mt-1">{correct ? (picked ? "Your answer · correct" : "Correct answer") : "Your answer · wrong"}</strong>}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {error && (
          <p role="alert" className="mt-5 text-sm text-st-not-answered">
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
              className="bg-exam-primary hover:bg-exam-primary-hover text-white font-bold text-sm px-8 h-11 rounded-lg disabled:opacity-40"
            >
              {checking ? "Checking…" : "Check answer"}
            </button>
            <span className="hidden md:inline text-xs text-gray-500">{q.typed ? "Enter to check" : `Keys: ${q.options[0]?.key}–${q.options.at(-1)?.key} to choose, Enter to check`}</span>
          </div>
        ) : (
          <div className="mt-6 pt-6 border-t border-gray-200">
            <div ref={verdict} className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <p role="status">
                <strong className={`text-xl ${o!.isCorrect ? "text-st-answered" : "text-st-not-answered"}`}>{o!.isCorrect ? "Right" : "Wrong"}</strong>
                {q.typed && !o!.isCorrect && <span className="text-gray-900"> · answer: {o!.correctAnswer.split("|").join(" or ")}</span>}
                <span className="block text-sm text-gray-600">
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
                  <button type="button" onClick={guessed} className="text-sm font-semibold text-gray-700 underline underline-offset-2 h-11 px-1">
                    I guessed
                  </button>
                )}
                <button type="button" onClick={next} className="bg-exam-primary hover:bg-exam-primary-hover text-white font-bold text-sm px-7 h-11 rounded-lg">
                  {index + 1 < questions.length ? "Next" : "Finish"} &rarr;
                </button>
              </span>
            </div>
            {o!.explanation && (
              <div className="mt-6 bg-exam-tint border border-exam-line rounded-xl p-5">
                <h2 className="font-bold text-exam-dark text-sm mb-2">Solution</h2>
                <div className="prose max-w-none text-gray-900 leading-relaxed overflow-x-auto" dangerouslySetInnerHTML={{ __html: renderMarkdownWithMath(o!.explanation) }} />
              </div>
            )}
          </div>
        )}
      </article>
    </div>
  );
}
