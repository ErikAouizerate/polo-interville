import { describe, expect, it } from "vitest";
import { settingsSchema } from "./settings";
import { computeStandings } from "./standings";
import { match, player, round } from "./test-utils";

const players = ["a", "b", "c", "d"].map((id) => player(id));

describe("computeStandings", () => {
  const settings = settingsSchema.parse({ teamSize: 2, rankingMode: "total" });

  it("counts points, W/D/L, goal diff and goals for", () => {
    const rounds = [
      round(1, [match(["a", "b"], ["c", "d"], 5, 2)]),
      round(2, [match(["a", "c"], ["b", "d"], 3, 3)]),
    ];
    const rows = computeStandings(players, rounds, settings);
    const a = rows.find((r) => r.playerId === "a")!;
    expect(a).toMatchObject({ points: 4, played: 2, wins: 1, draws: 1, losses: 0, goalDiff: 3, goalsFor: 8 });
    const d = rows.find((r) => r.playerId === "d")!;
    expect(d).toMatchObject({ points: 1, wins: 0, draws: 1, losses: 1, goalDiff: -3, goalsFor: 5 });
    expect(rows[0]!.playerId).toBe("a");
  });

  it("breaks ties by goal diff then goals for, and shows real ties", () => {
    const rounds = [
      round(1, [match(["a", "b"], ["c", "d"], 5, 4)]),
      round(2, [match(["a", "c"], ["b", "d"], 2, 0)]),
    ];
    const rows = computeStandings(players, rounds, settings);
    // a: 6 pts; b and c: 3 pts each — b GD -1, GF 5 ; c GD +1, GF 6
    expect(rows.map((r) => r.playerId)).toEqual(["a", "c", "b", "d"]);
    const tie = computeStandings(players, [round(1, [match(["a", "b"], ["c", "d"], 1, 1)])], settings);
    expect(tie.every((r) => r.rank === 1 && r.tied)).toBe(true);
  });

  it("ranks by points per match in perMatch mode", () => {
    const five = [...players, player("late")];
    const rounds = [
      round(1, [match(["a", "b"], ["c", "d"], 1, 0)]),
      round(2, [match(["a", "c"], ["late", "d"], 1, 0)]),
      round(3, [match(["late", "b"], ["c", "d"], 1, 0)]),
    ];
    const perMatch = computeStandings(five, rounds, settingsSchema.parse({ teamSize: 2 }));
    // a: 2/2 = 3.0 ppm, late: 1 win 1 loss = 1.5, b: 2 wins/2 = 3
    expect(perMatch[0]!.pointsPerMatch).toBe(3);
    expect(perMatch.find((r) => r.playerId === "late")!.pointsPerMatch).toBe(1.5);
  });

  it("counts finished matches of a round in play, ignores proposals and pending matches", () => {
    const rounds = [
      { ...round(1, [match(["a", "b"], ["c", "d"], 1, 0)]), status: "playing" as const },
      { ...round(2, [match(["a", "b"], ["c", "d"], 1, 0)]), status: "proposed" as const },
      round(3, [{ ...match(["a", "b"], ["c", "d"], 9, 0), finished: false }]),
    ];
    const rows = computeStandings(players, rounds, settings);
    expect(rows.find((r) => r.playerId === "a")!.played).toBe(1);
  });

  it("puts players below the minimum matches unranked at the bottom", () => {
    const s = settingsSchema.parse({ teamSize: 2, minMatchesForFinal: 2 });
    const five = [...players, player("e")];
    const rounds = [
      round(1, [match(["e", "b"], ["c", "d"], 9, 0)], ["a"]),
      round(2, [match(["a", "b"], ["c", "d"], 1, 0)], ["e"]),
    ];
    const rows = computeStandings(five, rounds, s);
    expect(rows.at(-1)!.rank).toBeNull();
    const ranked = rows.filter((r) => r.rank !== null).map((r) => r.playerId);
    expect(ranked).toEqual(["b", "c", "d"]);
  });

  it("keeps withdrawn players in the table", () => {
    const ps = players.map((p) => (p.id === "a" ? { ...p, active: false } : p));
    const rows = computeStandings(ps, [round(1, [match(["a", "b"], ["c", "d"], 1, 0)])], settings);
    expect(rows.find((r) => r.playerId === "a")).toMatchObject({ active: false, wins: 1 });
  });
});
