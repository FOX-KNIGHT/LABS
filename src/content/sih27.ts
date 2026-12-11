import type { PartId } from "./part-types";

export const SIH27_META = {
  label: "SIH'27 plan",
  title: "SIH 2027 Hardware Projects: Design Plan and Ideas",
  date: "7 Dec 2026",
  author: "@Siddhant",
  sources: [
    {
      label: "SIH 2027: Likely Problem Statements",
      href: "https://claude.ai/artifact/1riwtpbcYi7wgeEFvndhEL",
      note: "Source of forecast likelihood labels across hardware, mixed, and sensor-based rows",
    },
    {
      label: "SIH 2027 Plan",
      href: "https://claude.ai/artifact/NJGEFRSLhvugk9rbNWjqDg",
      note: "Six-seat ITER team structure, gates, weekly hour allocation, and budget dates",
    },
  ],
} as const;

export interface TrendMetric {
  id: string;
  label: string;
  summary: string;
  fromCount?: number;
  toCount?: number;
  fromYear?: string;
  toYear?: string;
  tone: "blue" | "green" | "yellow" | "red" | "neutral";
  detail: string;
}

export interface CrucialSignal {
  id: string;
  title: string;
  headlineStat: string;
  summary: string;
  problems: string[];
  boards?: { name: string; count: number; problems: string[] }[];
  note?: string;
}

export const PROBLEM_LANDSCAPE = {
  intro:
    "One in six hardware problems since 2023 was a testing kit, rig or instrument, and in 2026 two in three device problems needed sensors and half needed AI or a wireless link. The platform in the next section is built around those asks.",
  corpusNote:
    "I read the title and description of all 156 hardware-type problems and sorted them into twelve kinds. Treat 2025 as a floor. Fourteen of the 156 are tagged hardware but need no device (apps, archives, image analysis), so they get no platform time.",
  totals: {
    totalReviewed: 156,
    kindsCount: 12,
    nonDeviceExcluded: 14,
    devicePoolTotal: 142,
    deviceProblems2026: 38,
    answered2026FullOrPart: 16,
    outside2026: 22,
  },
  categoryShifts: [
    {
      id: "testing-instruments",
      label: "Testing instruments",
      summary: "8 or 9 a year since 2024",
      fromCount: 8,
      toCount: 9,
      fromYear: "2024",
      toYear: "2026",
      tone: "blue",
      detail: "Largest kind overall (~1 in 6 of hardware problems since 2023), holding steadily at 8 or 9 problems a year since 2024.",
    },
    {
      id: "signals-defence",
      label: "Signals & defence electronics",
      summary: "0 in 2025 to 7 in 2026",
      fromCount: 0,
      toCount: 7,
      fromYear: "2025",
      toYear: "2026",
      tone: "red",
      detail: "Jumped from none in 2025 to 7 in 2026, sent by DRDO, the Ministry of Defence, ISRO, the Ministry of Earth Sciences and the Home Ministry.",
    },
    {
      id: "farm-dairy",
      label: "Farm & dairy",
      summary: "Rose to 6 in 2026",
      fromCount: 4,
      toCount: 6,
      fromYear: "Prior",
      toYear: "2026",
      tone: "green",
      detail: "Farm and dairy hardware asks climbed to 6 problems in 2026 across cold storage, produce drying, traceability, and crop vision.",
    },
    {
      id: "water-sanitation",
      label: "Water & sanitation",
      summary: "8 in 2023 down to 1 in 2026",
      fromCount: 8,
      toCount: 1,
      fromYear: "2023",
      toYear: "2026",
      tone: "yellow",
      detail: "Water and sanitation fell from 8 in 2023 to 1 in 2026; the Ministry of Jal Shakti, its main sender, sent no problems in 2026.",
    },
    {
      id: "energy-lighting",
      label: "Energy & lighting",
      summary: "4 a year down to 0 in 2026",
      fromCount: 4,
      toCount: 0,
      fromYear: "2023-25",
      toYear: "2026",
      tone: "neutral",
      detail: "Energy and lighting, which had 4 a year earlier, had none in 2026.",
    },
    {
      id: "non-device-tag",
      label: "Tagged hardware, no device",
      summary: "14 of 156 excluded",
      toCount: 14,
      tone: "neutral",
      detail: "Fourteen of the 156 are apps, archives, or pure image analysis that need no physical hardware, so they get zero platform time.",
    },
  ] satisfies TrendMetric[],
  shareMetrics2026: [
    { label: "Testing kit / rig / instrument (since 2023)", ratio: "1 in 6", pct: 17 },
    { label: "2026 device problems needing sensors", ratio: "2 in 3", pct: 67 },
    { label: "2026 device problems needing AI or wireless link", ratio: "1 in 2", pct: 50 },
    { label: "Remote use & portable/wearable form factor", ratio: "> 50%", pct: 55 },
  ],
  crucialDetails: [
    {
      id: "edge-ai",
      title: "Edge AI is the common thread",
      headlineStat: "5 of 5 Qualcomm 2026 briefs",
      summary:
        "All five Qualcomm problems of 2026 (26177 to 26181: a rescue drone, an environmental sensor network, retail cameras, a farm assistant and a health companion) ask for AI that runs on the device and keeps working when connectivity is poor.",
      problems: ["26177", "26178", "26179", "26180", "26181"],
      note: "None of their descriptions names Qualcomm chips.",
    },
    {
      id: "named-boards",
      title: "Named boards are cheap and common",
      headlineStat: "11 board mentions across 2026",
      summary:
        "Commercial commodity hardware appears directly inside official problem statements rather than exotic custom ASICs.",
      problems: ["26025", "26052", "26058", "26064", "26109", "26172", "26178"],
      boards: [
        { name: "LoRa", count: 5, problems: ["26025", "26058", "26064", "26109", "26178"] },
        { name: "ESP32", count: 3, problems: ["26025", "26058", "26172"] },
        { name: "Raspberry Pi", count: 2, problems: ["26025", "26172"] },
        { name: "Jetson", count: 1, problems: ["26052"] },
      ],
    },
    {
      id: "field-devices",
      title: "These are field devices",
      headlineStat: "> 50% remote & portable/wearable",
      summary:
        "Remote use and a portable or wearable form each appear in more than half, so a node has to run on a battery, survive dust and heat, and report over a weak link.",
      problems: [],
    },
  ] satisfies CrucialSignal[],
  buildOrder:
    "So the build order is a sensor-first node with a measurement chain you can defend, a long-range radio, power that lasts, and a model that runs offline.",
} as const;

export interface PlatformRule {
  number: number;
  title: string;
  body: string;
}

