import { notFound } from "next/navigation";
import { AutoRefresh } from "@/components/auto-refresh";
import { Card } from "@/components/ui";
import { getPublicMatches } from "@/lib/public-data";
import { PlayerLinks } from "../public-view";

export const metadata = { title: "Matchs", robots: { index: false } };

export default async function PublicMatchesPage({ params }: PageProps<"/p/[slug]/matchs">) {
  const { slug } = await params;
  const data = await getPublicMatches(slug);
  if (!data) notFound();
  return (
    <>
      <AutoRefresh />
      <h2 className="text-2xl font-black">Historique des matchs</h2>
      {data.rounds.length === 0 && <p className="text-muted">Aucun match joué pour l&apos;instant.</p>}
      {data.rounds.map((r) => (
        <Card key={r.id} className="flex flex-col gap-3">
          <h3 className="text-lg font-black">
            Round {r.number}
            {r.status === "playing" && <span className="ml-2 text-sm font-semibold text-muted">en jeu</span>}
          </h3>
          {r.matches.map((m) => (
            <div key={m.id} className="flex flex-col gap-1 rounded-xl border-2 border-border bg-bg p-3">
              <div className="flex justify-between text-sm text-muted">
                <span>Terrain {m.field}</span>
                <span>{m.finished ? "Terminé" : "En cours"}</span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="font-bold text-team1">
                  <PlayerLinks players={m.team1} slug={slug} />
                </span>
                <span className="font-mono text-2xl font-black tabular-nums">{m.score1}</span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="font-bold text-team2">
                  <PlayerLinks players={m.team2} slug={slug} />
                </span>
                <span className="font-mono text-2xl font-black tabular-nums">{m.score2}</span>
              </div>
            </div>
          ))}
          {r.resting.length > 0 && (
            <p className="text-sm text-muted">
              Repos : <PlayerLinks players={r.resting} slug={slug} />
            </p>
          )}
        </Card>
      ))}
    </>
  );
}
