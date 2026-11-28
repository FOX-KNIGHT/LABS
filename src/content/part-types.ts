// Shared contract for the part guides, the wiring checker and the 3D viewer.
// The ids below are STABLE. Guides, checker, 3D models and UI all use the same part ids and pin ids.
// Do not rename or reorder anything here without updating every consumer.

export const TRACK_IDS = [1, 2, 3, 4, 5, 6] as const;
export type TrackId = (typeof TRACK_IDS)[number];

export const PART_IDS = [
  "esp32",
  "breadboard",
  "jumpers",
  "usb-cable",
  "hcsr04",
  "ir-obstacle",
  "sg90",
  "buzzer",
  "rc522",
  "keypad4x4",
  "pir",
  "dht11",
  "ldr",
  "mq2",
  "relay",
  "oled",
  "storage-box",
  "basic-kit",
  "multimeter",
] as const;
export type PartId = (typeof PART_IDS)[number];

export function isPartId(v: unknown): v is PartId {
  return typeof v === "string" && (PART_IDS as readonly string[]).includes(v);
}

/** Official names, taken from the event deck. A guide's `name` must equal PART_NAMES[id]. */
export const PART_NAMES: Record<PartId, string> = {
  esp32: "ESP32 DevKit board",
  breadboard: "Breadboard, 830 points",
  jumpers: "Jumper wire set",
  "usb-cable": "USB data cable",
  hcsr04: "HC-SR04 ultrasonic sensor",
  "ir-obstacle": "IR obstacle sensor",
  sg90: "SG90 micro servo",
  buzzer: "Buzzer",
  rc522: "RFID reader RC522 + 2 tags",
  keypad4x4: "4x4 keypad",
  pir: "PIR motion sensor",
  dht11: "DHT11 temperature and humidity sensor",
  ldr: "LDR light sensor",
  mq2: "MQ-2 gas and smoke sensor",
  relay: "1-channel relay module",
  oled: "0.96 inch OLED display",
  "storage-box": "Storage box",
  "basic-kit": "Resistor, LED and button kit",
  multimeter: "Multimeter",
};

export const PART_SHORT: Record<PartId, string> = {
  esp32: "ESP32",
  breadboard: "Breadboard",
  jumpers: "Jumper wires",
  "usb-cable": "USB cable",
  hcsr04: "HC-SR04",
  "ir-obstacle": "IR sensor",
  sg90: "SG90 servo",
  buzzer: "Buzzer",
  rc522: "RC522 RFID",
  keypad4x4: "4x4 keypad",
  pir: "PIR sensor",
  dht11: "DHT11",
  ldr: "LDR",
  mq2: "MQ-2",
  relay: "Relay",
  oled: "OLED",
  "storage-box": "Storage box",
  "basic-kit": "Basic kit",
  multimeter: "Multimeter",
};

export type PartCategory =
  | "controller"
  | "sensor"
  | "actuator"
  | "input"
  | "display"
  | "prototyping"
  | "cable"
  | "storage"
  | "tool";

// ───────────────────────── ESP32 board ─────────────────────────
// The lab board is the common 30-pin "ESP32 DevKit V1" (ESP32-WROOM-32, micro-USB).
// Orientation used everywhere (guides and 3D): antenna end at the TOP, USB socket at the BOTTOM.

/** A reference to a pin on the ESP32 board, as used in wiring `connections`. Both GND pins normalise to "GND". */
export type Esp32Ref = "3V3" | "VIN" | "GND" | "EN" | `GPIO${number}`;

export interface BoardPin {
  /** unique id on the board (GND appears twice, so ids are GND_L and GND_R) */
  id: string;
  /** label printed on the board */
  label: string;
  /** normalised reference used in wiring connections */
  ref: Esp32Ref;
}

