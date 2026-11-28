"use client";

import { useState, useTransition } from "react";
import { generateNextRound, setTeamSize, unvalidateRound } from "@/app/actions/rounds";
import { useToast } from "@/components/toast";
import { Button, Card, ErrorText } from "@/components/ui";
import { Proposal } from "./proposal";
import { MatchScoring } from "./scoring";
import { MatchTimer } from "./timer";
import type { RoundViewData } from "./types";

interface Props {
  tournamentId: string;
  finished: boolean;
  round: RoundViewData | null;
  lastRound: RoundViewData | null;
  stale: boolean;
  withdrawn: string[];
  activeCount: number;
  settings: { teamSize: number; fields: number; matchFormat: string; drawsAllowed: boolean };
}

export function RoundScreen(props: Props) {
  const { tournamentId, round, settings } = props;
  const toast = useToast();
  const [pending, start] = useTransition();
  const [failure, setFailure] = useState<{ reason: string; suggestedTeamSize?: number } | null>(null);
  const [timer, setTimer] = useState(false);

  const generate = () =>
    start(async () => {
      const res = await generateNextRound(tournamentId);
      if (!res.ok) return setFailure({ reason: res.error });
      if (!res.data.generated) return setFailure(res.data);
      setFailure(null);
      if (res.data.notice) toast(res.data.notice);
    });

  const header = (
    <div className="flex items-center justify-between gap-2">
      <div>
        <h2 className="text-2xl font-black">{round ? `Round ${round.number}` : "Prochain round"}</h2>
        <p className="text-muted">
          {settings.teamSize} contre {settings.teamSize} · {settings.matchFormat}
        </p>
      </div>
      {round?.status === "playing" && (
        <Button variant="secondary" onClick={() => setTimer(true)}>
          ⏱ Minuteur
        </Button>
      )}
    </div>
  );

  return (
    <div className="flex flex-col gap-4">
      {timer && <MatchTimer matchFormat={settings.matchFormat} onClose={() => setTimer(false)} />}
      {header}
      {props.stale && round && (
        <p role="status" className="rounded-xl border-2 border-accent bg-accent px-3 py-2 font-semibold text-accent-fg">
          Des scores ou niveaux ont changé depuis la génération de ce round : les notes affichées ne sont plus à jour.
          {round.status === "proposed" && " Regénère pour en tenir compte."}
        </p>
      )}
      {props.withdrawn.length > 0 && round && (
        <ErrorText>
          Joueur(s) retiré(s) dans ce round : {props.withdrawn.join(", ")}.
          {round.status === "proposed" ? " Regénère ou échange-les avant de valider." : " Le match en cours n'est pas modifié."}
        </ErrorText>
      )}

      {props.finished && !round && <Card>Le tournoi est terminé. Consulte le classement final.</Card>}

      {!round && !props.finished && (
        <Card className="flex flex-col gap-3">
          <p className="text-lg">
            <strong>{props.activeCount}</strong> joueurs actifs ·{" "}
            {settings.fields} terrain{settings.fields > 1 ? "s" : ""} · {settings.fields * 2 * settings.teamSize} places
          </p>
          <Button variant="accent" size="xl" disabled={pending} onClick={generate}>
            {pending ? "Calcul…" : props.lastRound ? "Générer le round suivant" : "Générer le 1er round"}
          </Button>
          {failure && (
            <div className="flex flex-col gap-2">
              <ErrorText>{failure.reason}</ErrorText>
              {failure.suggestedTeamSize && (
                <Button
                  variant="secondary"
                  disabled={pending}
                  onClick={() =>
                    start(async () => {
                      const res = await setTeamSize(tournamentId, failure.suggestedTeamSize!);
                      if (!res.ok) return toast(res.error, { tone: "error" });
                      setFailure(null);
                      toast(`Passé en ${failure.suggestedTeamSize} contre ${failure.suggestedTeamSize}`);
                    })
                  }
                >
                  Passer en {failure.suggestedTeamSize} contre {failure.suggestedTeamSize}
                </Button>
              )}
            </div>
          )}
        </Card>
      )}

      {round?.status === "proposed" && (
        <Proposal tournamentId={tournamentId} round={round} blocked={props.withdrawn.length > 0} />
      )}

      {round?.status === "playing" && (
        <>
          {round.matches.map((m) => (
            <MatchScoring
              key={`${m.id}-${m.finished}`}
              tournamentId={tournamentId}
              match={m}
              drawsAllowed={settings.drawsAllowed}
              roundFinishedMessage={(nextProposed) =>
                nextProposed
                  ? `Round ${round.number} terminé ! Round ${round.number + 1} proposé, à valider.`
                  : `Round ${round.number} terminé !`
              }
            />
          ))}
          {round.resting.length > 0 && (
            <Card>
              <h3 className="mb-1 font-bold">Au repos</h3>
              <p className="text-lg">{round.resting.map((p) => p.name).join(" · ")}</p>
            </Card>
          )}
          {round.matches.every((m) => !m.finished) && (
            <Button
              variant="ghost"
              disabled={pending}
              onClick={() =>
                start(async () => {
                  const res = await unvalidateRound(tournamentId, round.id);
                  if (!res.ok) toast(res.error, { tone: "error" });
                })
              }
            >
              Revenir à la proposition
            </Button>
          )}
        </>
      )}

      {!round && props.lastRound && <LastRound round={props.lastRound} />}
    </div>
  );
}

function LastRound({ round }: { round: RoundViewData }) {
  return (
    <Card className="flex flex-col gap-2">
      <h3 className="font-bold">Round {round.number} (terminé)</h3>
      {round.matches.map((m) => (
        <p key={m.id}>
          <span className="font-semibold text-team1">{m.team1.map((p) => p.name).join(" · ")}</span>{" "}
          <span className="font-mono text-xl font-black">
            {m.score1} – {m.score2}
          </span>{" "}
          <span className="font-semibold text-team2">{m.team2.map((p) => p.name).join(" · ")}</span>
        </p>
      ))}
    </Card>
  );
}
