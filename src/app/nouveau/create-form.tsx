"use client";

import { startTransition, useActionState } from "react";
import { createTournament } from "@/app/actions/tournament";
import { Button, ErrorText, Field, inputClass } from "@/components/ui";

export function CreateForm({ today }: { today: string }) {
  const [state, action, pending] = useActionState(createTournament, null);
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        // Manual submit: a form `action` would reset every field when the server returns an error.
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        startTransition(() => action(data));
      }}
    >
      <Field label="Nom">
        <input name="name" required maxLength={80} className={inputClass} placeholder="Dimanche Intervilles" />
      </Field>
      <Field label="Date">
        <input name="date" type="date" required defaultValue={today} className={inputClass} />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Taille d'équipe">
          <select name="teamSize" defaultValue="3" className={inputClass}>
            {[2, 3, 4, 5].map((n) => (
              <option key={n} value={n}>
                {n} contre {n}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Terrains">
          <input name="fields" type="number" min={1} max={8} defaultValue={1} className={inputClass} />
        </Field>
      </div>
      <Field label="Format de match" hint="Informatif, affiché sur l'écran du round.">
        <input name="matchFormat" defaultValue="10 min ou 5 buts" maxLength={80} className={inputClass} />
      </Field>
      <label className="flex min-h-12 items-center gap-3 font-semibold">
        <input name="drawsAllowed" type="checkbox" defaultChecked className="h-6 w-6" />
        Nuls autorisés
      </label>
      <Field label="Code admin (PIN)" hint="4 à 8 chiffres, demandé pour toute modification.">
        <input
          name="pin"
          required
          inputMode="numeric"
          pattern="\d{4,8}"
          autoComplete="new-password"
          className={inputClass}
        />
      </Field>
      <Field label="Mot de passe organisateur" hint="Défini par l'hébergeur de l'appli (CREATOR_PASSWORD).">
        <input name="creatorPassword" type="password" required className={inputClass} />
      </Field>
      <ErrorText>{state && !state.ok ? state.error : null}</ErrorText>
      <Button type="submit" size="lg" disabled={pending}>
        {pending ? "Création…" : "Créer le tournoi"}
      </Button>
    </form>
  );
}
