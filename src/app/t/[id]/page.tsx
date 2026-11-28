import { PinGate } from "@/components/pin-gate";
import { RoundScreen } from "@/components/round/round-screen";
import { getAdminSnapshot } from "@/lib/data";
import { toRoundView } from "@/lib/round-view";
import { buildView } from "@/lib/view";

export default async function RoundPage({ params }: PageProps<"/t/[id]">) {
  const { id } = await params;
  const { snapshot, admin } = await getAdminSnapshot(id);
  if (!admin) return <PinGate tournamentId={id} publicHref={`/p/${snapshot.tournament.publicSlug}`} />;
  const view = buildView(snapshot);
  const { settings, tournament } = snapshot;
  return (
    <RoundScreen
      tournamentId={id}
      finished={tournament.status === "finished"}
      round={view.openRound ? toRoundView(view.openRound, view.names) : null}
      lastRound={view.lastFinished ? toRoundView(view.lastFinished, view.names) : null}
      stale={view.openRoundStale}
      withdrawn={view.withdrawnInOpenRound.map((pid) => view.names.get(pid) ?? "?")}
      activeCount={snapshot.players.filter((p) => p.active).length}
      settings={{
        teamSize: settings.teamSize,
        fields: settings.fields,
        matchFormat: settings.matchFormat,
        drawsAllowed: settings.drawsAllowed,
      }}
    />
  );
}