export const PLATFORM_RULES: PlatformRule[] = [
  {
    number: 1,
    title: "Measure, then claim",
    body: "Every sensor has a calibration step and a test log against a reference, so each number you show comes with an error you can state. Your IoT-lab statements already ask for this: a physical measurement decides success, and the test log is a deliverable.",
  },
  {
    number: 2,
    title: "Work offline first",
    body: "The node shows and sounds its own alarm and stores readings on an SD card, then uploads when a link returns.",
  },
  {
    number: 3,
    title: "Explain every alert",
    body: "Each alert carries a short record of what was read, which rule fired and what the threshold was, and the dashboard's Why view shows it. This is the StillGuard upgrade you chose, made a rule for every project.",
  },
  {
    number: 4,
    title: "Fail visibly",
    body: "A watchdog, a heartbeat message and a boot self-test mean a dead sensor is reported, never silently ignored.",
  },
  {
    number: 5,
    title: "Reuse the same parts",
    body: "The ideas share one set of modules, so a part bought for one project is a spare for the next.",
  },
];

export interface PlatformTier {
  tier: number;
  name: string;
  whatItAdds: string;
  parts: string;
  costLabel: string;
  minInr: number;
  maxInr: number;
  optionalNote?: string;
}

export const PLATFORM_TIERS: PlatformTier[] = [
  {
    tier: 0,
    name: "Starter",
    whatItAdds: "Sensor, board, alert, then Wi-Fi to a server and a phone dashboard",
    parts: "StillGuard: three ESP32 boards, radar sensor, temperature sensor, relay, buzzer, small screen",
    costLabel: "about ₹2,854 (from the plan)",
    minInr: 2854,
    maxInr: 2854,
  },
  {
    tier: 1,
    name: "Core",
    whatItAdds: "A node you can trust with a number: sensor bus, 16-bit ADC, current monitor, battery and solar, SD log, sealed box",
    parts: "2 x ESP32-S3 N16R8, ADS1115, INA219, OLED, microSD, 2 x DS18B20, BME280, 2 x 18650 with holders and charger, 6 V panel with charger board, 2 boxes, wiring",
    costLabel: "about ₹6,000 to 8,500 per builder",
    minInr: 6000,
    maxInr: 8500,
  },
  {
    tier: 2,
    name: "Long range",
    whatItAdds: "Reports from places Wi-Fi does not reach",
    parts: "3 x Heltec WiFi LoRa 32 V3: two field nodes and one bridge to Wi-Fi",
    costLabel: "₹8,865",
    minInr: 8865,
    maxInr: 8865,
  },
  {
    tier: 3,
    name: "Edge AI",
    whatItAdds: "A model that runs on the device with no cloud",
    parts: "Raspberry Pi 5 (4 GB), power supply, cooler, case, microSD, Camera Module 3, light box, 2 servos",
    costLabel: "about ₹12,000 to 14,500; an accelerator adds ₹9,301",
    minInr: 12000,
    maxInr: 14500,
    optionalNote: "Raspberry Pi AI Kit (Hailo-8L, 13 TOPS) adds ₹9,301 and was sold out when checked on 8–9 Dec 2026.",
  },
];

export const PLATFORM_PRICE_CAVEAT =
  "The ₹ figures come from store listings and guides I opened on 8 and 9 December 2026 where Sources names the page (ESP32-S3, Heltec, the Pi parts, the camera, the accelerator and the pH kit; the Pi 5 range is from a buying guide dated February 2026). The rest are my estimates. The accelerator was sold out when I looked. Confirm every line when you write the bill of materials in July.";

export const PLATFORM_SUMMARY =
  "Build one node design that every idea reuses: an ESP32-S3 core with a proper analogue front end, power from a battery or a small solar panel, three ways to talk (Wi-Fi, Bluetooth and a long-range radio), and one dashboard and report format. The StillGuard starter stays as tier 0, and three tiers add to it.";

export interface SubsystemSpec {
  id: string;
  title: string;
  keyBadge: string;
  summary: string;
  specs: string[];
  watchout?: string;
}

export const CORE_SUBSYSTEMS: SubsystemSpec[] = [
  {
    id: "board",
    title: "Board",
    keyBadge: "ESP32-S3 N16R8 · ₹1,100 listing",
    summary:
      "The ESP32-S3 is dual-core at 240 MHz with Wi-Fi 4 and Bluetooth 5 (LE), and it has vector instructions for neural-network and signal-processing work (Espressif). The N16R8 version carries 16 MB of flash and 8 MB of PSRAM, enough for a small model or a camera buffer, and one listing shows ₹1,100.",
    specs: [
      "Dual-core 240 MHz Xtensa LX7 with vector NN/DSP instructions",
      "16 MB Flash + 8 MB PSRAM on N16R8 variant",
      "Wi-Fi 4 and Bluetooth 5 (LE); no Classic Bluetooth (not needed by phones for BLE)",
      "Your workshop's older ESP32 boards stay useful for simple nodes, and the code ports with pin and ADC-channel changes",
    ],
    watchout: "Boards sold online are often clones, so check the flash and PSRAM size with esptool when they arrive.",
  },
  {
    id: "sensor-bus",
    title: "Sensor bus",
    keyBadge: "4-pin I2C + ADS1115 (16-bit)",
    summary:
      "One I2C bus with a single 4-pin connector (3.3 V, ground, data, clock), so every digital module plugs in, plus one-wire for the DS18B20 probes.",
    specs: [
      "Standardized 4-pin harness: 3.3 V, GND, SDA, SCL",
      "Dedicated 1-Wire line for DS18B20 sealed temperature probes",
      "All analogue sensors route through ADS1115 (16-bit external ADC)",
      "Logs record the raw count beside the calibrated engineering value",
    ],
    watchout: "The ESP32-S3 built-in ADC is non-linear and noisy near the ends of its range — any number you quote must go through the ADS1115.",
  },
  {
    id: "power",
    title: "Power",
    keyBadge: "18650 + 6 V solar + INA219",
    summary:
      "One protected 18650 cell, an optional 6 V solar panel with a charger board, and an INA219 that reads battery and panel current so the dashboard can show the energy budget. The node sleeps between readings.",
    specs: [
      "Protected 18650 Li-ion cell + charger board (plus optional 6 V solar panel)",
      "INA219 current/power telemetry feeding dashboard energy budget",
      "Worked illustrative example: awake for 3 s at 120 mA every 5 minutes and asleep at 1 mA = ~2.2 mA average -> 3,000 mAh cell lasts ~57 days on paper",
      "Plan on half of paper battery life (~28–29 days) under real field conditions",
    ],
    watchout: "Worked example numbers are illustrative: replace them by measuring your own board.",
  },
  {
    id: "links",
    title: "Links & G.S.R. 853(E)",
    keyBadge: "865–868 MHz · 2.5% duty · 4G Cat-1",
    summary:
      "Wi-Fi for tiers 0 and 1, BLE for wearables, and point-to-point LoRa with a Wi-Fi bridge for tier 2. India allows licence-free low-power devices in 865 to 868 MHz (G.S.R. 853(E), 10 December 2021).",
    specs: [
      "India G.S.R. 853(E) (tracking, tracing & data acquisition table): 865–868 MHz, 500 mW radiated power, 200 kHz channel, 2.5% duty cycle (10% for network access points)",
      "Configure Heltec WiFi LoRa 32 V3 to 865–867 MHz per listing and transmit small packets every few minutes",
      "Use LoRaWAN only if a problem asks for it (problem 26178 names it; requires a gateway and network server on top)",
      "Optional off-grid link: 4G Cat-1 module (SIM7600 class, ₹1,500 to 3,500 in one guide)",
    ],
    watchout: "Read the G.S.R. 853(E) gazette text yourself before the finale. Avoid 2G-only modules such as SIM800L (2G is being phased out in India, and Jio never had it).",
  },
  {
    id: "firmware",
    title: "Firmware",
    keyBadge: "One ESP-IDF repo + node-core",
    summary:
      "One repository, with a common node-core library supporting sensors, offline persistence, multiple radios, and recoverability.",
    specs: [
      "Uniform sensor interface: init, read, self-test, calibrate",
      "Scheduler + ring buffer with SD store-and-forward",
      "Unified transport layer: HTTP or MQTT over Wi-Fi, LoRa packets, and BLE",
      "UTC time sync, JSON thresholds/calibration file, watchdog timer, OTA updates, and a mandatory 10-minute bench test per module",
    ],
  },
  {
    id: "dashboard-server",
    title: "Dashboard and server",
    keyBadge: "Extends starter + offline laptop demo",
    summary: "Extend the starter's server instead of building another so every device feeds the same interface and report generator.",
    specs: [
      "Node registry, live sensor tiles, and historical chart view",
      "Why panel explaining rule/threshold per alert + sensitivity slider + calibration workflow page",
      "CSV or PDF test report export",
      "Must run offline on a laptop for live demos, matching the software starter plan",
    ],
  },
  {
    id: "enclosure-bench",
    title: "Enclosure, CAD & Calibration Bench",
    keyBadge: "IP65 + Fusion + Reference Log",
    summary:
      "Field-ready housing paired with an educational CAD workflow and a physical calibration bench.",
    specs: [
      "Sealed IP65 enclosure with cable glands + 3D-printed brackets in Autodesk Fusion (free 1-year renewable educational licence for qualifying institutions)",
      "Fusion CAD habit directly serves Autodesk briefs, which appeared every year from 2023 to 2026",
      "Test bench kit: reference thermometer, multimeter, calibration standards/solutions",
      "Standard test-log schema: trial, expected, measured, error, pass or fail — signed off before closing any box",
    ],
  },
];

