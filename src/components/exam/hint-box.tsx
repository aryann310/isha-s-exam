"use client";

// "Show hint" under a question. The hint is hidden until the candidate asks for it; opening it costs no marks.
// Give it key={questionId} so it closes again on the next question.

import { useState } from "react";
import { Lightbulb } from "lucide-react";
import { renderMarkdownWithMath } from "@/lib/render-markdown";

export function HintBox({ hint, onOpen, className = "" }: { hint: string; onOpen?: () => void; className?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div className={className}>
      {open ? (
        <div role="note" aria-label="Hint" className="rounded-2xl bg-amber-50 p-5">
          <p className="mb-1.5 flex items-center gap-2 font-semibold text-amber-900">
            <Lightbulb className="w-4 h-4" aria-hidden />
            Hint
          </p>
          <div className="prose max-w-none text-gray-900" dangerouslySetInnerHTML={{ __html: renderMarkdownWithMath(hint) }} />
        </div>
      ) : (
        <button
          type="button"
          onClick={() => {
            setOpen(true);
            onOpen?.();
          }}
          className="btn btn-sm bg-amber-100 text-amber-900 hover:bg-amber-200"
        >
          <Lightbulb className="w-4 h-4" aria-hidden />
          Show hint
        </button>
      )}
    </div>
  );
}
