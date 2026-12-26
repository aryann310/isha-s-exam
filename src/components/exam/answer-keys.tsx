"use client";

// Keyboard answering for practice and revision: A–E (or 1–5) picks an option, Enter checks it or moves on.
// Renders nothing. Mark typed-answer boxes with data-answer-input and option buttons with data-option: "choose"
// while Enter should press that button (it is not the chosen one), "ready" once Enter should check the answer.
import { useEffect, useRef } from "react";

export function AnswerKeys({ options, onPick, onEnter }: { options: string[]; onPick: (key: string) => void; onEnter: () => void }) {
  const latest = useRef({ options, onPick, onEnter });
  useEffect(() => {
    latest.current = { options, onPick, onEnter };
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
      const el = e.target instanceof HTMLElement ? e.target : null;
      const { options, onPick, onEnter } = latest.current;
      if (e.key === "Enter") {
        const ours = !!el?.closest("[data-option='ready'],[data-answer-input]");
        if (!ours && el?.closest("a,button,input,textarea,select,summary")) return;
        e.preventDefault();
        onEnter();
        return;
      }
      if (el?.closest("input,textarea,select")) return;
      const key = /^[1-9]$/.test(e.key) ? options[Number(e.key) - 1] : options.find((o) => o === e.key.toUpperCase());
      if (!key) return;
      // Let go of a button clicked earlier (such as Next), or Enter would press it again instead of checking.
      el?.closest<HTMLElement>("a,button")?.blur();
      onPick(key);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  return null;
}
