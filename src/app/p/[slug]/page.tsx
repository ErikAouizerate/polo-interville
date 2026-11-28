import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { getPublicData } from "@/lib/public-data";
import { PublicView } from "./public-view";

export async function generateMetadata({ params }: PageProps<"/p/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const data = await getPublicData(slug);
  return { title: data?.name ?? "Tournoi", robots: { index: false } };
}

export default async function PublicPage({ params }: PageProps<"/p/[slug]">) {
  await connection();
  const { slug } = await params;
  const data = await getPublicData(slug);
  if (!data) notFound();
  return <PublicView slug={slug} initial={data} />;
}
