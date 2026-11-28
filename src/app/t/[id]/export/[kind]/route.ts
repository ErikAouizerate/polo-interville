import { isAdmin } from "@/lib/auth/admin";
import { matchesCsv, standingsCsv } from "@/lib/csv";
import { getDb } from "@/lib/db";
import { loadSnapshot } from "@/lib/db/snapshot";
import { buildView } from "@/lib/view";

export async function GET(_req: Request, ctx: RouteContext<"/t/[id]/export/[kind]">) {
  const { id, kind } = await ctx.params;
  if (kind !== "classement" && kind !== "matchs") return new Response("Not found", { status: 404 });
  if (!(await isAdmin(id))) return new Response("Code admin requis", { status: 401 });
  const snapshot = await loadSnapshot(getDb(), id);
  if (!snapshot) return new Response("Not found", { status: 404 });
  const body = kind === "classement" ? standingsCsv(buildView(snapshot).standings) : matchesCsv(snapshot);
  const slug = snapshot.tournament.name.normalize("NFD").replace(/[^\w]+/g, "-").replace(/^-|-$/g, "").toLowerCase();
  return new Response(body, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${slug}-${kind}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
