import type { PartId, TrackId } from "./part-types";

/** The part that best shows what each track is about. It is the picture on the member Home. */
export const HERO_PART: Record<TrackId, PartId> = { 1: "hcsr04", 2: "ir-obstacle", 3: "rc522", 4: "keypad4x4", 5: "mq2", 6: "pir" };

export function heroPart(trackId: number | null | undefined): PartId {
  return trackId != null && trackId in HERO_PART ? HERO_PART[trackId as TrackId] : "esp32";
}
