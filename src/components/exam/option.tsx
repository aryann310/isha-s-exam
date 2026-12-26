// How an answer option looks everywhere outside the mock exam room: a letter in a bubble that fills in.
import { Check, X } from "lucide-react";

export type OptionState = "idle" | "picked" | "right" | "wrong" | "dim";

const BOX: Record<OptionState, string> = {
  idle: "border-gray-200 text-gray-900 hover:border-exam-primary",
  picked: "border-exam-primary bg-exam-tint text-gray-900",
  right: "border-st-answered bg-emerald-50 text-gray-900",
  wrong: "border-st-not-answered bg-rose-50 text-gray-900",
  dim: "border-gray-200 text-gray-600",
};

const BUBBLE: Record<OptionState, string> = {
  idle: "text-gray-600 group-hover:text-exam-ink",
  picked: "bubble-filled border-exam-primary! bg-exam-primary text-white",
  right: "bubble-filled border-st-answered! bg-st-answered text-white",
  wrong: "bubble-filled border-st-not-answered! bg-st-not-answered text-white",
  dim: "text-gray-500",
};

/** Classes for the row around an option. */
export const optionBox = (state: OptionState) => `group flex w-full items-start gap-4 rounded-2xl border-2 p-3.5 text-left transition-colors sm:p-4 ${BOX[state]}`;

/** Right, wrong or neither, once the answer is known. */
export const checkedState = (correct: boolean, picked: boolean): OptionState => (correct ? "right" : picked ? "wrong" : "dim");

export function OptionBody({ letter, state, html, note }: { letter: string; state: OptionState; html: string; note?: string | null }) {
  return (
    <>
      <span key={state} className={`bubble ${BUBBLE[state]}`}>
        {letter}
      </span>
      <span className="min-w-0 flex-1 self-center">
        <span dangerouslySetInnerHTML={{ __html: html }} />
        {note && (
          <strong className={`mt-1 flex items-center gap-1.5 text-sm ${state === "right" ? "text-st-answered-text" : "text-st-not-answered-text"}`}>
            {state === "right" ? <Check className="size-4" strokeWidth={3} aria-hidden /> : <X className="size-4" strokeWidth={3} aria-hidden />}
            {note}
          </strong>
        )}
      </span>
    </>
  );
}
