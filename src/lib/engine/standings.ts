import type { Settings } from "./settings";
import type { EnginePlayer, EngineRound, PlayerId, Ratings } from "./types";

export interface StandingRow {
  playerId: PlayerId;
  name: string;
  active: boolean;
  /** Competition rank (1, 2, 2, 4…). null when below the minimum matches. */
  rank: number | null;
  /** True when sharing its rank with another player. */
  tied: boolean;
  eligible: boolean;
  points: number;
  played: number;
  wins: number;
  draws: number;
  losses: number;
  pointsPerMatch: number;
  goalDiff: number;
  goalsFor: number;
  rating: number | null;
}

export function computeStandings(
  players: readonly EnginePlayer[],
  rounds: readonly EngineRound[],
  settings: Settings,
  ratings?: Ratings,
): StandingRow[] {
  const rows = new Map<PlayerId, StandingRow>(
    players.map((p) => [
      p.id,
      {
        playerId: p.id,
        name: p.name,
        active: p.active,
        rank: null,
        tied: false,
        eligible: false,
        points: 0,
        played: 0,
        wins: 0,
        draws: 0,
        losses: 0,
        pointsPerMatch: 0,
        goalDiff: 0,
        goalsFor: 0,
        rating: ratings?.get(p.id) ?? null,
      },
    ]),
  );

  for (const round of rounds) {
    if (round.status === "proposed") continue;
    for (const m of round.matches) {
      if (!m.finished) continue;
      const sides = [
        { team: m.team1, gf: m.score1, ga: m.score2 },
        { team: m.team2, gf: m.score2, ga: m.score1 },
      ];
      for (const { team, gf, ga } of sides) {
        for (const id of team) {
          const row = rows.get(id);
          if (!row) continue;
          row.played++;
          row.goalsFor += gf;
          row.goalDiff += gf - ga;
          if (gf > ga) {
            row.wins++;
            row.points += settings.points.win;
          } else if (gf === ga) {
            row.draws++;
            row.points += settings.points.draw;
          } else {
            row.losses++;
            row.points += settings.points.loss;
          }
        }
      }
    }
  }

  const list = [...rows.values()];
  for (const row of list) {
    row.pointsPerMatch = row.played ? row.points / row.played : 0;
    row.eligible = row.played > 0 && row.played >= settings.minMatchesForFinal;
  }

  const primary = (r: StandingRow) => (settings.rankingMode === "perMatch" ? r.pointsPerMatch : r.points);
  const compare = (a: StandingRow, b: StandingRow) =>
    primary(b) - primary(a) || b.goalDiff - a.goalDiff || b.goalsFor - a.goalsFor;

  list.sort(
    (a, b) =>
      Number(b.eligible) - Number(a.eligible) ||
      compare(a, b) ||
      b.played - a.played ||
      a.name.localeCompare(b.name, "fr"),
  );

  const eligible = list.filter((r) => r.eligible);
  eligible.forEach((row, i) => {
    const prev = eligible[i - 1];
    row.rank = prev && compare(prev, row) === 0 ? prev.rank : i + 1;
  });
  eligible.forEach((row, i) => {
    const prev = eligible[i - 1];
    const next = eligible[i + 1];
    row.tied = (!!prev && prev.rank === row.rank) || (!!next && next.rank === row.rank);
  });
  return list;
}
