"use server";

import { and, eq, inArray } from "drizzle-orm";
import { refresh } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth/admin";
import { run, UserError, type ActionResult } from "@/lib/action-result";
import { getDb } from "@/lib/db";
import { matches, roundPlayers, rounds, tournaments } from "@/lib/db/schema";
import { loadSnapshot } from "@/lib/db/snapshot";
import { createProposal, type GenerateOutcome } from "@/lib/db/proposal";
import { settingsSchema } from "@/lib/engine/settings";

const uuid = z.uuid();
const score = z.number().int().min(0).max(99);

/** Generates the next round, replacing a pending proposal (regenerate = new seed). */
export async function generateNextRound(tournamentId: string): Promise<ActionResult<GenerateOutcome>> {
  return run(async () => {
    await requireAdmin(uuid.parse(tournamentId));
    const outcome = await getDb().transaction((tx) => createProposal(tx, tournamentId));
    refresh();
    return outcome;
  });
}

export async function setTeamSize(tournamentId: string, teamSize: number): Promise<ActionResult> {
  return run(async () => {
    await requireAdmin(uuid.parse(tournamentId));
    const db = getDb();
    const [t] = await db.select({ settings: tournaments.settings }).from(tournaments).where(eq(tournaments.id, tournamentId));
    if (!t) throw new UserError("Tournoi introuvable.");
    const settings = settingsSchema.parse({ ...t.settings, teamSize });
    await db.update(tournaments).set({ settings }).where(eq(tournaments.id, tournamentId));
    refresh();
    return undefined;
  });
}

async function getRound(tournamentId: string, roundId: string) {
  const [r] = await getDb()
    .select()
    .from(rounds)
    .where(and(eq(rounds.id, uuid.parse(roundId)), eq(rounds.tournamentId, tournamentId)));
  if (!r) throw new UserError("Round introuvable.");
  return r;
}

/** Swaps two players of a proposed round (team ↔ team, or team ↔ rest). */
export async function swapPlayers(
  tournamentId: string,
  roundId: string,
  playerA: string,
  playerB: string,
): Promise<ActionResult> {
  return run(async () => {
    await requireAdmin(uuid.parse(tournamentId));
    const round = await getRound(tournamentId, roundId);
    if (round.status !== "proposed") throw new UserError("On ne peut échanger que sur un round proposé.");
    await getDb().transaction(async (tx) => {
      const rows = await tx
        .select()
        .from(roundPlayers)
        .where(and(eq(roundPlayers.roundId, roundId), inArray(roundPlayers.playerId, [uuid.parse(playerA), uuid.parse(playerB)])));
      const a = rows.find((r) => r.playerId === playerA);
      const b = rows.find((r) => r.playerId === playerB);
      if (!a || !b) throw new UserError("Joueurs introuvables dans ce round.");
      const where = (pid: string) => and(eq(roundPlayers.roundId, roundId), eq(roundPlayers.playerId, pid));
      await tx.update(roundPlayers).set({ matchId: b.matchId, team: b.team }).where(where(playerA));
      await tx.update(roundPlayers).set({ matchId: a.matchId, team: a.team }).where(where(playerB));
    });
    refresh();
    return undefined;
  });
}

export async function validateRound(tournamentId: string, roundId: string): Promise<ActionResult> {
  return run(async () => {
    await requireAdmin(uuid.parse(tournamentId));
    const round = await getRound(tournamentId, roundId);
    if (round.status !== "proposed") throw new UserError("Ce round n'est plus en proposition.");
    const snap = await loadSnapshot(getDb(), tournamentId);
    const active = new Set(snap!.players.filter((p) => p.active).map((p) => p.id));
    const r = snap!.rounds.find((x) => x.id === roundId)!;
    if (r.matches.some((m) => [...m.team1, ...m.team2].some((pid) => !active.has(pid)))) {
      throw new UserError("Un joueur retiré est dans ce round : regénère-le ou échange-le.");
    }
    const db = getDb();
    await db.update(rounds).set({ status: "playing" }).where(eq(rounds.id, roundId));
    if (snap!.tournament.status === "draft") {
      await db.update(tournaments).set({ status: "running" }).where(eq(tournaments.id, tournamentId));
    }
    refresh();
    return undefined;
  });
}

/** Undo of validation: only while no match has been finished. */
export async function unvalidateRound(tournamentId: string, roundId: string): Promise<ActionResult> {
  return run(async () => {
    await requireAdmin(uuid.parse(tournamentId));
    const round = await getRound(tournamentId, roundId);
    if (round.status !== "playing") throw new UserError("Ce round n'est pas en jeu.");
    const ms = await getDb().select().from(matches).where(eq(matches.roundId, roundId));
    if (ms.some((m) => m.status === "finished")) throw new UserError("Un match est déjà terminé.");
    await getDb().update(rounds).set({ status: "proposed" }).where(eq(rounds.id, roundId));
    refresh();
    return undefined;
  });
}

