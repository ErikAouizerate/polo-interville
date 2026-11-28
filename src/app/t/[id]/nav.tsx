"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS = [
  { href: "", label: "Round", icon: "◉" },
  { href: "/joueurs", label: "Joueurs", icon: "☰" },
  { href: "/classement", label: "Classement", icon: "▲" },
  { href: "/historique", label: "Historique", icon: "↺" },
  { href: "/parametres", label: "Réglages", icon: "⚙" },
];

export function TournamentNav({ id }: { id: string }) {
  const pathname = usePathname();
  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 border-t-2 border-border bg-bg pb-[env(safe-area-inset-bottom)]">
      <ul className="mx-auto grid max-w-2xl grid-cols-5">
        {TABS.map((tab) => {
          const href = `/t/${id}${tab.href}`;
          const active = pathname === href;
          return (
            <li key={tab.label}>
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={`flex min-h-16 flex-col items-center justify-center text-xs font-semibold ${
                  active ? "bg-primary text-primary-fg" : "text-fg"
                }`}
              >
                <span className="text-xl leading-none" aria-hidden>
                  {tab.icon}
                </span>
                {tab.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
