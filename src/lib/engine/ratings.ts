import { eloScale, type Settings } from "./settings";
import type { EngineMatch, EnginePlayer, EngineRound, PlayerId, Ratings } from "./types";

/** Expected score of team 1 given team strengths (sum of ratings). */
export function expectedScore(f1: number, f2: number, scale: number): number {
  return 1 / (1 + 10 ** ((f2 - f1) / scale));
}

export function goalDiffMultiplier(score1: number, score2: number, cap: number): number {
  const diff = Math.abs(score1 - score2);
  if (diff <= 1) return 1;
  return Math.min(1 + 0.25 * (diff - 1), cap);
}

export function teamStrength(team: readonly PlayerId[], ratings: Ratings): number {
  return team.reduce((sum, id) => sum + (ratings.get(id) ?? 0), 0);
}

export function baseRatings(players: readonly EnginePlayer[], settings: Settings): Ratings {
  return new Map(players.map((p) => [p.id, settings.levelScale[p.level]]));
}

/** Per-player rating deltas for one match, computed against `ratings`. */
export function matchDeltas(
  match: EngineMatch,
  ratings: Ratings,
  settings: Settings,
): Map<PlayerId, number> {
  const f1 = teamStrength(match.team1, ratings);
  const f2 = teamStrength(match.team2, ratings);
  const e1 = expectedScore(f1, f2, eloScale(settings));
  const r1 = match.score1 > match.score2 ? 1 : match.score1 < match.score2 ? 0 : 0.5;
  const m = settings.elo.goalDiff
    ? goalDiffMultiplier(match.score1, match.score2, settings.elo.goalDiffCap)
    : 1;
  const d1 = settings.elo.k * (r1 - e1) * m;
  const deltas = new Map<PlayerId, number>();
  for (const id of match.team1) deltas.set(id, d1);
  for (const id of match.team2) deltas.set(id, -d1);
  return deltas;
}

export interface RatingReplay {
  /** Ratings after every finished round. */
  current: Ratings;
  /** Ratings in effect before round N was played (key = round number). */
  beforeRound: Map<number, Ratings>;
}

/**
 * Event-sourced ratings: start from base levels and fold over finished rounds.
 * All matches of a round use the ratings from before that round.
 */
export function replayRatings(
  players: readonly EnginePlayer[],
  rounds: readonly EngineRound[],
  settings: Settings,
): RatingReplay {
  let ratings = baseRatings(players, settings);
  const beforeRound = new Map<number, Ratings>();
  const ordered = [...rounds].sort((a, b) => a.number - b.number);
  for (const round of ordered) {
    beforeRound.set(round.number, new Map(ratings));
    if (round.status !== "finished") continue;
    const next = new Map(ratings);
    for (const match of round.matches) {
      if (!match.finished) continue;
      for (const [id, delta] of matchDeltas(match, ratings, settings)) {
        const value = (next.get(id) ?? 0) + delta;
        next.set(id, Math.min(settings.elo.max, Math.max(settings.elo.min, value)));
      }
    }
    ratings = next;
  }
  return { current: ratings, beforeRound };
}
