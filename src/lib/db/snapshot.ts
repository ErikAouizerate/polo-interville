import { asc, eq, inArray } from "drizzle-orm";
import { settingsSchema, type Settings } from "../engine/settings";
import type { EngineMatch, EnginePlayer, EngineRound, Level } from "../engine/types";
import type { Db } from "./index";
import { matches, players, roundPlayers, rounds, tournaments, type TournamentRow } from "./schema";

export interface SnapshotMatch extends EngineMatch {
  id: string;
}

export interface SnapshotRound extends EngineRound {
  id: string;
  seed: number;
  matches: SnapshotMatch[];
  /** Ratings stored when the round was generated. */
  ratingsAtGeneration: Map<string, number>;
}

export interface TournamentSnapshot {
  tournament: Omit<TournamentRow, "settings" | "pinHash">;
  settings: Settings;
  players: EnginePlayer[];
  rounds: SnapshotRound[];
}

/** Loads a tournament and its whole history, mapped to engine types. */
export async function loadSnapshot(db: Pick<Db, "select">, tournamentId: string): Promise<TournamentSnapshot | null> {
  const [t] = await db.select().from(tournaments).where(eq(tournaments.id, tournamentId));
  if (!t) return null;

  const [playerRows, roundRows] = await Promise.all([
    db.select().from(players).where(eq(players.tournamentId, t.id)).orderBy(asc(players.createdAt)),
    db.select().from(rounds).where(eq(rounds.tournamentId, t.id)).orderBy(asc(rounds.number)),
  ]);
  const roundIds = roundRows.map((r) => r.id);
  const [matchRows, rpRows] = roundIds.length
    ? await Promise.all([
        db.select().from(matches).where(inArray(matches.roundId, roundIds)).orderBy(asc(matches.field)),
        db.select().from(roundPlayers).where(eq(roundPlayers.tournamentId, t.id)),
      ])
    : [[], []];

  const snapshotRounds: SnapshotRound[] = roundRows.map((r) => {
    const rps = rpRows.filter((rp) => rp.roundId === r.id);
    return {
      id: r.id,
      number: r.number,
      status: r.status,
      seed: r.seed,
      resting: rps.filter((rp) => rp.matchId === null).map((rp) => rp.playerId),
      ratingsAtGeneration: new Map(rps.map((rp) => [rp.playerId, rp.ratingAtGeneration])),
      matches: matchRows
        .filter((m) => m.roundId === r.id)
        .map((m) => ({
          id: m.id,
          field: m.field,
          score1: m.score1,
          score2: m.score2,
          finished: m.status === "finished",
          team1: rps.filter((rp) => rp.matchId === m.id && rp.team === 1).map((rp) => rp.playerId),
          team2: rps.filter((rp) => rp.matchId === m.id && rp.team === 2).map((rp) => rp.playerId),
        })),
    };
  });

  const { settings, pinHash: _pinHash, ...tournament } = t;
  void _pinHash;
  return {
    tournament,
    settings: settingsSchema.parse(settings),
    players: playerRows.map((p) => ({
      id: p.id,
      name: p.name,
      level: p.level as Level,
      active: p.active,
      joinedAfterRound: p.joinedAfterRound,
    })),
    rounds: snapshotRounds,
  };
}
