import { z } from "zod";
import { AdminError } from "./auth/admin";

export type ActionResult<T = undefined> = { ok: true; data: T } | { ok: false; error: string };

export class UserError extends Error {}

function pgCode(err: unknown): string | undefined {
  let e: unknown = err;
  for (let i = 0; i < 3 && e && typeof e === "object"; i++) {
    const code = (e as { code?: unknown }).code;
    if (typeof code === "string") return code;
    e = (e as { cause?: unknown }).cause;
  }
  return undefined;
}

/** Runs a server action body and maps known errors to French messages. */
export async function run<T>(fn: () => Promise<T>): Promise<ActionResult<T>> {
  try {
    return { ok: true, data: await fn() };
  } catch (err) {
    if (err instanceof AdminError) return { ok: false, error: "Code admin requis : reconnecte-toi." };
    if (err instanceof UserError) return { ok: false, error: err.message };
    if (err instanceof z.ZodError) {
      return { ok: false, error: err.issues[0]?.message ?? "Données invalides" };
    }
    const code = pgCode(err);
    if (code === "23505") return { ok: false, error: "Conflit : cet élément existe déjà (nom en double ou round déjà ouvert)." };
    if (code === "23514" || code === "23503") return { ok: false, error: "Donnée refusée par la base (contrainte d'intégrité)." };
    // Let Next.js redirects / notFound propagate.
    if (err && typeof err === "object" && "digest" in err) throw err;
    console.error(err);
    return { ok: false, error: "Erreur inattendue, réessaie." };
  }
}
