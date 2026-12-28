// Rule-based selector for the pre-power-on safety checklist.
import { POWER_CHECK_ITEMS, type PowerCheckItem, type SafetyCheckId } from "@/content/power-checklist";
import { getPart } from "@/content/parts";
import { isPartId, type PartId } from "@/content/part-types";

const DIVIDER_PARTS = new Set<string>(["hcsr04", "mq2"]);

/** Selects applicable safety checklist items based on the chosen parts and their guide safety text. */
export function selectPowerChecklist(partIds: readonly string[]): PowerCheckItem[] {
  const validIds: PartId[] = partIds.filter(isPartId);
  const picked = new Set<SafetyCheckId>(["voltage", "common-ground", "polarity", "current-limit"]);

  for (const id of validIds) {
    const guide = getPart(id);
    const safetyText = `${guide.id} ${guide.name} ${guide.safety.join(" ")}`.toLowerCase();
    if (id === "relay" || /\brelay\b/.test(safetyText) || /\bmains\b/.test(safetyText)) {
      picked.add("no-mains");
    }
    if (/\bbatter(y|ies)\b|\blipo\b|\b18650\b|\b9\s*v\b/.test(safetyText)) {
      picked.add("battery");
    }
    if (id === "basic-kit" || /\bled\b/.test(safetyText)) {
      picked.add("led-resistor");
    }
    if (DIVIDER_PARTS.has(id) || /voltage divider|divider/.test(safetyText)) {
      picked.add("divider-check");
    }
  }

  const order: SafetyCheckId[] = [
    "voltage",
    "common-ground",
    "polarity",
    "divider-check",
    "led-resistor",
    "current-limit",
    "no-mains",
    "battery",
  ];
  return order.filter((k) => picked.has(k)).map((k) => POWER_CHECK_ITEMS[k]);
}

/** True when a part set warrants showing the prominent relay or battery power-up check. */
export function needsPowerChecklist(partIds: readonly string[]): boolean {
  return partIds.some((raw) => {
    if (!isPartId(raw)) return false;
    const g = getPart(raw);
    const txt = `${g.id} ${g.safety.join(" ")}`.toLowerCase();
    return raw === "relay" || /\brelay\b|\bbatter(y|ies)\b|\blipo\b|\b18650\b|\b9\s*v\b/.test(txt);
  });
}
