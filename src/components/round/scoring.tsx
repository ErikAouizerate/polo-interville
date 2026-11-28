"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { finishMatch, reopenMatch, setScore } from "@/app/actions/rounds";
import { useConfirm } from "@/components/confirm";
import { useToast } from "@/components/toast";
import { Button } from "@/components/ui";
import { TeamHeader } from "./team";
import type { MatchView } from "./types";

function Stepper({ value, onChange, side, disabled }: { value: number; onChange: (n: number) => void; side: 1 | 2; disabled: boolean }) {
  const color = side === 1 ? "border-team1 bg-team1-soft text-team1" : "border-team2 bg-team2-soft text-team2";
  return (
    <div className="flex items-center justify-between gap-2">
      <button
        type="button"
        aria-label="Moins un but"
        disabled={disabled || value === 0}
        onClick={() => onChange(value - 1)}
        className={`h-20 w-20 shrink-0 rounded-2xl border-4 text-5xl font-black active:scale-95 disabled:opacity-30 ${color}`}
      >
        −
      </button>
      <span className="min-w-16 text-center font-mono text-7xl font-black tabular-nums" aria-live="polite">
        {value}
      </span>
      <button
        type="button"
        aria-label="Plus un but"
        disabled={disabled || value >= 99}
        onClick={() => onChange(value + 1)}
        className={`h-20 w-20 shrink-0 rounded-2xl border-4 text-5xl font-black active:scale-95 disabled:opacity-30 ${color}`}
      >
        +
      </button>
    </div>
  );
}

export function MatchScoring({
  tournamentId,
  match,
  drawsAllowed,
  roundFinishedMessage,
}: {
  tournamentId: string;
  match: MatchView;
  drawsAllowed: boolean;
  /** Message shown (with « Annuler ») when this match ends the round. */
  roundFinishedMessage: (nextProposed: boolean) => string;
}) {
  const toast = useToast();
  const { confirm, dialog } = useConfirm();
  const [pending, start] = useTransition();
  const [s1, setS1] = useState(match.score1);
  const [s2, setS2] = useState(match.score2);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Debounced live save of the score.
  const schedule = (a: number, b: number) => {
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(async () => {
      const res = await setScore(tournamentId, match.id, a, b);
      if (!res.ok) toast(res.error, { tone: "error" });
    }, 600);
  };
  useEffect(() => () => {
    if (saveTimer.current) clearTimeout(saveTimer.current);
  }, []);

  const update = (a: number, b: number) => {
    setS1(a);
    setS2(b);
    schedule(a, b);
  };

  const names = (team: MatchView["team1"]) => team.map((p) => p.name).join(" · ");

  if (match.finished) {
    return (
      <section className="rounded-2xl border-2 border-border bg-card p-3 opacity-80">
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-black">Terrain {match.field} · terminé</h3>
          <Button
            variant="ghost"
            size="sm"
            disabled={pending}
            onClick={() =>
              start(async () => {
                const res = await reopenMatch(tournamentId, match.id);
                if (!res.ok) toast(res.error, { tone: "error" });
              })
            }
          >
            Rouvrir
          </Button>
        </div>
        <p className="mt-2 text-lg">
          <span className="font-bold text-team1">{names(match.team1)}</span>{" "}
          <span className="font-mono text-2xl font-black">
            {match.score1} – {match.score2}
          </span>{" "}
          <span className="font-bold text-team2">{names(match.team2)}</span>
        </p>
      </section>
    );
  }

  return (
    <section className="flex flex-col gap-4 rounded-2xl border-2 border-border bg-card p-3">
      {dialog}
      <h3 className="text-lg font-black">Terrain {match.field}</h3>
      {([1, 2] as const).map((side) => {
        const team = side === 1 ? match.team1 : match.team2;
        return (
          <div key={side} className="flex flex-col gap-2">
            <TeamHeader side={side} team={team} />
            <p className={`text-xl font-bold ${side === 1 ? "text-team1" : "text-team2"}`}>{names(team)}</p>
            <Stepper
              side={side}
              value={side === 1 ? s1 : s2}
              disabled={pending}
              onChange={(n) => (side === 1 ? update(n, s2) : update(s1, n))}
            />
          </div>
        );
      })}
      <Button
        size="lg"
        disabled={pending}
        onClick={async () => {
          if (!drawsAllowed && s1 === s2) return toast("Nuls non autorisés : il faut un vainqueur.", { tone: "error" });
          const ok = await confirm({ title: `Terminer sur ${s1} – ${s2} ?`, confirmLabel: "Terminer le match" });
          if (!ok) return;
          if (saveTimer.current) clearTimeout(saveTimer.current);
          start(async () => {
            const res = await finishMatch(tournamentId, match.id, s1, s2);
            if (!res.ok) return toast(res.error, { tone: "error" });
            // One toast only, so the undo stays available even when the round ends.
            const message = res.data.roundFinished
              ? roundFinishedMessage(res.data.nextProposed)
              : `Terrain ${match.field} : ${s1} – ${s2}`;
            toast(message, { undo: () => reopenMatch(tournamentId, match.id) });
          });
        }}
      >
        Terminer le match
      </Button>
    </section>
  );
}
