"use client";

// Untimed phase after a mock: only the questions left unanswered, no clock, free movement. Answers are saved in
// the background (same queue as the test) and never change the test score. Finishing opens the solutions.

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { finishUntimedAction, saveUntimedAnswerAction } from "@/server/actions/untimed";
import { useSaveQueue, type SaveJob } from "@/components/exam/use-save-queue";
import { renderMarkdownWithMath } from "@/lib/render-markdown";
import { ExamCalculator } from "@/components/exam/exam-calculator";
import type { ExamTheme } from "@/lib/exam-theme";
import { HintBox } from "@/components/exam/hint-box";
import { ArrowLeft, ArrowRight, Calculator, X } from "lucide-react";
import { optionBox, OptionBody } from "@/components/exam/option";
import { Meter } from "@/components/ui/omr";

export interface UntimedQuestion {
  id: string;
  number: number;
  section: string;
  type: "MCQ" | "TITA";
  text: string;
  options: Record<string, string>;
  marks: { correct: number; incorrect: number };
  hint?: string | null;
}

interface Props {
  attemptId: string;
  theme: ExamTheme;
  paperTitle: string;
  patternLabel: string;
  calculator: boolean;
  questions: UntimedQuestion[];
  initialAnswers: Record<string, string>;
}

const KEYPAD = ["7", "8", "9", "4", "5", "6", "1", "2", "3", "0", ".", "-"];

