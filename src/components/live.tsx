import { db } from "@/lib/store";
import { pulseSnapshot } from "@/lib/domain/pulse";
import { watched } from "@/lib/client/live";
import { LiveRefresh } from "./live-refresh";

export interface LiveProps {
  watch: string[];
  start: Record<string, number>;
}

/**
 * Call this at the top of a page that should update by itself, before the page reads its own data. `watch` lists what the page
 * shows: "ann", "doubts", "subs", "att" or "t:<team id>". Reading the counters first means a change that lands while the page is
 * being drawn can only cause one extra refresh, never a missed one. Returns null when a lead has turned live updates off.
 */
export async function liveStart(watch: string[]): Promise<LiveProps | null> {
  try {
    const snap = await pulseSnapshot(await db());
    return snap.on ? { watch, start: watched(snap, watch) } : null;
  } catch {
    return null; // never let the extra check break the page
  }
}

export function Live({ live, whileTyping }: { live: LiveProps | null; whileTyping?: boolean }) {
  return live ? <LiveRefresh watch={live.watch} start={live.start} whileTyping={whileTyping} /> : null;
}
