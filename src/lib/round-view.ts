import type { RoundViewData } from "@/components/round/types";
import type { SnapshotRound } from "./db/snapshot";

/** Maps a snapshot round to display data, using ratings stored at generation. */
export function toRoundView(round: SnapshotRound, names: Map<string, string>): RoundViewData {
  const chip = (id: string) => ({
    id,
    name: names.get(id) ?? "?",
    rating: round.ratingsAtGeneration.get(id) ?? 0,
  });
  return {
    id: round.id,
    number: round.number,
    status: round.status,
    matches: round.matches.map((m) => ({
      id: m.id,
      field: m.field,
      score1: m.score1,
      score2: m.score2,
      finished: m.finished,
      team1: m.team1.map(chip),
      team2: m.team2.map(chip),
    })),
    resting: round.resting.map(chip),
  };
}
