"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { useRouter } from "next/navigation";
import type { Attempt, Paper, Question, AttemptAnswer } from "@prisma/client";
import { saveAnswerAction, submitExamAction } from "@/server/actions/engine";
import { renderMarkdownWithMath } from "@/lib/render-markdown";
import { parseQuestionOptions } from "@/lib/parse-markdown-questions";
import { isAnswerCorrect, marksFor } from "@/lib/exam-patterns";
import type { ExamTheme } from "@/lib/exam-theme";
import { ArrowLeft, ArrowRight, Check, LayoutGrid, LogOut, X } from "lucide-react";
import { HintBox } from "@/components/exam/hint-box";
import { AnswerKeys } from "@/components/exam/answer-keys";
import { checkedState, optionBox, OptionBody, type OptionState } from "@/components/exam/option";
import { Meter } from "@/components/ui/omr";

type OptionType = { [key: string]: string };

/** Where to open the paper: the next unanswered question after the last one answered (the first question if new). */
function resumeIndex(questions: Question[], answers: AttemptAnswer[]): number {
  const done = new Map(answers.filter((a) => a.selectedAnswer).map((a) => [a.questionId, new Date(a.answeredAt).getTime()]));
  if (!done.size) return 0;
  let last = 0;
  questions.forEach((q, i) => {
    if ((done.get(q.id) ?? -1) > (done.get(questions[last].id) ?? -1)) last = i;
  });
  for (let step = 1; step <= questions.length; step++) {
    const i = (last + step) % questions.length;
    if (!done.has(questions[i].id)) return i;
  }
  return last;
}

interface ExamEngineProps {
  attempt: Attempt;
  paper: Paper;
  questions: Question[];
  initialAnswers: AttemptAnswer[];
  /** Colours and font of this exam. */
  theme: ExamTheme;
}

