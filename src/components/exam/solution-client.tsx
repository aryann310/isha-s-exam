"use client";

import { useEffect, useState } from "react";
import type { Question, AttemptAnswer } from "@prisma/client";
import { renderMarkdownWithMath } from "@/lib/render-markdown";
import { parseQuestionOptions } from "@/lib/parse-markdown-questions";
import { isAnswerCorrect } from "@/lib/exam-patterns";
import { SaveQuestion } from "@/components/revise/save-question";
import { checkedState, optionBox, OptionBody } from "@/components/exam/option";
import { Check, Lightbulb, Minus, X } from "lucide-react";

type FilterType = "ALL" | "CORRECT" | "INCORRECT" | "UNATTEMPTED";

const FILTER_LABELS: Record<FilterType, string> = { ALL: "All", CORRECT: "Correct", INCORRECT: "Wrong", UNATTEMPTED: "Skipped" };

interface SolutionClientProps {
  questions: Question[];
  answers: AttemptAnswer[];
  /** Answers given after the test in the untimed phase (not scored). */
  untimedAnswers?: Array<{ questionId: string; selectedAnswer: string }>;
  /** Reading a closed paper without having taken it: no answers, filters or right/wrong labels. */
  viewOnly?: boolean;
  /** Questions already saved to the Revise tab; leave out to hide the save buttons. */
  savedIds?: string[];
}

