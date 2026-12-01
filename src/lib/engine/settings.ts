import { z } from "zod";
import { LEVELS, type Level } from "./types";

const defaultLevelScale: Record<Level, number> = {
  "A+": 9,
  A: 8,
  "A-": 7,
  "B+": 6,
  B: 5,
  "B-": 4,
  "C+": 3,
  C: 2,
  "C-": 1,
};

const TEAM_REPEAT_WEIGHT = 1000;

const levelScaleSchema = z.object(
  Object.fromEntries(LEVELS.map((l) => [l, z.number().min(0).max(100)])) as Record<
    Level,
    z.ZodNumber
  >,
);

export const settingsSchema = z.object({
  teamSize: z.number().int().min(2).max(5).default(3),
  fields: z.number().int().min(1).max(8).default(1),
  matchFormat: z.string().max(80).default("10 min ou 5 buts"),
  drawsAllowed: z.boolean().default(true),
  points: z
    .object({
      win: z.number().min(0).max(10),
      draw: z.number().min(0).max(10),
      loss: z.number().min(0).max(10),
    })
    .default({ win: 3, draw: 1, loss: 0 }),
  rankingMode: z.enum(["perMatch", "total"]).default("perMatch"),
  minMatchesForFinal: z.number().int().min(0).max(50).default(0),
  levelScale: levelScaleSchema.default(defaultLevelScale),
  elo: z
    .object({
      /** Logistic scale factor. null = 4 × teamSize. */
      scale: z.number().positive().nullable(),
      k: z.number().min(0).max(5),
      goalDiff: z.boolean(),
      goalDiffCap: z.number().min(1).max(3),
      min: z.number(),
      max: z.number(),
    })
    .default({ scale: null, k: 1.5, goalDiff: true, goalDiffCap: 1.75, min: -20, max: 20 }),
  weights: z
    .object({
      strength: z.number().min(0),
      mix: z.number().min(0),
      teammates: z.number().min(0),
      /** Penalty for re-forming an exact team: weight × (2^times − 1). */
      teamRepeat: z.number().min(0).default(TEAM_REPEAT_WEIGHT),
      opponents: z.number().min(0),
      fields: z.number().min(0),
    })
    .default({ strength: 10, mix: 2, teammates: 6, teamRepeat: TEAM_REPEAT_WEIGHT, opponents: 0.5, fields: 3 }),
  showRatingsPublic: z.boolean().default(false),
});

export type Settings = z.infer<typeof settingsSchema>;

export function defaultSettings(): Settings {
  return settingsSchema.parse({});
}

export function eloScale(settings: Settings): number {
  return settings.elo.scale ?? 4 * settings.teamSize;
}
