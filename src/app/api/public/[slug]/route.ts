import { getPublicData } from "@/lib/public-data";

export async function GET(_req: Request, ctx: RouteContext<"/api/public/[slug]">) {
  const { slug } = await ctx.params;
  const data = await getPublicData(slug);
  if (!data) return Response.json({ error: "not found" }, { status: 404 });
  return Response.json(data, { headers: { "Cache-Control": "no-store" } });
}
