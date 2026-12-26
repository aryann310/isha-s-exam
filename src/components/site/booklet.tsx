import Link from "next/link";
import { ViewTransition } from "react";
import type { ExamTheme } from "@/lib/exam-theme";

/** An exam as the cover of its question booklet. It grows into the exam's page when opened. */
export function Booklet({ exam }: { exam: { name: string; slug: string; description: string | null; theme: ExamTheme; papers: number; done: number } }) {
  const { name, slug, theme, papers, done } = exam;
  return (
    <Link href={`/exams/${slug}`} data-exam-theme={theme} className="group relative block transition-transform duration-200 hover:-translate-y-1">
      <ViewTransition name={`exam-${slug}`} share="morph" default="none">
        <span className="relative flex h-60 flex-col justify-between overflow-hidden rounded-3xl bg-exam-dark p-5 text-white sm:h-64">
          <BookletBubbles seed={slug.length + name.charCodeAt(0)} />
          <span className="relative font-exam text-4xl font-bold leading-none sm:text-[2.6rem]">{name}</span>
          <span className="relative">
            <span className="block text-sm text-exam-on-dark line-clamp-2 max-w-[13rem]">{exam.description || "Past papers and full mock tests"}</span>
            <span className="mt-3 flex items-center gap-3 text-sm font-semibold">
              <span className="block h-2 flex-1 overflow-hidden rounded-full bg-white/25" aria-hidden>
                <span className="block h-full rounded-full bg-exam-pop" style={{ width: `${papers ? Math.min(100, (done / papers) * 100) : 0}%` }} />
              </span>
              <span className="tabular-nums">
                {done > 0 ? `${done} of ${papers} done` : `${papers} ${papers === 1 ? "paper" : "papers"}`}
              </span>
            </span>
          </span>
        </span>
      </ViewTransition>
    </Link>
  );
}

/** Four rows of answer bubbles running off the cover's edge, one filled in on each row. */
export function BookletBubbles({ seed = 0, className = "-right-7 -top-3" }: { seed?: number; className?: string }) {
  return (
    <svg viewBox="0 0 160 160" className={`pointer-events-none absolute size-40 ${className}`} aria-hidden>
      {[0, 1, 2, 3].map((row) =>
        [0, 1, 2, 3].map((col) => {
          const on = col === (seed + row * 7) % 3;
          return (
            <circle
              key={`${row}${col}`}
              cx={20 + col * 40}
              cy={20 + row * 40}
              r={on ? 14 : 13}
              className={on ? "fill-exam-pop" : "fill-none stroke-white/25"}
              strokeWidth={on ? 0 : 2.5}
            />
          );
        })
      )}
    </svg>
  );
}
