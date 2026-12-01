"use client";

import { useToast } from "./toast";
import { Button } from "./ui";

/** Shares the public link: native share sheet on mobile, clipboard otherwise. */
export function ShareButton({ path, title }: { path: string; title: string }) {
  const toast = useToast();
  return (
    <Button
      variant="secondary"
      size="sm"
      onClick={async () => {
        const url = `${window.location.origin}${path}`;
        if (navigator.share) {
          try {
            await navigator.share({ title, url });
          } catch {
            // Dismissed by the user.
          }
          return;
        }
        try {
          await navigator.clipboard.writeText(url);
          toast("Lien public copié");
        } catch {
          toast("Copie impossible : le lien est dans Réglages.", { tone: "error" });
        }
      }}
    >
      Partager
    </Button>
  );
}
