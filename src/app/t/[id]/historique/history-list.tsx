"use client";

import { useState, useTransition } from "react";
import { correctScore } from "@/app/actions/rounds";
import type { MatchView, RoundViewData } from "@/components/round/types";
import { useToast } from "@/components/toast";
import { Button, Card } from "@/components/ui";
import { fmt } from "@/lib/format";

function SmallStepper({ value, onChange, label }: { value: number; onChange: (n: number) => void; label: string }) {
  return (
    <div className="flex items-center gap-2" aria-label={label}>
      <Button variant="secondary" size="md" aria-label={`${label} moins un`} disabled={value === 0} onClick={() => onChange(value - 1)}>
        −
      </Button>
      <span className="w-10 text-center font-mono text-3xl font-black tabular-nums">{value}</span>
      <Button variant="secondary" size="md" aria-label={`${label} plus un`} onClick={() => onChange(value + 1)}>
        +
      </Button>
    </div>
  );
}

function MatchRow({ tournamentId, match, drawsAllowed, locked }: { tournamentId: string; match: MatchView; drawsAllowed: boolean; locked: boolean }) {
  const toast = useToast();
  const [editing, setEditing] = useState(false);
  const [s1, setS1] = useState(match.score1);
  const [s2, setS2] = useState(match.score2);
  const [pending, start] = useTransition();
  const team = (t: MatchView["team1"]) => t.map((p) => p.name).join(" · ");
  const strength = (t: MatchView["team1"]) => fmt(t.reduce((s, p) => s + p.rating, 0));

  return (
    <li className="flex flex-col gap-2 py-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-sm text-muted">Terrain {match.field}</p>
          <p>
            <span className="font-bold text-team1">{team(match.team1)}</span>{" "}
            <span className="text-xs text-muted">({strength(match.team1)})</span>
          </p>
          <p>
            <span className="font-bold text-team2">{team(match.team2)}</span>{" "}
            <span className="text-xs text-muted">({strength(match.team2)})</span>
          </p>
        </div>
        <div className="text-right">
          <p className="font-mono text-2xl font-black whitespace-nowrap">
            {match.score1} – {match.score2}
          </p>
          {match.finished && !locked && !editing && (
            <Button variant="ghost" size="sm" onClick={() => setEditing(true)}>
              Corriger
            </Button>
          )}
          {!match.finished && <p className="text-sm text-muted">en cours</p>}
        </div>
      </div>
      {editing && (
        <div className="flex flex-col gap-3 rounded-xl border-2 border-accent p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-bold text-team1">Bleue</span>
            <SmallStepper value={s1} onChange={setS1} label="Score bleue" />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-bold text-team2">Orange</span>
            <SmallStepper value={s2} onChange={setS2} label="Score orange" />
          </div>
          <p className="text-sm text-muted">Les notes de tous les rounds suivants seront recalculées.</p>
          <div className="grid grid-cols-2 gap-2">
            <Button
              variant="secondary"
              onClick={() => {
                setEditing(false);
                setS1(match.score1);
                setS2(match.score2);
              }}
            >
              Annuler
            </Button>
            <Button
              disabled={pending || (!drawsAllowed && s1 === s2)}
              onClick={() =>
                start(async () => {
                  const res = await correctScore(tournamentId, match.id, s1, s2);
                  if (!res.ok) return toast(res.error, { tone: "error" });
                  setEditing(false);
                  const [o1, o2] = [match.score1, match.score2];
                  toast(`Score corrigé : ${s1} – ${s2}`, { undo: () => correctScore(tournamentId, match.id, o1, o2) });
                })
              }
            >
              Enregistrer
            </Button>
          </div>
        </div>
      )}
    </li>
  );
}

export function HistoryList({
  tournamentId,
  rounds,
  drawsAllowed,
  locked,
}: {
  tournamentId: string;
  rounds: RoundViewData[];
  drawsAllowed: boolean;
  locked: boolean;
}) {
  return (
    <div className="flex flex-col gap-3">
      {rounds.map((r) => (
        <Card key={r.id}>
          <h3 className="text-lg font-black">
            Round {r.number}
            {r.status === "playing" && <span className="ml-2 text-sm font-semibold text-muted">en jeu</span>}
          </h3>
          <ul className="divide-y-2 divide-border">
            {r.matches.map((m) => (
              <MatchRow
                key={`${m.id}-${m.score1}-${m.score2}`}
                tournamentId={tournamentId}
                match={m}
                drawsAllowed={drawsAllowed}
                locked={locked}
              />
            ))}
          </ul>
          {r.resting.length > 0 && <p className="mt-2 text-sm text-muted">Repos : {r.resting.map((p) => p.name).join(", ")}</p>}
        </Card>
      ))}
    </div>
  );
}