export const EDGE_AI_TIER = {
  intro: "Use three levels in this order so compute and cost only scale when measurements require it.",
  levels: [
    {
      level: 1,
      target: "ESP32-S3 on-MCU",
      useCases: "Keyword spotting, fall detection, vibration anomalies",
    },
    {
      level: 2,
      target: "Raspberry Pi 5 CPU (quantised)",
      useCases: "On-device image classification without cloud latency or fees",
    },
    {
      level: 3,
      target: "Raspberry Pi AI Kit (Hailo-8L)",
      useCases: "13 TOPS accelerator compatible with Pi 5 only (adds ₹9,301) — buy ONLY if measured FPS on CPU is too low",
    },
  ],
  unoQNote:
    "The Arduino UNO Q (Qualcomm Dragonwing QRB2210, ₹6,745 for the 2 GB model) is an option if you want Qualcomm silicon on the table, but no 2026 Qualcomm problem names it, so it is not in the plan.",
  confidenceRule:
    "Every model gets one rule: below a confidence threshold it answers \"can't tell\" instead of guessing, which is also your answer to a judge who tries to fool it.",
} as const;

export type ForecastOdds = "Very likely" | "Likely" | "Possible";

export interface SihIdea {
  rank: number;
  id: string;
  name: string;
  tagline: string;
  answersFull: string[];
  answersPart: string[];
  answersSummary: string;
  earlierRefs: string;
  iotLabRef?: string;
  bestOdds: ForecastOdds;
  oddsNote?: string;
  platform: string;
  tierFilter: "tier-1" | "tier-1-2" | "tier-3" | "code";
  costLabel: string;
  minInr: number;
  maxInr: number;
  addOnOverTier1?: string;
  buildHours: number;
  iterBuilds: boolean;
  gdgocBuilds: boolean;
  aurixParts: PartId[];
  summary: string;
  fits: string;
  partsAndCost: string;
  demo: string;
  limits: string;
}

