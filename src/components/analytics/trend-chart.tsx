"use client";

// Score as % of the paper's maximum, test by test (oldest on the left). Drawn at the width it has on screen,
// so the text stays readable on a phone. Point, tap or use the arrow keys to read one test.
import { useEffect, useRef, useState } from "react";
import type { TestKind } from "@/server/student-analytics";

export interface TrendPoint {
  id: string;
  title: string;
  kind: TestKind;
  kindLabel: string;
  date: string;
  score: number;
  max: number;
  percent: number;
}

const H = 260;
const PAD = { l: 44, r: 18, t: 18, b: 30 };

/** The kind of test is its marker's shape, so it never depends on colour alone. */
function Marker({ kind, x, y, on }: { kind: TestKind; x: number; y: number; on?: boolean }) {
  const r = on ? 7 : 5;
  if (kind === "surprise") return <rect x={x - r} y={y - r} width={r * 2} height={r * 2} rx={1.5} transform={`rotate(45 ${x} ${y})`} className="fill-exam-primary stroke-background" strokeWidth={2} />;
  return kind === "mock" ? (
    <circle cx={x} cy={y} r={r + 0.5} className="fill-exam-primary stroke-background" strokeWidth={2} />
  ) : (
    <circle cx={x} cy={y} r={r} className="fill-background stroke-exam-primary" strokeWidth={2.5} />
  );
}

export function TrendChart({ points }: { points: TrendPoint[] }) {
  const box = useRef<HTMLDivElement>(null);
  const [W, setW] = useState(0);
  const [at, setAt] = useState<number | null>(null);
  const enough = points.length >= 2;

  useEffect(() => {
    if (!box.current) return;
    const ro = new ResizeObserver(([e]) => setW(Math.round(e.contentRect.width)));
    ro.observe(box.current);
    return () => ro.disconnect();
  }, [enough]);

  if (!enough) return <p className="text-gray-600">Finish one more test to see your trend.</p>;

  const values = points.map((p) => p.percent);
  const step = 25;
  const lo = Math.min(0, Math.floor(Math.min(...values) / step) * step);
  const hi = Math.max(50, Math.ceil(Math.max(...values) / step) * step);
  const ticks = Array.from({ length: (hi - lo) / step + 1 }, (_, i) => lo + i * step);
  const x = (i: number) => PAD.l + (i * (W - PAD.l - PAD.r)) / (points.length - 1);
  const y = (v: number) => PAD.t + ((hi - v) * (H - PAD.t - PAD.b)) / (hi - lo);
  const line = points.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p.percent).toFixed(1)}`).join(" ");
  const kinds = [...new Map(points.map((p) => [p.kind, p.kindLabel])).entries()];
  const every = Math.ceil(points.length / Math.max(2, Math.floor((W - PAD.l) / 44)));
  const p = at === null ? null : points[at];
  const nearest = (clientX: number) => {
    const left = box.current!.getBoundingClientRect().left;
    setAt(Math.max(0, Math.min(points.length - 1, Math.round(((clientX - left - PAD.l) / (W - PAD.l - PAD.r)) * (points.length - 1)))));
  };

  return (
    <figure>
      <div
        ref={box}
        tabIndex={0}
        role="group"
        aria-label={`Score trend over ${points.length} tests. Use the left and right arrow keys to read each test.`}
        className="relative rounded-xl"
        style={{ height: H }}
        onPointerMove={(e) => nearest(e.clientX)}
        onPointerDown={(e) => nearest(e.clientX)}
        onPointerLeave={(e) => e.pointerType === "mouse" && setAt(null)}
        onBlur={() => setAt(null)}
        onKeyDown={(e) => {
          const move = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
          if (!move) return;
          e.preventDefault();
          setAt((i) => (i === null ? points.length - 1 : Math.max(0, Math.min(points.length - 1, i + move))));
        }}
      >
        {W > 0 && (
          <svg width={W} height={H} aria-hidden className="block">
            {ticks.map((t) => (
              <g key={t}>
                <line x1={PAD.l} x2={W - PAD.r} y1={y(t)} y2={y(t)} className={t === 0 && lo < 0 ? "stroke-gray-400" : "stroke-gray-200"} />
                <text x={PAD.l - 10} y={y(t) + 4} textAnchor="end" fontSize={12} className="fill-gray-500 tabular-nums">
                  {t}%
                </text>
              </g>
            ))}
            {at !== null && <line x1={x(at)} x2={x(at)} y1={PAD.t} y2={H - PAD.b} className="stroke-gray-400" />}
            <path d={line} fill="none" className="stroke-exam-primary" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
            {points.map((pt, i) => (
              <Marker key={pt.id} kind={pt.kind} x={x(i)} y={y(pt.percent)} on={i === at} />
            ))}
            {points.map((pt, i) =>
              i % every === 0 ? (
                <text key={pt.id} x={x(i)} y={H - 8} textAnchor="middle" fontSize={12} className="fill-gray-500 tabular-nums">
                  {i + 1}
                </text>
              ) : null
            )}
          </svg>
        )}
        {p && (
          <div
            role="status"
            className="pointer-events-none absolute z-10 w-52 rounded-2xl bg-lift px-4 py-3 text-sm shadow-lift"
            style={{
              left: Math.max(0, Math.min(W - 208, x(at!) - 104)),
              ...(y(p.percent) > H / 2 ? { bottom: H - y(p.percent) + 16 } : { top: y(p.percent) + 16 }),
            }}
          >
            <p className="font-heading text-2xl font-bold tabular-nums text-gray-900">{Math.round(p.percent)}%</p>
            <p className="font-semibold leading-snug text-gray-900">{p.title}</p>
            <p className="mt-0.5 text-gray-600">
              {p.score} of {p.max} · {p.date}
            </p>
          </div>
        )}
      </div>
      <figcaption className="mt-3 flex flex-wrap gap-x-6 gap-y-1.5 text-sm text-gray-600">
        <span>Marks as a share of the maximum, oldest test first</span>
        {kinds.length > 1 &&
          kinds.map(([k, label]) => (
            <span key={k} className="inline-flex items-center gap-2">
              <svg width={18} height={18} aria-hidden>
                <Marker kind={k} x={9} y={9} />
              </svg>
              {label}
            </span>
          ))}
      </figcaption>
    </figure>
  );
}
