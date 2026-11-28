import { describe, expect, it } from "vitest";
import { parsePlayerList } from "./parse-players";

describe("parsePlayerList", () => {
  it("parses names (with spaces) and levels with various separators", () => {
    const { players, errors } = parsePlayerList("David A-\nPierre\tB-\n\nJean Paul ; c+\nLéa, A\nLoïc a +");
    expect(errors).toEqual([]);
    expect(players.map((p) => [p.name, p.level])).toEqual([
      ["David", "A-"],
      ["Pierre", "B-"],
      ["Jean Paul", "C+"],
      ["Léa", "A"],
      ["Loïc", "A+"],
    ]);
  });

  it("reports invalid lines and duplicates", () => {
    const { players, errors } = parsePlayerList("Fab\nZoé D\nBen A+\nben B");
    expect(players).toHaveLength(1);
    expect(errors.map((e) => e.line)).toEqual([1, 2, 4]);
  });
});