export const SIH27_IDEAS: SihIdea[] = [
  {
    rank: 1,
    id: "chill-watch",
    name: "Chill Watch",
    tagline: "A solar cold box that watches itself",
    answersFull: ["26005", "26232"],
    answersPart: ["26110", "26022"],
    answersSummary: "26005, 26232; in part 26110, 26022",
    earlierRefs: "1373, 1499 (2023), 1561 (2024), 25053 (2025)",
    bestOdds: "Very likely",
    platform: "Tier 1",
    tierFilter: "tier-1",
    costLabel: "7,000 to 11,000",
    minInr: 7000,
    maxInr: 11000,
    addOnOverTier1: "₹4,500 to 7,500 on top of a Tier 1 set",
    buildHours: 40,
    iterBuilds: true,
    gdgocBuilds: true,
    aurixParts: ["esp32", "oled", "relay", "buzzer"],
    summary:
      "A small insulated box cooled by a Peltier module and run from a 12 V battery with a 20 W solar panel. It holds a set temperature, logs every reading to the SD card, and alarms when the door stays open, a probe fails or the battery runs low.",
    fits:
      "Very likely: dairy, cattle and fisheries tools that pair AI with low-cost hardware, seen in all four years (hardware: 1373 and 1499 in 2023, 1561 in 2024, 26110 in 2026). Likely: low-cost food storage, drying and quality testing (25053, 26005, 26022) and farm traceability (26232). In 2026 it answers 26005 (a solar mini cold store) and 26232 (a rugged logging node with protected storage), and in part 26110 (a milk chilling can) and 26022 (solar drying).",
    partsAndCost:
      "The tier 1 node, a TEC1-12706 Peltier module with heatsink and fan, a MOSFET driver, three DS18B20 probes, an SHT31, a door switch, a 12 V 7 Ah battery, a 20 W panel with controller, and an insulated box. About ₹7,000 to 11,000.",
    demo:
      "Set a target 15 °C below the room and show the cool-down curve. Open the door and the alarm fires after the delay you set. Cover the panel and the energy budget shows the battery taking the load. Unplug a probe and the dashboard says \"sensor lost\" instead of showing an old number.",
    limits:
      "In a small insulated box one Peltier module typically reaches only about 15 to 25 °C below the room (estimate, so measure yours). A 4 °C target on a 40 °C day is out of reach, and a compressor cooler is the upgrade. The module is rated near 6 A at 12 V, which is more than a 20 W panel supplies and more than the common INA219 module reads (about 3.2 A). Meter the panel with the INA219 and the Peltier with a higher-range sensor. Problem 26232 also names ethylene gas, which an MQ-class sensor cannot single out.",
  },
  {
    rank: 2,
    id: "pocket-lab",
    name: "Pocket Lab",
    tagline: "A test kit that states its own error",
    answersFull: ["26040"],
    answersPart: ["26118", "26235"],
    answersSummary: "26040; in part 26118, 26235",
    earlierRefs: "1567, 1569, 1770 (2024), 25025 e-tongue (2025)",
    bestOdds: "Likely",
    platform: "Tier 1",
    tierFilter: "tier-1",
    costLabel: "5,500 to 9,000",
    minInr: 5500,
    maxInr: 9000,
    addOnOverTier1: "₹2,700 to 4,400 on top of a Tier 1 set",
    buildHours: 30,
    iterBuilds: true,
    gdgocBuilds: true,
    aurixParts: ["esp32", "oled", "multimeter"],
    summary:
      "A handheld kit that reads pH, conductivity (TDS), turbidity, temperature and colour. It calibrates against standards and prints a report with the measured error. Its real product is the measurement chain that every testing problem asks for.",
    fits:
      "Testing kits, rigs and instruments are the largest device kind in each year since 2024. Likely: automated test rigs and compliance checkers for standards, and low-cost food storage, drying and quality testing. Possible: water quality. In 2026 it answers 26040 (water-quality monitoring for rural and mining-affected areas, the monitoring half), and in part 26118 (reading a colour strip against a reference scale) and 26235 (the reader for a food-testing kit). Earlier kits: 1567, 1569 and 1770 in 2024, and the e-tongue 25025 in 2025.",
    partsAndCost:
      "The tier 1 node, an analogue pH kit with buffers, a TDS probe, a turbidity sensor, a TCS34725 colour sensor, a DS18B20 and calibration standards. About ₹5,500 to 9,000; the pH kit is the dearest part.",
    demo:
      "Calibrate pH with two buffers on screen, then measure tap water and a salt solution. The report shows the raw ADC count, the calibrated value and the error against the buffer's label, and the Why view shows the calibration line. Invite a judge to bring a liquid, and say what the kit cannot tell.",
    limits:
      "A TDS probe reads conductivity, not safety. A pH probe drifts: one guide says to recalibrate every 2 to 4 weeks, or when readings are off by more than 0.1 pH, and that budget probes last 3 to 6 months. Calibrate before every demo. The kit cannot see pathogens, metals or pesticides, which need their own sensing chemistry, as 26235 asks. It is a screening kit, not a certified instrument.",
  },
  {
    rank: 3,
    id: "deep-guard",
    name: "Deep Guard",
    tagline: "A LoRa sensor network for mines and ground movement",
    answersFull: ["26025"],
    answersPart: ["26039", "26008"],
    answersSummary: "26025; in part 26039, 26008",
    earlierRefs: "1320, 1337, 1507, 1583, 1645, 25071, 25072, 26024, 26054",
    bestOdds: "Likely",
    platform: "Tiers 1, 2",
    tierFilter: "tier-1-2",
    costLabel: "13,500 to 16,000",
    minInr: 13500,
    maxInr: 16000,
    buildHours: 45,
    iterBuilds: true,
    gdgocBuilds: true,
    aurixParts: ["esp32", "mq2", "hcsr04", "buzzer"],
    summary:
      "Two field nodes and a bridge report gas, temperature, pressure, vibration and tilt over LoRa to the dashboard. A node that goes quiet raises an alarm of its own.",
    fits:
      "Likely: mine safety, monitoring and compliance (software with some sensors, in all four years: 1320, 1645, 25071, 26024, 26039) and predictive maintenance (1337, 1583, 26054). Mine hardware seen before: conveyors 1337 and 1507 in 2023, and solar dewatering 25072 in 2025. In 2026 it answers 26025 (a low-cost wireless network of tilt and vibration nodes over a mine), and in part 26039 (the sensor half of a mine rescue rover) and 26008 (the vibration and temperature part of a belt monitor).",
    partsAndCost:
      "Three Heltec LoRa V3 boards (two nodes and a bridge), MQ gas sensors, MPU6050 tilt and vibration sensors, BME280s, ultrasonic gap sensors, and a model tunnel with a shaker. About ₹13,500 to 16,000, of which ₹8,865 is the LoRa trio.",
    demo:
      "On the model tunnel, release butane near a node. The gas reading crosses its threshold, the alarm reaches the dashboard through the bridge, and the Why view shows the reading and the rule. Shake the model and the vibration rule fires. Switch one node off and the heartbeat check reports it.",
    limits:
      "MQ sensors respond to several gases, drift, and need a first warm-up of 24 hours or more, and none is certified for mine gas, so this is a demonstrator. Problem 26025 describes a mesh and this build is a star (two nodes and a bridge), so a mesh is a stretch goal. Radio range underground is short, so a real mine needs a wired or relay backbone, and the 2.5% duty cycle limits how often a node can send.",
  },
  {
    rank: 4,
    id: "rover",
    name: "Rover",
    tagline: "A modular robot platform, designed in Fusion first",
    answersFull: ["26112"],
    answersPart: ["26039"],
    answersSummary: "26112; in part 26039",
    earlierRefs: "1444 (2023), 1603 (2024), 25097 (2025)",
    iotLabRef: "Theme 3: Statement A & B",
    bestOdds: "Very likely",
    platform: "Code",
    tierFilter: "code",
    costLabel: "5,500 to 9,500",
    minInr: 5500,
    maxInr: 9500,
    buildHours: 45,
    iterBuilds: false,
    gdgocBuilds: true,
    aurixParts: ["esp32", "sg90", "hcsr04", "ir-obstacle"],
    summary:
      "A four-wheel base with encoders, an IMU and three time-of-flight sensors, running the same node core. The Fusion model, bill of materials and cost sheet are part of the deliverable.",
    fits:
      "Very likely: Autodesk's robot design brief, a different robot every year (1444 in 2023, 1603 in 2024, 25097 in 2025, 26112 in 2026). The first three were filed as software and 2026's as hardware. Problem 26112 asks for a Fusion concept design of a modular warehouse robot, a universal base plus an attachment, so a drivable base is a bonus, not the requirement. In part it also answers 26039 as the carrier for Deep Guard's sensors.",
    partsAndCost:
      "ESP32-S3, a chassis, four geared motors with encoders, two motor drivers, an MPU6050, three VL53L0X sensors, a 2S battery pack with protection board and buck converter, and a servo. About ₹5,500 to 9,500.",
    demo:
      "Drive a taped course and stop before a wall, with the Fusion model beside it showing mass, cost and parts list. Swap an attachment on a printed mount.",
    limits:
      "Autodesk's task changes every year (glass cleaning, water-surface cleaning, crop planting, warehouse), so you reuse the base, the CAD habit and the cost sheet, not the task module. Mechanical builds cost time, so model it in Fusion first and build second. For the ITER team this stays design only, as the forecast's build order says; a GDGoC team builds the physical one.",
  },
  {
    rank: 5,
    id: "edge-eye",
    name: "Edge Eye",
    tagline: "A camera station that decides on the device",
    answersFull: ["26180"],
    answersPart: ["26118"],
    answersSummary: "26180; in part 26118",
    earlierRefs: "1638, 25010, 25030, 26131; 1558, 25037, 25043",
    bestOdds: "Likely",
    platform: "Tier 3",
    tierFilter: "tier-3",
    costLabel: "12,000 to 14,500",
    minInr: 12000,
    maxInr: 14500,
    addOnOverTier1: "Hailo-8L accelerator adds ₹9,301",
    buildHours: 40,
    iterBuilds: true,
    gdgocBuilds: false,
    aurixParts: ["sg90"],
    summary:
      "A Raspberry Pi 5 with a Camera Module 3 under a light box runs a small quantised model with no cloud. It names what it sees, answers \"can't tell\" below a confidence threshold, and shows why.",
    fits:
      "Likely: crop disease, pest and farm-advice assistants (software with some field hardware: 1638, 25010, 25030, 26131, 26180). Camera hardware seen before: 1558 in 2024 (defective gallery exhibits) and 25037 and 25043 in 2025 (sand grain size, microscope counting). In 2026 it answers 26180 (cameras, sensors and on-device AI that spot crop disease and water stress), and in part 26118 (a photo of a colour strip beside its reference scale, corrected for lighting). It is also the idea closest to the five Qualcomm problems (26177–26181), which all ask for AI on the device.",
    partsAndCost:
      "A Raspberry Pi 5 (4 GB) with power supply, cooler, case and microSD, a Camera Module 3, a light box, and two servos for a sort gate. About ₹12,000 to 14,500. The Hailo-8L accelerator adds ₹9,301 and was sold out when checked.",
    demo:
      "Put a leaf, or a colour strip beside its reference scale, in the light box with Wi-Fi off. The screen shows the top three labels with their confidence and the time per image. Show an object outside its classes and the answer \"can't tell\". The servos sort samples into two bins.",
    limits:
      "Models trained on public leaf photos often fail on field photos, so take your own pictures and report accuracy on ones the model never saw. A Pi 5 runs a small quantised model at a modest frame rate, so measure it, and add the accelerator only if the measured rate is too low. Pick classes you can photograph yourself.",
  },
  {
    rank: 6,
    id: "hazard-net",
    name: "Hazard Net",
    tagline: "LoRa nodes for flood, rain, air and ground movement",
    answersFull: ["26178"],
    answersPart: ["26025"],
    answersSummary: "26178; in part 26025",
    earlierRefs: "1421, 1422, 25071, 26001; 1313, 1375 (2023), 1584 (2024), 25020 (2025)",
    bestOdds: "Likely",
    platform: "Tiers 1, 2",
    tierFilter: "tier-1-2",
    costLabel: "16,500 to 21,000",
    minInr: 16500,
    maxInr: 21000,
    buildHours: 50,
    iterBuilds: true,
    gdgocBuilds: true,
    aurixParts: ["esp32", "hcsr04", "dht11", "mq2"],
    summary:
      "Two solar-powered field nodes and a bridge. One node measures river level, rain and soil moisture; the other pressure trend, particulates and tilt. Each applies its rules locally and sends the alert with a short summary.",
    fits:
      "Likely: landslide, avalanche and rockfall warning and detection (software with sensors: 1421, 1422, 25071, 26001). The forecast's Very likely row for early warning and nowcasting of floods, lightning and heatwaves is a software kind, so it does not count here: Hazard Net is the hardware half that would feed such a forecast. Field-sensing problems have come once or twice a year (1313 and 1375 in 2023, 1584 in 2024, 25020 in 2025, 26178 in 2026). In 2026 it answers 26178 (a network of sensor nodes with on-device AI for rising water, smoke, air pollution, heat and landslide precursors), and in part 26025.",
    partsAndCost:
      "Three Heltec LoRa V3 boards, two BME280s, a JSN-SR04T waterproof ultrasonic sensor, two soil sensors, an MPU6050, a PMS5003 particulate sensor, a tipping-bucket rain gauge, two 6 V panels with charger boards, and a model river tray with a pump. About ₹16,500 to 21,000, the dearest idea.",
    demo:
      "Raise the water in the model river. The level node shows the rise, the rate rule fires, the bridge forwards the alert and the Why view lists the readings. Pour a measured volume through the rain gauge and compare it with the tip count. Shade a panel to show the battery curve.",
    limits:
      "Problem 26178 names LoRaWAN, which needs a gateway and a network server; point-to-point LoRa shows the nodes but not that network, so say so. Ultrasonic level readings drift with air temperature, so compensate with a temperature probe, and foam or waves scatter the echo. Tipping buckets need a measured-volume calibration. The PMS5003 is a low-cost optical counter, not a reference instrument. A model river is not a flood: state what your trial table covers.",
  },
  {
    rank: 7,
    id: "signal-bench",
    name: "Signal Bench",
    tagline: "Three microphones for voice and direction",
    answersFull: ["26172"],
    answersPart: ["26052"],
    answersSummary: "26172; in part 26052",
    earlierRefs: "1448 SDR converter (2023), 1584 acoustic rail-defect (2024)",
    bestOdds: "Possible",
    oddsNote: "Author's own Possible rating by forecast definition (DRDO & MoD are Likely senders; signals jumped 0 -> 7 in 2026)",
    platform: "Code",
    tierFilter: "code",
    costLabel: "2,500 to 3,500",
    minInr: 2500,
    maxInr: 3500,
    addOnOverTier1: "Optional RTL-SDR V4 kit adds ₹4,000 to 5,500 (estimate)",
    buildHours: 25,
    iterBuilds: false,
    gdgocBuilds: false,
    aurixParts: ["esp32", "oled"],
    summary:
      "An ESP32-S3 with three I2S microphones spots one keyword on the device, sends audio onward only after the keyword (to a laptop standing in for the speech server), and estimates the direction of a sound.",
    fits:
      "Possible (the forecast has no row for signals hardware, so this rating is Siddhant's by the forecast's own definition; DRDO and the Ministry of Defence are Likely senders, and signals problems rose from none in 2025 to 7 in 2026). In 2026 it answers 26172 (a keyword spotter judged on model size, accuracy and latency), and in part 26052 (microphones plus a small adaptive filter; the problem wants a trained model on edge hardware). Earlier: 1448 in 2023 (a GNU Radio and SDR converter) and 1584 in 2024 (acoustic rail-defect monitoring).",
    partsAndCost:
      "An ESP32-S3, three INMP441 microphones, an OLED and wiring. About ₹2,500 to 3,500, the cheapest idea. An RTL-SDR V4 kit (₹4,000 to 5,500, estimate) is the optional add-on for radio problems like 1448.",
    demo:
      "Say the keyword at a few distances. The board lights, and the screen shows the model size, the RAM it uses and the delay from the end of the keyword to the first audio packet. Clap at three marked angles and show the estimated bearing beside the true one.",
    limits:
      "Microphones a few centimetres apart give a coarse bearing, so measure the error with a speaker at marked angles. A keyword model trained on a few voices fails on others, so record people with different accents. It does not cover 26058, which needs a DAC and a fast microcontroller or FPGA; the ESP32-S3 has no built-in DAC.",
  },
  {
    rank: 8,
    id: "pulse-band",
    name: "Pulse Band",
    tagline: "A wearable that watches heart, motion and heat",
    answersFull: ["26181"],
    answersPart: [],
    answersSummary: "26181",
    earlierRefs: "1404, 1406, 1580, 1581, 26113",
    iotLabRef: "Statement H (fall band with knock-to-cancel)",
    bestOdds: "Likely",
    platform: "Code, BLE",
    tierFilter: "code",
    costLabel: "3,500 to 6,000",
    minInr: 3500,
    maxInr: 6000,
    buildHours: 30,
    iterBuilds: false,
    gdgocBuilds: true,
    aurixParts: ["esp32", "buzzer"],
    summary:
      "A BLE wrist band with a pulse and oxygen sensor, an IMU for fall detection, a skin-temperature sensor and a knock-to-cancel button. The fall and heat-stress rules run on the band, and the phone only displays.",
    fits:
      "Likely: low-cost assistive and rehabilitation devices (1404, 1406, 1580, 1581, 26113). The forecast's Very likely row for AI screening and rural health care is a software kind, so it does not count here. In 2026 it answers 26181 (a privacy-preserving wearable that tracks heart rate, oxygen, temperature and activity and flags heat stress, dehydration and falls on the device). Earlier: 1580 in 2024 (fall prevention in elderly people), and statement H in your IoT lab (a fall band with knock-to-cancel).",
    partsAndCost:
      "An ESP32-S3, a MAX30102, an MPU6050, a skin-temperature sensor, a BME280, a LiPo cell with charger, a vibration motor and button, and a strap with a printed case. About ₹3,500 to 6,000.",
    demo:
      "Show the heart-rate trace beside a borrowed finger oximeter or chest strap. Drop onto a mattress and the band alarms; press the button to cancel. Warm the sensor and the heat rule fires, with the Why view listing the numbers.",
    limits:
      "It is not a medical device, so claim no diagnosis. The MAX30102 is noisy when the wrist moves and its oxygen reading is not clinical grade, so show your error against a reference. A fall detector trades missed falls against false alarms, so report both from a trial table of falls and daily movements, not one accuracy figure. Keep health data on the phone.",
  },
];

