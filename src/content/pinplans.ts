// A ready pin plan for every track: which ESP32 pin each part is wired to.
// The plans are built from the same pins as the part guides, they never reuse a GPIO inside a track,
// and every part in a plan passes the wiring checker with no errors and no warnings (see tests/pinplans.test.ts).

import { PART_PINS, type Connections, type Esp32Ref, type PartId, type TrackId } from "./part-types";
import { PART_SHORT } from "./part-types";

export interface PlanPart {
  partId: PartId;
  /** what this copy of the part does in the track, for example "Sensor A (on the servo)" */
  label: string;
  connections: Connections;
  options?: Record<string, boolean>;
}

export interface TrackPinPlan {
  trackId: TrackId;
  parts: PlanPart[];
  notes: string[];
}

const BUZZER: PlanPart = { partId: "buzzer", label: "Buzzer", connections: { POS: "GPIO4", NEG: "GND" } };
const SERVO: PlanPart = { partId: "sg90", label: "Servo", connections: { SIG: "GPIO13", VCC: "VIN", GND: "GND" } };
const PIR: PlanPart = { partId: "pir", label: "PIR motion sensor", connections: { VCC: "VIN", OUT: "GPIO14", GND: "GND" } };
const OLED: PlanPart = { partId: "oled", label: "OLED display", connections: { GND: "GND", VCC: "3V3", SCL: "GPIO22", SDA: "GPIO21" } };
const RELAY: PlanPart = { partId: "relay", label: "Relay (control side)", connections: { VCC: "VIN", GND: "GND", IN: "GPIO26" } };
const DHT: PlanPart = { partId: "dht11", label: "DHT11", connections: { VCC: "3V3", DATA: "GPIO27", GND: "GND" } };
const LDR: PlanPart = { partId: "ldr", label: "LDR module", connections: { VCC: "3V3", GND: "GND", AO: "GPIO35" } };

const sonar = (label: string, trig: Esp32Ref, echo: Esp32Ref): PlanPart => ({
  partId: "hcsr04",
  label,
  connections: { VCC: "VIN", TRIG: trig, ECHO: echo, GND: "GND" },
  options: { echoDivider: true },
});
const ir = (label: string, out: Esp32Ref): PlanPart => ({ partId: "ir-obstacle", label, connections: { VCC: "3V3", GND: "GND", OUT: out } });

const RC522: PlanPart = {
  partId: "rc522",
  label: "RFID reader",
  connections: { "3V3": "3V3", RST: "GPIO22", GND: "GND", MISO: "GPIO19", MOSI: "GPIO23", SCK: "GPIO18", SDA: "GPIO5" },
};
const KEYPAD: PlanPart = {
  partId: "keypad4x4",
  label: "Keypad",
  connections: { R1: "GPIO16", R2: "GPIO17", R3: "GPIO21", R4: "GPIO25", C1: "GPIO26", C2: "GPIO27", C3: "GPIO32", C4: "GPIO33" },
};
const MQ2: PlanPart = {
  partId: "mq2",
  label: "MQ-2 smoke sensor",
  connections: { VCC: "VIN", GND: "GND", AO: "GPIO34" },
  options: { aoDivider: true },
};

const POWER_NOTE = "Run one 5 V wire (from VIN) and one GND wire along the breadboard rails, and tap every part from the rails. Parts that need 3.3 V take it from the 3V3 rail.";
const ACCESS_NOTES = [
  POWER_NOTE,
  "The RC522 takes 3.3 V only. Check that its power wire is on 3V3 before you plug in the USB cable.",
  "The keypad pins are listed in the order R1 to R4, then C1 to C4. Test your own keypad with the multimeter first.",
];

