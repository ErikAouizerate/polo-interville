import { composeTeams, type ComposedMatch, type CostBreakdown } from "./composition";
import { replayRatings } from "./ratings";
import { selectPlayers } from "./selection";
import type { Settings } from "./settings";
import { computeStats } from "./stats";
import type { EnginePlayer, EngineRound, PlayerId, Ratings } from "./types";

export interface GenerateInput {
  players: readonly EnginePlayer[];
  /** Past rounds. A pending "proposed" round is ignored (it is being replaced). */
  rounds: readonly EngineRound[];
  settings: Settings;
  seed: number;
}

export type GenerateResult =
  | {
      ok: true;
      number: number;
      matches: ComposedMatch[];
      resting: PlayerId[];
      /** Ratings used for generation (snapshot stored with the round). */
      ratings: Ratings;
      cost: CostBreakdown;
      notice?: string;
    }
  | { ok: false; reason: string; suggestedTeamSize?: number };

export function generateRound({ players, rounds, settings, seed }: GenerateInput): GenerateResult {
  const history = rounds.filter((r) => r.status !== "proposed");
  if (history.some((r) => r.status !== "finished")) {
    return { ok: false, reason: "Le round en cours n'est pas terminé." };
  }
  const stats = computeStats(players, history);
  const selection = selectPlayers(players, stats, settings, seed);
  if (!selection.ok) return selection;

  const { current: ratings } = replayRatings(players, history, settings);
  const composition = composeTeams({
    playing: selection.playing,
    fields: selection.fields,
    teamSize: settings.teamSize,
    ratings,
    teammates: stats.teammates,
    teams: stats.teams,
    opponents: stats.opponents,
    weights: settings.weights,
    seed: seed ^ 0x5bd1e995,
  });

  const involved = new Set([...selection.playing, ...selection.resting]);
  return {
    ok: true,
    number: history.length + 1,
    matches: composition.matches,
    resting: selection.resting,
    ratings: new Map([...ratings].filter(([id]) => involved.has(id))),
    cost: composition.cost,
    notice: selection.notice,
  };
}