export const IDEAS_NOTES = {
  coverageSummary:
    "Eight ideas reuse the platform, and between them they answer 16 of the 38 device problems of 2026, in full or in part. The ITER team builds Chill Watch, Pocket Lab and Edge Eye, plus one LoRa bench that serves Deep Guard and Hazard Net. The six GDGoC workshop themes grow into six of the ideas, all but Edge Eye and Signal Bench.",
  rankingRule:
    "Ranked by how many 2026 device problems each one answers, in full or in part. Ties go to the higher forecast odds, then to the lower cost.",
  costAndHourNotes: [
    "Costs are for a stand-alone build with its own board and box, at the prices in the platform section. On top of a tier 1 set, Pocket Lab needs about ₹2,700 to 4,400 more and Chill Watch ₹4,500 to 7,500.",
    "Hours are estimates for one builder who already writes ESP-IDF, counted on top of the platform's 95 hours; a first-time builder should double them.",
    "\"Best forecast odds\" is the highest label among the forecast rows of hardware, mixed or sensor-based kinds that the idea fits (software-only rows omitted). \"Code\" means the firmware library and dashboard without the tier 1 parts.",
  ],
  outside22: {
    count: 22,
    total2026: 38,
    summary:
      "Twenty-two of the 38 device problems of 2026 sit outside these eight ideas. The platform's habits still apply to them (calibration, a test log, offline logging, and a Why view), though the sensing itself is new work — in the forecast's words, a problem none of your parts fits is a risk, not a target.",
    examples: [
      { category: "Test rigs for standards", problems: ["26029", "26030"] },
      { category: "Defence & antenna electronics", problems: ["26049", "26050", "26185"] },
      { category: "Sonar transmitter", problems: ["26058"] },
      { category: "Seafloor metal detector", problems: ["26064"] },
      { category: "Infrasound sensor", problems: ["26144"] },
    ],
  },
} as const;

