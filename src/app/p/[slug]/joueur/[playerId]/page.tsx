import { notFound } from "next/navigation";
import { z } from "zod";
import { PlayerDetail } from "@/components/player-detail";
import { getPublicPlayer } from "@/lib/public-data";

export const metadata = { title: "Joueur", robots: { index: false } };

export default async function PublicPlayerPage({ params }: PageProps<"/p/[slug]/joueur/[playerId]">) {
  const { slug, playerId } = await params;
  if (!z.uuid().safeParse(playerId).success) notFound();
  const p = await getPublicPlayer(slug, playerId);
  if (!p) notFound();
  return (
    <PlayerDetail
      player={p}
      playerHref={(id) => `/p/${slug}/joueur/${id}`}
      backHref={`/p/${slug}`}
      backLabel="Classement"
    />
  );
}