/** Listed from the antenna end (top) down to the USB end (bottom). */
export const ESP32_BOARD: { left: readonly BoardPin[]; right: readonly BoardPin[] } = {
  left: [
    { id: "EN", label: "EN", ref: "EN" },
    { id: "GPIO36", label: "VP", ref: "GPIO36" },
    { id: "GPIO39", label: "VN", ref: "GPIO39" },
    { id: "GPIO34", label: "D34", ref: "GPIO34" },
    { id: "GPIO35", label: "D35", ref: "GPIO35" },
    { id: "GPIO32", label: "D32", ref: "GPIO32" },
    { id: "GPIO33", label: "D33", ref: "GPIO33" },
    { id: "GPIO25", label: "D25", ref: "GPIO25" },
    { id: "GPIO26", label: "D26", ref: "GPIO26" },
    { id: "GPIO27", label: "D27", ref: "GPIO27" },
    { id: "GPIO14", label: "D14", ref: "GPIO14" },
    { id: "GPIO12", label: "D12", ref: "GPIO12" },
    { id: "GPIO13", label: "D13", ref: "GPIO13" },
    { id: "GND_L", label: "GND", ref: "GND" },
    { id: "VIN", label: "VIN", ref: "VIN" },
  ],
  right: [
    { id: "GPIO23", label: "D23", ref: "GPIO23" },
    { id: "GPIO22", label: "D22", ref: "GPIO22" },
    { id: "GPIO1", label: "TX0", ref: "GPIO1" },
    { id: "GPIO3", label: "RX0", ref: "GPIO3" },
    { id: "GPIO21", label: "D21", ref: "GPIO21" },
    { id: "GPIO19", label: "D19", ref: "GPIO19" },
    { id: "GPIO18", label: "D18", ref: "GPIO18" },
    { id: "GPIO5", label: "D5", ref: "GPIO5" },
    { id: "GPIO17", label: "TX2", ref: "GPIO17" },
    { id: "GPIO16", label: "RX2", ref: "GPIO16" },
    { id: "GPIO4", label: "D4", ref: "GPIO4" },
    { id: "GPIO2", label: "D2", ref: "GPIO2" },
    { id: "GPIO15", label: "D15", ref: "GPIO15" },
    { id: "GND_R", label: "GND", ref: "GND" },
    { id: "3V3", label: "3V3", ref: "3V3" },
  ],
};

// ───────────────────────── pins of each part ─────────────────────────

export interface PinDef {
  /** stable id used by the guide, the wiring checker and the 3D model */
  id: string;
  /** label as printed on the part, or a short human label */
  label: string;
}

const esp32Pins: PinDef[] = [...ESP32_BOARD.left, ...ESP32_BOARD.right].map((p) => ({ id: p.id, label: p.label }));

/**
 * The canonical pin ids of every part. Parts with an empty list have no electrical pins to check.
 * Order = a sensible reading order for the pin table. The ESP32 itself is the controller, so its list is the board pins.
 */