export function SolutionClient({ questions, answers, untimedAnswers = [], viewOnly = false, savedIds }: SolutionClientProps) {
  const [filter, setFilter] = useState<FilterType>("ALL");
  // Kept here, not in the button: buttons come and go with the filter.
  const [saved, setSaved] = useState(() => new Set(savedIds));

  const getQuestionStatus = (questionId: string) => {
    const ans = answers.find((a) => a.questionId === questionId);
    if (!ans || !ans.selectedAnswer) return "UNATTEMPTED";
    const q = questions.find((x) => x.id === questionId);
    return q && isAnswerCorrect(q.questionType, q.correctAnswer, ans.selectedAnswer) ? "CORRECT" : "INCORRECT";
  };

  // Opened from a bubble on the answer sheet: the pictures and formulas above it have loaded by now, so go to it again.
  useEffect(() => {
    const id = window.location.hash.slice(1);
    if (id) document.getElementById(id)?.scrollIntoView();
  }, []);

  const count = (f: FilterType) => (f === "ALL" ? questions.length : questions.filter((q) => getQuestionStatus(q.id) === f).length);

  const filteredQuestions = questions.filter((q) => {
    if (filter === "ALL") return true;
    return getQuestionStatus(q.id) === filter;
  });

  return (
    <div>
      <div hidden={viewOnly} className="pointer-events-none sticky top-[4.5rem] z-10 mb-8 md:top-20">
        <div role="group" aria-label="Show questions" className="seg pointer-events-auto shadow-lift">
          {(["ALL", "CORRECT", "INCORRECT", "UNATTEMPTED"] as FilterType[]).map((f) => (
            <button key={f} type="button" onClick={() => setFilter(f)} aria-pressed={filter === f}>
              {FILTER_LABELS[f]}
              <span className="text-xs tabular-nums text-gray-500">{count(f)}</span>
            </button>
          ))}
        </div>
      </div>

      {filteredQuestions.length === 0 ? (
        <p className="panel px-6 py-16 text-center text-gray-600">{filter === "INCORRECT" ? "Nothing wrong here. Every answer you gave was right." : "No questions to show here."}</p>
      ) : (
        <div className="divide-y divide-gray-200">
          {filteredQuestions.map((q) => {
            const status = getQuestionStatus(q.id);
            const ans = answers.find((a) => a.questionId === q.id);
            const selectedAnswer = ans?.selectedAnswer;

            const optionsObj = parseQuestionOptions(q.options);
            const untimed = untimedAnswers.find((u) => u.questionId === q.id);
            const untimedRight = untimed ? isAnswerCorrect(q.questionType, q.correctAnswer, untimed.selectedAnswer) : false;

            return (
              <article key={q.id} id={`q-${q.questionNumber}`} aria-labelledby={`h-${q.id}`} className="scroll-mt-36 py-10 first:pt-2">
                <div className="mb-5 flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
                  <div className="flex min-w-0 items-center gap-3.5">
                    <h2
                      id={`h-${q.id}`}
                      className={`flex h-12 min-w-12 items-center justify-center rounded-full px-2 font-heading text-xl font-bold tabular-nums ${
                        viewOnly
                          ? "bg-exam-primary text-white"
                          : status === "CORRECT"
                          ? "bg-st-answered text-white"
                          : status === "INCORRECT"
                          ? "border-2 border-st-not-answered bg-rose-50 text-st-not-answered-text"
                          : "border-2 border-gray-300 text-gray-600"
                      }`}
                    >
                      <span className="sr-only">Question </span>
                      {q.questionNumber}
                    </h2>
                    <div className="min-w-0">
                      {!viewOnly && (
                        <p
                          className={`flex items-center gap-1.5 font-semibold ${
                            status === "CORRECT" ? "text-st-answered-text" : status === "INCORRECT" ? "text-st-not-answered-text" : "text-gray-600"
                          }`}
                        >
                          {status === "CORRECT" ? <Check className="size-4" strokeWidth={3} aria-hidden /> : status === "INCORRECT" ? <X className="size-4" strokeWidth={3} aria-hidden /> : <Minus className="size-4" strokeWidth={3} aria-hidden />}
                          {status === "CORRECT" ? "Right" : status === "INCORRECT" ? "Wrong" : "Skipped"}
                        </p>
                      )}
                      <p className="text-sm text-gray-600">{[q.section, q.topic, q.difficulty].filter(Boolean).join(" · ")}</p>
                    </div>
                  </div>
                  {/* Wrong answers are in the Revise tab already. */}
                  {savedIds && status !== "INCORRECT" && (
                    <SaveQuestion
                      questionId={q.id}
                      saved={saved.has(q.id)}
                      onChange={(on) =>
                        setSaved((prev) => {
                          const next = new Set(prev);
                          if (on) next.add(q.id);
                          else next.delete(q.id);
                          return next;
                        })
                      }
                    />
                  )}
                </div>

                <div
                  className="prose mb-6 max-w-none overflow-x-auto font-exam text-[17px] leading-relaxed text-gray-900"
                  dangerouslySetInnerHTML={{ __html: renderMarkdownWithMath(q.questionText) }}
                />

                {q.questionType === "TITA" ? (
                  <dl className="mb-6 grid gap-3 sm:grid-cols-2">
                    <div hidden={viewOnly} className={`rounded-2xl border-2 p-4 ${status === "CORRECT" ? "border-st-answered bg-emerald-50" : status === "INCORRECT" ? "border-st-not-answered bg-rose-50" : "border-gray-200"}`}>
                      <dt className="text-sm text-gray-600">Your answer</dt>
                      <dd className="mt-0.5 font-mono text-xl text-gray-900">{selectedAnswer || "None"}</dd>
                    </div>
                    <div className="rounded-2xl border-2 border-st-answered bg-emerald-50 p-4">
                      <dt className="text-sm text-gray-600">Correct answer</dt>
                      <dd className="mt-0.5 font-mono text-xl text-gray-900">{q.correctAnswer.split("|").join(" or ")}</dd>
                    </div>
                  </dl>
                ) : (
                  <ul className="mb-6 space-y-2.5 font-exam">
                    {Object.entries(optionsObj).map(([key, value]) => {
                      const isCorrect = q.correctAnswer === key;
                      const isSelected = selectedAnswer === key;
                      const state = checkedState(isCorrect, isSelected);
                      return (
                        <li key={key} className={optionBox(state)}>
                          <OptionBody
                            letter={key}
                            state={state}
                            html={renderMarkdownWithMath(value)}
                            note={isCorrect ? (isSelected ? "Your answer, correct" : "Correct answer") : isSelected ? "Your answer, wrong" : null}
                          />
                        </li>
                      );
                    })}
                  </ul>
                )}

                {untimed && (
                  <p className="mb-6 rounded-2xl bg-amber-50 px-5 py-3.5 text-gray-800">
                    After the test you answered <strong className="font-mono">{untimed.selectedAnswer}</strong>, which is{" "}
                    <strong className={untimedRight ? "text-st-answered-text" : "text-st-not-answered-text"}>{untimedRight ? "right" : "wrong"}</strong> (untimed, not scored).
                  </p>
                )}

                {q.hint && (
                  <div className="mb-3 rounded-2xl bg-amber-50 p-5 sm:p-6">
                    <h3 className="mb-2 flex items-center gap-2 font-semibold text-amber-900">
                      <Lightbulb className="size-4" aria-hidden /> Hint
                    </h3>
                    <div className="prose max-w-none text-gray-900" dangerouslySetInnerHTML={{ __html: renderMarkdownWithMath(q.hint) }} />
                  </div>
                )}

                {q.explanation && (
                  <div className="rounded-2xl bg-exam-tint p-5 sm:p-6">
                    <h3 className="mb-2 font-semibold text-exam-ink">Solution</h3>
                    <div className="prose max-w-none overflow-x-auto leading-relaxed text-gray-900" dangerouslySetInnerHTML={{ __html: renderMarkdownWithMath(q.explanation) }} />
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
