import { fmt } from "@/lib/format";
import type { PlayerChip } from "./types";

export function teamStrength(team: PlayerChip[]): number {
  return team.reduce((s, p) => s + p.rating, 0);
}

export function GapBadge({ team1, team2 }: { team1: PlayerChip[]; team2: PlayerChip[] }) {
  const gap = Math.abs(teamStrength(team1) - teamStrength(team2));
  const tone = gap < 1 ? "border-ok text-ok" : gap < 2.5 ? "border-fg text-fg" : "border-danger text-danger";
  return (
    <span className={`rounded-lg border-2 px-2 py-0.5 text-sm font-bold ${tone}`}>Écart {fmt(gap)}</span>
  );
}

export function TeamHeader({ side, team, showStrength = true }: { side: 1 | 2; team: PlayerChip[]; showStrength?: boolean }) {
  return (
    <div className={`flex items-center justify-between text-sm font-bold ${side === 1 ? "text-team1" : "text-team2"}`}>
      <span>Équipe {side === 1 ? "bleue" : "orange"}</span>
      {showStrength && <span>Force {fmt(teamStrength(team))}</span>}
    </div>
  );
}

export function chipClass(side: 0 | 1 | 2, selected: boolean): string {
  const base = "flex min-h-12 items-center justify-between gap-2 rounded-xl border-2 px-3 text-left text-lg font-bold";
  const color =
    side === 1
      ? "border-team1 bg-team1-soft"
      : side === 2
        ? "border-team2 bg-team2-soft"
        : "border-border bg-bg";
  return `${base} ${color} ${selected ? "ring-4 ring-accent outline-2 outline-fg" : ""}`;
}
