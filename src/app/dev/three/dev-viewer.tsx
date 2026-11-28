"use client";
// Holds the state the real part page will hold (open feature, picked pin), so every viewer feature can be tried in the workbench.

import { useState } from "react";
import type { PartId } from "@/content/part-types";
import { hotspotsFor } from "@/components/three/hotspots";
import { PartViewerLazy } from "@/components/three/PartViewerLazy";
import type { PickedPin, ViewerWiring } from "@/components/three/PartViewer";

export function DevViewer({ partId, wiring, focus, hot, active, reveal, pickBoard }: { partId: PartId; wiring: ViewerWiring | null; focus: string | null; hot: boolean; active: string | null; reveal: boolean; pickBoard: boolean }) {
  const [open, setOpen] = useState<string | null>(active);
  const [picked, setPicked] = useState<PickedPin | null>(null);
  return (
    <>
      <PartViewerLazy partId={partId} wiring={wiring} focusPin={focus} hotspots={hot ? hotspotsFor(partId) : undefined} activeHotspot={open} onHotspot={setOpen} selectedPin={picked?.on === "part" ? picked.id : null} onPinClick={setPicked} pickBoard={pickBoard} reveal={reveal} />
      <p data-testid="picked" className="mt-2 text-sm text-muted">
        Open feature: {open ?? "none"}. Picked pin: {picked ? `${picked.on}:${picked.id}` : "none"}.
      </p>
    </>
  );
}
