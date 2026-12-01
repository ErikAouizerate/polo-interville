import type { EnginePlayer, EngineRound, PlayerId } from "./types";

export interface PlayerTimeStats {
  played: number;
  /** Catch-up offset for late arrivals / reactivations. */
  offset: number;
  /** played + offset: what selection uses for fairness. */
  effectivePlayed: number;
  restedLastRound: boolean;
  /** Number of consecutive most recent rounds this player played. */
  consecutive: number;
}

export interface HistoryStats {
  players: Map<PlayerId, PlayerTimeStats>;
  teammates: Map<string, number>;
  opponents: Map<string, number>;
  /** Times each exact team (see teamKey) has played together. */
  teams: Map<string, number>;
  /** Number of rounds counted (non-proposed). */
  roundsCount: number;
}

export function pairKey(a: PlayerId, b: PlayerId): string {
  return a < b ? `${a}|${b}` : `${b}|${a}`;
}

/** Order-independent key for a whole team. */
export function teamKey(team: readonly PlayerId[]): string {
  return [...team].sort().join("|");
}

function bump(map: Map<string, number>, key: string): void {
  map.set(key, (map.get(key) ?? 0) + 1);
}

/** Rounds that count as history: validated or finished, in order. */
export function historyRounds(rounds: readonly EngineRound[]): EngineRound[] {
  return rounds.filter((r) => r.status !== "proposed").sort((a, b) => a.number - b.number);
}

export function computeStats(
  players: readonly EnginePlayer[],
  rounds: readonly EngineRound[],
): HistoryStats {
  const history = historyRounds(rounds);
  const teammates = new Map<string, number>();
  const opponents = new Map<string, number>();
  const teams = new Map<string, number>();
  // playedAfter[i] = matches played by each player after history[i]
  const playedAfter: Map<PlayerId, number>[] = [];
  const running = new Map<PlayerId, number>();
  const consecutive = new Map<PlayerId, number>();

  for (const round of history) {
    const inRound = new Set<PlayerId>();
    for (const m of round.matches) {
      for (const team of [m.team1, m.team2]) {
        for (const id of team) {
          inRound.add(id);
          running.set(id, (running.get(id) ?? 0) + 1);
        }
        for (let i = 0; i < team.length; i++)
          for (let j = i + 1; j < team.length; j++) bump(teammates, pairKey(team[i]!, team[j]!));
        bump(teams, teamKey(team));
      }
      for (const a of m.team1) for (const b of m.team2) bump(opponents, pairKey(a, b));
    }
    for (const p of players) consecutive.set(p.id, inRound.has(p.id) ? (consecutive.get(p.id) ?? 0) + 1 : 0);
    playedAfter.push(new Map(running));
  }

  const last = history.at(-1);
  const lastResting = new Set(last?.resting ?? []);
  const result = new Map<PlayerId, PlayerTimeStats>();

  for (const p of players) {
    const played = running.get(p.id) ?? 0;
    let offset = 0;
    const j = Math.min(p.joinedAfterRound, history.length);
    if (j > 0) {
      const ref = history[j - 1]!;
      const after = playedAfter[j - 1]!;
      const present = [...ref.matches.flatMap((m) => [...m.team1, ...m.team2]), ...ref.resting].filter(
        (id) => id !== p.id,
      );
      if (present.length > 0) {
        const minOthers = Math.min(...present.map((id) => after.get(id) ?? 0));
        offset = Math.max(0, minOthers - (after.get(p.id) ?? 0));
      }
    }
    result.set(p.id, {
      played,
      offset,
      effectivePlayed: played + offset,
      // A player who just (re)joined is treated as having rested, so they enter the next round.
      restedLastRound: lastResting.has(p.id) || (p.joinedAfterRound > 0 && p.joinedAfterRound >= history.length),
      consecutive: consecutive.get(p.id) ?? 0,
    });
  }

  return { players: result, teammates, opponents, teams, roundsCount: history.length };
}