export function ExamEngine({ attempt, paper, questions, initialAnswers, theme }: ExamEngineProps) {
  const router = useRouter();
  const [currentIndex, setCurrentIndex] = useState(() => resumeIndex(questions ?? [], initialAnswers));

  // Track tentatively selected answers
  const [answers, setAnswers] = useState<Record<string, string>>(() => {
    const acc: Record<string, string> = {};
    if (!questions || questions.length === 0) return acc;
    initialAnswers.forEach((ans) => {
      if (ans.selectedAnswer) acc[ans.questionId] = ans.selectedAnswer;
    });
    return acc;
  });

  // Track confirmed results & solutions per question
  const [results, setResults] = useState<
    Record<string, { isCorrect: boolean; correctAnswer: string; explanation: string | null }>
  >(() => {
    const acc: Record<string, { isCorrect: boolean; correctAnswer: string; explanation: string | null }> = {};
    initialAnswers.forEach((ans) => {
      if (ans.selectedAnswer) {
        const q = questions.find((item) => item.id === ans.questionId);
        if (q) {
          acc[ans.questionId] = {
            isCorrect: isAnswerCorrect(q.questionType, q.correctAnswer, ans.selectedAnswer),
            correctAnswer: q.correctAnswer,
            explanation: q.explanation,
          };
        }
      }
    });
    return acc;
  });

  // Track visited questions
  const [visited, setVisited] = useState<Set<string>>(() => {
    const s = new Set<string>();
    if (questions.length > 0) s.add(questions[resumeIndex(questions, initialAnswers)].id);
    initialAnswers.forEach((ans) => {
      s.add(ans.questionId);
    });
    return s;
  });

  const [saveStatus, setSaveStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [confirming, setConfirming] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [showSubmitModal, setShowSubmitModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [timeLeft, setTimeLeft] = useState<number | null>(null);

  const scroller = useRef<HTMLDivElement>(null);
  const navigateTo = (idx: number) => {
    setCurrentIndex(idx);
    // Each question starts at its top, however far down the last solution was read.
    scroller.current?.scrollTo(0, 0);
    const q = questions[idx];
    if (q) {
      setVisited((prev) => (prev.has(q.id) ? prev : new Set(prev).add(q.id)));
    }
  };

  const handleAutoSubmit = useCallback(async () => {
    if (submitting) return;
    setSubmitting(true);
    await submitExamAction(attempt.id);
    router.push(`/results/${attempt.id}`);
  }, [attempt.id, router, submitting]);

  // Timer logic for timed exams
  useEffect(() => {
    if (!attempt.endsAt) return;

    const updateTimer = () => {
      const remaining = Math.max(0, Math.floor((new Date(attempt.endsAt!).getTime() - Date.now()) / 1000));
      setTimeLeft(remaining);
      if (remaining <= 0) {
        clearInterval(timer);
        handleAutoSubmit();
      }
    };

    updateTimer(); // Initial update on client to prevent hydration mismatch
    const timer = setInterval(updateTimer, 1000);

    return () => clearInterval(timer);
  }, [attempt.endsAt, handleAutoSubmit]);

  const handleConfirmedSubmit = async () => {
    setSubmitting(true);
    setShowSubmitModal(false);
    await submitExamAction(attempt.id);
    router.push(`/results/${attempt.id}`);
  };

  if (!questions || questions.length === 0) {
    return (
      <div data-exam-theme={theme} className="flex h-dvh flex-col items-center justify-center gap-3 p-6 text-center">
        <h2 className="font-heading text-3xl font-bold text-gray-900">No questions here yet</h2>
        <p className="text-gray-600">This paper has no questions in it.</p>
        <button type="button" onClick={() => router.push("/exams")} className="btn btn-exam mt-2">
          All exams
        </button>
      </div>
    );
  }

  const currentQuestion = questions[currentIndex];
  // Sections in paper order, each with the index of its first question, so the student can jump between them.
  const sectionStarts: { name: string; start: number; count: number }[] = [];
  questions.forEach((q, i) => {
    const name = q.section?.trim();
    if (!name) return;
    const found = sectionStarts.find((s) => s.name === name);
    if (found) found.count += 1;
    else sectionStarts.push({ name, start: i, count: 1 });
  });
  const showSectionTabs = sectionStarts.length > 1;
  const currentSectionName = currentQuestion?.section?.trim() ?? null;

  // Practice has no time limit and every confirmed answer is already saved, so the student may leave
  // and resume later from the dashboard. A selected but unconfirmed answer is not saved.
  const handleLeave = () => {
    const pending = !!answers[currentQuestion.id] && !results[currentQuestion.id];
    if (pending && !window.confirm("Your selected answer for this question is not confirmed yet and will not be saved. Leave anyway?")) return;
    router.push(`/papers/${paper.id}`);
  };
  const isConfirmed = !!results[currentQuestion?.id];

  const optionsObj: OptionType = parseQuestionOptions(currentQuestion?.options);

  // Option Selection: Selects option locally before user clicks Confirm
  const handleSelectOption = (optionKey: string) => {
    if (isConfirmed) return; // Locked once confirmed
    setAnswers((prev) => ({ ...prev, [currentQuestion.id]: optionKey }));
  };

  // Confirm Button: Saves answer and displays solution on the spot
  const handleConfirmAnswer = async () => {
    const chosen = answers[currentQuestion.id];
    if (!chosen || confirming) return;

    setConfirming(true);
    setSaveStatus("saving");

    try {
      const res = await saveAnswerAction(attempt.id, currentQuestion.id, chosen);
      setSaveStatus("saved");
      setTimeout(() => setSaveStatus("idle"), 2500);

      if (res) {
        // The server keeps the first confirmed answer; show what it actually recorded.
        if (res.selectedAnswer && res.selectedAnswer !== chosen) {
          setAnswers((prev) => ({ ...prev, [currentQuestion.id]: res.selectedAnswer }));
        }
        setResults((prev) => ({
          ...prev,
          [currentQuestion.id]: {
            isCorrect: res.isCorrect,
            correctAnswer: res.correctAnswer,
            explanation: res.explanation,
          },
        }));
      }
    } catch {
      setSaveStatus("error");
    } finally {
      setConfirming(false);
    }
  };

  const formatTime = (seconds: number) => {
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = seconds % 60;
    if (h > 0) return `${h}:${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
    return `${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
  };

  // Counts based on confirmed answers
  const answeredCount = Object.keys(results).length;
  const unansweredCount = questions.filter((q) => visited.has(q.id) && !results[q.id]).length;
  const notVisitedCount = questions.length - visited.size;
  const correctCount = Object.values(results).filter((r) => r.isCorrect).length;

  const typed = currentQuestion.questionType === "TITA";
  const chosen = answers[currentQuestion.id];
  const result = results[currentQuestion.id];
  const marks = marksFor(paper, currentQuestion.questionType, currentQuestion.section);
  const isLast = currentIndex === questions.length - 1;

  return (
    <div data-exam-theme={theme} className="flex h-dvh select-none flex-col bg-background font-exam">
      {!showSubmitModal && (
        <AnswerKeys
          options={typed ? [] : Object.keys(optionsObj)}
          onPick={handleSelectOption}
          onEnter={() => {
            if (!isConfirmed) void handleConfirmAnswer();
            else if (currentIndex < questions.length - 1) navigateTo(currentIndex + 1);
          }}
        />
      )}

      <header className="z-20 flex flex-none items-center justify-between gap-3 bg-exam-dark px-4 py-2.5 text-white md:px-6">
        <div className="min-w-0">
          <h1 className="truncate text-base font-semibold md:text-lg">{paper.title}</h1>
          <p role="status" className="truncate text-sm text-exam-on-dark">
            {saveStatus === "saving" ? "Saving…" : saveStatus === "error" ? <strong className="text-white">Not saved. Check your connection and confirm again.</strong> : saveStatus === "saved" ? "Saved" : `Practice · ${answeredCount} of ${questions.length} answered`}
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {timeLeft !== null && (
            <span className={`rounded-full px-3.5 py-1.5 text-lg font-bold tabular-nums ${timeLeft < 300 ? "bg-white text-[#a92121]" : "bg-white/15"}`}>
              <span className="sr-only">Time left </span>
              {formatTime(timeLeft)}
            </span>
          )}
          {!attempt.endsAt && (
            <button type="button" onClick={handleLeave} disabled={submitting} title="Your confirmed answers are saved. Resume this practice any time from your dashboard." className="btn btn-sm btn-ghost-paper">
              <LogOut className="size-4" aria-hidden />
              <span className="hidden sm:inline">Save &amp; leave</span>
              <span className="sm:hidden">Leave</span>
            </button>
          )}
          <button type="button" onClick={() => setShowSubmitModal(true)} disabled={submitting} className="btn btn-sm btn-paper">
            {submitting ? "Submitting…" : "Submit test"}
          </button>
        </div>
      </header>

      <div className="relative flex flex-1 overflow-hidden">
        <div className="flex min-w-0 flex-1 flex-col">
          <div ref={scroller} className="flex-1 overflow-y-auto px-4 pb-10 pt-5 md:px-8 md:pt-7">
            <div className="mx-auto w-full max-w-3xl">
              {/* Section tabs: jump straight to any part of the paper */}
              {showSectionTabs && (
                <nav aria-label="Sections" className="seg mb-6">
                  {sectionStarts.map((sec) => (
                    <button key={sec.name} type="button" onClick={() => navigateTo(sec.start)} aria-current={sec.name === currentSectionName ? "true" : undefined}>
                      {sec.name}
                      <span className="text-xs tabular-nums text-gray-500">
                        {questions.filter((q) => q.section?.trim() === sec.name && results[q.id]).length}/{sec.count}
                      </span>
                    </button>
                  ))}
                </nav>
              )}

              <div key={currentQuestion.id} className="animate-in fade-in duration-200">
                <div className="mb-5 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
                  <h2 className="font-heading text-2xl font-bold tabular-nums text-gray-900 md:text-3xl">
                    Question {currentQuestion.questionNumber} <span className="text-gray-500">of {questions.length}</span>
                  </h2>
                  <p className="text-sm text-gray-600">
                    {[!showSectionTabs && currentQuestion.section, currentQuestion.topic].filter(Boolean).map((t) => `${t} · `)}
                    <strong className="text-st-answered-text">+{marks.correct}</strong> right, <strong className="text-st-not-answered-text">{marks.incorrect}</strong> wrong
                  </p>
                </div>

                <div
                  className="prose mb-7 max-w-none overflow-x-auto text-[17px] leading-relaxed text-gray-900 md:text-lg"
                  dangerouslySetInnerHTML={{ __html: renderMarkdownWithMath(currentQuestion.questionText) }}
                />
                {currentQuestion.hint && <HintBox hint={currentQuestion.hint} className="mb-7" />}

                {typed ? (
                  <div className="max-w-sm">
                    <label htmlFor="practice-answer" className="mb-2 block font-semibold text-gray-900">
                      Type your answer
                    </label>
                    <input
                      id="practice-answer"
                      data-answer-input
                      value={chosen ?? ""}
                      disabled={isConfirmed}
                      inputMode="decimal"
                      autoComplete="off"
                      onChange={(e) => {
                        const v = e.target.value.replace(/[^0-9a-zA-Z.\-/: ]/g, "").slice(0, 20);
                        setAnswers((prev) => ({ ...prev, [currentQuestion.id]: v }));
                      }}
                      className={`field h-14! font-mono text-xl! ${isConfirmed ? (result?.isCorrect ? "border-2! border-st-answered! bg-emerald-50!" : "border-2! border-st-not-answered! bg-rose-50!") : ""}`}
                    />
                  </div>
                ) : (
                  <div role="group" aria-label="Options" className="space-y-2.5">
                    {Object.entries(optionsObj).map(([key, value]) => {
                      const picked = chosen === key;
                      const correct = result?.correctAnswer === key;
                      const state: OptionState = isConfirmed ? checkedState(correct, picked) : picked ? "picked" : "idle";
                      return (
                        <button
                          key={key}
                          type="button"
                          data-option={picked || isConfirmed ? "ready" : "choose"}
                          aria-pressed={picked}
                          aria-disabled={isConfirmed || undefined}
                          onClick={() => handleSelectOption(key)}
                          className={`text-[17px] ${optionBox(state)} ${isConfirmed ? "cursor-default!" : ""}`}
                        >
                          <OptionBody
                            letter={key}
                            state={state}
                            html={renderMarkdownWithMath(value)}
                            note={isConfirmed ? (correct ? (picked ? "Your answer, correct" : "Correct answer") : picked ? "Your answer, wrong" : null) : null}
                          />
                        </button>
                      );
                    })}
                  </div>
                )}

                {!isConfirmed && (
                  <div className="mt-7 flex flex-wrap items-center gap-x-4 gap-y-2">
                    <button type="button" onClick={handleConfirmAnswer} disabled={!chosen || confirming} className="btn btn-exam btn-lg">
                      {confirming ? "Checking…" : "Confirm answer"}
                    </button>
                    <span className="text-sm text-gray-600">
                      {chosen ? `${typed ? "Answer" : "Option"} ${chosen} chosen. Confirm to see the solution.` : typed ? "Type your answer, then confirm it." : "Choose an option, then confirm it."}
                    </span>
                  </div>
                )}

                {isConfirmed && result && (
                  <div className="mt-7 animate-rise space-y-4">
                    <div className={`flex flex-col justify-between gap-4 rounded-3xl p-5 sm:flex-row sm:items-center sm:p-6 ${result.isCorrect ? "bg-emerald-50" : "bg-rose-50"}`}>
                      <p role="status">
                        <strong className={`block font-heading text-3xl font-bold leading-tight ${result.isCorrect ? "text-st-answered-text" : "text-st-not-answered-text"}`}>{result.isCorrect ? "Right" : "Wrong"}</strong>
                        <span className="text-gray-800">
                          {result.isCorrect
                            ? `+${marks.correct} marks`
                            : `You chose ${chosen}. The answer is ${typed ? result.correctAnswer.split("|").join(" or ") : result.correctAnswer}.`}
                        </span>
                      </p>
                      {isLast ? (
                        <button type="button" onClick={() => setShowSubmitModal(true)} className="btn btn-exam">
                          Submit test <ArrowRight className="size-4" aria-hidden />
                        </button>
                      ) : (
                        <button type="button" onClick={() => navigateTo(currentIndex + 1)} className="btn btn-exam">
                          Next question <ArrowRight className="size-4" aria-hidden />
                        </button>
                      )}
                    </div>
                    {result.explanation && (
                      <div className="rounded-3xl bg-exam-tint p-5 sm:p-6">
                        <h3 className="mb-2 font-semibold text-exam-ink">Solution</h3>
                        <div className="prose max-w-none overflow-x-auto text-base leading-relaxed text-gray-900" dangerouslySetInnerHTML={{ __html: renderMarkdownWithMath(result.explanation) }} />
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="z-10 flex flex-none items-center justify-between gap-2 border-t border-gray-200 bg-background px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 md:px-8">
            <button type="button" onClick={() => navigateTo(Math.max(0, currentIndex - 1))} disabled={currentIndex === 0} className="btn btn-line max-sm:px-4">
              <ArrowLeft className="size-4" aria-hidden /> Previous
            </button>
            <button type="button" onClick={() => setMobileDrawerOpen(true)} className="btn text-gray-900 hover:bg-gray-100 max-sm:px-3 md:hidden">
              <LayoutGrid className="size-4" aria-hidden />
              <span className="tabular-nums">
                <span className="sr-only">Questions, answered </span>
                {answeredCount}/{questions.length}
              </span>
            </button>
            <button type="button" onClick={() => navigateTo(Math.min(questions.length - 1, currentIndex + 1))} disabled={isLast} className={`btn max-sm:px-4 ${isConfirmed ? "btn-exam" : "btn-line"}`}>
              Next <ArrowRight className="size-4" aria-hidden />
            </button>
          </div>
        </div>

        {/* Every question as a bubble on the answer sheet */}
        {mobileDrawerOpen && <div aria-hidden className="fixed inset-0 z-30 animate-in bg-black/50 fade-in md:hidden" onClick={() => setMobileDrawerOpen(false)} />}
        <aside
          aria-label="Questions"
          className={`${mobileDrawerOpen ? "fixed inset-x-0 bottom-0 z-40 flex max-h-[80dvh] animate-sheet rounded-t-3xl" : "hidden"} flex-col bg-lift md:static md:z-auto md:flex md:max-h-none md:w-[21rem] md:shrink-0 md:animate-none md:rounded-none md:border-l md:border-gray-200 md:bg-gray-50`}
        >
          <div className="flex-none space-y-3 px-5 pb-4 pt-5">
            <div className="flex items-center justify-between">
              <h2 className="font-heading text-xl font-bold text-gray-900">
                {answeredCount} of {questions.length} answered
              </h2>
              <button type="button" onClick={() => setMobileDrawerOpen(false)} aria-label="Close questions" className="-mr-2 flex size-10 items-center justify-center rounded-full text-gray-700 hover:bg-gray-100 md:hidden">
                <X className="size-5" aria-hidden />
              </button>
            </div>
            <Meter value={(answeredCount / questions.length) * 100} />
            <ul className="grid grid-cols-2 gap-x-3 gap-y-1.5 pt-1 text-sm text-gray-700">
              {[
                ["bg-st-answered", correctCount, "right"],
                ["border-2 border-st-not-answered bg-rose-50", answeredCount - correctCount, "wrong"],
                ["border-2 border-amber-500", unansweredCount, "unanswered"],
                ["border-[1.5px] border-gray-300", notVisitedCount, "not opened"],
              ].map(([dot, n, label]) => (
                <li key={label} className="flex items-center gap-2">
                  <span className={`size-4 rounded-full ${dot}`} aria-hidden />
                  <span>
                    <strong className="tabular-nums text-gray-900">{n}</strong> {label}
                  </span>
                </li>
              ))}
            </ul>
          </div>

          <div className="flex-1 overflow-y-auto px-5 pb-6 pt-1">
            <div className="grid grid-cols-6 gap-2 md:grid-cols-5">
              {questions.map((q, idx) => {
                const r = results[q.id];
                const seen = visited.has(q.id);
                const look = r
                  ? r.isCorrect
                    ? "bg-st-answered text-white"
                    : "border-2 border-st-not-answered bg-rose-50 text-st-not-answered-text"
                  : seen
                  ? "border-2 border-amber-500 text-gray-900"
                  : "border-[1.5px] border-gray-300 text-gray-600 hover:border-gray-500";
                const label = `Question ${q.questionNumber}: ${r ? (r.isCorrect ? "right" : "wrong") : seen ? "unanswered" : "not opened"}`;
                return (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => {
                      navigateTo(idx);
                      setMobileDrawerOpen(false);
                    }}
                    aria-current={idx === currentIndex ? "true" : undefined}
                    aria-label={label}
                    title={label}
                    className={`mx-auto flex size-11 items-center justify-center rounded-full text-sm font-bold tabular-nums transition-transform active:scale-90 ${look} ${
                      idx === currentIndex ? "outline-3 outline-offset-2 outline-exam-ink" : ""
                    }`}
                  >
                    {q.questionNumber || idx + 1}
                  </button>
                );
              })}
            </div>
          </div>
        </aside>
      </div>

      {showSubmitModal && (
        <div className="fixed inset-0 z-50 flex animate-in items-end justify-center bg-black/55 fade-in sm:items-center sm:p-4" onClick={() => !submitting && setShowSubmitModal(false)}>
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="submit-title"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md animate-sheet rounded-t-3xl bg-lift p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] shadow-lift sm:rounded-3xl sm:p-8"
          >
            <h2 id="submit-title" className="font-heading text-3xl font-bold text-gray-900">
              Submit the test?
            </h2>
            <p className="mt-2 text-gray-700">Once submitted, you cannot change your answers.</p>
            <dl className="my-6 grid grid-cols-3 gap-4">
              {[
                [answeredCount, "answered"],
                [unansweredCount, "unanswered"],
                [notVisitedCount, "not opened"],
              ].map(([n, label]) => (
                <div key={label}>
                  <dd className="font-heading text-4xl font-bold leading-none tabular-nums text-gray-900">{n}</dd>
                  <dt className="mt-1.5 text-sm text-gray-600">{label}</dt>
                </div>
              ))}
            </dl>
            <div className="flex gap-2.5">
              <button type="button" autoFocus onClick={() => setShowSubmitModal(false)} disabled={submitting} className="btn btn-line flex-1">
                Keep going
              </button>
              <button type="button" onClick={handleConfirmedSubmit} disabled={submitting} className="btn btn-exam flex-1">
                <Check className="size-4" aria-hidden /> Submit test
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
