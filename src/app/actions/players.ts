"use server";

import { and, count, eq, ne } from "drizzle-orm";
import { refresh } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth/admin";
import { run, UserError, type ActionResult } from "@/lib/action-result";
import { getDb, type Db } from "@/lib/db";
import { players, roundPlayers, rounds } from "@/lib/db/schema";
import { LEVELS } from "@/lib/engine/types";

const id = z.uuid();
const playerInput = z.object({
  name: z.string().trim().min(1, "Nom requis").max(40, "Nom trop long"),
  level: z.enum(LEVELS, { message: "Niveau invalide" }),
});

/** Rounds already validated or finished: a new/reactivated player joins after them. */
async function historyCount(db: Db, tournamentId: string): Promise<number> {
  const [row] = await db
    .select({ n: count() })
    .from(rounds)
    .where(and(eq(rounds.tournamentId, tournamentId), ne(rounds.status, "proposed")));
  return row?.n ?? 0;
}

async function hasProposedRound(db: Db, tournamentId: string): Promise<boolean> {
  const [row] = await db
    .select({ n: count() })
    .from(rounds)
    .where(and(eq(rounds.tournamentId, tournamentId), eq(rounds.status, "proposed")));
  return (row?.n ?? 0) > 0;
}

export async function addPlayers(
  tournamentId: string,
  input: unknown,
): Promise<ActionResult<{ ids: string[]; proposedPending: boolean }>> {
  return run(async () => {
    await requireAdmin(id.parse(tournamentId));
    const list = z.array(playerInput).min(1, "Aucun joueur à ajouter").max(100).parse(input);
    const db = getDb();
    const existing = await db.select({ name: players.name }).from(players).where(eq(players.tournamentId, tournamentId));
    const taken = new Set(existing.map((p) => p.name.toLowerCase()));
    const clash = list.find((p) => taken.has(p.name.toLowerCase()));
    if (clash) throw new UserError(`« ${clash.name} » existe déjà dans ce tournoi.`);
    const joinedAfterRound = await historyCount(db, tournamentId);
    const inserted = await db
      .insert(players)
      .values(list.map((p) => ({ ...p, tournamentId, joinedAfterRound })))
      .returning({ id: players.id });
    refresh();
    return { ids: inserted.map((r) => r.id), proposedPending: await hasProposedRound(db, tournamentId) };
  });
}

export async function updatePlayer(tournamentId: string, playerId: string, input: unknown): Promise<ActionResult> {
  return run(async () => {
    await requireAdmin(id.parse(tournamentId));
    const patch = playerInput.partial().parse(input);
    await getDb()
      .update(players)
      .set(patch)
      .where(and(eq(players.id, id.parse(playerId)), eq(players.tournamentId, tournamentId)));
    refresh();
    return undefined;
  });
}

/**
 * Withdraws or reactivates a player. Reactivation resets the catch-up reference
 * (joinedAfterRound), unless an explicit value is given (used by « Annuler »).
 * Returns the previous joinedAfterRound so the client can undo.
 */
export async function setPlayerActive(
  tournamentId: string,
  playerId: string,
  active: boolean,
  joinedAfterRound?: number,
): Promise<ActionResult<{ previousJoinedAfterRound: number }>> {
  return run(async () => {
    await requireAdmin(id.parse(tournamentId));
    const db = getDb();
    const where = and(eq(players.id, id.parse(playerId)), eq(players.tournamentId, tournamentId));
    const [p] = await db.select({ joinedAfterRound: players.joinedAfterRound }).from(players).where(where);
    if (!p) throw new UserError("Joueur introuvable.");
    const next =
      joinedAfterRound ?? (active ? await historyCount(db, tournamentId) : p.joinedAfterRound);
    await db.update(players).set({ active, joinedAfterRound: next }).where(where);
    refresh();
    return { previousJoinedAfterRound: p.joinedAfterRound };
  });
}

/** Deletes a player who never appeared in a round (typo fix). */
export async function deletePlayer(tournamentId: string, playerId: string): Promise<ActionResult> {
  return run(async () => {
    await requireAdmin(id.parse(tournamentId));
    const db = getDb();
    const [used] = await db.select({ n: count() }).from(roundPlayers).where(eq(roundPlayers.playerId, id.parse(playerId)));
    if ((used?.n ?? 0) > 0) throw new UserError("Ce joueur a déjà joué : retire-le plutôt que de le supprimer.");
    await db.delete(players).where(and(eq(players.id, playerId), eq(players.tournamentId, tournamentId)));
    refresh();
    return undefined;
  });
}
