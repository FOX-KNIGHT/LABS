import type { PartId, TrackId } from "./part-types";
import type { FamilyId, Qty } from "./kits";

export type Accent = "blue" | "red" | "yellow" | "green" | "purple";

export interface FamilyDef {
  id: FamilyId;
  name: string;
  blurb: string;
  tracks: [TrackId, TrackId];
  accent: Accent;
}

export const FAMILIES: FamilyDef[] = [
  {
    id: "motion-flow",
    name: "Motion & Flow",
    blurb: "Sense where things and people are moving, and warn or count them.",
    tracks: [1, 2],
    accent: "blue",
  },
  {
    id: "access-trust",
    name: "Access & Trust",
    blurb: "Decide who may enter, and keep an honest record of it.",
    tracks: [3, 4],
    accent: "red",
  },
  {
    id: "environment-safety",
    name: "Environment & Safety",
    blurb: "Watch a space, and act when heat, smoke or people change.",
    tracks: [5, 6],
    accent: "green",
  },
];

export interface TrackDef {
  id: TrackId;
  name: string;
  family: FamilyId;
  /** the one-line description used on the deck */
  tagline: string;
  /** the real-world problem, in two or three sentences */
  problem: string;
  /** what the team builds */
  build: string[];
  /** hardware watch-outs: what makes this track hard */
  watch: string[];
  /** measured pass criteria */
  pass: string[];
  /** what must work anywhere in the world */
  global: string;
  /** safety note shown with the track */
  safety: string;
  /** optional extra note */
  note?: string;
  /** the parts this track uses, with quantities (all other parts of the family kit are optional for it) */
  uses: Qty;
}

const CORE: Qty = { esp32: 1, breadboard: 1, jumpers: 1, "usb-cable": 1, "storage-box": 1 };

