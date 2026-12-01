import { createRng, shuffle } from "./rng";
import type { Settings } from "./settings";
import { pairKey, teamKey } from "./stats";
import type { PlayerId, Ratings } from "./types";

export interface ComposedMatch {
  field: number;
  team1: PlayerId[];
  team2: PlayerId[];
}

export interface CostBreakdown {
  strength: number;
  mix: number;
  teammates: number;
  teamRepeat: number;
  opponents: number;
  fields: number;
  total: number;
}

export interface CompositionInput {
  playing: readonly PlayerId[];
  fields: number;
  teamSize: number;
  ratings: Ratings;
  teammates: ReadonlyMap<string, number>;
  /** Times each exact team (teamKey) has already played together. */
  teams: ReadonlyMap<string, number>;
  opponents: ReadonlyMap<string, number>;
  weights: Settings["weights"];
  seed: number;
}

export interface CompositionResult {
  matches: ComposedMatch[];
  cost: CostBreakdown;
  method: "exhaustive" | "annealing";
}

/** Above this many distinct layouts we switch to simulated annealing. */
export const EXHAUSTIVE_LIMIT = 50_000;

function factorial(n: number): number {
  let r = 1;
  for (let i = 2; i <= n; i++) r *= i;
  return r;
}

/** Distinct layouts: N! / ((t!)^(2f) · 2^f · f!). */
export function layoutCount(fields: number, teamSize: number): number {
  const n = 2 * fields * teamSize;
  return factorial(n) / (factorial(teamSize) ** (2 * fields) * 2 ** fields * factorial(fields));
}

/**
 * Cost of a layout given as a flat team list: teams[2m] vs teams[2m+1] on field m+1.
 */
export function layoutCost(teams: readonly (readonly PlayerId[])[], input: CompositionInput): CostBreakdown {
  const { ratings, weights } = input;
  const rating = (id: PlayerId) => ratings.get(id) ?? 0;
  const all = teams.flat().map(rating);
  const spreadAll = Math.max(...all) - Math.min(...all);

  let strength = 0;
  let mix = 0;
  let teammates = 0;
  let teamRepeat = 0;
  let opponents = 0;
  const matchTotals: number[] = [];

  const strengths = teams.map((team) => team.reduce((s, id) => s + rating(id), 0));
  for (let k = 0; k < teams.length; k++) {
    const team = teams[k]!;
    const values = team.map(rating);
    if (spreadAll > 0) mix += 1 - (Math.max(...values) - Math.min(...values)) / spreadAll;
    for (let i = 0; i < team.length; i++)
      for (let j = i + 1; j < team.length; j++) {
        const c = input.teammates.get(pairKey(team[i]!, team[j]!)) ?? 0;
        teammates += c * c;
      }
    teamRepeat += 2 ** (input.teams.get(teamKey(team)) ?? 0) - 1;
  }
  for (let m = 0; m * 2 < teams.length; m++) {
    const f1 = strengths[2 * m]!;
    const f2 = strengths[2 * m + 1]!;
    strength += (f1 - f2) ** 2;
    matchTotals.push(f1 + f2);
    for (const a of teams[2 * m]!)
      for (const b of teams[2 * m + 1]!) opponents += input.opponents.get(pairKey(a, b)) ?? 0;
  }
  const mean = matchTotals.reduce((s, x) => s + x, 0) / matchTotals.length;
  const fields = matchTotals.reduce((s, x) => s + (x - mean) ** 2, 0) / matchTotals.length;

  const total =
    weights.strength * strength +
    weights.mix * mix +
    weights.teammates * teammates +
    weights.teamRepeat * teamRepeat +
    weights.opponents * opponents +
    weights.fields * fields;
  return { strength, mix, teammates, teamRepeat, opponents, fields, total };
}

/** Index-based evaluator: precomputes ratings and pair matrices for speed. */
function makeEvaluator(input: CompositionInput) {
  const ids = input.playing;
  const n = ids.length;
  const t = input.teamSize;
  const teamsCount = n / t;
  const r = ids.map((id) => input.ratings.get(id) ?? 0);
  const tm = new Float64Array(n * n);
  const op = new Float64Array(n * n);
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) {
      if (i === j) continue;
      const key = pairKey(ids[i]!, ids[j]!);
      const c = input.teammates.get(key) ?? 0;
      tm[i * n + j] = c * c;
      op[i * n + j] = input.opponents.get(key) ?? 0;
    }
  // Already-formed teams, keyed by sorted player indices. A team can only be one of
  // these if all its pairs have been teammates, so the key is built only then.
  const index = new Map(ids.map((id, i) => [id, i]));
  const seenTeams = new Map<string, number>();
  for (const [key, c] of input.teams) {
    const members = key.split("|").map((id) => index.get(id));
    if (members.length !== t || members.some((i) => i === undefined)) continue;
    seenTeams.set((members as number[]).sort((a, b) => a - b).join(","), 2 ** c - 1);
  }
  const member = new Int32Array(t);
  const spreadAll = Math.max(...r) - Math.min(...r);
  const w = input.weights;
  const strengths = new Float64Array(teamsCount);

  /** Total cost of a layout given as a flat slot → player index array. */
  return (slots: ArrayLike<number>): number => {
    let mix = 0;
    let mates = 0;
    let repeat = 0;
    for (let k = 0; k < teamsCount; k++) {
      let sum = 0;
      let lo = Infinity;
      let hi = -Infinity;
      let allPaired = seenTeams.size > 0;
      for (let a = k * t; a < (k + 1) * t; a++) {
        const pa = slots[a]!;
        const v = r[pa]!;
        sum += v;
        if (v < lo) lo = v;
        if (v > hi) hi = v;
        for (let b = a + 1; b < (k + 1) * t; b++) {
          const c = tm[pa * n + slots[b]!]!;
          mates += c;
          if (c === 0) allPaired = false;
        }
      }
      if (allPaired) {
        for (let a = 0; a < t; a++) member[a] = slots[k * t + a]!;
        repeat += seenTeams.get(member.sort().join(",")) ?? 0;
      }
      strengths[k] = sum;
      if (spreadAll > 0) mix += 1 - (hi - lo) / spreadAll;
    }
    let strength = 0;
    let opp = 0;
    let totalSum = 0;
    let totalSq = 0;
    const fields = teamsCount / 2;
    for (let m = 0; m < fields; m++) {
      const f1 = strengths[2 * m]!;
      const f2 = strengths[2 * m + 1]!;
      strength += (f1 - f2) ** 2;
      totalSum += f1 + f2;
      totalSq += (f1 + f2) ** 2;
      for (let a = 2 * m * t; a < (2 * m + 1) * t; a++)
        for (let b = (2 * m + 1) * t; b < (2 * m + 2) * t; b++) opp += op[slots[a]! * n + slots[b]!]!;
    }
    const mean = totalSum / fields;
    const variance = Math.max(0, totalSq / fields - mean * mean);
    return (
      w.strength * strength +
      w.mix * mix +
      w.teammates * mates +
      w.teamRepeat * repeat +
      w.opponents * opp +
      w.fields * variance
    );
  };
}

