import type { PlayerChip, RoundViewData } from "@/components/round/types";

export type Slot = { kind: "team"; match: number; side: 1 | 2 } | { kind: "rest" };

export function locate(round: RoundViewData, playerId: string): Slot | null {
  for (let i = 0; i < round.matches.length; i++) {
    const m = round.matches[i]!;
    if (m.team1.some((p) => p.id === playerId)) return { kind: "team", match: i, side: 1 };
    if (m.team2.some((p) => p.id === playerId)) return { kind: "team", match: i, side: 2 };
  }
  return round.resting.some((p) => p.id === playerId) ? { kind: "rest" } : null;
}

export function sameSlot(a: Slot, b: Slot): boolean {
  if (a.kind === "rest" || b.kind === "rest") return a.kind === b.kind;
  return a.match === b.match && a.side === b.side;
}

/** Swaps two players anywhere in a round (used for the optimistic update). */
export function applySwap(round: RoundViewData, a: string, b: string): RoundViewData {
  const all = [...round.matches.flatMap((m) => [...m.team1, ...m.team2]), ...round.resting];
  const pa = all.find((p) => p.id === a);
  const pb = all.find((p) => p.id === b);
  if (!pa || !pb) return round;
  const swap = (list: PlayerChip[]) => list.map((p) => (p.id === a ? pb : p.id === b ? pa : p));
  return {
    ...round,
    matches: round.matches.map((m) => ({ ...m, team1: swap(m.team1), team2: swap(m.team2) })),
    resting: swap(round.resting),
  };
}
