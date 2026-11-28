import { cookies } from "next/headers";
import { createSessionToken, SESSION_TTL_SECONDS, sessionCookieName, verifySessionToken } from "./session";

function secret(): string {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 16) throw new Error("SESSION_SECRET must be set (16+ characters)");
  return s;
}

export async function isAdmin(tournamentId: string): Promise<boolean> {
  const store = await cookies();
  return verifySessionToken(store.get(sessionCookieName(tournamentId))?.value, tournamentId, secret());
}

export async function requireAdmin(tournamentId: string): Promise<void> {
  if (!(await isAdmin(tournamentId))) throw new AdminError();
}

export async function startAdminSession(tournamentId: string): Promise<void> {
  const store = await cookies();
  store.set(sessionCookieName(tournamentId), createSessionToken(tournamentId, secret()), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  });
}

export async function endAdminSession(tournamentId: string): Promise<void> {
  (await cookies()).delete(sessionCookieName(tournamentId));
}

export class AdminError extends Error {
  constructor() {
    super("Code admin requis");
  }
}