export interface IterSeat {
  seat: string;
  builds: string;
  hours: number | null;
  note?: string;
}

export const ITER_TEAM = {
  summary:
    "The ITER team builds five of the eight ideas as reference builds: Chill Watch, Pocket Lab and Edge Eye, plus one LoRa bench that holds Deep Guard and Hazard Net. Seats 2 and 6 write the demo scripts, trial-table reports and dashboard screens inside the plan's own hours.",
  seats: [
    { seat: "1 Lead (you)", builds: "Node-core firmware library, the Chill Watch control loop, the LoRa link code", hours: 45 },
    { seat: "3 Hardware", builds: "Boards, bus, power and enclosure; the Chill Watch box; the LoRa nodes; Pocket Lab wiring", hours: 110 },
    { seat: "4 Backend and data", builds: "Server and dashboard, SD store-and-forward and OTA updates, the LoRa bridge and alerts", hours: 60 },
    { seat: "5 AI", builds: "Calibration bench and test-log template, Pocket Lab calibration, the Edge Eye model", hours: 55 },
    { seat: "2 & 6 Docs / Demos", builds: "Demo scripts, trial-table reports, and dashboard screens", hours: null, note: "Included inside the plan's base hours" },
  ] satisfies IterSeat[],
  fullPath: {
    totalHours: 270,
    weeklyRate: "8.1 hours a week through 31 July",
    breakdown: [
      { item: "Shared platform", hours: 95 },
      { item: "Pocket Lab", hours: 30 },
      { item: "Chill Watch", hours: 40 },
      { item: "Edge Eye", hours: 40 },
      { item: "LoRa bench (Deep Guard + Hazard Net combined)", hours: 65 },
    ],
  },
  fallbackPath: {
    totalHours: 165,
    weeklyRate: "4.9 hours a week (fits the 6 hours a week set aside for your team's own build)",
    breakdown: [
      { item: "Shared platform", hours: 95 },
      { item: "Pocket Lab", hours: 30 },
      { item: "Chill Watch", hours: 40 },
    ],
  },
  whyTheseFive:
    "Chill Watch and Pocket Lab rank first and second and need only tier 1. Deep Guard and Hazard Net share the LoRa link, bridge and alert code, so one bench holds both for 65 hours instead of 95. Edge Eye ranks fifth but is the only idea that uses tier 3, so it tests the whole platform. Rover, ranked fourth, stays a Fusion design for your team and gets built by a GDGoC team.",
} as const;

