import { PinGate } from "@/components/pin-gate";
import { getAdminSnapshot } from "@/lib/data";
import { buildView } from "@/lib/view";
import { PlayersManager } from "./players-manager";

export const metadata = { title: "Joueurs" };

export default async function PlayersPage({ params }: PageProps<"/t/[id]/joueurs">) {
  const { id } = await params;
  const { snapshot, admin } = await getAdminSnapshot(id);
  if (!admin) return <PinGate tournamentId={id} publicHref={`/p/${snapshot.tournament.publicSlug}`} />;
  const view = buildView(snapshot);
  const open = view.openRound;
  const inPlay = new Set(
    open?.status === "playing" ? open.matches.flatMap((m) => [...m.team1, ...m.team2]) : [],
  );
  const appeared = new Set(snapshot.rounds.flatMap((r) => [...r.ratingsAtGeneration.keys()]));
  return (
    <PlayersManager
      id={id}
      locked={snapshot.tournament.status === "finished"}
      players={snapshot.players.map((p) => ({
        id: p.id,
        name: p.name,
        level: p.level,
        active: p.active,
        played: view.stats.players.get(p.id)?.played ?? 0,
        rating: view.ratings.get(p.id) ?? 0,
        inPlay: inPlay.has(p.id),
        deletable: !appeared.has(p.id),
      }))}
    />
  );
}
