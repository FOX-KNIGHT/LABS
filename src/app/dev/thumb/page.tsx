// Renders one part alone on a transparent background, for the script that makes the picture of each part (public/parts).
// Only available while AURIX_DEV_PAGES=1, so it never ships by accident.
import { notFound } from "next/navigation";
import { isPartId, type PartId } from "@/content/part-types";
import { ThumbStage } from "./thumb-stage";

export const dynamic = "force-dynamic";
export const metadata = { title: "Part picture (development)", robots: { index: false } };

export default async function Page({ searchParams }: { searchParams: Promise<{ part?: string }> }) {
  if (process.env.AURIX_DEV_PAGES !== "1") notFound();
  const { part } = await searchParams;
  const id: PartId = isPartId(part) ? part : "esp32";
  return <ThumbStage partId={id} />;
}
