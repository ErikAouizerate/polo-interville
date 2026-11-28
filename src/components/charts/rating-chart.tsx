"use client";

import { useEffect, useRef, useState } from "react";
import type { Settings } from "@/lib/engine/settings";
import { nearestLevel, type TimelineEntry } from "@/lib/engine/timeline";
import { LEVELS } from "@/lib/engine/types";
import { fmt } from "@/lib/format";

export interface RatingPoint {
  /** 0 = start (level rating). */
  round: number;
  rating: number;
  entry?: TimelineEntry;
}

const OUTCOME_LABEL: Record<TimelineEntry["outcome"], string> = {
  win: "Victoire",
  draw: "Nul",
  loss: "Défaite",
  pending: "En cours",
  rest: "Repos",
};

const H = 240;
const PAD = { top: 16, right: 64, bottom: 28, left: 36 };

/** Rating over rounds, with the y-axis graduated in letter levels. */
export function RatingChart({ points, levelScale }: { points: RatingPoint[]; levelScale: Settings["levelScale"] }) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(340);
  const [hover, setHover] = useState<number | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(Math.max(260, Math.floor(e!.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const values = points.map((p) => p.rating);
  const lo = Math.floor(Math.min(...values) - 0.75);
  const hi = Math.ceil(Math.max(...values) + 0.75);
  const plotW = width - PAD.left - PAD.right;
  const plotH = H - PAD.top - PAD.bottom;
  const x = (i: number) => PAD.left + (points.length === 1 ? plotW / 2 : (i / (points.length - 1)) * plotW);
  const y = (v: number) => PAD.top + (1 - (v - lo) / (hi - lo)) * plotH;
  const levelTicks = LEVELS.filter((l) => levelScale[l] >= lo && levelScale[l] <= hi);
  const path = points.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p.rating).toFixed(1)}`).join("");
  const last = points.at(-1)!;
  const active = hover === null ? null : points[hover]!;

  const onPointer = (e: React.PointerEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - rect.left;
    let best = 0;
    for (let i = 1; i < points.length; i++) if (Math.abs(x(i) - px) < Math.abs(x(best) - px)) best = i;
    setHover(best);
  };

  return (
    <div ref={ref} className="relative w-full select-none">
      <svg
        width={width}
        height={H}
        role="img"
        aria-label={`Évolution de la note : de ${fmt(points[0]!.rating)} à ${fmt(last.rating)}`}
        onPointerMove={onPointer}
        onPointerDown={onPointer}
        onPointerLeave={() => setHover(null)}
        className="touch-pan-y"
      >
        {levelTicks.map((l) => (
          <g key={l}>
            <line x1={PAD.left} x2={width - PAD.right} y1={y(levelScale[l])} y2={y(levelScale[l])} stroke="var(--grid)" strokeWidth={1} />
            <text x={PAD.left - 8} y={y(levelScale[l])} dy="0.32em" textAnchor="end" fontSize={12} fill="var(--muted)">
              {l}
            </text>
          </g>
        ))}
        <line x1={PAD.left} x2={width - PAD.right} y1={H - PAD.bottom} y2={H - PAD.bottom} stroke="var(--axis)" strokeWidth={1} />
        {points.map((p, i) =>
          i === 0 || i === points.length - 1 || points.length <= 12 || i % Math.ceil(points.length / 8) === 0 ? (
            <text key={p.round} x={x(i)} y={H - 8} textAnchor="middle" fontSize={12} fill="var(--muted)">
              {p.round === 0 ? "Départ" : `R${p.round}`}
            </text>
          ) : null,
        )}
        {active && (
          <line x1={x(hover!)} x2={x(hover!)} y1={PAD.top} y2={H - PAD.bottom} stroke="var(--muted)" strokeWidth={1} />
        )}
        <path d={path} fill="none" stroke="var(--line)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
        {points.map((p, i) => (
          <circle
            key={p.round}
            cx={x(i)}
            cy={y(p.rating)}
            r={hover === i ? 6 : 4}
            fill={p.entry?.outcome === "rest" ? "var(--bg)" : "var(--line)"}
            stroke={p.entry?.outcome === "rest" ? "var(--line)" : "var(--bg)"}
            strokeWidth={2}
          />
        ))}
        <text x={x(points.length - 1) + 10} y={y(last.rating)} dy="0.32em" fontSize={13} fontWeight={700} fill="var(--fg)">
          {fmt(last.rating)} ≈ {nearestLevel(last.rating, levelScale)}
        </text>
      </svg>
      {active && (
        <div
          className="pointer-events-none absolute top-0 z-10 rounded-xl border-2 border-border bg-bg px-3 py-2 text-sm shadow-lg"
          style={{ left: Math.min(Math.max(0, x(hover!) - 90), width - 190), width: 180 }}
        >
          <p className="font-bold">{active.round === 0 ? "Niveau de départ" : `Round ${active.round}`}</p>
          {active.entry && (
            <p>
              {OUTCOME_LABEL[active.entry.outcome]}
              {active.entry.goalsFor !== undefined && ` ${active.entry.goalsFor}–${active.entry.goalsAgainst}`}
            </p>
          )}
          <p>
            Note {fmt(active.rating, 2)} ≈ <strong>{nearestLevel(active.rating, levelScale)}</strong>
            {active.entry && active.entry.delta !== 0 && (
              <span className="text-muted">
                {" "}
                ({active.entry.delta > 0 ? "+" : ""}
                {fmt(active.entry.delta, 2)})
              </span>
            )}
          </p>
        </div>
      )}
    </div>
  );
}
