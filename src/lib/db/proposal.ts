import { eq } from "drizzle-orm";
import { UserError } from "../action-result";
import { generateRound } from "../engine/generate";
import { randomSeed } from "../engine/rng";
import type { Db } from "./index";
import { matches, roundPlayers, rounds } from "./schema";
import { loadSnapshot } from "./snapshot";

export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

export type GenerateOutcome =
  | { generated: true; number: number; notice?: string }
  | { generated: false; reason: string; suggestedTeamSize?: number };

/**
 * Generates and stores a proposed round inside a transaction, replacing any
 * pending proposal. Used by « Générer / Regénérer » and automatically when a
 * round ends.
 */
export async function createProposal(tx: Tx, tournamentId: string): Promise<GenerateOutcome> {
  const snap = await loadSnapshot(tx, tournamentId);
  if (!snap) throw new UserError("Tournoi introuvable.");
  if (snap.tournament.status === "finished") throw new UserError("Le tournoi est terminé.");
  const proposed = snap.rounds.find((r) => r.status === "proposed");
  if (proposed) await tx.delete(rounds).where(eq(rounds.id, proposed.id));

  const seed = randomSeed();
  const result = generateRound({ players: snap.players, rounds: snap.rounds, settings: snap.settings, seed });
  if (!result.ok) return { generated: false, reason: result.reason, suggestedTeamSize: result.suggestedTeamSize };

  const [round] = await tx
    .insert(rounds)
    .values({ tournamentId, number: result.number, seed, status: "proposed" })
    .returning({ id: rounds.id });
  const matchRows = await tx
    .insert(matches)
    .values(result.matches.map((m) => ({ roundId: round!.id, field: m.field })))
    .returning({ id: matches.id, field: matches.field });
  const matchId = new Map(matchRows.map((m) => [m.field, m.id]));
  const rating = (pid: string) => result.ratings.get(pid) ?? 0;
  await tx.insert(roundPlayers).values([
    ...result.matches.flatMap((m) =>
      ([1, 2] as const).flatMap((team) =>
        (team === 1 ? m.team1 : m.team2).map((playerId) => ({
          roundId: round!.id,
          tournamentId,
          playerId,
          matchId: matchId.get(m.field)!,
          team,
          ratingAtGeneration: rating(playerId),
        })),
      ),
    ),
    ...result.resting.map((playerId) => ({
      roundId: round!.id,
      tournamentId,
      playerId,
      matchId: null,
      team: null,
      ratingAtGeneration: rating(playerId),
    })),
  ]);
  return { generated: true, number: result.number, notice: result.notice };
}
