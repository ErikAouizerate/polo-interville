import Link from "next/link";
import { connection } from "next/server";
import { CreateForm } from "./create-form";

export const metadata = { title: "Nouveau tournoi" };

export default async function NewTournamentPage() {
  await connection(); // the default date must be today, not the build date
  return (
    <main className="mx-auto flex max-w-xl flex-col gap-6 px-4 py-6">
      <header className="flex items-center gap-3">
        <Link href="/" className="text-2xl" aria-label="Retour">
          ←
        </Link>
        <h1 className="text-2xl font-black">Nouveau tournoi</h1>
      </header>
      <CreateForm today={new Date().toISOString().slice(0, 10)} />
    </main>
  );
}