export const TRACKS: TrackDef[] = [
  {
    id: 1,
    name: "Warning stick",
    family: "motion-flow",
    tagline: "Warns of obstacles and drops for visually impaired users",
    problem:
      "A walking stick only senses what it touches. A visually impaired user needs a warning of obstacles ahead, at head height and at floor drops before contact. A stick-mounted board must work from a power bank.",
    build: [
      "Mount one HC-SR04 on the servo so it sweeps left, centre and right and builds a three-sector distance map.",
      "Fix the second HC-SR04 angled upward to catch chest and head-height obstacles.",
      "Point one IR sensor down in front of the stick to find a missing floor (a step down). Point the other sideways at knee height.",
      "Encode the warning in the buzzer: faster beeps mean closer objects, one, two or three short beeps mean left, centre or right, and a continuous tone means a drop.",
      "Send obstacle events to a dashboard over Wi-Fi.",
    ],
    watch: [
      "Two ultrasonic sensors interfere. Fire them one after the other and wait for the echoes to die out.",
      "A sweep takes time. Balance sweep speed against warning delay.",
      "Ultrasonic readings jump. Filter them with a moving median and compare with the raw readings.",
    ],
    pass: [
      "Detects a 30 cm wide object at 2 m in at least 27 of 30 trials.",
      "Detects a step-down in at least 19 of 20 trials.",
      "The warning starts within 300 ms of detection.",
    ],
    global: "Sound-only warnings that need no language, metric distances, any street layout and a standard USB power bank.",
    safety: "This is a lab prototype for testing with sighted volunteers under supervision. It is not a certified mobility aid.",
    uses: { ...CORE, hcsr04: 2, "ir-obstacle": 2, sg90: 1, buzzer: 1 },
  },
  {
    id: 2,
    name: "Doorway counter",
    family: "motion-flow",
    tagline: "Counts people in and out with a capacity barrier",
    problem:
      "Halls and labs have capacity limits for fire safety, but entry counting is done by eye and has no direction information, so a count drifts as people leave.",
    build: [
      "Place two IR sensors about 15 cm apart across the doorway. The order in which the beams break gives the direction: A then B means entering, B then A means leaving.",
      "Write a state machine that handles two people crossing together and a person who turns back.",
      "Use the HC-SR04 across the door width to confirm that a body (not a bag or an arm) crossed.",
      "When the count reaches the limit, the servo lowers a barrier arm and the buzzer sounds.",
      "Send the live count to a dashboard.",
    ],
    watch: [
      "IR modules react to sunlight and ambient light. Tune the sensitivity and shield the sensors.",
      "Beam spacing and mounting height decide how well two people walking close together are separated.",
      "The servo arm needs a light, stiff mount that does not jam.",
    ],
    pass: [
      "At least 90% correct count over 50 crossings, including 10 two-person crossings and 10 turn-backs.",
      "The barrier closes within 1 second of reaching the limit.",
    ],
    global: "Door widths of 0.8 to 3 m, bright sun, no cameras, and a barrier that always fails open.",
    safety: "Any barrier must fail open. A power cut or a fault must lift it, and it must never block an exit.",
    note: "This is the flagship track: the same idea continues as a global product design.",
    uses: { ...CORE, "ir-obstacle": 2, hcsr04: 1, sg90: 1, buzzer: 1 },
  },
  {
    id: 3,
    name: "Check-in kiosk",
    family: "access-trust",
    tagline: "Tap-card check-in with a live headcount",
    problem: "Manual registration at a 50 to 100 person event creates queues and gives organisers no live headcount.",
    build: [
      "The RC522 reads a tag number. If it is on the registered list, the servo opens a latch for 3 seconds, an LED lights and the buzzer gives one short beep. An unknown tag gets a long beep.",
      "The keypad is a fallback: a participant types a PIN when they forget their card.",
      "The PIR wakes the kiosk when someone approaches.",
      "Send every check-in (ID and time) to a dashboard.",
    ],
    watch: [
      "Read range and card orientation vary. Measure the success rate at 1, 3 and 5 cm.",
      "The reader must run on 3.3 V and the SPI wiring must be solid.",
      "A card held in place can read twice. Add a lock-out timer.",
      "The latch mechanism must hold and release reliably.",
    ],
    pass: [
      "At least 95% read success at 3 cm over 40 taps.",
      "A check-in appears on the dashboard within 2 seconds.",
      "50 simulated check-ins using the 2 supplied tags plus keypad IDs, with no duplicates logged.",
    ],
    global: "Works with common 13.56 MHz cards, logs offline first, and has a keypad fallback where cards are scarce.",
    safety: "Low voltage only. Keep the latch clear of fingers while it moves.",
    note: "Test any 13.56 MHz MIFARE cards you have. Some college ID cards work with the RC522 and some do not.",
    uses: { ...CORE, rc522: 1, keypad4x4: 1, sg90: 1, pir: 1, buzzer: 1 },
  },
  {
    id: 4,
    name: "Storage lock",
    family: "access-trust",
    tagline: "Two-person unlock with a tamper-evident log",
    problem:
      "Pharmacies, school labs, chemical stores and tool rooms protect valuable or hazardous items with one key or one code that ends up shared. A two-person rule is better, but it is usually kept on paper, so nobody can prove who opened the store and when.",
    build: [
      "The cabinet opens only when two different authorised people each present a card within 10 seconds (the 2 supplied tags stand in for two staff members), or when one card is followed by a second person's PIN on the keypad.",
      "The servo moves a latch bolt for 20 seconds, then relocks. Three failed attempts lock the unit for 5 minutes and sound the buzzer.",
      "The PIR logs anyone who lingers at the cabinet without a valid credential.",
      "Store every event in flash with a hash of the previous entry, so editing or deleting a record is detectable. Upload the log when a network is available. The unit works fully offline.",
    ],
    watch: [
      "A small servo has little torque. Design a lever or bolt that holds against pulling and does not rely on the servo to carry the load.",
      "The RC522 reads one card at a time, so the two cards are tapped in sequence. Test fast sequences and wrong-order taps.",
      "The latch must fail secure: a power loss keeps it locked, and a manual key or cable release lets the owner open it. Test power cuts in the middle of an unlock.",
      "Keep the reader and wiring inside the cabinet so they cannot be reached from outside, and power the RC522 from 3.3 V only.",
    ],
    pass: [
      "Unlocks in 20 of 20 trials with two different valid tags inside the time window.",
      "Stays locked in 20 of 20 negative trials: one tag, the same tag twice, an unknown tag, and a second tag after the window.",
      "After a power cut during unlock, the latch ends locked and earlier log entries are intact.",
      "Works for 24 hours offline, then uploads every event once and in order.",
    ],
    global: "Works offline, fails secure with a manual override, keeps a tamper-evident log, and is never fitted to escape doors.",
    safety: "Use this for storage cabinets only, not for doors on escape routes. Locks on exits must follow local fire and building rules.",
    uses: { ...CORE, rc522: 1, keypad4x4: 1, sg90: 1, pir: 1, buzzer: 1 },
  },
  {
    id: 5,
    name: "Shelter guardian",
    family: "environment-safety",
    tagline: "Watches unmanned cabinets for heat, smoke and intrusion",
    problem:
      "Telecom cabinets, pumping stations, solar inverter rooms and server closets are often unmanned and far from help. Overheating, smoke, damp or a break-in can go unnoticed for days.",
    build: [
      "The DHT11 measures temperature and humidity inside the cabinet, and the MQ-2 detects smoke.",
      "The LDR sits inside the dark cabinet and detects the door opening, because light suddenly reaches it. The PIR detects movement inside.",
      "Door open plus movement outside an allowed schedule counts as intrusion.",
      "The relay switches a 5 V cooling fan with hysteresis and also works as a low-voltage alarm contact. The buzzer and OLED give a local status.",
      "Send a heartbeat every 5 minutes, so a missing heartbeat raises an alert (silence is an alarm). Save events to flash and upload them when the network returns.",
    ],
    watch: [
      "The DHT11 works only from 0 to 50 °C. Document this and name the wider-range sensor (for example an AHT20 or DS18B20) that a deployed unit would use.",
      "Power the node from a USB power bank that keeps supplying power while it charges. Some power banks stop output when charging starts, so test this.",
      "Dust and heat inside a cabinet change readings. Choose the mounting position carefully and check against a reference thermometer.",
      "The MQ-2 analog output needs a voltage divider, plus warm-up time and clean-air calibration.",
    ],
    pass: [
      "Door opening detected within 2 seconds in 20 of 20 trials.",
      "Intrusion alert (door open plus movement) within 5 seconds in at least 9 of 10 trials.",
      "The server raises a missing-heartbeat alert after 2 missed beats in 10 of 10 network-cut tests.",
      "Events stored during 24 hours offline are uploaded without loss.",
      "Temperature within 2 °C of a reference thermometer.",
    ],
    global: "Copes with unreliable power and networks, sends heartbeat alerts, and states its tested temperature range.",
    safety:
      "Keep the relay wiring low voltage. Do not connect it to mains or to a real fire alarm panel. Use only a small, supervised smoke source such as incense for the smoke test.",
    uses: { ...CORE, dht11: 1, mq2: 1, ldr: 1, pir: 1, relay: 1, buzzer: 1, oled: 1 },
  },
  {
    id: 6,
    name: "Smart room",
    family: "environment-safety",
    tagline: "Switches lights and fans off when a room is truly empty",
    problem: "Lights and fans stay on in empty labs and classrooms, but a PIR alone switches off while someone sits still reading.",
    build: [
      "Treat presence like a tracked object with a state machine: Empty, Entering (motion seen), Present, Lingering (no motion, timer running) and back to Empty.",
      "A short buzzer warning plays before switching off, and any motion resets the timer.",
      "The LDR allows lights only when the room is dark, and the DHT11 turns the fan on only when someone is present and the temperature is above a setpoint.",
      "The relay switches a 5 V fan or lamp. The OLED shows the state, and the dashboard shows the minutes of power saved compared with leaving everything on.",
    ],
    watch: [
      "PIR placement, field of view and sensitivity decide how well it detects a seated person.",
      "The PIR's own delay settings interact with the software timers.",
      "Relay switching can cause voltage dips that reset the board.",
    ],
    pass: [
      "No false switch-off while a person sits still reading for 10 minutes.",
      "The load switches off within 60 seconds of the room being empty.",
      "Power-saved minutes are logged over a full day.",
    ],
    global: "A low-voltage control signal that works with any local supply, handles people sitting still, and has adjustable timeouts.",
    safety: "Switch only low-voltage loads such as a 5 V fan or lamp, never mains.",
    uses: { ...CORE, pir: 1, ldr: 1, dht11: 1, relay: 1, buzzer: 1, oled: 1 },
  },
];

