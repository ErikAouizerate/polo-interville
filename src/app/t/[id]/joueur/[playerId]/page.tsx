import { notFound } from "next/navigation";
import { z } from "zod";
import { PinGate } from "@/components/pin-gate";
import { PlayerDetail } from "@/components/player-detail";
import { getAdminSnapshot } from "@/lib/data";
import { buildPlayerDetail } from "@/lib/public-data";
import { buildView } from "@/lib/view";

export const metadata = { title: "Joueur" };

export default async function AdminPlayerPage({ params }: PageProps<"/t/[id]/joueur/[playerId]">) {
  const { id, playerId } = await params;
  const { snapshot, admin } = await getAdminSnapshot(id);
  if (!admin) return <PinGate tournamentId={id} publicHref={`/p/${snapshot.tournament.publicSlug}`} />;
  if (!z.uuid().safeParse(playerId).success) notFound();
  const p = buildPlayerDetail(snapshot, buildView(snapshot), playerId);
  if (!p) notFound();
  return (
    <PlayerDetail
      player={p}
      playerHref={(pid) => `/t/${id}/joueur/${pid}`}
      backHref={`/t/${id}/classement`}
      backLabel="Classement"
    />
  );
}
