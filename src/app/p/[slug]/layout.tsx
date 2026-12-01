import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { ThemeToggle } from "@/components/theme-toggle";
import { formatDate, STATUS_LABEL } from "@/lib/format";
import { getPublicHeader } from "@/lib/public-data";
import { PublicTabs } from "./tabs";

export default async function PublicLayout({ children, params }: LayoutProps<"/p/[slug]">) {
  await connection();
  const { slug } = await params;
  const t = await getPublicHeader(slug);
  if (!t) notFound();
  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-4 px-4 py-4">
      <header className="flex items-center gap-3">
        <Link href="/" aria-label="Tous les tournois" className="text-2xl">
          ←
        </Link>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-2xl font-black">{t.name}</h1>
          <p className="text-muted">
            {formatDate(t.date)} · {STATUS_LABEL[t.status]}
          </p>
        </div>
        <ThemeToggle />
      </header>
      <PublicTabs slug={slug} />
      <main className="flex flex-col gap-4">{children}</main>
    </div>
  );
}