export const PART_PINS: Record<PartId, readonly PinDef[]> = {
  esp32: esp32Pins,
  breadboard: [],
  jumpers: [],
  "usb-cable": [],
  hcsr04: [
    { id: "VCC", label: "VCC" },
    { id: "TRIG", label: "Trig" },
    { id: "ECHO", label: "Echo" },
    { id: "GND", label: "GND" },
  ],
  "ir-obstacle": [
    { id: "VCC", label: "VCC" },
    { id: "GND", label: "GND" },
    { id: "OUT", label: "OUT" },
  ],
  sg90: [
    { id: "SIG", label: "Signal (orange)" },
    { id: "VCC", label: "VCC (red)" },
    { id: "GND", label: "GND (brown)" },
  ],
  // Bare 2-pin ACTIVE buzzer. (If a kit has the 3-pin module, the guide explains the mapping.)
  buzzer: [
    { id: "POS", label: "+ (long leg)" },
    { id: "NEG", label: "− (short leg)" },
  ],
  rc522: [
    { id: "3V3", label: "3.3V" },
    { id: "RST", label: "RST" },
    { id: "GND", label: "GND" },
    { id: "IRQ", label: "IRQ" },
    { id: "MISO", label: "MISO" },
    { id: "MOSI", label: "MOSI" },
    { id: "SCK", label: "SCK" },
    { id: "SDA", label: "SDA (SS)" },
  ],
  keypad4x4: [
    { id: "R1", label: "Row 1" },
    { id: "R2", label: "Row 2" },
    { id: "R3", label: "Row 3" },
    { id: "R4", label: "Row 4" },
    { id: "C1", label: "Col 1" },
    { id: "C2", label: "Col 2" },
    { id: "C3", label: "Col 3" },
    { id: "C4", label: "Col 4" },
  ],
  pir: [
    { id: "VCC", label: "VCC" },
    { id: "OUT", label: "OUT" },
    { id: "GND", label: "GND" },
  ],
  // 3-pin DHT11 module (VCC, DATA, GND)
  dht11: [
    { id: "VCC", label: "VCC (+)" },
    { id: "DATA", label: "DATA (S)" },
    { id: "GND", label: "GND (−)" },
  ],
  // LDR light sensor MODULE with LM393 comparator (4 pins)
  ldr: [
    { id: "VCC", label: "VCC" },
    { id: "GND", label: "GND" },
    { id: "DO", label: "DO" },
    { id: "AO", label: "AO" },
  ],
  mq2: [
    { id: "VCC", label: "VCC" },
    { id: "GND", label: "GND" },
    { id: "DO", label: "DO" },
    { id: "AO", label: "AO" },
  ],
  // IN/VCC/GND are the ESP32 side. COM/NO/NC are the screw terminals of the switched (load) side.
  relay: [
    { id: "VCC", label: "VCC" },
    { id: "GND", label: "GND" },
    { id: "IN", label: "IN" },
    { id: "COM", label: "COM" },
    { id: "NO", label: "NO" },
    { id: "NC", label: "NC" },
  ],
  oled: [
    { id: "GND", label: "GND" },
    { id: "VCC", label: "VCC" },
    { id: "SCL", label: "SCL" },
    { id: "SDA", label: "SDA" },
  ],
  "storage-box": [],
  "basic-kit": [],
  multimeter: [],
};

// ───────────────────────── guide content ─────────────────────────

/** What a pin needs, from the ESP32's point of view. The wiring checker is driven by this. */
export type PinRole =
  | "power-3v3" // must be the ESP32 3V3 pin
  | "power-5v" // must be the ESP32 VIN (5 V from USB) pin
  | "power-3v3-or-5v" // the module accepts both
  | "ground"
  | "gpio-out" // the ESP32 drives it: needs an output-capable GPIO
  | "gpio-in" // the ESP32 reads a 3.3 V signal: any GPIO, including input-only
  | "gpio-in-pullup" // the ESP32 reads it and relies on the internal pull-up resistor: avoid GPIO34 to 39 (they have none)
  | "gpio-in-5v" // the part outputs a 5 V signal: needs a voltage divider before the GPIO
  | "adc" // the ESP32 reads an analog level: use ADC1 pins (GPIO32 to 39)
  | "adc-5v" // analog output can reach 5 V: divider needed, ADC1 pin
  | "pwm" // the ESP32 drives a PWM signal (servo, tone)
  | "i2c-sda"
  | "i2c-scl"
  | "spi-sck"
  | "spi-mosi"
  | "spi-miso"
  | "spi-ss"
  | "gpio-any" // free choice of GPIO, direction set in code (RST, IRQ)
  | "contact" // relay load side: never connects to the ESP32
  | "none"; // nothing to connect (for example the ESP32's own pins in its guide)

export interface PinGuide {
  id: string; // must exist in PART_PINS[partId]
  label: string;
  role: PinRole;
  /** plain words: what this pin does */
  does: string;
  /** plain words: where to connect it on the ESP32, for example "3V3" or "any output GPIO such as GPIO 5" */
  connectTo: string;
  note?: string;
}

