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
      {error && <span role="alert" className="text-sm text-st-not-answered-text">{error}</span>}
      <button
        type="button"
        onClick={toggle}
        disabled={pending}
        aria-pressed={saved}
        className={`btn btn-sm ${saved ? "btn-exam" : "btn-line"}`}
      >
        <Bookmark className={`size-4 ${saved ? "fill-current" : ""}`} aria-hidden />
        {saved ? "Saved" : "Save to Revise"}
      </button>
    </span>
  );
}
