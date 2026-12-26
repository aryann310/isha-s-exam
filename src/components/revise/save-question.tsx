"use client";

import { useState, useTransition } from "react";
import { Bookmark } from "lucide-react";
import { saveForRevisionAction } from "@/server/actions/revision";

/** "Save to Revise" on a solution: adds the question to the student's Revise tab, or takes it off. */
export function SaveQuestion({ questionId, saved, onChange }: { questionId: string; saved: boolean; onChange: (saved: boolean) => void }) {
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const toggle = () =>
    start(async () => {
      setError(null);
      try {
        const res = await saveForRevisionAction(questionId, !saved);
        if (res.ok) onChange(res.saved);
        else setError(res.error);
      } catch {
        setError("Not saved. Check your connection.");
      }
    });
  return (
    <span className="inline-flex items-center gap-2">
      {error && <span role="alert" className="text-xs text-st-not-answered">{error}</span>}
      <button
        type="button"
        onClick={toggle}
        disabled={pending}
        aria-pressed={saved}
        className={`inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border text-xs font-semibold disabled:opacity-60 ${
          saved ? "bg-exam-primary border-exam-primary text-white" : "bg-white border-exam-line text-gray-700 hover:border-exam-primary"
        }`}
      >
        <Bookmark className={`w-3.5 h-3.5 ${saved ? "fill-current" : ""}`} aria-hidden />
        {saved ? "Saved" : "Save to Revise"}
      </button>
    </span>
  );
}
