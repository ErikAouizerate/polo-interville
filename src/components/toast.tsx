"use client";

import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from "react";

interface ToastOptions {
  /** Shows an « Annuler » button that runs this inverse action. */
  undo?: () => Promise<unknown> | void;
  tone?: "info" | "error";
}

interface Toast extends ToastOptions {
  id: number;
  message: string;
}

const ToastContext = createContext<(message: string, options?: ToastOptions) => void>(() => {});

export function useToast() {
  return useContext(ToastContext);
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<Toast | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const show = useCallback((message: string, options: ToastOptions = {}) => {
    if (timer.current) clearTimeout(timer.current);
    const id = Date.now();
    setToast({ id, message, ...options });
    timer.current = setTimeout(() => setToast((t) => (t?.id === id ? null : t)), options.undo ? 8000 : 4000);
  }, []);

  return (
    <ToastContext.Provider value={show}>
      {children}
      {toast && (
        <div className="pointer-events-none fixed inset-x-0 bottom-20 z-50 flex justify-center px-4" aria-live="polite">
          <div
            className={`pointer-events-auto flex w-full max-w-md items-center gap-3 rounded-2xl border-2 px-4 py-3 font-semibold shadow-xl ${
              toast.tone === "error" ? "border-danger bg-bg text-danger" : "border-fg bg-fg text-bg"
            }`}
          >
            <span className="flex-1">{toast.message}</span>
            {toast.undo && (
              <button
                type="button"
                className="min-h-10 rounded-lg bg-accent px-3 text-accent-fg"
                onClick={async () => {
                  const undo = toast.undo;
                  setToast(null);
                  await undo?.();
                }}
              >
                Annuler
              </button>
            )}
          </div>
        </div>
      )}
    </ToastContext.Provider>
  );
}