export interface WorkshopPairSplit {
  theme: string;
  idea: string;
  split: string;
  topUp: string;
}

export const GDGOC_WORKSHOP_PAIRS: WorkshopPairSplit[] = [
  {
    theme: "1: F shelter guardian, I occupancy room",
    idea: "Deep Guard",
    split: "F builds the gas and vibration node with a heartbeat; I builds the bridge, dashboard and alert rules",
    topUp: "F: ₹800 to 1,250",
  },
  {
    theme: "2: two agriculture teams",
    idea: "Chill Watch",
    split: "One builds the probes, door switch, energy meter and alarm; the other builds the dashboard and report, and tests on your team's cold box",
    topUp: "₹1,000 to 1,750 for the first",
  },
  {
    theme: "3: A obstacle stick, B doorway counter",
    idea: "Rover",
    split: "A builds the drive and obstacle sensing; B builds the Fusion model and cost sheet",
    topUp: "A: ₹3,850 to 7,200",
  },
  {
    theme: "4: G floor tracker, a reference and a mobile team",
    idea: "Hazard Net",
    split: "The reference team builds the river-level and rain node; the mobile team builds the pressure and tilt node",
    topUp: "₹1,500 to 2,350 for the level node",
  },
  {
    theme: "5: D check-in kiosk, E dual-authorisation lock",
    idea: "Pocket Lab",
    split: "D builds the sensing chain (pH, TDS, turbidity, colour); E builds sample custody and two-person release of the signed report",
    topUp: "D: ₹2,700 to 4,250",
  },
  {
    theme: "6: C helmet module, H fall band",
    idea: "Pulse Band",
    split: "H builds the band; C builds the phone view, the heat and impact rules and the trial table",
    topUp: "H: ₹1,750 to 3,300",
  },
];

export const CHAPTER_OPERATIONS = [
  {
    title: "Borrow shelf",
    body: "The chapter keeps one shelf: a LoRa trio (three Heltec boards), a calibration pack and a reference thermometer, about ₹9,700 to 10,700. The Deep Guard and Hazard Net pairs take the trio in turns, and your team's own trio is not lent in the fortnight before a mock hackathon.",
  },
  {
    title: "No theme for two ideas",
    body: "Edge Eye needs a Pi and a camera, and the lab's rules say no camera or PC. Signal Bench is the cheap spare for any team that finishes early.",
  },
  {
    title: "No reference build for two ideas",
    body: "Pulse Band and Rover are built by their pairs first. Your team reviews their test logs and takes the code only if a problem asks for it.",
  },
  {
    title: "One repository",
    body: "The firmware library, one folder per idea and the dashboard live in one repository. Your team owns the main branch, each pair works on its own branch, and a change is merged only with its test log.",
  },
  {
    title: "Same gates",
    body: "Every pair passes the plan's gates: a bench-tested build for mock hackathon 1 (24 and 25 April) and the readiness checklist by 31 July.",
  },
  {
    title: "Who pays",
    body: "The lab's ₹20,000 covers the packs only. The six builder top-ups add about ₹11,600 to 20,100 and the shelf about ₹9,700 to 10,700, so the chapter needs about ₹21,000 to 31,000 on top. Your plan's decision on a hardware budget per builder (28 February) now covers this.",
  },
] as const;

export const PLAYBOOKS = {
  runwayNote:
    "When the real list appears in late August, you have about five weeks to the idea deadline. The method below turns a hardware problem into a measured demo in that time, and the same steps compress into the 36 hours of mock hackathon 2.",
  mapInThreeDays: [
    "List every hardware problem and write one line each: what it senses, how it reports, and what decides success.",
    "Place each one against the eight ideas: fits as is, needs one new sensor, or outside them (see the 22 excluded problems list).",
    "Score the fits with the five questions in your plan, plus two for hardware: can we get the sponsor's sensor or a stand-in within two weeks, and can we write a pass criterion we can measure on a bench?",
    "Take the top three to the team vote. A problem that needs two new sensors and a new radio is a risk, not a target.",
  ],
  passCriteriaFirst:
    "Before wiring anything, write the numbers that decide success, as your IoT-lab statements do: detects the target in N of M trials, or error below a set limit against a reference. Leave the limits open until the first bench measurements, then fix them and do not move them afterwards to match the results. The \"what already works\" page of the deck is the test log.",
  cutInOrder: [
    "Cloud sync and accounts",
    "A second dashboard page",
    "Extra languages",
    "The polished enclosure",
    "A second sensor type",
    "The model's extra classes",
  ],
  neverCut: [
    "The calibration step",
    "The alert with its Why record",
    "The heartbeat that reports a dead sensor",
    "The test log",
    "The recorded backup demo",
  ],
  threeMinuteDemo: [
    { step: 1, seconds: 15, label: "15 seconds", action: "The problem, in the sponsor's words." },
    { step: 2, seconds: 60, label: "60 seconds", action: "The live measurement, with the reference instrument beside it." },
    { step: 3, seconds: 30, label: "30 seconds", action: "An alert fires, and the Why view shows the reading, the rule and the threshold." },
    { step: 4, seconds: 30, label: "30 seconds", action: "Break it on purpose by unplugging a sensor, so the dashboard says \"sensor lost\"." },
    { step: 5, seconds: 15, label: "15 seconds", action: "The one number that proves it, from the test log." },
    { step: 6, seconds: 30, label: "30 seconds", action: "The cost of the parts and what you would build next." },
  ],
  demoBackupRule: "Record the same run as a video, as your plan says, and carry it as the backup.",
  judgeQuestions: [
    { question: "How accurate is it?", answerLocation: "The test log: error against the reference, and the number of trials" },
    { question: "What happens when power fails?", answerLocation: "The battery, the SD log and the boot self-test" },
    { question: "What if a sensor dies?", answerLocation: "The heartbeat and the \"sensor lost\" alert" },
    { question: "Can the AI be fooled?", answerLocation: "The confidence threshold and the answer \"can't tell\"" },
    { question: "Why not buy a commercial device?", answerLocation: "The bill of materials, offline use and the Why view" },
    { question: "Is it safe or certified?", answerLocation: "Low-voltage parts only, a demonstrator, and what a certified version would need" },
  ],
  drill36hNote:
    "Use this at mock hackathon 2 (17 and 18 July) and again at the finale. The 2025 hardware finale ran five days, so this is the tight version.",
  drill36h: [
    { window: "Hours 0 to 2", task: "Read the problem, write the pass criteria and the parts list, and split the work by seat." },
    { window: "Hours 2 to 6", task: "Bench-test every module and flash each node with the library." },
    { window: "Hours 6 to 18", task: "Build only what the platform lacks." },
    { window: "Hour 18", task: "Freeze features, as your plan says." },
    { window: "Hours 18 to 30", task: "Run the trial table, fix faults and record the demo video." },
    { window: "Hours 30 to 36", task: "Rehearse three times and pack the kit. Sleep in shifts from the start, not at the end." },
  ],
} as const;

