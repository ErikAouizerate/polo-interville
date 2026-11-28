"use client";

import { useState, useSyncExternalStore, useTransition } from "react";
import { changePin, logout, resetTournament, setTournamentStatus } from "@/app/actions/tournament";
import { useConfirm } from "@/components/confirm";
import { useToast } from "@/components/toast";
import { Button, Card, inputClass } from "@/components/ui";

export function TournamentAdmin({
  id,
  status,
  publicPath,
  roundsCount,
}: {
  roundsCount: number;
  id: string;
  status: "draft" | "running" | "finished";
  publicPath: string;
}) {
  const toast = useToast();
  const { confirm, dialog } = useConfirm();
  const [pending, start] = useTransition();
  const [pin, setPin] = useState("");

  const origin = useSyncExternalStore(
    () => () => {},
    () => window.location.origin,
    () => "",
  );
  const publicUrl = `${origin}${publicPath}`;

  return (
    <Card className="flex flex-col gap-4">
      {dialog}
      <h2 className="text-xl font-bold">Tournoi</h2>
      <div className="flex flex-col gap-2">
        <span className="font-semibold">Lien public (lecture seule)</span>
        <div className="flex gap-2">
          <input readOnly value={publicUrl} className={`${inputClass} text-sm`} onFocus={(e) => e.target.select()} />
          <Button
            variant="secondary"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(publicUrl);
                toast("Lien copié");
              } catch {
                toast("Copie impossible, sélectionne le lien.", { tone: "error" });
              }
            }}
          >
            Copier
          </Button>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <a href={`/t/${id}/export/classement`} className="font-semibold underline">
          Export CSV classement
        </a>
        <span aria-hidden>·</span>
        <a href={`/t/${id}/export/matchs`} className="font-semibold underline">
          Export CSV matchs
        </a>
      </div>
      {status !== "finished" ? (
        <Button
          variant="danger"
          disabled={pending}
          onClick={async () => {
            const ok = await confirm({
              title: "Terminer le tournoi ?",
              body: "Le classement devient final et les paramètres sont verrouillés. Tu pourras le rouvrir.",
              confirmLabel: "Terminer",
              danger: true,
            });
            if (!ok) return;
            start(async () => {
              const res = await setTournamentStatus(id, "finished");
              if (!res.ok) return toast(res.error, { tone: "error" });
              toast("Tournoi terminé", { undo: () => setTournamentStatus(id, "running") });
            });
          }}
        >
          Terminer le tournoi
        </Button>
      ) : (
        <Button variant="secondary" disabled={pending} onClick={() => start(async () => void (await setTournamentStatus(id, "running")))}>
          Rouvrir le tournoi
        </Button>
      )}
      <Button
        variant="danger"
        disabled={pending || roundsCount === 0}
        onClick={async () => {
          const ok = await confirm({
            title: "Réinitialiser le tournoi ?",
            body: (
              <>
                Les {roundsCount} round{roundsCount > 1 ? "s" : ""}, tous les matchs et les scores seront{" "}
                <strong>définitivement supprimés</strong>. Les joueurs, leur niveau initial et les réglages sont
                conservés ; les notes repartent des niveaux. Cette action ne peut pas être annulée.
              </>
            ),
            confirmLabel: "Tout effacer",
            danger: true,
          });
          if (!ok) return;
          start(async () => {
            const res = await resetTournament(id);
            toast(res.ok ? `Tournoi réinitialisé (${res.data.deletedRounds} rounds supprimés)` : res.error, {
              tone: res.ok ? "info" : "error",
            });
          });
        }}
      >
        Réinitialiser le tournoi
      </Button>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          start(async () => {
            const res = await changePin(id, pin);
            toast(res.ok ? "PIN modifié" : res.error, { tone: res.ok ? "info" : "error" });
            if (res.ok) setPin("");
          });
        }}
      >
        <input
          value={pin}
          onChange={(e) => setPin(e.target.value)}
          inputMode="numeric"
          placeholder="Nouveau PIN"
          aria-label="Nouveau PIN"
          className={inputClass}
        />
        <Button type="submit" variant="secondary" disabled={pending || pin.length < 4}>
          Changer
        </Button>
      </form>
      <Button variant="ghost" onClick={() => start(() => logout(id))}>
        Se déconnecter
      </Button>
    </Card>
  );
}