/** A tick-box shown with the wiring check, for facts the pin table cannot show (for example a voltage divider). */
export interface WiringOption {
  id: string;
  label: string;
  help: string;
  default?: boolean;
}

/** pin id of the part -> ESP32 pin ref. Missing or empty = not connected. */
export type Connections = Record<string, Esp32Ref | "" | undefined>;

export interface WiringExample {
  id: string;
  title: string;
  /** a known-good wiring: it must produce zero errors in the checker */
  connections: Connections;
  options?: Record<string, boolean>;
  /** extra parts needed for this wiring, for example "10 kΩ and 20 kΩ resistors for the divider" */
  extraParts?: string[];
  notes: string[];
}

export interface CodeSample {
  id: string;
  title: string;
  filename: string; // for example "hcsr04_distance.ino"
  /** Arduino libraries to install from the Library Manager, if any */
  libraries: string[];
  /** Arduino C++ for the ESP32 (Arduino-ESP32 core 3.x). Uses the pins of the first WiringExample. */
  code: string;
  /** what the code does, line by line in plain words (3 to 6 bullets) */
  explain: string[];
}

export interface PartSpec {
  label: string;
  value: string;
}

export interface TrackUse {
  trackId: TrackId;
  /** one sentence: what the part does in this track */
  role: string;
}

export interface PartGuide {
  id: PartId;
  /** must equal PART_NAMES[id] */
  name: string;
  /** must equal PART_SHORT[id] */
  short: string;
  /** other names people use, for search ("ultrasonic", "HC SR04", "distance sensor") */
  aliases: string[];
  category: PartCategory;
  /** one line under the title */
  tagline: string;
  /** what it is, 2 to 3 short sentences */
  what: string;
  /** why we use it, 2 to 3 short sentences */
  why: string;
  /** how to use it: ordered setup steps, 4 to 7 steps, each one sentence */
  how: string[];
  /** what to do with it: 3 hands-on exercises, easy to harder */
  tryThis: { title: string; task: string }[];
  specs: PartSpec[];
  pins: PinGuide[];
  /** tick-boxes for the wiring check; empty when none apply */
  wiringOptions: WiringOption[];
  /** known-good wirings; empty only for parts with no pins */
  wiring: WiringExample[];
  /** starter code; empty only for parts that have no code (breadboard, jumpers, USB cable, storage box, basic kit, multimeter) */
  code: CodeSample[];
  /** safety points, short imperative sentences */
  safety: string[];
  /** the mistakes students make most, with the fix */
  mistakes: { mistake: string; fix: string }[];
  /** tracks that use this part (see the track list in the brief) */
  usedIn: TrackUse[];
  /** what the part looks like, for the AI photo recogniser: colours, shapes, markings, size, what it is easily confused with */
  recognitionHints: string;
}

// ───────────────────────── wiring check ─────────────────────────

export type Severity = "error" | "warning" | "info";
export type PinStatus = "ok" | "warn" | "error" | "unset";

export interface Finding {
  /** stable machine code, for example "esp32.flash-pin" or "rc522.vcc-5v" */
  code: string;
  severity: Severity;
  /** the pin of the PART this finding is about, when there is one */
  pinId?: string;
  /** the ESP32 pin involved, when there is one */
  esp32Pin?: Esp32Ref;
  /** short headline, for example "RC522 must run on 3.3 V" */
  title: string;
  /** one or two plain sentences: what is wrong and what could happen */
  detail: string;
  /** what to do about it */
  fix?: string;
}

export interface WiringResult {
  findings: Finding[];
  /** a status for every pin of the part; unset when nothing is connected to it */
  pinStatus: Record<string, PinStatus>;
  /** "incomplete" when required pins are still unset and nothing is wrong so far */
  verdict: "ok" | "warnings" | "errors" | "incomplete";
}
