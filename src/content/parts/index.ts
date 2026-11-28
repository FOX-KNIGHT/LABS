// The part library: every part guide, in the order of PART_IDS.
import { PART_IDS, type PartGuide, type PartId } from "../part-types";
import { esp32, breadboard, jumpers, usbCable, storageBox, basicKit, multimeter } from "./core";
import { hcsr04, irObstacle, pir, dht11, ldr, mq2 } from "./sensors";
import { sg90, buzzer, relay, oled } from "./outputs";
import { rc522, keypad4x4 } from "./inputs";

const BY_ID: Record<PartId, PartGuide> = {
  esp32,
  breadboard,
  jumpers,
  "usb-cable": usbCable,
  hcsr04,
  "ir-obstacle": irObstacle,
  sg90,
  buzzer,
  rc522,
  keypad4x4,
  pir,
  dht11,
  ldr,
  mq2,
  relay,
  oled,
  "storage-box": storageBox,
  "basic-kit": basicKit,
  multimeter,
};

export const PARTS: PartGuide[] = PART_IDS.map((id) => BY_ID[id]);

export function getPart(id: PartId): PartGuide {
  return BY_ID[id];
}

/** Light search over the name, short name, aliases and tagline. An empty query returns every part. */
export function searchParts(query: string): PartGuide[] {
  const q = query.trim().toLowerCase();
  if (!q) return PARTS;
  const words = q.split(/\s+/);
  return PARTS.filter((p) => {
    const hay = [p.name, p.short, p.tagline, p.category, ...p.aliases].join(" ").toLowerCase();
    return words.every((w) => hay.includes(w));
  });
}

export const CATEGORY_LABEL: Record<PartGuide["category"], string> = {
  controller: "Controller",
  sensor: "Sensors",
  actuator: "Outputs",
  input: "Inputs",
  display: "Display",
  prototyping: "Prototyping",
  cable: "Cables",
  storage: "Storage",
  tool: "Tools",
};
