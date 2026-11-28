import { eq } from "drizzle-orm";
import type { RoundViewData } from "@/components/round/types";
import { getDb } from "./db";
import { loadSnapshot } from "./db/snapshot";
import { tournaments } from "./db/schema";
import type { StandingRow } from "./engine/standings";
import { toRoundView } from "./round-view";
import { buildView } from "./view";

export interface PublicData {
  name: string;
  date: string;
  status: "draft" | "running" | "finished";
  matchFormat: string;
  teamSize: number;
  rankingMode: "perMatch" | "total";
  minMatches: number;
  showRatings: boolean;
  /** Round being played (validated). Proposals are never public. */
  current: RoundViewData | null;
  last: RoundViewData | null;
  standings: StandingRow[];
  updatedAt: string;
}

function stripRatings(round: RoundViewData): RoundViewData {
  const hide = (team: RoundViewData["resting"]) => team.map((p) => ({ ...p, rating: 0 }));
  return {
    ...round,
    matches: round.matches.map((m) => ({ ...m, team1: hide(m.team1), team2: hide(m.team2) })),
    resting: hide(round.resting),
  };
}

export async function getPublicData(slug: string): Promise<PublicData | null> {
  const db = getDb();
  const [t] = await db.select({ id: tournaments.id }).from(tournaments).where(eq(tournaments.publicSlug, slug));
  if (!t) return null;
  const snapshot = await loadSnapshot(db, t.id);
  if (!snapshot) return null;
  const view = buildView(snapshot);
  const { settings, tournament } = snapshot;
  const show = settings.showRatingsPublic;
  const round = (r: typeof view.openRound) => {
    if (!r) return null;
    const v = toRoundView(r, view.names);
    return show ? v : stripRatings(v);
  };
  return {
    name: tournament.name,
    date: tournament.date,
    status: tournament.status,
    matchFormat: settings.matchFormat,
    teamSize: settings.teamSize,
    rankingMode: settings.rankingMode,
    minMatches: settings.minMatchesForFinal,
    showRatings: show,
    current: view.openRound?.status === "playing" ? round(view.openRound) : null,
    last: round(view.lastFinished),
    standings: show ? view.standings : view.standings.map((r) => ({ ...r, rating: null })),
    updatedAt: new Date().toISOString(),
  };
}
