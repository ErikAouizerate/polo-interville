"use client";

import { useCallback, useRef, useState, type ReactNode } from "react";
import { Button } from "./ui";

interface ConfirmRequest {
  title: string;
  body?: ReactNode;
  confirmLabel?: string;
  danger?: boolean;
}

/** Promise-based confirmation using a native <dialog>. Render `dialog` once in the component. */
export function useConfirm() {
  const ref = useRef<HTMLDialogElement>(null);
  const resolver = useRef<(ok: boolean) => void>(() => {});
  const [request, setRequest] = useState<ConfirmRequest | null>(null);

  const confirm = useCallback((req: ConfirmRequest) => {
    setRequest(req);
    requestAnimationFrame(() => ref.current?.showModal());
    return new Promise<boolean>((resolve) => {
      resolver.current = resolve;
    });
  }, []);

  const close = (ok: boolean) => {
    ref.current?.close();
    resolver.current(ok);
  };

  const dialog = (
    <dialog
      ref={ref}
      onCancel={() => resolver.current(false)}
      className="m-auto w-[min(92vw,28rem)] rounded-2xl border-2 border-border bg-bg p-5 text-fg"
    >
      {request && (
        <div className="flex flex-col gap-4">
          <h2 className="text-xl font-bold">{request.title}</h2>
          {request.body && <div className="text-muted">{request.body}</div>}
          <div className="flex gap-3">
            <Button variant="secondary" size="lg" className="flex-1" onClick={() => close(false)}>
              Retour
            </Button>
            <Button
              variant={request.danger ? "danger" : "primary"}
              size="lg"
              className="flex-1"
              onClick={() => close(true)}
            >
              {request.confirmLabel ?? "Confirmer"}
            </Button>
          </div>
        </div>
      )}
    </dialog>
  );

  return { confirm, dialog };
}
