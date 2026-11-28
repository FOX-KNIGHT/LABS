// Rendered 3D component thumbnail helper (public/parts/<id>.webp). Server-safe.
import Link from "@/components/link";
import type { PartId } from "@/content/part-types";
import { cn } from "./styles";

/** Part preview image sized to fit inside a stage container. */
export function PartThumb({ partId, className, priority = false }: { partId: PartId; className?: string; priority?: boolean }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={`/parts/${partId}.webp`}
      alt=""
      aria-hidden
      width={480}
      height={480}
      loading={priority ? "eager" : "lazy"}
      fetchPriority={priority ? "high" : undefined}
      decoding="async"
      draggable={false}
      className={cn("h-full w-full object-contain", className)}
    />
  );
}

/** Component card in Workzone and Saved galleries. */
export function PartCard({ partId, name, tagline, note, inKit, href, hard }: { partId: PartId; name: string; tagline: string; note: string; inKit?: boolean; href?: string; hard?: boolean }) {
  const Tag = hard ? "a" : Link;
  return (
    <Tag href={href ?? `/w/iot/workzone/${partId}`} className="plate group flex h-full flex-col overflow-hidden rounded-[10px] border border-line bg-paper-2 transition-colors hover:border-line-strong hover:bg-paper-3">
      <span className="stage relative block aspect-[5/4] border-b border-line p-3 sm:p-4">
        <PartThumb partId={partId} />
        {inKit ? (
          <span className="plate absolute left-2.5 top-2.5 inline-flex items-center rounded border border-green/40 bg-paper px-2 py-0.5 text-xs font-medium text-green-t">
            In kit
          </span>
        ) : null}
      </span>
      <span className="flex flex-1 flex-col p-3.5 sm:p-4">
        <span className="font-medium leading-snug text-fg transition-colors group-hover:text-blue-t">{name}</span>
        <span className="mt-1 line-clamp-2 text-sm leading-snug text-muted">{tagline}</span>
        <span className="mt-auto pt-2.5 text-xs font-medium text-muted">{note}</span>
      </span>
    </Tag>
  );
}
