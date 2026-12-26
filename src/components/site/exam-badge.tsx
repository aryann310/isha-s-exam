import type { ExamTheme } from "@/lib/exam-theme";

/** A small label in an exam's own colours and font (e.g. "CAT"). */
export function ExamBadge({ theme, children, className = "" }: { theme: ExamTheme; children: React.ReactNode; className?: string }) {
  return (
    <span data-exam-theme={theme} className={`inline-flex h-6 items-center whitespace-nowrap rounded-full bg-exam-primary px-2.5 font-exam text-xs font-bold leading-none text-white ${className}`}>
      {children}
    </span>
  );
}