export const PIN_PLANS: TrackPinPlan[] = [
  {
    trackId: 1,
    parts: [
      sonar("Distance sensor A (on the servo)", "GPIO25", "GPIO26"),
      sonar("Distance sensor B (tilted up)", "GPIO27", "GPIO14"),
      ir("IR sensor, pointing down", "GPIO33"),
      ir("IR sensor, pointing sideways", "GPIO32"),
      SERVO,
      BUZZER,
    ],
    notes: [POWER_NOTE, "Each HC-SR04 needs its own divider on ECHO (1 kΩ, then 2 kΩ to GND). Fire the two sensors one after the other, about 60 ms apart."],
  },
  {
    trackId: 2,
    parts: [ir("IR beam A", "GPIO33"), ir("IR beam B", "GPIO32"), sonar("Distance sensor across the door", "GPIO25", "GPIO26"), SERVO, BUZZER],
    notes: [POWER_NOTE, "The HC-SR04 needs a divider on ECHO (1 kΩ, then 2 kΩ to GND).", "The barrier arm must fail open. A power cut must lift it."],
  },
  { trackId: 3, parts: [RC522, KEYPAD, SERVO, PIR, BUZZER], notes: ACCESS_NOTES },
  {
    trackId: 4,
    parts: [RC522, KEYPAD, SERVO, PIR, BUZZER],
    notes: [...ACCESS_NOTES, "The latch must fail secure: a power cut keeps it locked, and a manual key or cable release lets the owner open it."],
  },
  {
    trackId: 5,
    parts: [DHT, MQ2, LDR, PIR, RELAY, BUZZER, OLED],
    notes: [
      POWER_NOTE,
      "The MQ-2 analog output needs a divider (10 kΩ, then 20 kΩ to GND). Warm the sensor up before you trust it.",
      "Both the MQ-2 (GPIO 34) and the LDR (GPIO 35) sit on ADC1 pins, so they keep working while Wi-Fi is on.",
      "Only VCC, GND and IN of the relay go to the ESP32. The fan and its own 5 V supply connect to COM and NO.",
    ],
  },
  {
    trackId: 6,
    parts: [PIR, LDR, DHT, RELAY, BUZZER, OLED],
    notes: [POWER_NOTE, "The LDR is on GPIO 35, an ADC1 pin, so it keeps working while Wi-Fi is on.", "Only VCC, GND and IN of the relay go to the ESP32. The fan or lamp has its own 5 V supply."],
  },
];

export function planForTrack(trackId: number | null | undefined): TrackPinPlan | null {
  return PIN_PLANS.find((p) => p.trackId === trackId) ?? null;
}

// ───────────────────────── views of a plan ─────────────────────────

export interface PlanRow {
  partId: PartId;
  partLabel: string;
  pinId: string;
  pinLabel: string;
  board: Esp32Ref;
}

/** One row per wire that goes to the ESP32. */
export function planRows(plan: TrackPinPlan): PlanRow[] {
  const rows: PlanRow[] = [];
  for (const part of plan.parts) {
    for (const def of PART_PINS[part.partId]) {
      const board = part.connections[def.id];
      if (!board) continue;
      rows.push({ partId: part.partId, partLabel: part.label, pinId: def.id, pinLabel: def.label, board });
    }
  }
  return rows;
}

const SHARED: ReadonlySet<string> = new Set(["GND", "3V3", "VIN"]);

/** GPIOs that two different wires of the plan are using. Always empty for the built-in plans. */
export function planConflicts(plan: TrackPinPlan): { board: Esp32Ref; users: string[] }[] {
  const by = new Map<Esp32Ref, string[]>();
  for (const r of planRows(plan)) {
    if (SHARED.has(r.board)) continue;
    by.set(r.board, [...(by.get(r.board) ?? []), `${PART_SHORT[r.partId]} ${r.pinLabel}`]);
  }
  return [...by.entries()].filter(([, users]) => users.length > 1).map(([board, users]) => ({ board, users }));
}

export interface BoardUse {
  board: Esp32Ref;
  users: { partLabel: string; pinLabel: string }[];
}

/** The same plan seen from the ESP32 side: for each ESP32 pin, what is wired to it. Signal pins first, in numeric order. */
export function boardUsage(plan: TrackPinPlan): BoardUse[] {
  const by = new Map<Esp32Ref, BoardUse>();
  for (const r of planRows(plan)) {
    const e = by.get(r.board) ?? { board: r.board, users: [] };
    e.users.push({ partLabel: r.partLabel, pinLabel: r.pinLabel });
    by.set(r.board, e);
  }
  const rank = (ref: string) => {
    if (ref === "VIN") return 1001;
    if (ref === "3V3") return 1002;
    if (ref === "GND") return 1003;
    const n = Number(ref.replace("GPIO", ""));
    return Number.isFinite(n) ? n : 2000;
  };
  return [...by.values()].sort((a, b) => rank(a.board) - rank(b.board));
}
