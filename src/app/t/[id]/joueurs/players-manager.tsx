"use client";

import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import { addPlayers, deletePlayer, setPlayerActive, updatePlayer } from "@/app/actions/players";
import { useConfirm } from "@/components/confirm";
import { useToast } from "@/components/toast";
import { Button, Card, ErrorText, inputClass } from "@/components/ui";
import { LEVELS, type Level } from "@/lib/engine/types";
import { fmt } from "@/lib/format";
import { parsePlayerList } from "@/lib/parse-players";

interface PlayerItem {
  id: string;
  name: string;
  level: Level;
  active: boolean;
  played: number;
  rating: number;
  inPlay: boolean;
  deletable: boolean;
}

function LevelSelect({ value, onChange, label }: { value: Level; onChange: (l: Level) => void; label: string }) {
  return (
    <select
      aria-label={label}
      value={value}
      onChange={(e) => onChange(e.target.value as Level)}
      className="min-h-12 rounded-xl border-2 border-border bg-bg px-2 text-lg font-bold"
    >
      {LEVELS.map((l) => (
        <option key={l} value={l}>
          {l}
        </option>
      ))}
    </select>
  );
}

export function PlayersManager({ id, players, locked }: { id: string; players: PlayerItem[]; locked: boolean }) {
  const toast = useToast();
  const { confirm, dialog } = useConfirm();
  const [pending, start] = useTransition();
  const [name, setName] = useState("");
  const [level, setLevel] = useState<Level>("B");
  const [paste, setPaste] = useState("");
  const [error, setError] = useState<string | null>(null);
  const parsed = useMemo(() => parsePlayerList(paste), [paste]);

  const active = players.filter((p) => p.active);
  const withdrawn = players.filter((p) => !p.active);

  const afterAdd = (res: Awaited<ReturnType<typeof addPlayers>>, label: string) => {
    if (!res.ok) return setError(res.error);
    setError(null);
    toast(res.data.proposedPending ? `${label} — regénère le round proposé pour l'inclure` : label);
  };

  const toggle = async (p: PlayerItem) => {
    if (!p.active) {
      return start(async () => {
        const res = await setPlayerActive(id, p.id, true);
        if (!res.ok) return toast(res.error, { tone: "error" });
        const prev = res.data.previousJoinedAfterRound;
        toast(`${p.name} réactivé`, { undo: () => setPlayerActive(id, p.id, false, prev) });
      });
    }
    // Confirm outside the transition: state updates inside one are deferred until it ends.
    const ok = await confirm({
      title: `Retirer ${p.name} ?`,
      body: p.inPlay
        ? "Ce joueur est dans un match en cours : le match n'est pas modifié, il ne sera simplement plus sélectionné ensuite."
        : "Il ne sera plus sélectionné mais garde ses stats et reste au classement. Tu peux le réactiver.",
      confirmLabel: "Retirer",
      danger: true,
    });
    if (!ok) return;
    start(async () => {
      const res = await setPlayerActive(id, p.id, false);
      if (!res.ok) return toast(res.error, { tone: "error" });
      const prev = res.data.previousJoinedAfterRound;
      toast(`${p.name} retiré`, { undo: () => setPlayerActive(id, p.id, true, prev) });
    });
  };

  const row = (p: PlayerItem) => (
    <li key={p.id} className={`flex items-center gap-2 py-2 ${p.active ? "" : "opacity-60"}`}>
      <div className="min-w-0 flex-1">
        <Link href={`/t/${id}/joueur/${p.id}`} className="block truncate text-lg font-bold underline decoration-2 underline-offset-4">
          {p.name}
        </Link>
        <div className="text-sm text-muted">
          {p.played} match{p.played > 1 ? "s" : ""} · note {fmt(p.rating, 2)}
          {p.inPlay && " · en jeu"}
        </div>
      </div>
      <LevelSelect
        label={`Niveau de ${p.name}`}
        value={p.level}
        onChange={(l) =>
          start(async () => {
            const res = await updatePlayer(id, p.id, { level: l });
            if (!res.ok) return toast(res.error, { tone: "error" });
            toast(`${p.name} : ${p.level} → ${l} (notes recalculées)`, {
              undo: () => updatePlayer(id, p.id, { level: p.level }),
            });
          })
        }
      />
      <Button variant={p.active ? "secondary" : "primary"} size="md" disabled={pending} onClick={() => toggle(p)}>
        {p.active ? "Retirer" : "Réactiver"}
      </Button>
      {p.deletable && (
        <Button
          variant="ghost"
          size="md"
          aria-label={`Supprimer ${p.name}`}
          disabled={pending}
          onClick={async () => {
            const ok = await confirm({
              title: `Supprimer ${p.name} ?`,
              body: "Il n'a encore joué aucun round.",
              confirmLabel: "Supprimer",
              danger: true,
            });
            if (!ok) return;
            start(async () => {
              const res = await deletePlayer(id, p.id);
              if (!res.ok) return toast(res.error, { tone: "error" });
              toast(`${p.name} supprimé`, { undo: () => addPlayers(id, [{ name: p.name, level: p.level }]) });
            });
          }}
        >
          ✕
        </Button>
      )}
    </li>
  );

  return (
    <div className="flex flex-col gap-4">
      {dialog}
      {!locked && (
        <Card className="flex flex-col gap-3">
          <h2 className="text-xl font-bold">Ajouter un joueur</h2>
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              start(async () => {
                const res = await addPlayers(id, [{ name, level }]);
                afterAdd(res, `${name.trim()} ajouté`);
                if (res.ok) setName("");
              });
            }}
          >
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Nom"
              aria-label="Nom"
              maxLength={40}
              className={inputClass}
            />
            <LevelSelect label="Niveau" value={level} onChange={setLevel} />
            <Button type="submit" disabled={pending || !name.trim()}>
              +
            </Button>
          </form>
          <details>
            <summary className="cursor-pointer font-semibold">Coller une liste « Nom Niveau »</summary>
            <div className="mt-3 flex flex-col gap-2">
              <textarea
                value={paste}
                onChange={(e) => setPaste(e.target.value)}
                rows={6}
                placeholder={"David A-\nPierre B-\nLéa A"}
                className={`${inputClass} py-2`}
              />
              {parsed.errors.map((e) => (
                <p key={e.line} className="text-sm text-danger">
                  Ligne {e.line} « {e.text} » : {e.error}
                </p>
              ))}
              <Button
                disabled={pending || parsed.players.length === 0}
                onClick={() =>
                  start(async () => {
                    const res = await addPlayers(
                      id,
                      parsed.players.map(({ name, level }) => ({ name, level })),
                    );
                    afterAdd(res, `${parsed.players.length} joueurs ajoutés`);
                    if (res.ok) setPaste("");
                  })
                }
              >
                Ajouter {parsed.players.length} joueur{parsed.players.length > 1 ? "s" : ""}
              </Button>
            </div>
          </details>
          <ErrorText>{error}</ErrorText>
        </Card>
      )}

      <Card>
        <h2 className="text-xl font-bold">Actifs ({active.length})</h2>
        <ul className="divide-y-2 divide-border">{active.map(row)}</ul>
        {active.length === 0 && <p className="py-2 text-muted">Aucun joueur actif.</p>}
      </Card>
      {withdrawn.length > 0 && (
        <Card>
          <h2 className="text-xl font-bold">Retirés ({withdrawn.length})</h2>
          <ul className="divide-y-2 divide-border">{withdrawn.map(row)}</ul>
        </Card>
      )}
    </div>
  );
}
