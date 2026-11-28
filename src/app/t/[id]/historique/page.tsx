import { PinGate } from "@/components/pin-gate";
import { ErrorText } from "@/components/ui";
import { getAdminSnapshot } from "@/lib/data";
import { toRoundView } from "@/lib/round-view";
import { buildView } from "@/lib/view";
import { HistoryList } from "./history-list";

export const metadata = { title: "Historique" };

export default async function HistoryPage({ params }: PageProps<"/t/[id]/historique">) {
  const { id } = await params;
  const { snapshot, admin } = await getAdminSnapshot(id);
  if (!admin) return <PinGate tournamentId={id} publicHref={`/p/${snapshot.tournament.publicSlug}`} />;
  const view = buildView(snapshot);
  const rounds = snapshot.rounds
    .filter((r) => r.status !== "proposed")
    .reverse()
    .map((r) => toRoundView(r, view.names));
  return (
    <>
      <div className="flex items-center justify-between">
        <h2 className="text-2xl font-black">Historique</h2>
        <a href={`/t/${id}/export/matchs`} className="font-semibold underline">
          CSV
        </a>
      </div>
      {view.openRoundStale && (
        <ErrorText>
          Le round {view.openRound?.number} a été généré avant une correction : ses équipes ne sont pas regénérées
          automatiquement.
        </ErrorText>
      )}
      {rounds.length === 0 && <p className="text-muted">Aucun round joué pour l&apos;instant.</p>}
      <HistoryList
        tournamentId={id}
        rounds={rounds}
        drawsAllowed={snapshot.settings.drawsAllowed}
        locked={snapshot.tournament.status === "finished"}
      />
    </>
  );
}
