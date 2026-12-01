import { describe, expect, it } from "vitest";
import { DEMO_PLAYERS } from "./demo";
import { generateRound } from "./generate";
import { settingsSchema } from "./settings";
import { simulateTournament } from "./simulate";
import { player } from "./test-utils";
import type { EnginePlayer, Level } from "./types";

const demo = (): EnginePlayer[] => DEMO_PLAYERS.map((p) => player(p.name, p.level));
const LEVELS: Level[] = ["A+", "A", "A-", "B+", "B", "B-", "C+", "C", "C-"];
const mixed = (n: number) => Array.from({ length: n }, (_, i) => player(`p${i}`, LEVELS[(i * 4) % 9]!));

describe("generateRound", () => {
  it("refuses while a round is still playing", () => {
    const res = generateRound({
      players: demo(),
      rounds: [{ number: 1, status: "playing", matches: [], resting: [] }],
      settings: settingsSchema.parse({}),
      seed: 1,
    });
    expect(res.ok).toBe(false);
  });

  it("replaces a pending proposal instead of stacking rounds", () => {
    const settings = settingsSchema.parse({});
    const res = generateRound({
      players: demo(),
      rounds: [{ number: 1, status: "proposed", matches: [], resting: [] }],
      settings,
      seed: 1,
    });
    expect(res.ok && res.number).toBe(1);
  });

  it("different seeds can give different proposals", () => {
    const settings = settingsSchema.parse({});
    const outs = new Set(
      [1, 2, 3, 4, 5].map((seed) => {
        const r = generateRound({ players: demo(), rounds: [], settings, seed });
        return r.ok ? JSON.stringify(r.matches) : "";
      }),
    );
    expect(outs.size).toBeGreaterThan(1);
  });
});

describe("simulated tournaments", () => {
  it("demo roster, 15 rounds: fair play time, no double rest, balanced matches, no team re-formed", () => {
    const reports = Array.from({ length: 10 }, (_, i) =>
      simulateTournament({ players: demo(), settings: settingsSchema.parse({}), rounds: 15, seed: 11 + i }),
    );
    for (const report of reports) {
      expect(report.playedSpread).toBeLessThanOrEqual(1);
      expect(report.consecutiveRests).toBe(0);
      expect(report.maxTeamRepeat).toBeLessThanOrEqual(1);
    }
    // Never re-forming a team costs some balance on a 10-player roster (≈ 1.4 without it).
    const meanGap = reports.reduce((s, r) => s + r.meanGap, 0) / reports.length;
    expect(meanGap).toBeLessThan(1.75);
  });

  for (const seed of [1, 2, 3]) {
    it(`16 mixed players on 2 fields, seed ${seed}`, () => {
      const report = simulateTournament({
        players: mixed(16),
        settings: settingsSchema.parse({ fields: 2 }),
        rounds: 15,
        seed,
      });
      expect(report.playedSpread).toBeLessThanOrEqual(1);
      expect(report.consecutiveRests).toBe(0);
      expect(report.meanGap).toBeLessThan(1.5);
    });
  }

  it("handles arrivals and withdrawals mid-tournament", () => {
    const report = simulateTournament({
      players: demo(),
      settings: settingsSchema.parse({}),
      rounds: 12,
      seed: 5,
      events: [
        { beforeRound: 4, apply: (ps, n) => ps.push(player("Nouveau", "B", { joinedAfterRound: n })) },
        { beforeRound: 6, apply: (ps) => (ps.find((p) => p.id === "Fab")!.active = false) },
      ],
    });
    const late = report.rounds.slice(3);
    expect(late[0]!.matches.some((m) => [...m.team1, ...m.team2].includes("Nouveau"))).toBe(true);
    for (const r of report.rounds.slice(5)) {
      expect([...r.resting, ...r.matches.flatMap((m) => [...m.team1, ...m.team2])]).not.toContain("Fab");
    }
    expect(report.consecutiveRests).toBe(0);
  });
});
