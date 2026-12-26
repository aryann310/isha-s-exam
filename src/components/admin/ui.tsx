// Small presentational building blocks shared by the admin pages. Server-safe (no client hooks).
import Link from "next/link";
import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";

export function PageHeader({ title, description, actions, eyebrow }: { title: string; description?: string; actions?: ReactNode; eyebrow?: string }) {
  return (
    <div className="mb-7 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="font-heading text-4xl font-extrabold text-slate-900 sm:text-5xl">{title}</h1>
        {(eyebrow || description) && (
          <p className="mt-2.5 max-w-2xl text-slate-600">
            {eyebrow && <span className="font-semibold text-slate-900">{eyebrow}. </span>}
            {description}
          </p>
        )}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2 lg:shrink-0 lg:flex-nowrap">{actions}</div>}
    </div>
  );
}

export function Card({ title, description, action, children, className = "", bodyClassName = "p-5" }: {
  title?: string;
  description?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
}) {
  return (
    <section className={`overflow-hidden rounded-3xl bg-card ${className}`}>
      {(title || action) && (
        <div className="flex items-start justify-between gap-3 px-5 pb-3.5 pt-5">
          <div>
            {title && <h2 className="font-heading text-xl font-bold text-slate-900">{title}</h2>}
            {description && <p className="mt-1 text-sm text-slate-600">{description}</p>}
          </div>
          {action}
        </div>
      )}
      <div className={bodyClassName}>{children}</div>
    </section>
  );
}

export function StatCard({ label, value, hint, href, tone = "default", icon: Icon }: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  href?: string;
  tone?: "default" | "live";
  icon?: LucideIcon;
}) {
  const body = (
    <>
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm font-medium text-slate-600">{label}</p>
        {Icon && (
          <Icon className={`size-5 shrink-0 ${tone === "live" ? "text-rose-700" : "text-slate-500"}`} aria-hidden />
        )}
      </div>
      <p className={`mt-3 font-heading text-4xl font-bold leading-none tabular-nums sm:text-5xl ${tone === "live" ? "text-rose-700" : "text-slate-900"}`}>{value}</p>
      {hint && <p className="mt-2.5 text-sm text-slate-600">{hint}</p>}
    </>
  );
  const cls = "block rounded-3xl bg-card p-5";
  return href ? (
    <Link href={href} className={`${cls} transition-shadow hover:shadow-lift`}>
      {body}
    </Link>
  ) : (
    <div className={cls}>{body}</div>
  );
}

const BADGE_TONES = {
  gray: "bg-slate-100 text-slate-700",
  green: "bg-emerald-50 text-emerald-700",
  red: "bg-rose-50 text-rose-700",
  amber: "bg-amber-50 text-amber-800",
  blue: "bg-sky-50 text-sky-700",
  violet: "bg-violet-50 text-violet-700",
} as const;
export type BadgeTone = keyof typeof BADGE_TONES;

export function Badge({ tone = "gray", children }: { tone?: BadgeTone; children: ReactNode }) {
  return (
    <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold leading-none ${BADGE_TONES[tone]}`}>
      {children}
    </span>
  );
}

export function StatusBadge({ status }: { status: string }) {
  if (status === "IN_PROGRESS") return <Badge tone="amber">In progress</Badge>;
  if (status === "AUTO_SUBMITTED") return <Badge tone="gray">Auto-submitted</Badge>;
  if (status === "SUBMITTED") return <Badge tone="green">Submitted</Badge>;
  return <Badge>{status}</Badge>;
}

export function ModeBadge({ mode }: { mode: string }) {
  return mode === "MOCK" ? <Badge tone="violet">Mock</Badge> : <Badge tone="blue">Practice</Badge>;
}

export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="px-6 py-12 text-center">
      <p className="font-heading text-lg font-bold text-slate-900">{title}</p>
      {children && <div className="mt-1 text-sm text-slate-500">{children}</div>}
    </div>
  );
}

export function ProgressBar({ value, tone = "slate" }: { value: number; tone?: "slate" | "green" | "red" | "amber" | "exam" }) {
  // "exam": the colour of the nearest data-exam-theme wrapper.
  const color = { slate: "bg-ink", green: "bg-emerald-500", red: "bg-rose-500", amber: "bg-amber-500", exam: "bg-exam-primary" }[tone];
  const pct = Math.max(0, Math.min(100, value));
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
      <div className={`h-full rounded-full ${color}`} style={{ width: `${pct}%` }} />
    </div>
  );
}

/** Simple vertical bar chart (SVG). Each bar shows its value on hover via <title>. */
export function BarChart({ data, height = 160, valueLabel = "" }: {
  data: { label: string; value: number; secondary?: number }[];
  height?: number;
  valueLabel?: string;
}) {
  const max = Math.max(1, ...data.map((d) => Math.max(d.value, d.secondary ?? 0)));
  const barW = 100 / Math.max(1, data.length);
  return (
    <div>
      <svg viewBox={`0 0 100 ${height}`} preserveAspectRatio="none" className="w-full" style={{ height }} role="img">
        {[0.25, 0.5, 0.75, 1].map((f) => (
          <line key={f} x1="0" x2="100" y1={height - f * (height - 4)} y2={height - f * (height - 4)} className="stroke-slate-200" strokeWidth="0.4" vectorEffect="non-scaling-stroke" />
        ))}
        {data.map((d, i) => {
          const h = (d.value / max) * (height - 4);
          const h2 = d.secondary !== undefined ? (d.secondary / max) * (height - 4) : 0;
          const x = i * barW + barW * 0.15;
          const w = barW * 0.7;
          return (
            <g key={i}>
              <title>{`${d.label}: ${d.value}${valueLabel}${d.secondary !== undefined ? ` (${d.secondary} completed)` : ""}`}</title>
              <rect x={x} y={height - h} width={w} height={Math.max(h, d.value > 0 ? 1 : 0)} rx="0.8" className={d.secondary !== undefined ? "fill-sky-200" : "fill-sky-600"} />
              {d.secondary !== undefined && <rect x={x} y={height - h2} width={w} height={Math.max(h2, d.secondary > 0 ? 1 : 0)} rx="0.6" className="fill-sky-600" />}
            </g>
          );
        })}
      </svg>
      <div className="mt-2 flex justify-between text-xs text-slate-500">
        <span>{data[0]?.label}</span>
        <span>{data[Math.floor(data.length / 2)]?.label}</span>
        <span>{data[data.length - 1]?.label}</span>
      </div>
    </div>
  );
}

export const tableCls = {
  table: "w-full text-left text-sm",
  thead: "border-b border-slate-200 text-[13px] font-medium text-slate-600",
  th: "px-3 first:pl-5 last:pr-5 py-2.5 font-medium whitespace-nowrap",
  tbody: "divide-y divide-slate-200",
  tr: "transition-colors hover:bg-slate-50",
  td: "px-3 first:pl-5 last:pr-5 py-3.5 align-middle",
};

export const btnCls = {
  primary: "btn btn-sm btn-solid",
  secondary: "btn btn-sm btn-line bg-card",
  danger: "btn btn-sm btn-danger",
  ghost: "btn btn-sm px-3 text-slate-700 hover:bg-slate-100",
};

/** Fields of a filter row. Kept here, not in the client form: a server page can only join plain strings into a class. */
export const filterFieldCls = "field h-10! w-auto! text-sm!";
