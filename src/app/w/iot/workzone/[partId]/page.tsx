import Link from "@/components/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Camera } from "lucide-react";
import { requireMember } from "@/lib/auth/session";
import { aiProvider } from "@/lib/env";
import { db, getSettings } from "@/lib/store";
import { requiredKit } from "@/lib/domain/kits";
import { CATEGORY_LABEL, getPart } from "@/content/parts";
import { isPartId } from "@/content/part-types";
import { planForTrack } from "@/content/pinplans";
import { PartStudio } from "@/components/studio/part-studio";
import { TAB_IDS, VIEW_IDS, type TabId, type ViewId } from "@/components/studio/tabs";
import { Badge, ButtonLink } from "@/components/ui";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ partId: string }>; searchParams: Promise<{ scan?: string; tab?: string; view?: string }> };

export async function generateMetadata({ params }: Props) {
  const { partId } = await params;
  return { title: isPartId(partId) ? getPart(partId).short : "Part" };
}

export default async function PartPage({ params, searchParams }: Props) {
  const { team } = await requireMember();
  const { partId } = await params;
  if (!isPartId(partId)) notFound();
  const part = getPart(partId);
  const sp = await searchParams;
  const n = Number(sp.scan);
  const scanned = sp.scan && Number.isFinite(n) && n >= 1 && n <= 100 ? Math.round(n) : null;
  const tab = TAB_IDS.find((t) => t === sp.tab) as TabId | undefined;
  const view = VIEW_IDS.find((v) => v === sp.view) as ViewId | undefined;

  const settings = await getSettings(await db());
  const provider = aiProvider();
  const review = !settings.scannerOn || provider === "off" ? "off" : provider === "mock" ? "demo" : "on";
  const kit = team ? requiredKit(team) : null;
  const have = kit?.[partId] ?? 0;
  const plans = (team?.trackId ? planForTrack(team.trackId)?.parts.filter((p) => p.partId === partId) : [])?.map((p) => ({ label: p.label, connections: p.connections, options: p.options })) ?? [];

  return (
    <>
      <Link href="/w/iot/workzone" className="mb-4 inline-flex items-center gap-1.5 text-sm font-bold text-muted hover:text-fg">
        <ArrowLeft aria-hidden className="h-4 w-4" />
        Workzone
      </Link>

      <header className="mb-5 flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 max-w-2xl">
          <div className="mb-2 flex flex-wrap gap-2">
            <Badge>{CATEGORY_LABEL[part.category]}</Badge>
            {have > 0 ? <Badge tone="green">In your kit{have > 1 ? `, ${have} of them` : ""}</Badge> : null}
          </div>
          <h1 className="text-3xl leading-tight sm:text-4xl">{part.name}</h1>
          <p className="mt-2 text-[15px] leading-relaxed text-muted">{part.tagline}</p>
        </div>
        <ButtonLink href="/w/iot/workzone" variant="ghost" size="sm" className="touch-only">
          <Camera aria-hidden className="h-4 w-4" />
          Scan another part
        </ButtonLink>
      </header>

      <PartStudio partId={partId} scan={scanned} plans={plans} yourTrackId={team?.trackId ?? null} review={review} initialTab={tab} initialView={view} />
    </>
  );
}
