import { describe, expect, it } from "vitest";
import { composeTeams, layoutCost, layoutCount, type CompositionInput } from "./composition";
import { createRng, shuffle } from "./rng";
import { defaultSettings } from "./settings";
import { pairKey, teamKey } from "./stats";

function input(ratings: Record<string, number>, extra: Partial<CompositionInput> = {}): CompositionInput {
  const ids = Object.keys(ratings);
  return {
    playing: ids,
    fields: 1,
    teamSize: ids.length / 2,
    ratings: new Map(Object.entries(ratings)),
    teammates: new Map(),
    teams: new Map(),
    opponents: new Map(),
    weights: defaultSettings().weights,
    seed: 7,
    ...extra,
  };
}

const gap = (m: { team1: string[]; team2: string[] }, r: Map<string, number>) =>
  Math.abs(m.team1.reduce((s, id) => s + r.get(id)!, 0) - m.team2.reduce((s, id) => s + r.get(id)!, 0));

describe("layoutCount", () => {
  it("matches known values", () => {
    expect(layoutCount(1, 3)).toBe(10);
    expect(layoutCount(2, 3)).toBe(46200);
    expect(layoutCount(2, 2)).toBe(315);
  });
});

describe("composeTeams", () => {
  it("finds the perfectly balanced split for the demo roster", () => {
    // Loïc A+, Ben A+, Liv A, Léa A, Fab C-, Pierre B-  → 9+9+8+8+1+4 = 39
    const inp = input({ loic: 9, ben: 9, liv: 8, lea: 8, fab: 1, pierre: 4 });
    const res = composeTeams(inp);
    expect(res.method).toBe("exhaustive");
    // 39 is odd, so a gap of 1 is optimal
    expect(gap(res.matches[0]!, inp.ratings)).toBe(1);
  });

  it("prefers mixing strong with weak when strength is tied", () => {
    const inp = input(
      { a: 8, b: 8, c: 2, d: 2 },
      { weights: { strength: 0, mix: 1, teammates: 0, teamRepeat: 0, opponents: 0, fields: 0 } },
    );
    const { matches } = composeTeams(inp);
    expect(matches[0]!.team1.map((id) => inp.ratings.get(id)).sort()).toEqual([2, 8]);
  });

  it("avoids repeating frequent teammates", () => {
    const inp = input(
      { a: 5, b: 5, c: 5, d: 5 },
      { teammates: new Map([[pairKey("a", "b"), 3]]) },
    );
    const { matches } = composeTeams(inp);
    const m = matches[0]!;
    expect(m.team1.includes("a")).not.toBe(m.team1.includes("b"));
  });

  it("avoids re-forming a whole team more than its pairs alone would", () => {
    // Each pair of a, b, c and of d, e, f has been together once (same cost for any
    // 3v3 split), but only {a, b, c} played as a full team.
    const pairs = ["a|b", "a|c", "b|c", "d|e", "d|f", "e|f"].map((k) => [k, 1] as const);
    const ratings = { a: 5, b: 5, c: 5, d: 5, e: 5, f: 5 };
    const base = { teammates: new Map(pairs) };
    const withTeam = input(ratings, { ...base, teams: new Map([["a|b|c", 1]]) });
    const sameTeam = (m: { team1: string[]; team2: string[] }) =>
      [m.team1, m.team2].some((t) => [...t].sort().join("|") === "a|b|c");
    expect(layoutCost([["a", "b", "c"], ["d", "e", "f"]], withTeam).teamRepeat).toBe(1);
    expect(sameTeam(composeTeams(withTeam).matches[0]!)).toBe(false);
  });

  it("makes each extra repeat of a team cost twice as much", () => {
    const ratings = { a: 5, b: 5, c: 5, d: 5, e: 5, f: 5 };
    const cost = (c: number) =>
      layoutCost([["a", "b", "c"], ["d", "e", "f"]], input(ratings, { teams: new Map([["a|b|c", c]]) })).teamRepeat;
    expect([0, 1, 2, 3].map(cost)).toEqual([0, 1, 3, 7]);
  });

  it("balances fields against each other", () => {
    const ratings = { a: 9, b: 9, c: 9, d: 9, e: 1, f: 1, g: 1, h: 1 };
    const inp = input(ratings, { fields: 2, teamSize: 2 });
    const { matches } = composeTeams(inp);
    const totals = matches.map((m) => [...m.team1, ...m.team2].reduce((s, id) => s + inp.ratings.get(id)!, 0));
    expect(totals[0]).toBe(totals[1]);
  });

  it("exhaustive search is never beaten by a random layout", () => {
    const rng = createRng(3);
    const ratings = Object.fromEntries(Array.from({ length: 8 }, (_, i) => [`p${i}`, 1 + Math.floor(rng() * 9)]));
    const teammates = new Map([[pairKey("p0", "p1"), 2], [pairKey("p2", "p5"), 1]]);
    const teams = new Map([[teamKey(["p0", "p1"]), 2]]);
    const inp = input(ratings, { fields: 2, teamSize: 2, teammates, teams });
    const res = composeTeams(inp);
    for (let i = 0; i < 2000; i++) {
      const p = shuffle(inp.playing, rng);
      const teams = [p.slice(0, 2), p.slice(2, 4), p.slice(4, 6), p.slice(6, 8)];
      expect(layoutCost(teams, inp).total).toBeGreaterThanOrEqual(res.cost.total - 1e-9);
    }
  });

  it("is deterministic for a seed", () => {
    const inp = input({ a: 5, b: 5, c: 5, d: 5, e: 5, f: 5 });
    expect(composeTeams(inp)).toEqual(composeTeams(inp));
  });

  for (const [fields, teamSize] of [
    [2, 3],
    [3, 3],
    [4, 2],
    [2, 5],
  ] as const) {
    it(`stays under 200 ms for ${fields} fields of ${teamSize}v${teamSize}`, () => {
      const n = 2 * fields * teamSize;
      const ratings = Object.fromEntries(Array.from({ length: n }, (_, i) => [`p${i}`, 1 + (i * 7) % 9]));
      const start = performance.now();
      const res = composeTeams(input(ratings, { fields, teamSize }));
      const elapsed = performance.now() - start;
      expect(elapsed).toBeLessThan(200);
      expect(res.matches).toHaveLength(fields);
      for (const m of res.matches) expect(gap(m, new Map(Object.entries(ratings)))).toBeLessThanOrEqual(1);
    });
  }
});
