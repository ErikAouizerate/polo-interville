import { describe, expect, it } from "vitest";
import type { RoundViewData } from "@/components/round/types";
import { applySwap, locate, sameSlot } from "./swap";

const chip = (id: string, rating = 5) => ({ id, name: id, rating });
const round: RoundViewData = {
  id: "r",
  number: 1,
  status: "proposed",
  matches: [{ id: "m", field: 1, score1: 0, score2: 0, finished: false, team1: [chip("a", 9), chip("b")], team2: [chip("c"), chip("d")] }],
  resting: [chip("e", 1)],
};

describe("applySwap", () => {
  it("swaps across teams and with resting players", () => {
    const r1 = applySwap(round, "a", "c");
    expect(r1.matches[0]!.team1.map((p) => p.id)).toEqual(["c", "b"]);
    expect(r1.matches[0]!.team2.map((p) => p.id)).toEqual(["a", "d"]);
    const r2 = applySwap(round, "a", "e");
    expect(r2.matches[0]!.team1.map((p) => p.id)).toEqual(["e", "b"]);
    expect(r2.resting.map((p) => p.id)).toEqual(["a"]);
  });
  it("is its own inverse", () => {
    expect(applySwap(applySwap(round, "b", "e"), "b", "e")).toEqual(round);
  });
  it("locates slots", () => {
    expect(sameSlot(locate(round, "a")!, locate(round, "b")!)).toBe(true);
    expect(sameSlot(locate(round, "a")!, locate(round, "c")!)).toBe(false);
    expect(locate(round, "e")).toEqual({ kind: "rest" });
  });
});
