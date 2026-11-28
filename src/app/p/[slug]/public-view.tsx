"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { RoundViewData } from "@/components/round/types";
import { StandingsTable } from "@/components/standings-table";
import { Card } from "@/components/ui";
import type { PublicData } from "@/lib/public-data";

const POLL_MS = 10_000;

export function PlayerLinks({ players, slug }: { players: RoundViewData["resting"]; slug: string }) {
  return (
    <>
      {players.map((p, i) => (
        <span key={p.id}>
          {i > 0 && " · "}
          <Link href={`/p/${slug}/joueur/${p.id}`} className="underline decoration-1 underline-offset-4">
            {p.name}
          </Link>
        </span>
      ))}
    </>
  );
}

function RoundBlock({ round, title, slug, note }: { round: RoundViewData; title: string; slug: string; note?: string }) {
  const upcoming = round.status === "proposed";
  const names = (t: RoundViewData["resting"]) => <PlayerLinks players={t} slug={slug} />;
  return (
    <Card className="flex flex-col gap-3">
      <h2 className="text-xl font-black">{title}</h2>
      {note && <p className="text-sm text-muted">{note}</p>}
      {round.matches.map((m) => (
        <div key={m.id} className="flex flex-col gap-1 rounded-xl border-2 border-border bg-bg p-3">
          <div className="flex items-center justify-between text-sm text-muted">
            <span>Terrain {m.field}</span>
            <span>{upcoming ? "À venir" : m.finished ? "Terminé" : "En cours"}</span>
          </div>
          <div className="flex items-center justify-between gap-3">
            <span className="text-lg font-bold text-team1">{names(m.team1)}</span>
            {!upcoming && <span className="font-mono text-3xl font-black tabular-nums">{m.score1}</span>}
          </div>
          <div className="flex items-center justify-between gap-3">
            <span className="text-lg font-bold text-team2">{names(m.team2)}</span>
            {!upcoming && <span className="font-mono text-3xl font-black tabular-nums">{m.score2}</span>}
          </div>
        </div>
      ))}
      {round.resting.length > 0 && <p className="text-muted">Au repos : {names(round.resting)}</p>}
    </Card>
  );
}

export function PublicView({ slug, initial }: { slug: string; initial: PublicData }) {
  const [data, setData] = useState(initial);
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    let stopped = false;
    const tick = async () => {
      if (document.hidden) return;
      try {
        const res = await fetch(`/api/public/${slug}`, { cache: "no-store" });
        if (!res.ok) throw new Error(String(res.status));
        const next = (await res.json()) as PublicData;
        if (!stopped) {
          setData(next);
          setOffline(false);
        }
      } catch {
        if (!stopped) setOffline(true);
      }
    };
    const id = setInterval(tick, POLL_MS);
    document.addEventListener("visibilitychange", tick);
    return () => {
      stopped = true;
      clearInterval(id);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [slug]);

  return (
    <>
      {offline && (
        <p className="rounded-xl border-2 border-danger px-3 py-2 font-semibold text-danger">
          Connexion perdue, nouvel essai dans 10 s…
        </p>
      )}
      {data.current && <RoundBlock slug={slug} round={data.current} title={`Round ${data.current.number} — en jeu`} />}
      {data.next && (
        <RoundBlock
          slug={slug}
          round={data.next}
          title={`Prochain round (${data.next.number}) — à valider`}
          note="Proposition générée automatiquement : les équipes peuvent encore changer avant le coup d'envoi."
        />
      )}
      {!data.current && !data.next && data.status !== "finished" && (
        <Card>
          <p className="text-lg font-semibold">Prochain round en préparation…</p>
        </Card>
      )}
      {data.last && (!data.current || data.current.number !== data.last.number) && (
        <RoundBlock slug={slug} round={data.last} title={`Round ${data.last.number} — résultats`} />
      )}
      <section className="flex flex-col gap-2">
        <h2 className="text-2xl font-black">Classement{data.status === "finished" ? " final" : ""}</h2>
        <StandingsTable
          rows={data.standings}
          showRating={data.showRatings}
          rankingMode={data.rankingMode}
          minMatches={data.minMatches}
          playerHref={(id) => `/p/${slug}/joueur/${id}`}
        />
      </section>
      <p className="text-center text-sm text-muted">
        Mise à jour automatique · {new Date(data.updatedAt).toLocaleTimeString("fr-FR")}
      </p>
    </>
  );
}
