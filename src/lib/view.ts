import type { SnapshotRound, TournamentSnapshot } from "./db/snapshot";
import { replayRatings, teamStrength } from "./engine/ratings";
import { computeStandings, type StandingRow } from "./engine/standings";
import { computeStats, type HistoryStats } from "./engine/stats";
import type { Ratings } from "./engine/types";

export interface TournamentView {
  ratings: Ratings;
  stats: HistoryStats;
  standings: StandingRow[];
  /** The round being proposed or played, if any. */
  openRound: SnapshotRound | null;
  lastFinished: SnapshotRound | null;
  /** Ratings changed since the open round was generated (score correction, level change). */
  openRoundStale: boolean;
  /** Players in the open round who have since been withdrawn. */
  withdrawnInOpenRound: string[];
  names: Map<string, string>;
}

export function buildView(snapshot: TournamentSnapshot): TournamentView {
  const { players, rounds, settings } = snapshot;
  const finished = rounds.filter((r) => r.status === "finished");
  const { current } = replayRatings(players, finished, settings);
  const openRound = rounds.find((r) => r.status !== "finished") ?? null;

  let openRoundStale = false;
  const withdrawnInOpenRound: string[] = [];
  if (openRound) {
    const active = new Set(players.filter((p) => p.active).map((p) => p.id));
    for (const [playerId, rating] of openRound.ratingsAtGeneration) {
      if (Math.abs((current.get(playerId) ?? rating) - rating) > 0.005) openRoundStale = true;
      if (!active.has(playerId)) withdrawnInOpenRound.push(playerId);
    }
  }

  return {
    ratings: current,
    stats: computeStats(players, rounds),
    standings: computeStandings(players, rounds, settings, current),
    openRound,
    lastFinished: finished.at(-1) ?? null,
    openRoundStale,
    withdrawnInOpenRound,
    names: new Map(players.map((p) => [p.id, p.name])),
  };
}

export function strength(team: readonly string[], ratings: Ratings): number {
  return teamStrength(team, ratings);
}