export interface PurchaseStage {
  id: string;
  by: string;
  buy: string;
  costLabel: string;
  minInr: number;
  maxInr: number;
  isChapterShelf?: boolean;
  whyThen: string;
}

export const STAGED_PURCHASING: PurchaseStage[] = [
  {
    id: "stage-jan-15",
    by: "15 January",
    buy: "Two tier 1 core sets",
    costLabel: "12,100 to 16,800",
    minInr: 12100,
    maxInr: 16800,
    whyThen: "Bench-test them in February, while the IoT workshop runs",
  },
  {
    id: "stage-mar-1-pocket",
    by: "1 March",
    buy: "Pocket Lab parts and a reference thermometer",
    costLabel: "3,100 to 5,400",
    minInr: 3100,
    maxInr: 5400,
    whyThen: "The Pocket Lab build starts 15 March",
  },
  {
    id: "stage-mar-1-shelf",
    by: "1 March",
    buy: "Chapter shelf: a LoRa trio, a calibration pack, a reference thermometer",
    costLabel: "9,700 to 10,700",
    minInr: 9700,
    maxInr: 10700,
    isChapterShelf: true,
    whyThen: "Your team proves the LoRa link on it in April, and the GDGoC pairs borrow it from May",
  },
  {
    id: "stage-apr-15",
    by: "15 April",
    buy: "Chill Watch parts and the Edge Eye set",
    costLabel: "16,100 to 21,300",
    minInr: 16100,
    maxInr: 21300,
    whyThen: "The builds start 3 and 17 May; recheck the Pi 5 price first",
  },
  {
    id: "stage-may-15",
    by: "15 May",
    buy: "The LoRa bench",
    costLabel: "15,200 to 19,600",
    minInr: 15200,
    maxInr: 19600,
    whyThen: "The build starts 1 June",
  },
  {
    id: "stage-jul-31",
    by: "31 July",
    buy: "Spares (10% of your team's parts) and the bill of materials",
    costLabel: "4,700 to 6,300",
    minInr: 4700,
    maxInr: 6300,
    whyThen: "It is on your plan's July checklist",
  },
];

export const BUYING_NOTES = {
  teamTotals:
    "Your team's parts come to about ₹46,500 to 63,100, or ₹51,200 to 69,400 with spares. The shelf row belongs to the chapter budget. Your plan sets the hardware budget on 28 February, but the first purchase is due in mid-January, so settle at least that stage by 31 December. The tier 0 starter (about ₹2,854) is separate.",
  waitBeforeBuying: [
    { item: "Raspberry Pi AI Kit (Hailo-8L)", cost: "₹9,301 (sold out when checked)", trigger: "Until a measured frame rate shows you need it" },
    { item: "4G Cat-1 cellular module (SIM7600 class)", cost: "₹1,500 to 3,500 (estimate)", trigger: "Until a problem has no Wi-Fi" },
    { item: "RTL-SDR V4 kit", cost: "₹4,000 to 5,500 (estimate)", trigger: "Until a radio problem appears" },
    { item: "Arduino UNO Q (2 GB)", cost: "₹6,745", trigger: "Not in plan; no 2026 problem names it" },
  ],
} as const;

export interface RiskEntry {
  risk: string;
  impact: string;
  fallback: string;
}

export const RISK_REGISTER: RiskEntry[] = [
  {
    risk: "A part is late, out of stock or a clone",
    impact: "A build stalls",
    fallback: "Order by the dates above with an alternate for each part, check flash and PSRAM with esptool on arrival, and keep the tier 0 starter running",
  },
  {
    risk: "One builder is the bottleneck",
    impact: "Seat 3 carries 110 hours",
    fallback: "Seat 4 learns the same bench tests, every module has a ten-minute test, and Edge Eye and the LoRa bench are cut first",
  },
  {
    risk: "A build misses its physical target",
    impact: "The Peltier box cannot reach 4 °C, and MQ sensors drift",
    fallback: "Put the measured limit in the deck and pick problems that fit what you measured",
  },
  {
    risk: "LoRa rules or range",
    impact: "The 2.5% duty cycle caps traffic, and range underground is short",
    fallback: "Send small packets every few minutes, demonstrate on a model, and read the gazette yourself",
  },
  {
    risk: "Your hours slip (exams, GSoC)",
    impact: "Fewer than 8 hours a week reach the build",
    fallback: "Fall back to the 165-hour path",
  },
  {
    risk: "Lithium cells",
    impact: "Fire risk when charged badly or carried loose",
    fallback: "Protected cells and a charger board, no unattended charging, and a check of the travel rules before the finale",
  },
  {
    risk: "The problem list fits none of the ideas",
    impact: "A month is lost",
    fallback: "Score honestly. The software starter stays the default, as your plan says",
  },
];

export const TRUST_CAVEATS = [
  {
    topic: "Problem counts",
    note: "Sorted 156 hardware-type problems into twelve kinds by reading titles and descriptions. 2025 is only the first release, so its counts are a floor.",
  },
  {
    topic: "Fits",
    note: "\"Answers\" means the problem was read and the idea covers a named part of it. \"In part\" means a piece is missing, and each idea says which. A sponsor's judges may read a problem differently.",
  },
  {
    topic: "Odds",
    note: "The labels are judgements from the forecast, not measured probabilities. Signal Bench's label is Siddhant's own.",
  },
  {
    topic: "Prices",
    note: "Listings opened on 8 and 9 December set the ₹ figures where Sources names the page. The rest are estimates, so confirm them when you write the bill of materials in July.",
  },
  {
    topic: "Hours",
    note: "They are estimates for one builder who already writes ESP-IDF, not measurements. A first-time builder should double them.",
  },
  {
    topic: "Technical figures",
    note: "Battery life, the Peltier's temperature drop and LoRa range are illustrations or estimates. Measure them before you quote them.",
  },
] as const;
