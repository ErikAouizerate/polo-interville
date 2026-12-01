import { describe, expect, it } from "vitest";
import { replayRatings } from "./ratings";
import { defaultSettings, settingsSchema } from "./settings";
import { match, player, round } from "./test-utils";
import { nearestLevel, partnerStats, playerTimeline } from "./timeline";

describe("playerTimeline", () => {
  const players = ["a", "b", "c", "d", "e"].map((id) => player(id, "B"));
  // Formula checks use K = 1 without the goal-difference multiplier.
  const settings = settingsSchema.parse({ teamSize: 2, elo: { ...defaultSettings().elo, k: 1, goalDiff: false } });
  const rounds = [
    round(1, [match(["a", "b"], ["c", "d"], 5, 3)], ["e"]),
    round(2, [match(["e", "a"], ["b", "c"], 1, 4)], ["d"]),
    { ...round(3, [{ ...match(["a", "d"], ["b", "e"], 2, 2), finished: false }], ["c"]), status: "playing" as const },
  ];

  it("lists outcomes, partners, scores and rating changes per round", () => {
    const { baseRating, entries } = playerTimeline("a", players, rounds, settings);
    expect(baseRating).toBe(5);
    expect(entries.map((e) => e.outcome)).toEqual(["win", "loss", "pending"]);
    expect(entries[0]).toMatchObject({ teammates: ["b"], opponents: ["c", "d"], goalsFor: 5, goalsAgainst: 3, ratingBefore: 5 });
    expect(entries[0]!.ratingAfter).toBeCloseTo(5.5);
    expect(entries[1]!.ratingBefore).toBeCloseTo(5.5);
    expect(entries[2]!.ratingAfter).toBe(entries[2]!.ratingBefore);
    // last finished rating matches the replay
    expect(entries[1]!.ratingAfter).toBeCloseTo(replayRatings(players, rounds, settings).current.get("a")!);
  });

  it("includes rests", () => {
    const { entries } = playerTimeline("e", players, rounds, settings);
    expect(entries.map((e) => e.outcome)).toEqual(["rest", "loss", "pending"]);
    expect(entries[0]!.delta).toBe(0);
  });
});

describe("partnerStats", () => {
  const players = ["a", "b", "c", "d", "e"].map((id) => player(id, "B"));
  const settings = settingsSchema.parse({ teamSize: 2 });
  const rounds = [
    round(1, [match(["a", "b"], ["c", "d"], 5, 3)], ["e"]),
    round(2, [match(["a", "c"], ["b", "d"], 1, 4)], ["e"]),
    round(3, [match(["a", "b"], ["d", "e"], 2, 2)], ["c"]),
    { ...round(4, [{ ...match(["a", "c"], ["b", "e"], 0, 9), finished: false }], ["d"]), status: "playing" as const },
  ];
  const { entries } = playerTimeline("a", players, rounds, settings);
  const { teammates, opponents } = partnerStats(entries, settings.points);

  it("ranks teammates by points per match, ignoring unfinished matches", () => {
    expect(teammates.map((t) => [t.id, t.played, t.points])).toEqual([
      ["b", 2, 4],
      ["c", 1, 0],
    ]);
    expect(teammates[0]).toMatchObject({ wins: 1, draws: 1, losses: 0, goalDiff: 2, pointsPerMatch: 2 });
  });

  it("ranks opponents from the toughest (fewest points against them)", () => {
    // b: 1 loss → 0 pts; d: W, L, D → 4/3; e: D → 1; c: W → 3
    expect(opponents.map((o) => o.id)).toEqual(["b", "e", "d", "c"]);
  });
});

describe("nearestLevel", () => {
  it("maps ratings to the closest letter", () => {
    const scale = defaultSettings().levelScale;
    expect(nearestLevel(7.4, scale)).toBe("A-");
    expect(nearestLevel(9.5, scale)).toBe("A+");
    expect(nearestLevel(0.5, scale)).toBe("C-");
    expect(nearestLevel(5, scale)).toBe("B");
  });
});
