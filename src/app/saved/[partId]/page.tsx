import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { CATEGORY_LABEL, getPart } from "@/content/parts";
import { isPartId } from "@/content/part-types";
import { SavedPart } from "@/components/saved-part";
import { Badge } from "@/components/ui";

type Props = { params: Promise<{ partId: string }> };

export async function generateMetadata({ params }: Props) {
  const { partId } = await params;
  return { title: isPartId(partId) ? `${getPart(partId).short} (saved)` : "Saved guide" };
}

export default async function SavedGuide({ params }: Props) {
  const { partId } = await params;
  if (!isPartId(partId)) notFound();
  const part = getPart(partId);
  return (
    <>
      <a href="/saved" className="mb-4 inline-flex items-center gap-1.5 text-sm font-bold text-muted hover:text-fg">
        <ArrowLeft aria-hidden className="h-4 w-4" />
        Saved guides
      </a>
      <header className="mb-5 min-w-0 max-w-2xl">
        <div className="mb-2 flex flex-wrap gap-2">
          <Badge>{CATEGORY_LABEL[part.category]}</Badge>
        </div>
        <h1 className="text-3xl leading-tight sm:text-4xl">{part.name}</h1>
        <p className="mt-2 text-[15px] leading-relaxed text-muted">{part.tagline}</p>
      </header>
      <SavedPart partId={partId} />
    </>
  );
}
