import { desc } from "drizzle-orm";
import Link from "next/link";
import { connection } from "next/server";
import { ThemeToggle } from "@/components/theme-toggle";
import { buttonClass } from "@/components/ui";
import { getDb } from "@/lib/db";
import { tournaments } from "@/lib/db/schema";
import { formatDate, STATUS_LABEL } from "@/lib/format";

export default async function Home() {
  await connection();
  const list = await getDb()
    .select({ id: tournaments.id, name: tournaments.name, date: tournaments.date, status: tournaments.status })
    .from(tournaments)
    .orderBy(desc(tournaments.date), desc(tournaments.createdAt));

  return (
    <main className="mx-auto flex max-w-xl flex-col gap-6 px-4 py-6">
      <header className="flex items-center justify-between">
        <h1 className="text-3xl font-black tracking-tight">Polo Mêlée</h1>
        <ThemeToggle />
      </header>
      <Link href="/nouveau" className={buttonClass("primary", "lg")}>
        + Nouveau tournoi
      </Link>
      <ul className="flex flex-col gap-3">
        {list.length === 0 && <li className="text-muted">Aucun tournoi pour l&apos;instant.</li>}
        {list.map((t) => (
          <li key={t.id}>
            <Link
              href={`/t/${t.id}`}
              className="flex items-center justify-between gap-3 rounded-2xl border-2 border-border bg-card p-4 active:scale-[0.99]"
            >
              <span>
                <span className="block text-lg font-bold">{t.name}</span>
                <span className="text-muted">{formatDate(t.date)}</span>
              </span>
              <span className="rounded-lg border-2 border-border px-2 py-1 text-sm font-semibold">
                {STATUS_LABEL[t.status]}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </main>
  );
}
