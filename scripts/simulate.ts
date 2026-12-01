/**
 * pnpm simulate [--players 14] [--rounds 15] [--fields 1] [--team-size 3] [--seed 42] [--runs 20] [--team-repeat 10]
 * Without --players, uses the demo roster (Dimanche Intervilles).
 */
import { parseArgs } from "node:util";
import { DEMO_PLAYERS } from "../src/lib/engine/demo";
import { replayRatings } from "../src/lib/engine/ratings";
import { settingsSchema } from "../src/lib/engine/settings";
import { simulateTournament } from "../src/lib/engine/simulate";
import { computeStandings } from "../src/lib/engine/standings";
import { LEVELS, type EnginePlayer } from "../src/lib/engine/types";

const { values } = parseArgs({
  options: {
    players: { type: "string" },
    rounds: { type: "string", default: "15" },
    fields: { type: "string", default: "1" },
    "team-size": { type: "string", default: "3" },
    seed: { type: "string", default: "42" },
    runs: { type: "string", default: "20" },
    "team-repeat": { type: "string" },
  },
});

const base = settingsSchema.parse({});
const settings = settingsSchema.parse({
  fields: Number(values.fields),
  teamSize: Number(values["team-size"]),
  weights: { ...base.weights, ...(values["team-repeat"] ? { teamRepeat: Number(values["team-repeat"]) } : {}) },
});
const rounds = Number(values.rounds);
const runs = Number(values.runs);
const seed = Number(values.seed);

function roster(): EnginePlayer[] {
  if (!values.players) {
    return DEMO_PLAYERS.map((p) => ({ id: p.name, name: p.name, level: p.level, active: true, joinedAfterRound: 0 }));
  }
  return Array.from({ length: Number(values.players) }, (_, i) => ({
    id: `J${i + 1}`,
    name: `Joueur ${i + 1}`,
    level: LEVELS[(i * 4) % LEVELS.length]!,
    active: true,
    joinedAfterRound: 0,
  }));
}

const fmt = (n: number, d = 2) => n.toFixed(d);
const reports = Array.from({ length: runs }, (_, i) =>
  simulateTournament({ players: roster(), settings, rounds, seed: seed + i }),
);

const first = reports[0]!;
console.log(`\n=== Tournoi simulé (graine ${seed}) — ${first.players.length} joueurs, ${settings.teamSize}v${settings.teamSize}, ${settings.fields} terrain(s), ${rounds} rounds ===\n`);
for (const r of first.rounds) {
  const line = r.matches
    .map((m) => `T${m.field}: ${m.team1.join("+")} ${m.score1}–${m.score2} ${m.team2.join("+")}`)
    .join("  |  ");
  console.log(`R${String(r.number).padStart(2)}  ${line}   repos: ${r.resting.join(", ") || "—"}`);
}

const { current } = replayRatings(first.players, first.rounds, settings);
console.log("\nClassement :");
console.log("  #  Joueur        Niv  Pts  MJ  V-N-D   Pts/M   Diff  Note");
for (const row of computeStandings(first.players, first.rounds, settings, current)) {
  const p = first.players.find((x) => x.id === row.playerId)!;
  console.log(
    `${String(row.rank ?? "-").padStart(3)}${row.tied ? "=" : " "} ${row.name.padEnd(12)} ${p.level.padEnd(3)} ${String(row.points).padStart(4)} ${String(row.played).padStart(3)}  ${row.wins}-${row.draws}-${row.losses}  ${fmt(row.pointsPerMatch).padStart(6)} ${String(row.goalDiff).padStart(6)}  ${fmt(row.rating ?? 0)}`,
  );
}

const avg = (xs: number[]) => xs.reduce((s, x) => s + x, 0) / xs.length;
console.log(`\nStatistiques sur ${runs} tournois simulés :`);
console.log(`  Écart de matchs joués (max − min) : moyen ${fmt(avg(reports.map((r) => r.playedSpread)))}, pire ${Math.max(...reports.map((r) => r.playedSpread))}`);
console.log(`  Repos consécutifs                 : total ${reports.reduce((s, r) => s + r.consecutiveRests, 0)}`);
console.log(`  Écart de force |F1 − F2|          : moyen ${fmt(avg(reports.map((r) => r.meanGap)))}, pire ${fmt(Math.max(...reports.map((r) => r.maxGap)))}`);
console.log(`  Max. fois mêmes coéquipiers       : moyen ${fmt(avg(reports.map((r) => r.maxTeammateRepeat)), 1)}`);
console.log(`  Max. fois même équipe complète    : moyen ${fmt(avg(reports.map((r) => r.maxTeamRepeat)), 1)}, pire ${Math.max(...reports.map((r) => r.maxTeamRepeat))}\n`);
