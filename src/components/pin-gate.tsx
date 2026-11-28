"use client";

import { useState, useTransition } from "react";
import { login } from "@/app/actions/tournament";
import { Button, Card, ErrorText, inputClass } from "./ui";

export function PinGate({ tournamentId, publicHref }: { tournamentId: string; publicHref: string }) {
  const [pin, setPin] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <Card className="mx-auto mt-8 flex w-full max-w-sm flex-col gap-4">
      <h2 className="text-xl font-bold">Code admin</h2>
      <p className="text-muted">Entre le PIN du tournoi pour gérer les rounds.</p>
      <form
        className="flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          start(async () => {
            const res = await login(tournamentId, pin);
            if (!res.ok) setError(res.error);
          });
        }}
      >
        <input
          value={pin}
          onChange={(e) => setPin(e.target.value)}
          inputMode="numeric"
          autoComplete="current-password"
          type="password"
          aria-label="PIN"
          className={`${inputClass} text-center text-2xl tracking-[0.5em]`}
          autoFocus
        />
        <ErrorText>{error}</ErrorText>
        <Button type="submit" size="lg" disabled={pending || pin.length < 4}>
          Déverrouiller
        </Button>
      </form>
      <a href={publicHref} className="text-center font-semibold underline">
        Voir la vue publique
      </a>
    </Card>
  );
}
