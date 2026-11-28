import type { TimelineEntry } from "@/lib/engine/timeline";

const STYLE: Record<TimelineEntry["outcome"], { label: string; letter: string; cls: string }> = {
  win: { label: "Victoire", letter: "V", cls: "bg-win text-white border-win" },
  draw: { label: "Nul", letter: "N", cls: "bg-draw text-fg border-draw" },
  loss: { label: "Défaite", letter: "D", cls: "bg-loss text-white border-loss" },
  pending: { label: "En cours", letter: "…", cls: "bg-bg text-fg border-fg border-dashed" },
  rest: { label: "Repos", letter: "R", cls: "bg-bg text-muted border-border" },
};

/** One square per round: result letter + color (never color alone). */
export function ResultsStrip({ entries }: { entries: TimelineEntry[] }) {
  const legend: TimelineEntry["outcome"][] = ["win", "draw", "loss", "rest"];
  return (
    <div className="flex flex-col gap-3">
      <ol className="flex flex-wrap gap-[2px]" aria-label="Résultats round par round">
        {entries.map((e) => {
          const s = STYLE[e.outcome];
          return (
            <li
              key={e.round}
              title={`Round ${e.round} : ${s.label}${e.goalsFor !== undefined ? ` ${e.goalsFor}–${e.goalsAgainst}` : ""}`}
              className={`flex h-11 w-11 flex-col items-center justify-center rounded-md border-2 leading-none ${s.cls}`}
            >
              <span className="text-base font-black">{s.letter}</span>
              <span className="text-[10px] font-semibold opacity-80">R{e.round}</span>
            </li>
          );
        })}
      </ol>
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted">
        {legend.map((o) => (
          <li key={o} className="flex items-center gap-1.5">
            <span className={`inline-block h-3 w-3 rounded-sm border-2 ${STYLE[o].cls}`} aria-hidden />
            {STYLE[o].letter} = {STYLE[o].label}
          </li>
        ))}
      </ul>
    </div>
  );
}
