import { PinGate } from "@/components/pin-gate";
import { getAdminSnapshot } from "@/lib/data";
import { SettingsForm } from "./settings-form";
import { TournamentAdmin } from "./tournament-admin";

export const metadata = { title: "Réglages" };

export default async function SettingsPage({ params }: PageProps<"/t/[id]/parametres">) {
  const { id } = await params;
  const { snapshot, admin } = await getAdminSnapshot(id);
  const { tournament } = snapshot;
  if (!admin) return <PinGate tournamentId={id} publicHref={`/p/${tournament.publicSlug}`} />;
  return (
    <>
      <TournamentAdmin
        id={id}
        status={tournament.status}
        publicPath={`/p/${tournament.publicSlug}`}
        roundsCount={snapshot.rounds.length}
        name={tournament.name}
      />
      <SettingsForm
        id={id}
        locked={tournament.status === "finished"}
        initial={{ name: tournament.name, date: tournament.date, settings: snapshot.settings }}
      />
    </>
  );
}
