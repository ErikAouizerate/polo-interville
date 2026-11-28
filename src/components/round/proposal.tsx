"use client";

import { useOptimistic, useState, useTransition } from "react";
import { deleteProposedRound, generateNextRound, swapPlayers, validateRound } from "@/app/actions/rounds";
import { useConfirm } from "@/components/confirm";
import { useToast } from "@/components/toast";
import { Button } from "@/components/ui";
import { fmt } from "@/lib/format";
import { applySwap, locate, sameSlot } from "@/lib/swap";
import { chipClass, GapBadge, TeamHeader } from "./team";
import type { PlayerChip, RoundViewData } from "./types";

export function Proposal({
  tournamentId,
  round,
  blocked,
}: {
  tournamentId: string;
  round: RoundViewData;
  blocked: boolean;
}) {
  const toast = useToast();
  const { confirm, dialog } = useConfirm();
  const [pending, start] = useTransition();
  const [selected, setSelected] = useState<string | null>(null);
  const [shown, addSwap] = useOptimistic(round, (state, [a, b]: [string, string]) => applySwap(state, a, b));

  const swap = (a: string, b: string) =>
    start(async () => {
      addSwap([a, b]);
      const res = await swapPlayers(tournamentId, round.id, a, b);
      if (!res.ok) return toast(res.error, { tone: "error" });
      toast("Joueurs échangés", { undo: () => swapPlayers(tournamentId, round.id, a, b) });
    });

  const tap = (playerId: string) => {
    if (!selected) return setSelected(playerId);
    if (selected === playerId) return setSelected(null);
    const sa = locate(shown, selected);
    const sb = locate(shown, playerId);
    if (sa && sb && sameSlot(sa, sb)) return setSelected(playerId);
    setSelected(null);
    swap(selected, playerId);
  };

  const chip = (p: PlayerChip, side: 0 | 1 | 2) => (
    <li key={p.id}>
      <button
        type="button"
        onClick={() => tap(p.id)}
        aria-pressed={selected === p.id}
        className={`${chipClass(side, selected === p.id)} w-full`}
      >
        <span className="truncate">{p.name}</span>
        <span className="text-sm font-semibold text-muted">{fmt(p.rating)}</span>
      </button>
    </li>
  );

  return (
    <div className="flex flex-col gap-4">
      {dialog}
      <p className="rounded-xl border-2 border-dashed border-border px-3 py-2 text-muted">
        {selected
          ? "Touche un 2e joueur (autre équipe ou repos) pour échanger."
          : "Proposition : touche un joueur puis un autre pour les échanger."}
      </p>
      {shown.matches.map((m) => (
        <section key={m.id} className="rounded-2xl border-2 border-border bg-card p-3">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-lg font-black">Terrain {m.field}</h3>
            <GapBadge team1={m.team1} team2={m.team2} />
          </div>
          <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2">
            {([1, 2] as const).map((side) => {
              const team = side === 1 ? m.team1 : m.team2;
              return (
                <div key={side} className="flex flex-col gap-2">
                  <TeamHeader side={side} team={team} />
                  <ul className="flex flex-col gap-2">{team.map((p) => chip(p, side))}</ul>
                </div>
              );
            })}
          </div>
        </section>
      ))}
      {shown.resting.length > 0 && (
        <section className="rounded-2xl border-2 border-border p-3">
          <h3 className="mb-2 font-bold">Au repos ({shown.resting.length})</h3>
          <ul className="grid grid-cols-2 gap-2">{shown.resting.map((p) => chip(p, 0))}</ul>
        </section>
      )}
      <Button
        variant="accent"
        size="xl"
        disabled={pending || blocked}
        onClick={() =>
          start(async () => {
            const res = await validateRound(tournamentId, round.id);
            if (!res.ok) return toast(res.error, { tone: "error" });
            toast(`Round ${round.number} lancé`);
          })
        }
      >
        Valider et jouer
      </Button>
      <div className="grid grid-cols-2 gap-3">
        <Button
          variant="secondary"
          size="lg"
          disabled={pending}
          onClick={async () => {
            const ok = await confirm({
              title: "Regénérer le round ?",
              body: "Une nouvelle proposition remplacera celle-ci (et tes échanges manuels).",
              confirmLabel: "Regénérer",
            });
            if (!ok) return;
            start(async () => {
              const res = await generateNextRound(tournamentId);
              if (!res.ok) return toast(res.error, { tone: "error" });
              if (!res.data.generated) return toast(res.data.reason, { tone: "error" });
              toast(res.data.notice ?? "Nouvelle proposition");
            });
          }}
        >
          Regénérer
        </Button>
        <Button
          variant="danger"
          size="lg"
          disabled={pending}
          onClick={async () => {
            const ok = await confirm({
              title: "Supprimer la proposition ?",
              confirmLabel: "Supprimer",
              danger: true,
            });
            if (!ok) return;
            start(async () => {
              const res = await deleteProposedRound(tournamentId, round.id);
              if (!res.ok) toast(res.error, { tone: "error" });
            });
          }}
        >
          Supprimer
        </Button>
      </div>
    </div>
  );
}