function slotsToTeams(slots: ArrayLike<number>, input: CompositionInput): PlayerId[][] {
  const t = input.teamSize;
  const teams: PlayerId[][] = [];
  for (let k = 0; k * t < slots.length; k++)
    teams.push(Array.from({ length: t }, (_, i) => input.playing[slots[k * t + i]!]!));
  return teams;
}

function toMatches(teams: readonly (readonly PlayerId[])[]): ComposedMatch[] {
  const matches: ComposedMatch[] = [];
  for (let m = 0; m * 2 < teams.length; m++)
    matches.push({ field: m + 1, team1: [...teams[2 * m]!], team2: [...teams[2 * m + 1]!] });
  return matches;
}

function finish(slots: ArrayLike<number>, input: CompositionInput, method: CompositionResult["method"]) {
  const teams = slotsToTeams(slots, input);
  return { matches: toMatches(teams), cost: layoutCost(teams, input), method };
}

/**
 * Enumerates every distinct layout (fields unordered, teams within a match unordered):
 * each match's team A holds the lowest remaining index, team B is any t of the rest.
 */
function exhaustive(input: CompositionInput): CompositionResult {
  const n = input.playing.length;
  const t = input.teamSize;
  const evaluate = makeEvaluator(input);
  // Random index order so ties are broken by the seed, not by input order.
  const perm = shuffle(
    Array.from({ length: n }, (_, i) => i),
    createRng(input.seed),
  );
  const used = new Uint8Array(n);
  const slots = new Int32Array(n);
  const best = new Int32Array(n);
  let bestCost = Infinity;

  const fill = (slot: number, from: number): void => {
    if (slot === n) {
      const c = evaluate(slots);
      if (c < bestCost - 1e-9) {
        bestCost = c;
        best.set(slots);
      }
      return;
    }
    const posInTeam = slot % t;
    const teamA = Math.floor(slot / t) % 2 === 0;
    if (posInTeam === 0 && teamA) {
      // anchor: lowest unused
      let i = 0;
      while (used[i]) i++;
      used[i] = 1;
      slots[slot] = perm[i]!;
      fill(slot + 1, i + 1);
      used[i] = 0;
      return;
    }
    const start = posInTeam === 0 ? 0 : from;
    for (let i = start; i < n; i++) {
      if (used[i]) continue;
      used[i] = 1;
      slots[slot] = perm[i]!;
      fill(slot + 1, i + 1);
      used[i] = 0;
    }
  };
  fill(0, 0);
  return finish(best, input, "exhaustive");
}

function annealing(input: CompositionInput, restarts = 12, iterations = 6000): CompositionResult {
  const rng = createRng(input.seed);
  const n = input.playing.length;
  const t = input.teamSize;
  const evaluate = makeEvaluator(input);
  const best = new Int32Array(n);
  let bestCost = Infinity;

  for (let r = 0; r < restarts; r++) {
    const cur = Int32Array.from(shuffle(Array.from({ length: n }, (_, i) => i), rng));
    let curCost = evaluate(cur);
    let temp = Math.max(1, curCost / 4);
    const cooling = Math.pow(0.001, 1 / iterations);
    for (let it = 0; it < iterations; it++) {
      const i = Math.floor(rng() * n);
      let j = Math.floor(rng() * n);
      if (Math.floor(i / t) === Math.floor(j / t)) j = (j + t) % n;
      const tmp = cur[i]!;
      cur[i] = cur[j]!;
      cur[j] = tmp;
      const c = evaluate(cur);
      if (c <= curCost || rng() < Math.exp((curCost - c) / temp)) {
        curCost = c;
        if (c < bestCost) {
          bestCost = c;
          best.set(cur);
        }
      } else {
        cur[j] = cur[i]!;
        cur[i] = tmp;
      }
      temp *= cooling;
    }
  }
  return finish(best, input, "annealing");
}

export function composeTeams(input: CompositionInput): CompositionResult {
  if (input.playing.length !== 2 * input.fields * input.teamSize) {
    throw new Error("composeTeams: player count does not match fields × 2 × teamSize");
  }
  return layoutCount(input.fields, input.teamSize) <= EXHAUSTIVE_LIMIT
    ? exhaustive(input)
    : annealing(input);
}
