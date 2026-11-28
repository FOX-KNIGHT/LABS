// Small helper used by the part guides. Pure TypeScript.
import { PART_PINS, type PartId, type PinGuide, type PinRole } from "../../content/part-types";

/** Build a PinGuide. The label always comes from the contract (PART_PINS), so it can never drift. */
export function pg(partId: PartId, id: string, role: PinRole, does: string, connectTo: string, note?: string): PinGuide {
  const def = PART_PINS[partId].find((p) => p.id === id);
  if (!def) throw new Error(`Part ${partId} has no pin "${id}" in PART_PINS`);
  const guide: PinGuide = { id, label: def.label, role, does, connectTo };
  if (note) guide.note = note;
  return guide;
}
