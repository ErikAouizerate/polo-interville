"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui";

function parseMinutes(format: string): number {
  const m = format.match(/(\d+)\s*min/i);
  return m ? Math.min(60, Math.max(1, Number(m[1]))) : 10;
}

function mmss(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

/** Fullscreen countdown. Keeps the screen awake while open (where supported). */
export function MatchTimer({ matchFormat, onClose }: { matchFormat: string; onClose: () => void }) {
  const [duration, setDuration] = useState(() => parseMinutes(matchFormat) * 60_000);
  const [remaining, setRemaining] = useState(duration);
  const [endsAt, setEndsAt] = useState<number | null>(null);
  const buzzed = useRef(false);

  useEffect(() => {
    let lock: { release: () => Promise<void> } | null = null;
    const nav = navigator as Navigator & { wakeLock?: { request: (t: "screen") => Promise<{ release: () => Promise<void> }> } };
    nav.wakeLock?.request("screen").then((l) => (lock = l)).catch(() => {});
    return () => void lock?.release().catch(() => {});
  }, []);

  useEffect(() => {
    if (endsAt === null) return;
    const id = setInterval(() => {
      const left = endsAt - Date.now();
      setRemaining(left);
      if (left <= 0) {
        setEndsAt(null);
        if (!buzzed.current) {
          buzzed.current = true;
          navigator.vibrate?.([400, 200, 400, 200, 800]);
        }
      }
    }, 200);
    return () => clearInterval(id);
  }, [endsAt]);

  const running = endsAt !== null;
  const over = remaining <= 0;

  return (
    <div
      role="dialog"
      aria-label="Minuteur"
      className={`fixed inset-0 z-50 flex flex-col items-center justify-between p-6 ${over ? "bg-danger text-bg" : "bg-bg text-fg"}`}
    >
      <div className="flex w-full justify-end">
        <Button variant="secondary" onClick={onClose}>
          Fermer
        </Button>
      </div>
      <div className="font-mono text-[28vw] leading-none font-black tabular-nums sm:text-[18vw]">{mmss(remaining)}</div>
      <div className="flex w-full max-w-md flex-col gap-3">
        <div className="grid grid-cols-2 gap-3">
          <Button
            variant="secondary"
            size="lg"
            disabled={running}
            onClick={() => {
              const d = Math.max(60_000, duration - 60_000);
              setDuration(d);
              setRemaining(d);
            }}
          >
            − 1 min
          </Button>
          <Button
            variant="secondary"
            size="lg"
            disabled={running}
            onClick={() => {
              const d = Math.min(3_600_000, duration + 60_000);
              setDuration(d);
              setRemaining(d);
            }}
          >
            + 1 min
          </Button>
        </div>
        <Button
          variant="accent"
          size="xl"
          onClick={() => {
            if (running) {
              setRemaining(endsAt - Date.now());
              setEndsAt(null);
            } else if (!over) {
              buzzed.current = false;
              setEndsAt(Date.now() + remaining);
            }
          }}
          disabled={over}
        >
          {running ? "Pause" : remaining === duration ? "Démarrer" : "Reprendre"}
        </Button>
        <Button
          variant="secondary"
          size="lg"
          onClick={() => {
            setEndsAt(null);
            setRemaining(duration);
          }}
        >
          Remettre à zéro
        </Button>
      </div>
    </div>
  );
}
