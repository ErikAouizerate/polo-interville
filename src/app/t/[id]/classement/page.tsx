import { PinGate } from "@/components/pin-gate";
import { StandingsTable } from "@/components/standings-table";
import { getAdminSnapshot } from "@/lib/data";
import { buildView } from "@/lib/view";

export const metadata = { title: "Classement" };

export default async function StandingsPage({ params }: PageProps<"/t/[id]/classement">) {
  const { id } = await params;
  const { snapshot, admin } = await getAdminSnapshot(id);
  if (!admin) return <PinGate tournamentId={id} publicHref={`/p/${snapshot.tournament.publicSlug}`} />;
  const view = buildView(snapshot);
  const { settings } = snapshot;
  return (
    <>
      <div className="flex items-center justify-between">
        <h2 className="text-2xl font-black">
          Classement{snapshot.tournament.status === "finished" ? " final" : ""}
        </h2>
        <a href={`/t/${id}/export/classement`} className="font-semibold underline">
          CSV
        </a>
      </div>
      <StandingsTable
        rows={view.standings}
        showRating
        rankingMode={settings.rankingMode}
        minMatches={settings.minMatchesForFinal}
        playerHref={(pid) => `/t/${id}/joueur/${pid}`}
      />
    </>
  );
}
