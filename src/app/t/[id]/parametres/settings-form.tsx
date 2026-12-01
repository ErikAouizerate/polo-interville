"use client";

import { useState, useTransition, type ReactNode } from "react";
import { updateTournament } from "@/app/actions/tournament";
import { useToast } from "@/components/toast";
import { Button, Card, ErrorText, Field, inputClass } from "@/components/ui";
import type { Settings } from "@/lib/engine/settings";
import { LEVELS } from "@/lib/engine/types";

interface Values {
  name: string;
  date: string;
  settings: Settings;
}

function NumberInput({
  value,
  onChange,
  step = 1,
  min,
  max,
  disabled,
}: {
  value: number;
  onChange: (n: number) => void;
  step?: number;
  min?: number;
  max?: number;
  disabled?: boolean;
}) {
  return (
    <input
      type="number"
      inputMode="decimal"
      value={Number.isFinite(value) ? value : ""}
      step={step}
      min={min}
      max={max}
      disabled={disabled}
      onChange={(e) => onChange(e.target.valueAsNumber)}
      className={inputClass}
    />
  );
}

function Section({ title, children, open }: { title: string; children: ReactNode; open?: boolean }) {
  return (
    <details open={open} className="rounded-2xl border-2 border-border bg-card p-4 [&[open]>summary]:mb-4">
      <summary className="cursor-pointer text-lg font-bold">{title}</summary>
      <div className="flex flex-col gap-4">{children}</div>
    </details>
  );
}

