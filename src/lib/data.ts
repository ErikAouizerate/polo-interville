import { notFound } from "next/navigation";
import { connection } from "next/server";
import { z } from "zod";
import { isAdmin } from "./auth/admin";
import { getDb } from "./db";
import { loadSnapshot, type TournamentSnapshot } from "./db/snapshot";

/** Loads a tournament snapshot for a request (always dynamic) or 404s. */
export async function getSnapshot(id: string): Promise<TournamentSnapshot> {
  await connection();
  if (!z.uuid().safeParse(id).success) notFound();
  const snapshot = await loadSnapshot(getDb(), id);
  if (!snapshot) notFound();
  return snapshot;
}

export async function getAdminSnapshot(id: string) {
  const snapshot = await getSnapshot(id);
  return { snapshot, admin: await isAdmin(id) };
}
