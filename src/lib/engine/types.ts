export const LEVELS = ["A+", "A", "A-", "B+", "B", "B-", "C+", "C", "C-"] as const;
export type Level = (typeof LEVELS)[number];

export type PlayerId = string;

export interface EnginePlayer {
  id: PlayerId;
  name: string;
  level: Level;
  active: boolean;
  /**
   * Number of rounds that existed when the player (re)joined the pool.
   * 0 = present from the start. Updated on reactivation.
   */
  joinedAfterRound: number;
}

export interface EngineMatch {
  field: number;
  team1: PlayerId[];
  team2: PlayerId[];
  score1: number;
  score2: number;
  finished: boolean;
}

export type RoundStatus = "proposed" | "playing" | "finished";

export interface EngineRound {
  number: number;
  status: RoundStatus;
  matches: EngineMatch[];
  resting: PlayerId[];
}

export type Ratings = Map<PlayerId, number>;
