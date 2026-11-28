import { createHmac, timingSafeEqual } from "node:crypto";

export const SESSION_TTL_SECONDS = 12 * 60 * 60;

export function sessionCookieName(tournamentId: string): string {
  return `adm_${tournamentId.replaceAll("-", "")}`;
}

function sign(tournamentId: string, exp: number, secret: string): string {
  return createHmac("sha256", secret).update(`${tournamentId}.${exp}`).digest("base64url");
}

/** Token format: "<exp unix seconds>.<hmac>". */
export function createSessionToken(tournamentId: string, secret: string, now = Date.now()): string {
  const exp = Math.floor(now / 1000) + SESSION_TTL_SECONDS;
  return `${exp}.${sign(tournamentId, exp, secret)}`;
}

export function verifySessionToken(
  token: string | undefined,
  tournamentId: string,
  secret: string,
  now = Date.now(),
): boolean {
  if (!token) return false;
  const [expStr, mac] = token.split(".");
  const exp = Number(expStr);
  if (!mac || !Number.isInteger(exp) || exp * 1000 < now) return false;
  const expected = Buffer.from(sign(tournamentId, exp, secret));
  const actual = Buffer.from(mac);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}