export function UntimedPhase({ attemptId, theme, paperTitle, patternLabel, calculator, questions, initialAnswers }: Props) {
  const router = useRouter();
  const [answers, setAnswers] = useState<Record<string, string>>(initialAnswers);
  const [current, setCurrent] = useState(() => Math.max(0, questions.findIndex((q) => !initialAnswers[q.id])));
  const q = questions[current];
  const [draft, setDraft] = useState<string | null>(q ? initialAnswers[q.id] ?? null : null);
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const [showCalc, setShowCalc] = useState(false);

  const send = useCallback(
    async (job: SaveJob) => (job.kind === "save" ? saveUntimedAnswerAction(attemptId, job.questionId, job.answer) : ({ ok: true } as const)),
    [attemptId]
  );
  const { enqueue, flush, pending, retrying } = useSaveQueue({
    send,
    onFinished: () => router.replace(`/results/${attemptId}`),
    onRefused: (job, message) => setError(`Your answer to ${job.label} was not saved: ${message}`),
    storageKey: `untimed-unsent:${attemptId}`,
    onRestore: (jobs) =>
      setAnswers((prev) => {
        const next = { ...prev };
        for (const j of jobs) if (j.kind === "save") {
          if (j.answer) next[j.questionId] = j.answer;
          else delete next[j.questionId];
        }
        return next;
      }),
  });

  const goTo = (index: number) => {
    const target = questions[index];
    if (!target) return;
    setCurrent(index);
    setDraft(answers[target.id] ?? null);
  };

  const save = (answer: string | null, advance: boolean) => {
    if (!q || finishing) return;
    setError(null);
    setAnswers((prev) => {
      const next = { ...prev };
      if (answer) next[q.id] = answer;
      else delete next[q.id];
      return next;
    });
    if ((answers[q.id] ?? null) !== answer) {
      enqueue({ kind: "save", key: `save:${q.id}`, label: `Question ${q.number}`, questionId: q.id, answer, markedForReview: false, visitNext: null });
    }
    if (advance) {
      // Next unanswered question after this one (wrapping round), else simply the next one.
      const after = [...questions.slice(current + 1), ...questions.slice(0, current)].find((x) => x.id !== q.id && !answers[x.id]);
      goTo(after ? questions.indexOf(after) : Math.min(current + 1, questions.length - 1));
    } else {
      setDraft(answer);
    }
  };

  const finish = async () => {
    setFinishing(true);
    setError(null);
    if (!(await flush(20_000))) {
      setFinishing(false);
      setError("Some answers are still being saved. Check your internet connection, then try again.");
      return;
    }
    try {
      const res = await finishUntimedAction(attemptId);
      if (!res.ok) throw new Error(res.error);
      router.replace(`/results/${attemptId}`);
    } catch {
      setFinishing(false);
      setError("Could not finish. Check your connection and try again.");
    }
  };

  // Close the confirm dialog with Escape.
  useEffect(() => {
    if (!confirming) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setConfirming(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [confirming]);

  const sections = useMemo(() => {
    const groups: Array<{ name: string; items: Array<{ q: UntimedQuestion; index: number }> }> = [];
    questions.forEach((item, index) => {
      const g = groups.find((x) => x.name === item.section) ?? (groups.push({ name: item.section, items: [] }), groups[groups.length - 1]);
      g.items.push({ q: item, index });
    });
    return groups;
  }, [questions]);

  const answeredCount = questions.filter((x) => answers[x.id]).length;
  const saveStatus = retrying ? "Connection problem, retrying to save…" : pending > 0 ? "Saving…" : "All answers saved";

  if (!q) {
    return (
      <div data-exam-theme={theme} className="flex min-h-dvh flex-col items-center justify-center gap-5 p-6 text-center">
        <p className="font-heading text-3xl font-bold text-gray-900">No questions are left to answer</p>
        <button type="button" onClick={finish} className="btn btn-exam btn-lg">
          See result &amp; solutions
        </button>
      </div>
    );
  }

  const optionKeys = Object.keys(q.options);
  const changed = (answers[q.id] ?? null) !== draft;

  return (
    <div data-exam-theme={theme} className="flex min-h-dvh flex-col bg-background font-exam text-gray-900 lg:h-dvh">
      <header className="flex flex-none items-center justify-between gap-3 bg-exam-dark px-4 py-2.5 text-white md:px-6">
        <div className="min-w-0">
          <h1 className="truncate text-base font-semibold md:text-lg">{paperTitle}</h1>
          <p role="status" className="truncate text-sm text-exam-on-dark">
            {retrying || pending > 0 ? saveStatus : `${patternLabel}, no time limit`}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {calculator && (
            <button type="button" onClick={() => setShowCalc((v) => !v)} className="btn btn-sm btn-ghost-paper max-sm:px-3" aria-label="Calculator">
              <Calculator className="size-4" aria-hidden /> <span className="hidden sm:inline">Calculator</span>
            </button>
          )}
          <button type="button" onClick={() => setConfirming(true)} disabled={finishing} className="btn btn-sm btn-paper">
            {finishing ? "Finishing…" : <>Finish<span className="hidden sm:inline -ml-1"> &amp; see solutions</span></>}
          </button>
        </div>
      </header>

      {error && (
        <div role="alert" className="flex flex-none justify-between gap-3 bg-rose-50 px-4 py-2.5 text-st-not-answered-text md:px-6">
          <span>{error}</span>
          <button type="button" onClick={() => setError(null)} aria-label="Dismiss">
            <X className="size-5" aria-hidden />
          </button>
        </div>
      )}

      <div className="flex flex-1 flex-col lg:min-h-0 lg:flex-row">
        <main className="flex min-w-0 flex-1 flex-col lg:min-h-0">
          <div className="flex-1 overflow-y-auto px-4 pb-10 pt-5 md:px-8 md:pt-7">
            <div className="mx-auto max-w-3xl">
              <p className="mb-7 rounded-2xl bg-exam-tint px-5 py-3.5 text-gray-900">
                Your test score is final. These are the {questions.length} question{questions.length === 1 ? "" : "s"} you left unanswered: take as long as you need. They are shown separately on your result and do not change
                your score. Solutions open when you finish.
              </p>
              <div className="mb-5 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
                <h2 className="font-heading text-2xl font-bold tabular-nums md:text-3xl">Question {q.number}</h2>
                <p className="text-sm text-gray-600">
                  {q.section} · <strong className="text-st-answered-text">+{q.marks.correct}</strong> right, <strong className="text-st-not-answered-text">{q.marks.incorrect}</strong> wrong
                </p>
              </div>
              <div className="prose mb-7 max-w-none overflow-x-auto text-[17px] leading-relaxed text-gray-900" dangerouslySetInnerHTML={{ __html: renderMarkdownWithMath(q.text) }} />
              {q.hint && <HintBox key={q.id} hint={q.hint} className="mb-7" />}
              {q.type === "MCQ" ? (
                <div className="space-y-2.5" role="radiogroup" aria-label="Options">
                  {optionKeys.map((o) => {
                    const state = draft === o ? "picked" : "idle";
                    return (
                      <label key={o} className={`cursor-pointer text-[17px] has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-exam-ink ${optionBox(state)}`}>
                        <input type="radio" name={`q-${q.id}`} checked={draft === o} onChange={() => setDraft(o)} className="sr-only" />
                        <OptionBody letter={o} state={state} html={renderMarkdownWithMath(q.options[o])} />
                      </label>
                    );
                  })}
                </div>
              ) : (
                <div className="max-w-xs space-y-2">
                  <input readOnly value={draft ?? ""} aria-label="Your answer" className="field h-14! font-mono text-xl!" />
                  <div className="grid grid-cols-3 gap-2">
                    {KEYPAD.map((n) => (
                      <button key={n} type="button" onClick={() => setDraft((d) => ((d ?? "").length < 20 ? `${d ?? ""}${n}` : d))} className="h-12 rounded-xl bg-gray-100 text-lg font-semibold hover:bg-gray-200">
                        {n}
                      </button>
                    ))}
                    <button type="button" onClick={() => setDraft((d) => (d ? d.slice(0, -1) || null : null))} className="col-span-2 h-12 rounded-xl bg-gray-100 text-sm font-semibold hover:bg-gray-200">
                      Backspace
                    </button>
                    <button type="button" onClick={() => setDraft(null)} className="h-12 rounded-xl bg-gray-100 text-sm font-semibold hover:bg-gray-200">
                      Clear All
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="sticky bottom-0 z-10 flex flex-none items-center justify-between gap-2 border-t border-gray-200 bg-background px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 md:px-8">
            <div className="flex gap-2">
              <button type="button" onClick={() => goTo(current - 1)} disabled={current === 0} aria-label="Back" className="btn btn-line max-sm:w-11 max-sm:px-0">
                <ArrowLeft className="size-4" aria-hidden /> <span className="hidden sm:inline">Back</span>
              </button>
              <button type="button" onClick={() => save(null, false)} disabled={!answers[q.id] && !draft} className="btn text-gray-900 hover:bg-gray-100 max-sm:px-3">
                Clear<span className="hidden sm:inline -ml-1"> response</span>
              </button>
            </div>
            <div className="flex gap-2">
              <button type="button" onClick={() => goTo(current + 1)} disabled={current >= questions.length - 1} className="btn btn-line max-sm:px-4">
                Skip
              </button>
              <button type="button" onClick={() => save(draft, true)} disabled={!draft || finishing} className="btn btn-exam max-sm:px-4">
                {changed ? "Save & Next" : "Next"} <ArrowRight className="size-4" aria-hidden />
              </button>
            </div>
          </div>
        </main>

        <aside aria-label="Questions" className="flex-none space-y-5 border-t border-gray-200 bg-gray-50 p-5 lg:w-[21rem] lg:overflow-y-auto lg:border-l lg:border-t-0">
          <div className="space-y-3">
            <h2 className="font-heading text-xl font-bold">
              {answeredCount} of {questions.length} answered
            </h2>
            <Meter value={(answeredCount / questions.length) * 100} />
            <p className="text-sm text-gray-600">Pick any question. You can change answers until you finish.</p>
          </div>
          {sections.map((g) => (
            <div key={g.name}>
              {sections.length > 1 && <h3 className="mb-2.5 font-semibold">{g.name}</h3>}
              <div className="grid grid-cols-6 gap-2 sm:grid-cols-10 lg:grid-cols-5">
                {g.items.map(({ q: item, index }) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => goTo(index)}
                    aria-label={`Question ${item.number}${answers[item.id] ? ", answered" : ""}`}
                    aria-current={index === current ? "true" : undefined}
                    className={`mx-auto flex size-11 items-center justify-center rounded-full text-sm font-bold tabular-nums ${
                      answers[item.id] ? "bg-exam-primary text-white" : "border-[1.5px] border-gray-300 text-gray-700 hover:border-gray-500"
                    } ${index === current ? "outline-3 outline-offset-2 outline-exam-ink" : ""}`}
                  >
                    {item.number}
                  </button>
                ))}
              </div>
            </div>
          ))}
          <Link href={`/results/${attemptId}`} className="btn btn-line btn-sm">
            Back to result, finish later
          </Link>
        </aside>
      </div>

      {confirming && (
        <div className="fixed inset-0 z-50 flex animate-in items-end justify-center bg-black/55 fade-in sm:items-center sm:p-4" onClick={() => setConfirming(false)}>
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="finish-title"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md animate-sheet rounded-t-3xl bg-lift p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] shadow-lift sm:rounded-3xl sm:p-8"
          >
            <h2 id="finish-title" className="font-heading text-3xl font-bold">
              Finish the untimed phase?
            </h2>
            <p className="mb-6 mt-2 text-gray-700">
              You answered {answeredCount} of {questions.length}. After finishing you cannot change these answers, and the solutions open.
            </p>
            <div className="flex gap-2.5">
              <button type="button" autoFocus onClick={() => setConfirming(false)} className="btn btn-line flex-1">
                Keep going
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirming(false);
                  void finish();
                }}
                className="btn btn-exam flex-1"
              >
                Finish
              </button>
            </div>
          </div>
        </div>
      )}
      {showCalc && <ExamCalculator onClose={() => setShowCalc(false)} />}
    </div>
  );
}
