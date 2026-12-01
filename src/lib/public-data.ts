import { eq } from "drizzle-orm";
import type { RoundViewData } from "@/components/round/types";
import { getDb } from "./db";
import { loadSnapshot, type TournamentSnapshot } from "./db/snapshot";
import { tournaments } from "./db/schema";
import type { Settings } from "./engine/settings";
import type { StandingRow } from "./engine/standings";
import { partnerStats, playerTimeline, type PartnerStat, type PlayerTimeline } from "./engine/timeline";
import type { Level } from "./engine/types";
import { toRoundView } from "./round-view";
import { buildView, type TournamentView } from "./view";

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
  /** Next round already generated but not yet validated (may still change). */
  next: RoundViewData | null;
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

async function loadBySlug(slug: string): Promise<{ snapshot: TournamentSnapshot; view: TournamentView } | null> {
  const db = getDb();
  const [t] = await db.select({ id: tournaments.id }).from(tournaments).where(eq(tournaments.publicSlug, slug));
  if (!t) return null;
  const snapshot = await loadSnapshot(db, t.id);
  return snapshot ? { snapshot, view: buildView(snapshot) } : null;
}

export async function getPublicHeader(slug: string) {
  const [t] = await getDb()
    .select({ name: tournaments.name, date: tournaments.date, status: tournaments.status })
    .from(tournaments)
    .where(eq(tournaments.publicSlug, slug));
  return t ?? null;
}

export async function getPublicData(slug: string): Promise<PublicData | null> {
  const loaded = await loadBySlug(slug);
  if (!loaded) return null;
  const { snapshot, view } = loaded;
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
    next: view.openRound?.status === "proposed" ? stripRatings(toRoundView(view.openRound, view.names)) : null,
    last: round(view.lastFinished),
    standings: show ? view.standings : view.standings.map((r) => ({ ...r, rating: null })),
    updatedAt: new Date().toISOString(),
  };
}

/** Every validated round, most recent first (ratings hidden: only names and scores). */
export async function getPublicMatches(slug: string) {
  const loaded = await loadBySlug(slug);
  if (!loaded) return null;
  const { snapshot, view } = loaded;
  return {
    rounds: snapshot.rounds
      .filter((r) => r.status !== "proposed")
      .reverse()
      .map((r) => stripRatings(toRoundView(r, view.names))),
  };
}

export interface PlayerDetailData {
  id: string;
  name: string;
  level: Level;
  active: boolean;
  standing: StandingRow;
  timeline: PlayerTimeline;
  partners: { teammates: PartnerStat[]; opponents: PartnerStat[] };
  levelScale: Settings["levelScale"];
  rankingMode: Settings["rankingMode"];
  names: Record<string, string>;
}

export async function getPublicPlayer(slug: string, playerId: string): Promise<PlayerDetailData | null> {
  const loaded = await loadBySlug(slug);
  return loaded ? buildPlayerDetail(loaded.snapshot, loaded.view, playerId) : null;
}

export function buildPlayerDetail(
  snapshot: TournamentSnapshot,
  view: TournamentView,
  playerId: string,
): PlayerDetailData | null {
  const player = snapshot.players.find((p) => p.id === playerId);
  const standing = view.standings.find((r) => r.playerId === playerId);
  if (!player || !standing) return null;
  const timeline = playerTimeline(player.id, snapshot.players, snapshot.rounds, snapshot.settings);
  return {
    id: player.id,
    name: player.name,
    level: player.level,
    active: player.active,
    standing,
    timeline,
    partners: partnerStats(timeline.entries, snapshot.settings.points),
    levelScale: snapshot.settings.levelScale,
    rankingMode: snapshot.settings.rankingMode,
    names: Object.fromEntries(view.names),
  };
}
