import Link from "next/link";
import { ShareButton } from "@/components/share-button";
import { ThemeToggle } from "@/components/theme-toggle";
import { getSnapshot } from "@/lib/data";
import { STATUS_LABEL } from "@/lib/format";
import { TournamentNav } from "./nav";

export default async function TournamentLayout({ children, params }: LayoutProps<"/t/[id]">) {
  const { id } = await params;
  const { tournament } = await getSnapshot(id);
  return (
    <div className="mx-auto flex min-h-dvh max-w-2xl flex-col">
      <header className="sticky top-0 z-30 flex items-center gap-3 border-b-2 border-border bg-bg px-4 py-3">
        <Link href="/" aria-label="Tous les tournois" className="text-2xl">
          ←
        </Link>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-lg font-black">{tournament.name}</h1>
          <p className="text-sm text-muted">{STATUS_LABEL[tournament.status]}</p>
        </div>
        <ShareButton path={`/p/${tournament.publicSlug}`} title={tournament.name} />
        <ThemeToggle />
      </header>
      <main className="flex flex-1 flex-col gap-4 px-4 pt-4 pb-28">{children}</main>
      <TournamentNav id={id} />
    </div>
  );
}
