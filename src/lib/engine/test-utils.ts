import type { EngineMatch, EnginePlayer, EngineRound, Level } from "./types";

export function player(id: string, level: Level = "B", extra: Partial<EnginePlayer> = {}): EnginePlayer {
  return { id, name: id, level, active: true, joinedAfterRound: 0, ...extra };
}

export function match(
  team1: string[],
  team2: string[],
  score1: number,
  score2: number,
  field = 1,
): EngineMatch {
  return { field, team1, team2, score1, score2, finished: true };
}

export function round(number: number, matches: EngineMatch[], resting: string[] = []): EngineRound {
  return { number, status: "finished", matches, resting };
}
