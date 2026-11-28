import { createRng } from "./rng";
import type { Settings } from "./settings";
import type { HistoryStats } from "./stats";
import type { EnginePlayer, PlayerId } from "./types";

export type SelectionResult =
  | {
      ok: true;
      playing: PlayerId[];
      resting: PlayerId[];
      /** Fields actually used (may be lower than settings.fields). */
      fields: number;
      notice?: string;
    }
  | { ok: false; reason: string; suggestedTeamSize?: number };

export function selectPlayers(
  players: readonly EnginePlayer[],
  stats: HistoryStats,
  settings: Settings,
  seed: number,
): SelectionResult {
  const active = players.filter((p) => p.active);
  const perField = 2 * settings.teamSize;
  const n = active.length;

  if (n < perField) {
    const suggested = Math.floor(n / 2);
    if (suggested >= 2) {
      return {
        ok: false,
        reason: `Seulement ${n} joueurs actifs : il en faut ${perField} pour du ${settings.teamSize}v${settings.teamSize}. Passer en ${suggested}v${suggested} ?`,
        suggestedTeamSize: suggested,
      };
    }
    return { ok: false, reason: `Pas assez de joueurs actifs (${n}).` };
  }

  const fields = Math.min(settings.fields, Math.floor(n / perField));
  const notice =
    fields < settings.fields
      ? `Pas assez de joueurs pour ${settings.fields} terrains : round généré sur ${fields} terrain(s).`
      : undefined;

  const rng = createRng(seed);
  const keyed = active.map((p) => {
    const s = stats.players.get(p.id);
    return {
      id: p.id,
      played: s?.effectivePlayed ?? 0,
      rested: s?.restedLastRound ? 0 : 1,
      consecutive: s?.consecutive ?? 0,
      tie: rng(),
    };
  });
  keyed.sort(
    (a, b) =>
      a.played - b.played || a.rested - b.rested || a.consecutive - b.consecutive || a.tie - b.tie,
  );
  const slots = fields * perField;
  return {
    ok: true,
    playing: keyed.slice(0, slots).map((k) => k.id),
    resting: keyed.slice(slots).map((k) => k.id),
    fields,
    notice,
  };
}
