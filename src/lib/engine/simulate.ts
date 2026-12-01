import { generateRound } from "./generate";
import { expectedScore, teamStrength } from "./ratings";
import { createRng } from "./rng";
import { eloScale, type Settings } from "./settings";
import { computeStats } from "./stats";
import type { EnginePlayer, EngineRound } from "./types";

export interface SimulationEvent {
  /** Applied before generating round `beforeRound` (1-based). */
  beforeRound: number;
  apply: (players: EnginePlayer[], roundsSoFar: number) => void;
}

export interface SimulationOptions {
  players: EnginePlayer[];
  settings: Settings;
  rounds: number;
  seed: number;
  events?: SimulationEvent[];
}

export interface SimulationReport {
  rounds: EngineRound[];
  players: EnginePlayer[];
  /** max − min matches played among players present from the start and still active. */
  playedSpread: number;
  /** Times a player rested two rounds in a row. */
  consecutiveRests: number;
  /** Mean |F1 − F2| using ratings at generation time. */
  meanGap: number;
  maxGap: number;
  /** Largest number of times any pair has been teammates. */
  maxTeammateRepeat: number;
  /** Largest number of times any exact team has played together. */
  maxTeamRepeat: number;
}

/**
 * Plays a fictional tournament: outcomes follow each player's *true* level
 * (the base level), so the adaptive ratings have something to converge to.
 */
export function simulateTournament(opts: SimulationOptions): SimulationReport {
  const { settings } = opts;
  const players = opts.players.map((p) => ({ ...p }));
  const rng = createRng(opts.seed);
  const rounds: EngineRound[] = [];
  const truth = (id: string) => settings.levelScale[players.find((p) => p.id === id)!.level];
  const gaps: number[] = [];

  for (let r = 1; r <= opts.rounds; r++) {
    for (const e of opts.events ?? []) if (e.beforeRound === r) e.apply(players, rounds.length);
    const gen = generateRound({ players, rounds, settings, seed: opts.seed * 1000 + r });
    if (!gen.ok) throw new Error(gen.reason);
    const matches = gen.matches.map((m) => {
      gaps.push(Math.abs(teamStrength(m.team1, gen.ratings) - teamStrength(m.team2, gen.ratings)));
      const t1 = m.team1.reduce((s, id) => s + truth(id), 0);
      const t2 = m.team2.reduce((s, id) => s + truth(id), 0);
      const p1 = expectedScore(t1, t2, eloScale(settings));
      const roll = rng();
      const draw = settings.drawsAllowed && Math.abs(roll - p1) < 0.08;
      const loser = Math.floor(rng() * 4);
      const winner = loser + 1 + Math.floor(rng() * 3);
      const [score1, score2] = draw ? [loser, loser] : roll < p1 ? [winner, loser] : [loser, winner];
      return { ...m, score1, score2, finished: true };
    });
    rounds.push({ number: gen.number, status: "finished", matches, resting: gen.resting });
  }

  const stats = computeStats(players, rounds);
  const fromStart = players.filter((p) => p.active && p.joinedAfterRound === 0);
  const played = fromStart.map((p) => stats.players.get(p.id)!.played);
  let consecutiveRests = 0;
  for (let i = 1; i < rounds.length; i++) {
    const prev = new Set(rounds[i - 1]!.resting);
    consecutiveRests += rounds[i]!.resting.filter((id) => prev.has(id)).length;
  }
  const allPairs = [...stats.teammates.values()];
  return {
    rounds,
    players,
    playedSpread: played.length ? Math.max(...played) - Math.min(...played) : 0,
    consecutiveRests,
    meanGap: gaps.reduce((s, g) => s + g, 0) / Math.max(1, gaps.length),
    maxGap: Math.max(0, ...gaps),
    maxTeammateRepeat: Math.max(0, ...allPairs),
    maxTeamRepeat: Math.max(0, ...stats.teams.values()),
  };
}
