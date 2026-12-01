import Link from "next/link";
import { AutoRefresh } from "@/components/auto-refresh";
import { RatingChart, type RatingPoint } from "@/components/charts/rating-chart";
import { ResultsStrip } from "@/components/charts/results-strip";
import { Card } from "@/components/ui";
import { nearestLevel, type PartnerStat } from "@/lib/engine/timeline";
import { fmt } from "@/lib/format";
import type { PlayerDetailData } from "@/lib/public-data";

const RESULT: Record<string, string> = { win: "Victoire", draw: "Nul", loss: "Défaite", pending: "En cours" };
const PARTNERS_SHOWN = 5;

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="flex flex-col rounded-xl border-2 border-border bg-card p-3">
      <span className="text-sm text-muted">{label}</span>
      <span className="text-3xl font-black tabular-nums">{value}</span>
      {hint && <span className="text-sm text-muted">{hint}</span>}
    </div>
  );
}

/** Full player page (stats, rating chart, partners, matches), shared by the public and admin views. */
export function PlayerDetail({
  player: p,
  playerHref,
  backHref,
  backLabel,
}: {
  player: PlayerDetailData;
  playerHref: (id: string) => string;
  backHref: string;
  backLabel: string;
}) {
  const { standing: s, timeline, levelScale } = p;
  const name = (id: string) => p.names[id] ?? "?";
  const link = (id: string) => (
    <Link key={id} href={playerHref(id)} className="underline decoration-1 underline-offset-4">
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

  const partnerList = (title: string, hint: string, list: PartnerStat[]) => (
    <Card className="flex flex-col gap-1">
      <h3 className="text-lg font-black">{title}</h3>
      <p className="text-sm text-muted">{hint}</p>
      {list.length === 0 ? (
        <p className="text-muted">Pas encore de match terminé.</p>
      ) : (
        <ol className="divide-y-2 divide-border">
          {list.slice(0, PARTNERS_SHOWN).map((x, i) => (
            <li key={x.id} className="flex items-center justify-between gap-3 py-2">
              <span className="min-w-0 truncate font-bold">
                {i + 1}. {link(x.id)}
              </span>
              <span className="text-right text-sm whitespace-nowrap tabular-nums">
                <strong className="text-base">{fmt(x.pointsPerMatch, 2)}</strong> pts/m · {x.wins}–{x.draws}–{x.losses} ·{" "}
                {x.played} match{x.played > 1 ? "s" : ""}
              </span>
            </li>
          ))}
        </ol>
      )}
    </Card>
  );

  return (
    <>
      <AutoRefresh />
      <Link href={backHref} className="font-semibold underline">
        ← {backLabel}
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

      <div className="grid gap-4 min-[640px]:grid-cols-2">
        {partnerList("Meilleurs coéquipiers", "Points par match quand ils jouent ensemble.", p.partners.teammates)}
        {partnerList("Pires adversaires", "Points par match quand ils se rencontrent, du plus dur au plus facile.", p.partners.opponents)}
      </div>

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
