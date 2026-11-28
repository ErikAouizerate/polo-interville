"use server";

import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { eq } from "drizzle-orm";
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { endAdminSession, requireAdmin, startAdminSession } from "@/lib/auth/admin";
import { hashSecret, verifySecret } from "@/lib/auth/pin";
import { run, UserError, type ActionResult } from "@/lib/action-result";
import { getDb } from "@/lib/db";
import { players, rounds, tournaments } from "@/lib/db/schema";
import { settingsSchema } from "@/lib/engine/settings";

const pinSchema = z.string().regex(/^\d{4,8}$/, "Le PIN doit contenir 4 à 8 chiffres.");
const nameSchema = z.string().trim().min(1, "Nom requis").max(80);
const dateSchema = z.iso.date({ message: "Date invalide" });

function sameSecret(a: string, b: string): boolean {
  const ha = createHash("sha256").update(a).digest();
  const hb = createHash("sha256").update(b).digest();
  return timingSafeEqual(ha, hb);
}

const createSchema = z.object({
  name: nameSchema,
  date: dateSchema,
  pin: pinSchema,
  creatorPassword: z.string(),
  teamSize: z.coerce.number().int().min(2).max(5),
  fields: z.coerce.number().int().min(1).max(8),
  matchFormat: z.string().trim().max(80),
  drawsAllowed: z.preprocess((v) => v === "on", z.boolean()),
});

export async function createTournament(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const result = await run(async () => {
    const input = createSchema.parse(Object.fromEntries(formData));
    const expected = process.env.CREATOR_PASSWORD;
    if (!expected) throw new UserError("CREATOR_PASSWORD n'est pas configuré sur le serveur.");
    if (!sameSecret(input.creatorPassword, expected)) throw new UserError("Mot de passe organisateur incorrect.");
    const settings = settingsSchema.parse({
      teamSize: input.teamSize,
      fields: input.fields,
      matchFormat: input.matchFormat || undefined,
      drawsAllowed: input.drawsAllowed,
    });
    const [t] = await getDb()
      .insert(tournaments)
      .values({
        name: input.name,
        date: input.date,
        publicSlug: randomBytes(6).toString("base64url"),
        settings,
        pinHash: await hashSecret(input.pin),
      })
      .returning({ id: tournaments.id });
    await startAdminSession(t!.id);
    return t!.id;
  });
  if (!result.ok) return result;
  redirect(`/t/${result.data}/joueurs`);
}

export async function login(tournamentId: string, pin: string): Promise<ActionResult> {
  return run(async () => {
    const [t] = await getDb()
      .select({ pinHash: tournaments.pinHash })
      .from(tournaments)
      .where(eq(tournaments.id, z.uuid().parse(tournamentId)));
    if (!t || !(await verifySecret(pin, t.pinHash))) throw new UserError("PIN incorrect.");
    await startAdminSession(tournamentId);
    refresh();
    return undefined;
  });
}

export async function logout(tournamentId: string): Promise<void> {
  await endAdminSession(tournamentId);
  refresh();
}

const updateSchema = z.object({
  name: nameSchema,
  date: dateSchema,
  settings: settingsSchema,
});

export async function updateTournament(tournamentId: string, payload: unknown): Promise<ActionResult> {
  return run(async () => {
    await requireAdmin(tournamentId);
    const input = updateSchema.parse(payload);
    const db = getDb();
    const [t] = await db.select({ status: tournaments.status }).from(tournaments).where(eq(tournaments.id, tournamentId));
    if (!t) throw new UserError("Tournoi introuvable.");
    if (t.status === "finished") throw new UserError("Le tournoi est terminé : rouvre-le pour modifier les paramètres.");
    await db.update(tournaments).set(input).where(eq(tournaments.id, tournamentId));
    refresh();
    return undefined;
  });
}

export async function setTournamentStatus(
  tournamentId: string,
  status: "running" | "finished",
): Promise<ActionResult> {
  return run(async () => {
    await requireAdmin(tournamentId);
    await getDb().update(tournaments).set({ status }).where(eq(tournaments.id, tournamentId));
    refresh();
    return undefined;
  });
}

export async function changePin(tournamentId: string, pin: string): Promise<ActionResult> {
  return run(async () => {
    await requireAdmin(tournamentId);
    const pinHash = await hashSecret(pinSchema.parse(pin));
    await getDb().update(tournaments).set({ pinHash }).where(eq(tournaments.id, tournamentId));
    return undefined;
  });
}

/**
 * Clears every round, match and score. Players, their initial level, their
 * active/withdrawn state and the settings are kept; ratings restart from the
 * levels since they are replayed from (now empty) history. Irreversible.
 */
export async function resetTournament(tournamentId: string): Promise<ActionResult<{ deletedRounds: number }>> {
  return run(async () => {
    await requireAdmin(z.uuid().parse(tournamentId));
    const deletedRounds = await getDb().transaction(async (tx) => {
      const deleted = await tx.delete(rounds).where(eq(rounds.tournamentId, tournamentId)).returning({ id: rounds.id });
      await tx.update(players).set({ joinedAfterRound: 0 }).where(eq(players.tournamentId, tournamentId));
      await tx.update(tournaments).set({ status: "draft" }).where(eq(tournaments.id, tournamentId));
      return deleted.length;
    });
    refresh();
    return { deletedRounds };
  });
}

/** Permanently deletes a tournament with its players, rounds and scores (FK cascades). */
export async function deleteTournament(tournamentId: string, confirmName: string): Promise<ActionResult> {
  const result = await run(async () => {
    await requireAdmin(z.uuid().parse(tournamentId));
    const db = getDb();
    const [t] = await db.select({ name: tournaments.name }).from(tournaments).where(eq(tournaments.id, tournamentId));
    if (!t) throw new UserError("Tournoi introuvable.");
    if (confirmName.trim() !== t.name.trim()) throw new UserError("Le nom saisi ne correspond pas.");
    await db.delete(tournaments).where(eq(tournaments.id, tournamentId));
    await endAdminSession(tournamentId);
    return undefined;
  });
  if (!result.ok) return result;
  redirect("/");
}
