"use client";
// A part guide opened from the saved copy. It is the same studio as the live page. The only thing it cannot know is the student's track,
// so the number kept at save time (1 to 6) is used to load that track's wiring plan.

import { useEffect, useState } from "react";
import type { PartId } from "@/content/part-types";
import { planForTrack } from "@/content/pinplans";
import { savedStatus } from "@/lib/client/offline";
import { PartStudio } from "./studio/part-studio";
import { TAB_IDS, VIEW_IDS, type TabId, type ViewId } from "./studio/tabs";
import type { LabPlan } from "./studio/wiring-lab";

export function labPlansFor(trackId: number | null, partId: PartId): LabPlan[] {
  if (!trackId) return [];
  return (planForTrack(trackId)?.parts.filter((p) => p.partId === partId) ?? []).map((p) => ({ label: p.label, connections: p.connections, options: p.options }));
}

export function SavedPart({ partId }: { partId: PartId }) {
  const [boot, setBoot] = useState<{ track: number | null; tab?: TabId; view?: ViewId } | undefined>(undefined);
  useEffect(() => {
    let live = true;
    // the tab and view are in the web address, as on the live guide; the saved copy of the page is the same for every address
    const q = new URLSearchParams(window.location.search);
    const tab = TAB_IDS.find((t) => t === q.get("tab"));
    const view = VIEW_IDS.find((v) => v === q.get("view"));
    void savedStatus().then((s) => live && setBoot({ track: s.kind === "saved" ? s.info.trackId : null, tab, view }));
    return () => {
      live = false;
    };
  }, []);
  if (!boot) return <div className="skel h-[26rem]" aria-hidden />;
  return <PartStudio partId={partId} scan={null} plans={labPlansFor(boot.track, partId)} yourTrackId={boot.track} review="off" initialTab={boot.tab} initialView={boot.view} />;
}
