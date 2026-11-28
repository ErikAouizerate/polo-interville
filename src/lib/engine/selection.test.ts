import { describe, expect, it } from "vitest";
import { createRng, shuffle } from "./rng";
import { selectPlayers } from "./selection";
import { settingsSchema, type Settings } from "./settings";
import { computeStats } from "./stats";
import { player } from "./test-utils";
import type { EnginePlayer, EngineRound } from "./types";

/** Plays one round with random teams (composition is tested elsewhere). */
function playRound(players: EnginePlayer[], rounds: EngineRound[], settings: Settings, seed: number) {
  const stats = computeStats(players, rounds);
  const sel = selectPlayers(players, stats, settings, seed);
  if (!sel.ok) throw new Error(sel.reason);
  const order = shuffle(sel.playing, createRng(seed + 1));
  const t = settings.teamSize;
  const matches = Array.from({ length: sel.fields }, (_, f) => ({
    field: f + 1,
    team1: order.slice(f * 2 * t, f * 2 * t + t),
    team2: order.slice(f * 2 * t + t, (f + 1) * 2 * t),
    score1: 1,
    score2: 0,
    finished: true,
  }));
  rounds.push({ number: rounds.length + 1, status: "finished", matches, resting: sel.resting });
  return sel;
}

const ids = (n: number) => Array.from({ length: n }, (_, i) => `p${i + 1}`);

function consecutiveRestViolations(rounds: EngineRound[]): number {
  let count = 0;
  for (let i = 1; i < rounds.length; i++) {
    const prev = new Set(rounds[i - 1]!.resting);
    count += rounds[i]!.resting.filter((id) => prev.has(id)).length;
  }
  return count;
}

describe("selectPlayers — fairness over 15 rounds", () => {
  for (const [n, teamSize, fields] of [
    [10, 3, 1],
    [7, 3, 1],
    [11, 3, 1],
    [14, 3, 2],
    [17, 2, 3],
    [20, 3, 3],
  ] as const) {
    it(`${n} players, ${teamSize}v${teamSize}, ${fields} field(s)`, () => {
      const settings = settingsSchema.parse({ teamSize, fields });
      const players = ids(n).map((id) => player(id));
      const rounds: EngineRound[] = [];
      for (let r = 0; r < 15; r++) {
        playRound(players, rounds, settings, 1000 + r);
        const played = [...computeStats(players, rounds).players.values()].map((s) => s.played);
        expect(Math.max(...played) - Math.min(...played)).toBeLessThanOrEqual(1);
      }
      const restPerRound = n - fields * 2 * teamSize;
      if (restPerRound <= fields * 2 * teamSize) {
        expect(consecutiveRestViolations(rounds)).toBe(0);
      }
    });
  }

  it("is reproducible with the same seed", () => {
    const settings = settingsSchema.parse({});
    const players = ids(10).map((id) => player(id));
    const a = selectPlayers(players, computeStats(players, []), settings, 42);
    const b = selectPlayers(players, computeStats(players, []), settings, 42);
    expect(a).toEqual(b);
  });
});

describe("selectPlayers — roster changes", () => {
  const settings = settingsSchema.parse({});

  it("late arrival enters the next round, then does not play every round", () => {
    const players = ids(10).map((id) => player(id));
    const rounds: EngineRound[] = [];
    for (let r = 0; r < 5; r++) playRound(players, rounds, settings, r);
    players.push(player("late", "A", { joinedAfterRound: 5 }));
    const first = playRound(players, rounds, settings, 99);
    expect(first.playing).toContain("late");
    let rests = 0;
    for (let r = 0; r < 6; r++) {
      const sel = playRound(players, rounds, settings, 200 + r);
      if (sel.resting.includes("late")) rests++;
    }
    expect(rests).toBeGreaterThan(0);
    const stats = computeStats(players, rounds).players;
    const eff = [...stats.values()].map((s) => s.effectivePlayed);
    expect(Math.max(...eff) - Math.min(...eff)).toBeLessThanOrEqual(1);
  });

  it("withdrawn player is never selected but keeps stats; reactivation catches up", () => {
    const players = ids(10).map((id) => player(id));
    const rounds: EngineRound[] = [];
    for (let r = 0; r < 3; r++) playRound(players, rounds, settings, r);
    const p1 = players[0]!;
    const playedBefore = computeStats(players, rounds).players.get("p1")!.played;
    p1.active = false;
    for (let r = 0; r < 4; r++) {
      const sel = playRound(players, rounds, settings, 50 + r);
      expect([...sel.playing, ...sel.resting]).not.toContain("p1");
    }
    expect(computeStats(players, rounds).players.get("p1")!.played).toBe(playedBefore);
    p1.active = true;
    p1.joinedAfterRound = rounds.length;
    const s = computeStats(players, rounds).players.get("p1")!;
    const others = [...computeStats(players, rounds).players.entries()]
      .filter(([id]) => id !== "p1")
      .map(([, v]) => v.played);
    expect(s.effectivePlayed).toBe(Math.min(...others));
  });

  it("suggests a smaller team size when too few players", () => {
    const players = ids(5).map((id) => player(id));
    const sel = selectPlayers(players, computeStats(players, []), settings, 1);
    expect(sel.ok).toBe(false);
    if (!sel.ok) expect(sel.suggestedTeamSize).toBe(2);
  });

  it("uses fewer fields when needed", () => {
    const players = ids(9).map((id) => player(id));
    const s2 = settingsSchema.parse({ fields: 2 });
    const sel = selectPlayers(players, computeStats(players, []), s2, 1);
    expect(sel.ok && sel.fields).toBe(1);
    if (sel.ok) expect(sel.notice).toBeDefined();
  });
});
