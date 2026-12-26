// The answer-sheet pieces used across the portal: bubble rows, meters, rings, and the page parts around them.
// Server-safe (no client hooks).
import Link from "next/link";
import { ArrowLeft, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

/** One bubble for each thing to do; the first `done` are filled in. Takes the text colour around it. */
export function BubbleRow({ total, done, size = "size-4", className = "" }: { total: number; done: number; size?: string; className?: string }) {
  return (
    <span aria-hidden className={`flex flex-wrap gap-1.5 ${className}`}>
      {Array.from({ length: Math.min(total, 60) }, (_, i) =>
        i < done ? (
          <span key={i} className={`${size} bubble-filled rounded-full bg-current`} style={{ animationDelay: `${Math.min(i, 30) * 18}ms`, animationFillMode: "backwards" }} />
        ) : (
          <span key={i} className={`${size} rounded-full border-[1.5px] border-current opacity-45`} />
        )
      )}
    </span>
  );
}

/** A thin progress bar in the exam's colour (or a status colour). */
export function Meter({ value, tone = "exam", className = "" }: { value: number; tone?: "exam" | "good" | "careful" | "bad"; className?: string }) {
  const color = { exam: "bg-exam-primary", good: "bg-st-answered", careful: "bg-amber-500", bad: "bg-st-not-answered" }[tone];
  return (
    <span aria-hidden className={`track ${className}`}>
      <span className={`block h-full rounded-full ${color}`} style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
    </span>
  );
}

/** Right / wrong / skipped as one split bar. */
export function OutcomeBar({ correct, wrong, skipped, className = "" }: { correct: number; wrong: number; skipped: number; className?: string }) {
  const parts = [
    { n: correct, c: "bg-st-answered" },
    { n: wrong, c: "bg-st-not-answered" },
    { n: skipped, c: "bg-gray-300" },
  ].filter((p) => p.n > 0);
  return (
    <span aria-hidden className={`flex h-2 w-full gap-0.5 overflow-hidden rounded-full ${className}`}>
      {parts.map((p) => (
        <span key={p.c} className={p.c} style={{ flexGrow: p.n }} />
      ))}
    </span>
  );
}

export function BackLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="-ml-2 inline-flex h-10 items-center gap-1.5 rounded-full px-2 text-sm font-semibold text-gray-600 transition-colors hover:text-gray-900">
      <ArrowLeft className="size-4" aria-hidden />
      {children}
    </Link>
  );
}

export function PageTitle({ title, children, action }: { title: ReactNode; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="font-heading text-4xl font-bold leading-[1.05] text-gray-900 sm:text-5xl">{title}</h1>
        {children && <p className="mt-3 max-w-2xl text-base leading-relaxed text-gray-600 sm:text-lg">{children}</p>}
      </div>
      {action}
    </div>
  );
}

export function Empty({ icon: Icon, title, children, action }: { icon: LucideIcon; title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="panel flex flex-col items-center gap-3 px-6 py-16 text-center">
      <span className="flex size-14 items-center justify-center rounded-full bg-exam-tint text-exam-ink">
        <Icon className="size-6" aria-hidden />
      </span>
      <p className="font-heading text-2xl font-bold text-gray-900">{title}</p>
      {children && <p className="max-w-md text-gray-600">{children}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}