export async function deleteProposedRound(tournamentId: string, roundId: string): Promise<ActionResult> {
  return run(async () => {
    await requireAdmin(uuid.parse(tournamentId));
    const round = await getRound(tournamentId, roundId);
    if (round.status !== "proposed") throw new UserError("Seul un round proposé peut être supprimé.");
    await getDb().delete(rounds).where(eq(rounds.id, roundId));
    refresh();
    return undefined;
  });
}

async function getMatch(tournamentId: string, matchId: string) {
  const [row] = await getDb()
    .select({ match: matches, round: rounds })
    .from(matches)
    .innerJoin(rounds, eq(matches.roundId, rounds.id))
    .where(and(eq(matches.id, uuid.parse(matchId)), eq(rounds.tournamentId, tournamentId)));
  if (!row) throw new UserError("Match introuvable.");
  return row;
}

/** Live score while the match is in progress (no refresh: the client owns the state). */
export async function setScore(tournamentId: string, matchId: string, s1: number, s2: number): Promise<ActionResult> {
  return run(async () => {
    await requireAdmin(uuid.parse(tournamentId));
    const { match, round } = await getMatch(tournamentId, matchId);
    if (round.status !== "playing" || match.status !== "pending") throw new UserError("Ce match n'est pas en cours.");
    await getDb().update(matches).set({ score1: score.parse(s1), score2: score.parse(s2) }).where(eq(matches.id, matchId));
    return undefined;
  });
}

export async function finishMatch(
  tournamentId: string,
  matchId: string,
  s1: number,
  s2: number,
): Promise<ActionResult<{ roundFinished: boolean; nextProposed: boolean }>> {
  return run(async () => {
    await requireAdmin(uuid.parse(tournamentId));
    const { match, round } = await getMatch(tournamentId, matchId);
    if (round.status !== "playing" || match.status !== "pending") throw new UserError("Ce match n'est pas en cours.");
    const [t] = await getDb().select({ settings: tournaments.settings }).from(tournaments).where(eq(tournaments.id, tournamentId));
    if (!settingsSchema.parse(t!.settings).drawsAllowed && s1 === s2) {
      throw new UserError("Les nuls ne sont pas autorisés dans ce tournoi.");
    }
    const roundFinished = await getDb().transaction(async (tx) => {
      await tx
        .update(matches)
        .set({ score1: score.parse(s1), score2: score.parse(s2), status: "finished" })
        .where(eq(matches.id, matchId));
      const all = await tx.select({ status: matches.status }).from(matches).where(eq(matches.roundId, round.id));
      const done = all.every((m) => m.status === "finished");
      if (done) await tx.update(rounds).set({ status: "finished" }).where(eq(rounds.id, round.id));
      return done;
    });
    // Prepare the next round right away (still to be validated). Best effort:
    // a failure (e.g. not enough players) just leaves the « Générer » button.
    let nextProposed = false;
    if (roundFinished) {
      try {
        const next = await getDb().transaction((tx) => createProposal(tx, tournamentId));
        nextProposed = next.generated;
      } catch (err) {
        console.warn("auto-generation skipped", err);
      }
    }
    refresh();
    return { roundFinished, nextProposed };
  });
}

/** Undo of « Terminer le match »: only while no later round is open. */
export async function reopenMatch(tournamentId: string, matchId: string): Promise<ActionResult> {
  return run(async () => {
    await requireAdmin(uuid.parse(tournamentId));
    const { match, round } = await getMatch(tournamentId, matchId);
    if (match.status !== "finished") throw new UserError("Ce match n'est pas terminé.");
    const db = getDb();
    const later = (
      await db.select({ id: rounds.id, number: rounds.number, status: rounds.status }).from(rounds).where(eq(rounds.tournamentId, tournamentId))
    ).filter((r) => r.number > round.number);
    if (later.some((r) => r.status !== "proposed")) {
      throw new UserError("Un round suivant est déjà lancé : corrige le score depuis l'historique.");
    }
    await db.transaction(async (tx) => {
      // The next round was only a proposal (auto-generated): drop it.
      for (const r of later) await tx.delete(rounds).where(eq(rounds.id, r.id));
      await tx.update(matches).set({ status: "pending" }).where(eq(matches.id, matchId));
      if (round.status === "finished") await tx.update(rounds).set({ status: "playing" }).where(eq(rounds.id, round.id));
    });
    refresh();
    return undefined;
  });
}

/** Corrects the score of a finished match; ratings downstream are recomputed by replay. */
export async function correctScore(tournamentId: string, matchId: string, s1: number, s2: number): Promise<ActionResult> {
  return run(async () => {
    await requireAdmin(uuid.parse(tournamentId));
    const { match } = await getMatch(tournamentId, matchId);
    if (match.status !== "finished") throw new UserError("Ce match n'est pas terminé.");
    const [t] = await getDb().select({ settings: tournaments.settings }).from(tournaments).where(eq(tournaments.id, tournamentId));
    if (!settingsSchema.parse(t!.settings).drawsAllowed && s1 === s2) {
      throw new UserError("Les nuls ne sont pas autorisés dans ce tournoi.");
    }
    await getDb().update(matches).set({ score1: score.parse(s1), score2: score.parse(s2) }).where(eq(matches.id, matchId));
    refresh();
    return undefined;
  });
}
