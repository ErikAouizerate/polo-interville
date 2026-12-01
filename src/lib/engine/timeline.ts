import { matchDeltas, replayRatings } from "./ratings";
import type { Settings } from "./settings";
import { LEVELS, type EnginePlayer, type EngineRound, type Level, type PlayerId } from "./types";

export type TimelineOutcome = "win" | "draw" | "loss" | "pending" | "rest";

export interface TimelineEntry {
  round: number;
  outcome: TimelineOutcome;
  field?: number;
  teammates: PlayerId[];
  opponents: PlayerId[];
  /** Scores from the player's point of view. */
  goalsFor?: number;
  goalsAgainst?: number;
  ratingBefore: number;
  /** Rating once this round is finished (equals ratingBefore while in play / resting). */
  ratingAfter: number;
  /** This match's rating change (before clamping); 0 when resting or pending. */
  delta: number;
}

export interface PlayerTimeline {
  /** Rating from the player's level, before any round. */
  baseRating: number;
  entries: TimelineEntry[];
}

/** Round-by-round history of one player, replayed from the event log. */
export function playerTimeline(
  playerId: PlayerId,
  players: readonly EnginePlayer[],
  rounds: readonly EngineRound[],
  settings: Settings,
): PlayerTimeline {
  const player = players.find((p) => p.id === playerId);
  const baseRating = player ? settings.levelScale[player.level] : 0;
  const history = rounds.filter((r) => r.status !== "proposed").sort((a, b) => a.number - b.number);
  const finished = history.filter((r) => r.status === "finished");
  const { current, beforeRound } = replayRatings(players, finished, settings);
  const ratingBefore = (n: number) => beforeRound.get(n)?.get(playerId) ?? current.get(playerId) ?? baseRating;

  const entries: TimelineEntry[] = [];
  for (const round of history) {
    const before = ratingBefore(round.number);
    const nextFinished = finished.find((r) => r.number > round.number);
    const after =
      round.status === "finished" ? (nextFinished ? ratingBefore(nextFinished.number) : (current.get(playerId) ?? before)) : before;
    const match = round.matches.find((m) => m.team1.includes(playerId) || m.team2.includes(playerId));
    if (!match) {
      if (round.resting.includes(playerId)) {
        entries.push({ round: round.number, outcome: "rest", teammates: [], opponents: [], ratingBefore: before, ratingAfter: after, delta: 0 });
      }
      continue;
    }
    const onTeam1 = match.team1.includes(playerId);
    const gf = onTeam1 ? match.score1 : match.score2;
    const ga = onTeam1 ? match.score2 : match.score1;
    const delta = match.finished
      ? (matchDeltas(match, beforeRound.get(round.number) ?? current, settings).get(playerId) ?? 0)
      : 0;
    entries.push({
      round: round.number,
      outcome: !match.finished ? "pending" : gf > ga ? "win" : gf < ga ? "loss" : "draw",
      field: match.field,
      teammates: (onTeam1 ? match.team1 : match.team2).filter((id) => id !== playerId),
      opponents: onTeam1 ? match.team2 : match.team1,
      goalsFor: gf,
      goalsAgainst: ga,
      ratingBefore: before,
      ratingAfter: after,
      delta,
    });
  }
  return { baseRating, entries };
}

/** Closest letter level for a rating, e.g. 7.4 → "A-". */
export function nearestLevel(rating: number, scale: Settings["levelScale"]): Level {
  let best: Level = LEVELS[0];
  for (const level of LEVELS) {
    if (Math.abs(scale[level] - rating) < Math.abs(scale[best] - rating)) best = level;
  }
  return best;
}

export interface PartnerStat {
  id: PlayerId;
  played: number;
  wins: number;
  draws: number;
  losses: number;
  points: number;
  pointsPerMatch: number;
  goalDiff: number;
}

/**
 * Per-teammate and per-opponent record over finished matches. Teammates come
 * best first (most points per match together), opponents toughest first.
 */
export function partnerStats(
  entries: readonly TimelineEntry[],
  points: Settings["points"],
): { teammates: PartnerStat[]; opponents: PartnerStat[] } {
  const collect = (side: "teammates" | "opponents") => {
    const map = new Map<PlayerId, PartnerStat>();
    for (const e of entries) {
      if (e.outcome !== "win" && e.outcome !== "draw" && e.outcome !== "loss") continue;
      for (const id of e[side]) {
        const s = map.get(id) ?? { id, played: 0, wins: 0, draws: 0, losses: 0, points: 0, pointsPerMatch: 0, goalDiff: 0 };
        s.played++;
        if (e.outcome === "win") s.wins++;
        else if (e.outcome === "draw") s.draws++;
        else s.losses++;
        s.points += e.outcome === "win" ? points.win : e.outcome === "draw" ? points.draw : points.loss;
        s.goalDiff += (e.goalsFor ?? 0) - (e.goalsAgainst ?? 0);
        s.pointsPerMatch = s.points / s.played;
        map.set(id, s);
      }
    }
    return [...map.values()];
  };
  const teammates = collect("teammates").sort(
    (a, b) => b.pointsPerMatch - a.pointsPerMatch || b.goalDiff - a.goalDiff || b.played - a.played,
  );
  const opponents = collect("opponents").sort(
    (a, b) => a.pointsPerMatch - b.pointsPerMatch || a.goalDiff - b.goalDiff || b.played - a.played,
  );
  return { teammates, opponents };
}
