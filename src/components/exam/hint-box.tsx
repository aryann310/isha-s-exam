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
        <div role="note" aria-label="Hint" className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-amber-950">
          <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-amber-800 mb-1.5">
            <Lightbulb className="w-4 h-4" aria-hidden />
            Hint
          </p>
          <div className="prose prose-sm max-w-none text-amber-950" dangerouslySetInnerHTML={{ __html: renderMarkdownWithMath(hint) }} />
        </div>
      ) : (
        <button
          type="button"
          onClick={() => {
            setOpen(true);
            onOpen?.();
          }}
          className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-md border border-amber-300 bg-amber-50 text-amber-900 text-sm font-semibold hover:bg-amber-100"
        >
          <Lightbulb className="w-4 h-4" aria-hidden />
          Show hint
        </button>
      )}
    </div>
  );
}
