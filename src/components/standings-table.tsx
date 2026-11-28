import Link from "next/link";
import type { StandingRow } from "@/lib/engine/standings";
import { fmt } from "@/lib/format";

export function StandingsTable({
  rows,
  showRating,
  rankingMode,
  minMatches,
  playerHref,
}: {
  playerHref?: (playerId: string) => string;
  rows: StandingRow[];
  showRating: boolean;
  rankingMode: "perMatch" | "total";
  minMatches: number;
}) {
  const th = "px-2 py-2 text-right font-bold whitespace-nowrap";
  const td = "px-2 py-2 text-right tabular-nums whitespace-nowrap";
  const primary = rankingMode === "perMatch" ? "bg-accent/30" : "";
  return (
    <div className="flex flex-col gap-2">
      <div className="-mx-4 overflow-x-auto px-4">
        <table className="w-full border-collapse text-base">
          <thead>
            <tr className="border-b-2 border-fg">
              <th className="sticky left-0 bg-bg px-2 py-2 text-left font-bold">#</th>
              <th className="sticky left-8 bg-bg px-2 py-2 text-left font-bold">Joueur</th>
              <th className={`${th} ${rankingMode === "total" ? "bg-accent/30" : ""}`}>Pts</th>
              <th className={`${th} ${primary}`}>Pts/M</th>
              <th className={th}>MJ</th>
              <th className={th}>V-N-D</th>
              <th className={th}>Diff</th>
              <th className={th}>BP</th>
              {showRating && <th className={th}>Note</th>}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr
                key={r.playerId}
                className={`border-b border-border ${r.rank === null ? "text-muted" : ""} ${r.active ? "" : "italic"}`}
              >
                <td className="sticky left-0 w-8 bg-bg px-2 py-2 font-black tabular-nums">
                  {r.rank === null ? "–" : `${r.rank}${r.tied ? "=" : ""}`}
                </td>
                <td className="sticky left-8 max-w-[9rem] truncate bg-bg px-2 py-2 font-bold">
                  {playerHref ? (
                    <Link href={playerHref(r.playerId)} className="underline decoration-2 underline-offset-4">
                      {r.name}
                    </Link>
                  ) : (
                    r.name
                  )}
                  {!r.active && <span className="ml-1 text-xs font-normal">(retiré)</span>}
                </td>
                <td className={`${td} ${rankingMode === "total" ? "font-black" : ""}`}>{r.points}</td>
                <td className={`${td} ${rankingMode === "perMatch" ? "font-black" : ""}`}>{fmt(r.pointsPerMatch, 2)}</td>
                <td className={td}>{r.played}</td>
                <td className={td}>
                  {r.wins}-{r.draws}-{r.losses}
                </td>
                <td className={td}>{r.goalDiff > 0 ? `+${r.goalDiff}` : r.goalDiff}</td>
                <td className={td}>{r.goalsFor}</td>
                {showRating && <td className={td}>{r.rating === null ? "" : fmt(r.rating, 2)}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-sm text-muted">
        Classement {rankingMode === "perMatch" ? "aux points par match" : "aux points totaux"}, puis différence de buts,
        puis buts marqués. « = » : égalité parfaite.
        {minMatches > 0 && ` Minimum ${minMatches} matchs pour être classé (–).`}
      </p>
    </div>
  );
}