export function SettingsForm({ id, initial, locked }: { id: string; initial: Values; locked: boolean }) {
  const [values, setValues] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const toast = useToast();
  const s = values.settings;

  const set = (patch: Partial<Settings>) => setValues((v) => ({ ...v, settings: { ...v.settings, ...patch } }));
  const setElo = (patch: Partial<Settings["elo"]>) => set({ elo: { ...s.elo, ...patch } });
  const setWeights = (patch: Partial<Settings["weights"]>) => set({ weights: { ...s.weights, ...patch } });
  const setPoints = (patch: Partial<Settings["points"]>) => set({ points: { ...s.points, ...patch } });

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const res = await updateTournament(id, values);
          setError(res.ok ? null : res.error);
          if (res.ok) toast("Paramètres enregistrés", { undo: () => updateTournament(id, initial) });
        });
      }}
    >
      {locked && <ErrorText>Tournoi terminé : paramètres verrouillés.</ErrorText>}
      <fieldset disabled={locked || pending} className="flex flex-col gap-4">
        <Card className="flex flex-col gap-4">
          <h2 className="text-xl font-bold">Général</h2>
          <Field label="Nom">
            <input value={values.name} onChange={(e) => setValues({ ...values, name: e.target.value })} className={inputClass} />
          </Field>
          <Field label="Date">
            <input type="date" value={values.date} onChange={(e) => setValues({ ...values, date: e.target.value })} className={inputClass} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Taille d'équipe">
              <select value={s.teamSize} onChange={(e) => set({ teamSize: Number(e.target.value) })} className={inputClass}>
                {[2, 3, 4, 5].map((n) => (
                  <option key={n} value={n}>
                    {n} contre {n}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Terrains">
              <NumberInput value={s.fields} min={1} max={8} onChange={(fields) => set({ fields })} />
            </Field>
          </div>
          <Field label="Format de match">
            <input value={s.matchFormat} onChange={(e) => set({ matchFormat: e.target.value })} className={inputClass} />
          </Field>
          <label className="flex min-h-12 items-center gap-3 font-semibold">
            <input type="checkbox" checked={s.drawsAllowed} onChange={(e) => set({ drawsAllowed: e.target.checked })} className="h-6 w-6" />
            Nuls autorisés
          </label>
        </Card>

        <Section title="Classement">
          <div className="grid grid-cols-3 gap-3">
            <Field label="Victoire">
              <NumberInput value={s.points.win} min={0} onChange={(win) => setPoints({ win })} />
            </Field>
            <Field label="Nul">
              <NumberInput value={s.points.draw} min={0} onChange={(draw) => setPoints({ draw })} />
            </Field>
            <Field label="Défaite">
              <NumberInput value={s.points.loss} min={0} onChange={(loss) => setPoints({ loss })} />
            </Field>
          </div>
          <Field label="Mode de classement">
            <select
              value={s.rankingMode}
              onChange={(e) => set({ rankingMode: e.target.value as Settings["rankingMode"] })}
              className={inputClass}
            >
              <option value="perMatch">Points par match (juste pour les arrivées tardives)</option>
              <option value="total">Points totaux</option>
            </select>
          </Field>
          <Field label="Matchs minimum pour être classé" hint="0 = tout le monde est classé.">
            <NumberInput value={s.minMatchesForFinal} min={0} onChange={(minMatchesForFinal) => set({ minMatchesForFinal })} />
          </Field>
          <label className="flex min-h-12 items-center gap-3 font-semibold">
            <input
              type="checkbox"
              checked={s.showRatingsPublic}
              onChange={(e) => set({ showRatingsPublic: e.target.checked })}
              className="h-6 w-6"
            />
            Afficher les notes dynamiques dans la vue publique
          </label>
        </Section>

        <Section title="Échelle de niveaux">
          <div className="grid grid-cols-3 gap-3">
            {LEVELS.map((level) => (
              <Field key={level} label={level}>
                <NumberInput
                  value={s.levelScale[level]}
                  step={0.5}
                  onChange={(n) => set({ levelScale: { ...s.levelScale, [level]: n } })}
                />
              </Field>
            ))}
          </div>
        </Section>

        <Section title="Algorithme adaptatif (Elo)">
          <Field label="Facteur d'échelle s" hint={`Vide = 4 × taille d'équipe (${4 * s.teamSize}). Plus petit = résultats plus « prévisibles ».`}>
            <input
              type="number"
              inputMode="decimal"
              value={s.elo.scale ?? ""}
              onChange={(e) => setElo({ scale: e.target.value === "" ? null : e.target.valueAsNumber })}
              className={inputClass}
            />
          </Field>
          <Field label="K (vitesse d'adaptation)" hint="Variation max de note par match, en points de niveau.">
            <NumberInput value={s.elo.k} step={0.1} min={0} max={5} onChange={(k) => setElo({ k })} />
          </Field>
          <label className="flex min-h-12 items-center gap-3 font-semibold">
            <input type="checkbox" checked={s.elo.goalDiff} onChange={(e) => setElo({ goalDiff: e.target.checked })} className="h-6 w-6" />
            Moduler selon l&apos;écart de buts
          </label>
          <Field label="Multiplicateur max (écart de buts)">
            <NumberInput value={s.elo.goalDiffCap} step={0.05} min={1} max={3} onChange={(goalDiffCap) => setElo({ goalDiffCap })} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Note min">
              <NumberInput value={s.elo.min} step={0.5} onChange={(min) => setElo({ min })} />
            </Field>
            <Field label="Note max">
              <NumberInput value={s.elo.max} step={0.5} onChange={(max) => setElo({ max })} />
            </Field>
          </div>
        </Section>

        <Section title="Poids de composition des équipes">
          {(
            [
              ["strength", "Écart de force entre adversaires"],
              ["mix", "Mixité de niveau dans chaque équipe"],
              ["teammates", "Coéquipiers déjà associés"],
              ["teamRepeat", "Équipe complète déjà formée"],
              ["opponents", "Adversaires déjà rencontrés"],
              ["fields", "Équilibre entre terrains"],
            ] as const
          ).map(([key, label]) => (
            <Field key={key} label={label}>
              <NumberInput value={s.weights[key]} step={0.5} min={0} onChange={(n) => setWeights({ [key]: n })} />
            </Field>
          ))}
        </Section>
      </fieldset>
      <ErrorText>{error}</ErrorText>
      {!locked && (
        <Button type="submit" size="lg" disabled={pending} className="sticky bottom-20 shadow-lg">
          {pending ? "Enregistrement…" : "Enregistrer"}
        </Button>
      )}
    </form>
  );
}
