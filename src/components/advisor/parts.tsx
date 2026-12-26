// Pieces shared by the coach on the analytics page and the review of one test.
import type { ReactNode } from "react";

export const H3 = ({ children }: { children: ReactNode }) => <h3 className="mb-3 font-heading text-xl font-bold text-gray-900">{children}</h3>;

export function Notice({ tone = "plain", children }: { tone?: "plain" | "bad" | "careful"; children: ReactNode }) {
  const look = { plain: "bg-gray-100 text-gray-800", bad: "bg-rose-50 text-st-not-answered-text", careful: "bg-amber-50 text-gray-900" }[tone];
  return (
    <div role={tone === "bad" ? "alert" : "status"} className={`mt-4 rounded-2xl px-5 py-3.5 ${look}`}>
      {children}
    </div>
  );
}

/** What went wrong, the proof, and what to do instead. */
export function Findings({ items, fixLabel }: { items: Array<{ title: string; evidence: string; fix: string; note?: string }>; fixLabel: string }) {
  return (
    <ol className="divide-y divide-gray-200">
      {items.map((m, i) => (
        <li key={i} className="grid gap-x-8 gap-y-2 py-5 first:pt-0 md:grid-cols-2">
          <div>
            <p className="font-semibold text-gray-900">
              {m.title}
              {m.note && <span className="ml-2 text-sm font-normal text-gray-600">{m.note}</span>}
            </p>
            <p className="mt-1 text-gray-700">{m.evidence}</p>
          </div>
          <p className="rounded-2xl bg-exam-tint px-4 py-3 text-gray-900">
            <strong className="font-semibold text-exam-ink">{fixLabel}</strong> {m.fix}
          </p>
        </li>
      ))}
    </ol>
  );
}

export function Steps({ items }: { items: Array<{ action: string; detail: string }> }) {
  return (
    <ol className="space-y-3.5">
      {items.map((s, i) => (
        <li key={i} className="flex gap-4">
          <span className="bubble bg-exam-primary text-white">{i + 1}</span>
          <span className="self-center text-gray-700">
            <strong className="font-semibold text-gray-900">{s.action}</strong> {s.detail}
          </span>
        </li>
      ))}
    </ol>
  );
}

export function Focus({ items }: { items: Array<{ area: string; why: string }> }) {
  return (
    <dl className="grid gap-x-8 gap-y-5 sm:grid-cols-2">
      {items.map((p, i) => (
        <div key={i}>
          <dt className="font-semibold text-gray-900">{p.area}</dt>
          <dd className="mt-0.5 text-gray-700">{p.why}</dd>
        </div>
      ))}
    </dl>
  );
}
