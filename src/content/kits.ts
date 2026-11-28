import { PART_NAMES, type PartId } from "./part-types";

/** The three families. Tracks in a family share one hardware kit (see the event deck). */
export type FamilyId = "motion-flow" | "access-trust" | "environment-safety";

export const FAMILY_IDS: readonly FamilyId[] = ["motion-flow", "access-trust", "environment-safety"];

export type Qty = Partial<Record<PartId, number>>;

/**
 * What ONE team is issued. Every team in a family gets the same kit, so any track pick has its hardware ready.
 * The Resistor/LED/button kit and the multimeter are shared lab items, listed separately in SHARED_ITEMS.
 */
export const FAMILY_KIT: Record<FamilyId, Qty> = {
  "motion-flow": {
    esp32: 1,
    breadboard: 1,
    jumpers: 1,
    "usb-cable": 1,
    hcsr04: 2,
    "ir-obstacle": 2,
    sg90: 1,
    buzzer: 1,
    "storage-box": 1,
  },
  "access-trust": {
    esp32: 1,
    breadboard: 1,
    jumpers: 1,
    "usb-cable": 1,
    rc522: 1,
    keypad4x4: 1,
    pir: 1,
    sg90: 1,
    buzzer: 1,
    "storage-box": 1,
  },
  "environment-safety": {
    esp32: 1,
    breadboard: 1,
    jumpers: 1,
    "usb-cable": 1,
    dht11: 1,
    mq2: 1,
    ldr: 1,
    pir: 1,
    relay: 1,
    buzzer: 1,
    oled: 1,
    "storage-box": 1,
  },
};

/** Lab items that teams borrow in turns and return at the bench. */
export const SHARED_ITEMS: readonly PartId[] = ["basic-kit", "multimeter"];

/** Total lab stock of every item (from the deck's "All components at a glance" slide). */
export const LAB_STOCK: Record<PartId, number> = {
  esp32: 15,
  breadboard: 15,
  jumpers: 16,
  "usb-cable": 18,
  hcsr04: 11,
  "ir-obstacle": 10,
  sg90: 12,
  buzzer: 19,
  rc522: 5,
  keypad4x4: 6,
  pir: 10,
  dht11: 5,
  ldr: 6,
  mq2: 5,
  relay: 5,
  oled: 5,
  "storage-box": 12,
  "basic-kit": 3,
  multimeter: 1,
};

/** The order parts appear in lists. */
export const PART_ORDER: readonly PartId[] = [
  "esp32",
  "breadboard",
  "jumpers",
  "usb-cable",
  "hcsr04",
  "ir-obstacle",
  "rc522",
  "keypad4x4",
  "pir",
  "dht11",
  "ldr",
  "mq2",
  "sg90",
  "buzzer",
  "relay",
  "oled",
  "storage-box",
  "basic-kit",
  "multimeter",
];

export function partName(id: PartId): string {
  return PART_NAMES[id];
}

export function isSharedItem(id: PartId): boolean {
  return (SHARED_ITEMS as readonly string[]).includes(id);
}

/** The kit lines for a family as an ordered list. */
export function kitLines(family: FamilyId): { partId: PartId; qty: number }[] {
  const kit = FAMILY_KIT[family];
  return PART_ORDER.filter((p) => (kit[p] ?? 0) > 0).map((p) => ({ partId: p, qty: kit[p] as number }));
}