export const TRACK_BY_ID: Record<TrackId, TrackDef> = Object.fromEntries(TRACKS.map((t) => [t.id, t])) as Record<TrackId, TrackDef>;

export function getTrack(id: number | null | undefined): TrackDef | null {
  if (id == null) return null;
  return TRACK_BY_ID[id as TrackId] ?? null;
}

export function getFamily(id: FamilyId): FamilyDef {
  return FAMILIES.find((f) => f.id === id) as FamilyDef;
}

export function familyOfTrack(id: TrackId): FamilyDef {
  return getFamily(TRACK_BY_ID[id].family);
}

export function isTrackId(v: unknown): v is TrackId {
  return typeof v === "number" && v >= 1 && v <= 6 && Number.isInteger(v);
}

/** Which tracks use a part (for the "Used in these tracks" strip). */
export function tracksUsing(part: PartId): TrackDef[] {
  return TRACKS.filter((t) => (t.uses[part] ?? 0) > 0);
}

/** The deck's design rules, shown on the About tab. */
export const GLOBAL_RULES: { title: string; text: string }[] = [
  { title: "Power", text: "5 V USB or 12 to 24 V DC. No mains wiring inside the unit." },
  { title: "Climate", text: "State the tested temperature range. Heat and cold are tested." },
  { title: "Offline first", text: "The core function works offline, stores events and syncs when online. Time is stored in UTC." },
  { title: "Units and symbols", text: "Displays use symbols and numbers. Units can switch between metric and imperial." },
  { title: "Privacy", text: "Collect only the data needed. No images are stored." },
  { title: "Common parts", text: "Use modules that are sold in every market, so the design can be rebuilt anywhere." },
];
