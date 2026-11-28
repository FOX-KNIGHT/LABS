"use client";

import type { PartId } from "@/content/part-types";
import { PartViewerLazy } from "@/components/three/PartViewerLazy";

export function ThumbStage({ partId }: { partId: PartId }) {
  return (
    <div id="thumb" style={{ width: 640, height: 640 }}>
      <PartViewerLazy partId={partId} bare autoRotate={false} heightClass="h-[640px]" />
    </div>
  );
}
