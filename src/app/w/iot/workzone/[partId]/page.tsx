import Link from "@/components/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Search } from "lucide-react";
import { requireMember } from "@/lib/auth/session";
import { requiredKit } from "@/lib/domain/kits";
import { getPathProgress } from "@/lib/domain/path";
import { db } from "@/lib/store";
import { CATEGORY_LABEL, getPart } from "@/content/parts";
import { isPartId } from "@/content/part-types";
import { planForTrack } from "@/content/pinplans";
import { PartStudio } from "@/components/studio/part-studio";
import { TAB_IDS, VIEW_IDS, type TabId, type ViewId } from "@/components/studio/tabs";
import { Badge, ButtonLink } from "@/components/ui";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ partId: string }>; searchParams: Promise<{ tab?: string; view?: string }> };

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
  const tab = TAB_IDS.find((t) => t === sp.tab) as TabId | undefined;
  const view = VIEW_IDS.find((v) => v === sp.view) as ViewId | undefined;

  const kit = team ? requiredKit(team) : null;
  const have = kit?.[partId] ?? 0;
  const plans = (team?.trackId ? planForTrack(team.trackId)?.parts.filter((p) => p.partId === partId) : [])?.map((p) => ({ label: p.label, connections: p.connections, options: p.options })) ?? [];
  const pathProg = team ? await getPathProgress(await db(), team.id) : null;
  const savedQuiz = pathProg?.quizzes?.[partId] ?? null;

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
        <ButtonLink href="/w/iot/workzone#library" variant="ghost" size="sm">
          <Search aria-hidden className="h-4 w-4" />
          Browse all parts
        </ButtonLink>
      </header>

      <PartStudio
        partId={partId}
        plans={plans}
        yourTrackId={team?.trackId ?? null}
        teamId={team?.id ?? null}
        savedQuiz={savedQuiz ? { score: savedQuiz.score, total: savedQuiz.total } : null}
        initialTab={tab}
        initialView={view}
      />
    </>
  );
}
