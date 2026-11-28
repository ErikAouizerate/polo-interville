import { PinGate } from "@/components/pin-gate";
import { getAdminSnapshot } from "@/lib/data";

export default async function RoundPage({ params }: PageProps<"/t/[id]">) {
  const { id } = await params;
  const { snapshot, admin } = await getAdminSnapshot(id);
  if (!admin) return <PinGate tournamentId={id} publicHref={`/p/${snapshot.tournament.publicSlug}`} />;
  return <p className="text-muted">Écran du round : à venir.</p>;
}
