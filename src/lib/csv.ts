import type { TournamentSnapshot } from "./db/snapshot";
import type { StandingRow } from "./engine/standings";

const SEP = ";"; // French spreadsheet default

function cell(v: string | number | null | undefined): string {
  if (v === null || v === undefined) return "";
  const s = typeof v === "number" ? String(v).replace(".", ",") : v;
  return /[";\n\r]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
}

export function toCsv(rows: (string | number | null | undefined)[][]): string {
  // BOM so Excel opens UTF-8 accents correctly.
  return "﻿" + rows.map((r) => r.map(cell).join(SEP)).join("\r\n") + "\r\n";
}

export function standingsCsv(rows: StandingRow[]): string {
  return toCsv([
    ["Rang", "Joueur", "Points", "Matchs", "V", "N", "D", "Points/match", "Diff. buts", "Buts pour", "Note", "Statut"],
    ...rows.map((r) => [
      r.rank === null ? "-" : `${r.rank}${r.tied ? "=" : ""}`,
      r.name,
      r.points,
      r.played,
      r.wins,
      r.draws,
      r.losses,
      Math.round(r.pointsPerMatch * 100) / 100,
      r.goalDiff,
      r.goalsFor,
      r.rating === null ? null : Math.round(r.rating * 100) / 100,
      r.active ? "actif" : "retiré",
    ]),
  ]);
}

export function matchesCsv(snapshot: TournamentSnapshot): string {
  const names = new Map(snapshot.players.map((p) => [p.id, p.name]));
  const team = (ids: string[]) => ids.map((id) => names.get(id) ?? "?").join(" + ");
  const strength = (ids: string[], ratings: Map<string, number>) =>
    Math.round(ids.reduce((s, id) => s + (ratings.get(id) ?? 0), 0) * 100) / 100;
  return toCsv([
    ["Round", "Terrain", "Équipe 1", "Force 1", "Score 1", "Score 2", "Force 2", "Équipe 2", "Statut", "Repos"],
    ...snapshot.rounds
      .filter((r) => r.status !== "proposed")
      .flatMap((r) =>
        r.matches.map((m) => [
          r.number,
          m.field,
          team(m.team1),
          strength(m.team1, r.ratingsAtGeneration),
          m.score1,
          m.score2,
          strength(m.team2, r.ratingsAtGeneration),
          team(m.team2),
          m.finished ? "terminé" : "en cours",
          team(r.resting),
        ]),
      ),
  ]);
}
