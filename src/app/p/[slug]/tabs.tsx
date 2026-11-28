"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export function PublicTabs({ slug }: { slug: string }) {
  const pathname = usePathname();
  const tabs = [
    { href: `/p/${slug}`, label: "En direct" },
    { href: `/p/${slug}/matchs`, label: "Matchs" },
  ];
  return (
    <nav className="grid grid-cols-2 gap-2">
      {tabs.map((t) => {
        const active = pathname === t.href;
        return (
          <Link
            key={t.href}
            href={t.href}
            aria-current={active ? "page" : undefined}
            className={`flex min-h-12 items-center justify-center rounded-xl border-2 font-bold ${
              active ? "border-primary bg-primary text-primary-fg" : "border-border"
            }`}
          >
            {t.label}
          </Link>
        );
      })}
    </nav>
  );
}
