import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { AutoRefresh } from "@/components/auto-refresh";
import { RatingChart, type RatingPoint } from "@/components/charts/rating-chart";
import { ResultsStrip } from "@/components/charts/results-strip";
import { Card } from "@/components/ui";
import { nearestLevel } from "@/lib/engine/timeline";
import { fmt } from "@/lib/format";
import { getPublicPlayer } from "@/lib/public-data";

export const metadata = { title: "Joueur", robots: { index: false } };

const RESULT: Record<string, string> = { win: "Victoire", draw: "Nul", loss: "Défaite", pending: "En cours" };

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="flex flex-col rounded-xl border-2 border-border bg-card p-3">
      <span className="text-sm text-muted">{label}</span>
      <span className="text-3xl font-black tabular-nums">{value}</span>
      {hint && <span className="text-sm text-muted">{hint}</span>}
    </div>
  );
}

export default async function PublicPlayerPage({ params }: PageProps<"/p/[slug]/joueur/[playerId]">) {
  const { slug, playerId } = await params;
  if (!z.uuid().safeParse(playerId).success) notFound();
  const p = await getPublicPlayer(slug, playerId);
  if (!p) notFound();
  const { standing: s, timeline, levelScale } = p;
  const name = (id: string) => p.names[id] ?? "?";
  const link = (id: string) => (
    <Link key={id} href={`/p/${slug}/joueur/${id}`} className="underline decoration-1 underline-offset-4">
      {name(id)}
    </Link>
  );
  const join = (ids: string[]) => ids.map((id, i) => <span key={id}>{i > 0 && ", "}{link(id)}</span>);

  const points: RatingPoint[] = [
    { round: 0, rating: timeline.baseRating },
    ...timeline.entries
      .filter((e) => e.outcome !== "pending")
      .map((e) => ({ round: e.round, rating: e.ratingAfter, entry: e })),
  ];
  const current = points.at(-1)!.rating;
  const matches = timeline.entries.filter((e) => e.outcome !== "rest");

  return (
    <>
      <AutoRefresh />
      <Link href={`/p/${slug}`} className="font-semibold underline">
        ← Classement
      </Link>
      <div>
        <h2 className="text-3xl font-black">{p.name}</h2>
        <p className="text-muted">
          Niveau de départ {p.level} · niveau estimé aujourd&apos;hui <strong className="text-fg">≈ {nearestLevel(current, levelScale)}</strong> (note {fmt(current, 2)})
          {!p.active && " · retiré"}
        </p>
      </div>

      <div className="grid grid-cols-2 gap-2 min-[480px]:grid-cols-4">
        <Stat label="Rang" value={s.rank === null ? "–" : `${s.rank}${s.tied ? "=" : ""}`} />
        <Stat
          label={p.rankingMode === "perMatch" ? "Points / match" : "Points"}
          value={p.rankingMode === "perMatch" ? fmt(s.pointsPerMatch, 2) : String(s.points)}
          hint={p.rankingMode === "perMatch" ? `${s.points} pts` : `${fmt(s.pointsPerMatch, 2)} / match`}
        />
        <Stat label="V – N – D" value={`${s.wins}–${s.draws}–${s.losses}`} hint={`${s.played} matchs`} />
        <Stat label="Diff. buts" value={s.goalDiff > 0 ? `+${s.goalDiff}` : String(s.goalDiff)} hint={`${s.goalsFor} marqués`} />
      </div>

      <Card className="flex flex-col gap-2">
        <h3 className="text-lg font-black">Évolution de la note</h3>
        <p className="text-sm text-muted">
          La note sert à équilibrer les équipes : elle monte après une victoire, d&apos;autant plus que l&apos;adversaire était fort.
          Touche le graphique pour le détail.
        </p>
        {points.length > 1 ? (
          <RatingChart points={points} levelScale={levelScale} />
        ) : (
          <p className="text-muted">Pas encore de match terminé.</p>
        )}
      </Card>

      <Card className="flex flex-col gap-2">
        <h3 className="text-lg font-black">Résultats round par round</h3>
        {timeline.entries.length ? <ResultsStrip entries={timeline.entries} /> : <p className="text-muted">Aucun round joué.</p>}
      </Card>

      <Card className="flex flex-col gap-1">
        <h3 className="text-lg font-black">Matchs ({matches.length})</h3>
        <ul className="divide-y-2 divide-border">
          {[...matches].reverse().map((e) => (
            <li key={e.round} className="flex items-start justify-between gap-3 py-3">
              <div className="min-w-0">
                <p className="font-bold">
                  Round {e.round} · {RESULT[e.outcome]}
                </p>
                <p className="text-sm">Avec {join(e.teammates)}</p>
                <p className="text-sm">Contre {join(e.opponents)}</p>
              </div>
              <div className="text-right">
                <p className="font-mono text-2xl font-black whitespace-nowrap tabular-nums">
                  {e.goalsFor}–{e.goalsAgainst}
                </p>
                {e.outcome !== "pending" && (
                  <p className="text-sm text-muted tabular-nums">
                    note {e.delta >= 0 ? "+" : ""}
                    {fmt(e.delta, 2)}
                  </p>
                )}
              </div>
            </li>
          ))}
        </ul>
      </Card>
    </>
  );
}
