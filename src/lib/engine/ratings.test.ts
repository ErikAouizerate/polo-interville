import { describe, expect, it } from "vitest";
import { expectedScore, goalDiffMultiplier, replayRatings } from "./ratings";
import { defaultSettings, eloScale, settingsSchema } from "./settings";
import { match, player, round } from "./test-utils";

describe("settings", () => {
  it("defaults scale to 4 × teamSize", () => {
    expect(eloScale(defaultSettings())).toBe(12);
    expect(eloScale(settingsSchema.parse({ teamSize: 2 }))).toBe(8);
  });
});

describe("expectedScore", () => {
  it("is 0.5 for equal teams and symmetric", () => {
    expect(expectedScore(15, 15, 12)).toBeCloseTo(0.5);
    expect(expectedScore(18, 15, 12) + expectedScore(15, 18, 12)).toBeCloseTo(1);
  });
  it("gives ~0.64 for a one-step edge per player in 3v3", () => {
    expect(expectedScore(18, 15, 12)).toBeCloseTo(0.64, 2);
  });
});

describe("goalDiffMultiplier", () => {
  it("is 1 for one-goal games and capped", () => {
    expect(goalDiffMultiplier(5, 4, 1.75)).toBe(1);
    expect(goalDiffMultiplier(5, 2, 1.75)).toBe(1.5);
    expect(goalDiffMultiplier(10, 0, 1.75)).toBe(1.75);
  });
});

describe("replayRatings", () => {
  const players = ["a", "b", "c", "d"].map((id) => player(id, "B"));
  // Formula checks use K = 1 without the goal-difference multiplier.
  const settings = settingsSchema.parse({ teamSize: 2, elo: { ...defaultSettings().elo, k: 1, goalDiff: false } });

  it("starts at base level", () => {
    const { current } = replayRatings(players, [], settings);
    expect(current.get("a")).toBe(5);
  });

  it("rewards winners and penalises losers by K × (R − E)", () => {
    const rounds = [round(1, [match(["a", "b"], ["c", "d"], 5, 3)])];
    const { current } = replayRatings(players, rounds, settings);
    expect(current.get("a")).toBeCloseTo(5.5);
    expect(current.get("c")).toBeCloseTo(4.5);
  });

  it("treats equal scores as a draw (no change between equal teams)", () => {
    const rounds = [round(1, [match(["a", "b"], ["c", "d"], 2, 2)])];
    expect(replayRatings(players, rounds, settings).current.get("a")).toBeCloseTo(5);
  });

  it("ignores unfinished rounds", () => {
    const r = round(1, [match(["a", "b"], ["c", "d"], 5, 3)]);
    const { current } = replayRatings(players, [{ ...r, status: "playing" }], settings);
    expect(current.get("a")).toBe(5);
  });

  it("clamps to configured bounds", () => {
    const s = settingsSchema.parse({
      teamSize: 2,
      elo: { scale: null, k: 5, goalDiff: false, goalDiffCap: 1.75, min: 4, max: 6 },
    });
    const rounds = [1, 2, 3].map((n) => round(n, [match(["a", "b"], ["c", "d"], 5, 0)]));
    const { current } = replayRatings(players, rounds, s);
    expect(current.get("a")).toBe(6);
    expect(current.get("c")).toBe(4);
  });

  it("uses pre-round ratings for every match of a round", () => {
    const six = ["a", "b", "c", "d", "e", "f", "g", "h"].map((id) => player(id, "B"));
    const r = round(1, [
      match(["a", "b"], ["c", "d"], 5, 0, 1),
      match(["e", "f"], ["g", "h"], 5, 0, 2),
    ]);
    const swapped = { ...r, matches: [...r.matches].reverse() };
    const x = replayRatings(six, [r], settings).current;
    const y = replayRatings(six, [swapped], settings).current;
    expect([...x.entries()]).toEqual([...y.entries()]);
  });

  it("recomputes everything downstream after a past score correction", () => {
    const original = [
      round(1, [match(["a", "b"], ["c", "d"], 5, 0)]),
      round(2, [match(["a", "c"], ["b", "d"], 3, 2)]),
    ];
    const corrected = [round(1, [match(["a", "b"], ["c", "d"], 0, 5)]), original[1]!];
    const before = replayRatings(players, original, settings);
    const after = replayRatings(players, corrected, settings);
    expect(after.beforeRound.get(2)!.get("a")).toBeCloseTo(4.5);
    expect(after.current.get("a")).not.toBeCloseTo(before.current.get("a")!);
    // Equivalent to having played the corrected history from scratch.
    const fresh = replayRatings(players, corrected.map((r) => ({ ...r })), settings);
    expect([...after.current]).toEqual([...fresh.current]);
  });
});
