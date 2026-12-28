// Multi-component ESP32 wiring and system usability analyzer.
// Pure TypeScript, safe for browser and offline routes, built strictly on ESP32_BOARD, GPIO_INFO, PART_PINS, PIN_PLANS, and checkWiring.

import { GPIO_INFO, gpioNumber } from "../../content/esp32";
import { getPart } from "../../content/parts";
import { ESP32_BOARD, PART_SHORT, type Connections, type Esp32Ref, type PartId, type PinRole, type Severity, type WiringResult } from "../../content/part-types";
import { PIN_PLANS } from "../../content/pinplans";
import { checkWiring } from "./index";

export interface SystemPartInstance {
  instanceId: string;
  partId: PartId;
  label: string;
  connections: Connections;
  options?: Record<string, boolean>;
}

export interface SystemEnvironment {
  wifiOn: boolean;
  powerSource: "usb-5v" | "external-5v";
}

export interface SystemPinClaim {
  instanceId: string;
  partId: PartId;
  label: string;
  pinId: string;
  pinLabel: string;
  role: PinRole;
  ref: Esp32Ref;
}

export type SystemFindingScope = "part" | "conflict" | "bus" | "radio" | "boot" | "power" | "usability";

export interface SystemFinding {
  id: string;
  scope: SystemFindingScope;
  severity: Severity;
  instanceId?: string;
  pinId?: string;
  esp32Pin?: Esp32Ref;
  title: string;
  detail: string;
  fix?: string;
  autoFixLabel?: string;
}

export interface SystemPowerBreakdown {
  instanceId: string;
  label: string;
  rail: "3V3" | "VIN" | "NONE";
  ma: number;
}

export interface SystemPowerBudget {
  esp32Ma: number;
  fiveVoltMa: number;
  threeThreeVoltMa: number;
  usbLimitMa: number;
  regulator3v3LimitMa: number;
  usbOverloaded: boolean;
  regulatorOverloaded: boolean;
  perPart: SystemPowerBreakdown[];
}

export interface SystemResult {
  verdict: "ok" | "warnings" | "errors" | "incomplete";
  findings: SystemFinding[];
  pinClaims: Record<string, SystemPinClaim[]>;
  partResults: Record<string, WiringResult>;
  power: SystemPowerBudget;
  usableGpioCount: number;
  usedGpios: Esp32Ref[];
  freeGpios: Esp32Ref[];
  starterCode: string;
}

const SHARED_RAILS: ReadonlySet<string> = new Set(["GND", "3V3", "VIN"]);
const BUS_I2C_SDA: ReadonlySet<PinRole> = new Set(["i2c-sda"]);
const BUS_I2C_SCL: ReadonlySet<PinRole> = new Set(["i2c-scl"]);
const BUS_SPI_SHARED: ReadonlySet<PinRole> = new Set(["spi-sck", "spi-miso", "spi-mosi"]);

/** Conservative typical/active current draw estimates (mA) for ESP32 kit planning. */
const EST_MA: Record<PartId, { rail: "VIN" | "3V3" | "NONE"; ma: number }> = {
  esp32: { rail: "NONE", ma: 240 },
  breadboard: { rail: "NONE", ma: 0 },
  jumpers: { rail: "NONE", ma: 0 },
  "usb-cable": { rail: "NONE", ma: 0 },
  "storage-box": { rail: "NONE", ma: 0 },
  "basic-kit": { rail: "NONE", ma: 20 },
  multimeter: { rail: "NONE", ma: 0 },
  hcsr04: { rail: "VIN", ma: 15 },
  "ir-obstacle": { rail: "3V3", ma: 20 },
  sg90: { rail: "VIN", ma: 250 },
  buzzer: { rail: "VIN", ma: 30 },
  rc522: { rail: "3V3", ma: 26 },
  keypad4x4: { rail: "NONE", ma: 1 },
  pir: { rail: "VIN", ma: 15 },
  dht11: { rail: "3V3", ma: 2 },
  ldr: { rail: "3V3", ma: 5 },
  mq2: { rail: "VIN", ma: 160 },
  relay: { rail: "VIN", ma: 75 },
  oled: { rail: "3V3", ma: 20 },
};

const ALL_BOARD_GPIOS: Esp32Ref[] = [...ESP32_BOARD.left, ...ESP32_BOARD.right]
  .map((p) => p.ref)
  .filter((r): r is Esp32Ref => r.startsWith("GPIO"))
  .filter((v, i, a) => a.indexOf(v) === i);

/** Safe header GPIOs sorted cleanly by versatility (digital/ADC2/UART2 first, input-only reserved for analog/inputs, strapping last). */
const PREFERRED_SAFE_GPIOS: Esp32Ref[] = [
  "GPIO25",
  "GPIO26",
  "GPIO27",
  "GPIO14",
  "GPIO13",
  "GPIO16",
  "GPIO17",
  "GPIO32",
  "GPIO33",
  "GPIO4",
  "GPIO23",
  "GPIO19",
  "GPIO18",
  "GPIO21",
  "GPIO22",
  "GPIO5",
];

const ADC1_PINS: Esp32Ref[] = ["GPIO34", "GPIO35", "GPIO32", "GPIO33", "GPIO36", "GPIO39"];
const INPUT_ONLY_PINS: Esp32Ref[] = ["GPIO34", "GPIO35", "GPIO36", "GPIO39"];

function cleanRef(v: string | undefined): Esp32Ref | undefined {
  if (!v) return undefined;
  const t = v.trim();
  return t ? (t as Esp32Ref) : undefined;
}

const SEVERITY_RANK: Record<Severity, number> = { error: 0, warning: 1, info: 2 };

export function partsForBench(): PartId[] {
  return ["hcsr04", "ir-obstacle", "sg90", "buzzer", "rc522", "keypad4x4", "pir", "dht11", "ldr", "mq2", "relay", "oled"];
}

export function createTrackPreset(trackId: number): SystemPartInstance[] {
  const plan = PIN_PLANS.find((p) => p.trackId === trackId);
  if (!plan) return [];
  return plan.parts.map((p, idx) => ({
    instanceId: `${p.partId}-${idx + 1}`,
    partId: p.partId,
    label: p.label,
    connections: { ...p.connections },
    options: p.options ? { ...p.options } : undefined,
  }));
}

export function createBlankPartInstance(partId: PartId, existing: SystemPartInstance[]): SystemPartInstance {
  const count = existing.filter((p) => p.partId === partId).length + 1;
  const suffix = count > 1 ? ` ${count}` : "";
  const defaults = getPart(partId).wiringOptions.reduce<Record<string, boolean>>((acc, o) => {
    if (o.default) acc[o.id] = true;
    return acc;
  }, {});
  return {
    instanceId: `${partId}-${Date.now().toString(36)}-${count}`,
    partId,
    label: `${PART_SHORT[partId]}${suffix}`,
    connections: {},
    options: Object.keys(defaults).length ? defaults : undefined,
  };
}

function buildStarterCode(parts: SystemPartInstance[], env: SystemEnvironment): string {
  if (parts.length === 0) return "// Add components to generate a conflict-free ESP32 starter sketch.";
  const lines: string[] = [
    "// AURIX multi-component pin map (check every voltage divider and GND before powering USB)",
    env.wifiOn ? "#include <WiFi.h>" : "// Wi-Fi disabled in bench configuration",
  ];
  let needsWire = false;
  let needsSpi = false;
  const defs: string[] = [];

  for (const inst of parts) {
    const part = getPart(inst.partId);
    const prefix = inst.label
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, "_")
      .replace(/^_|_$/g, "");
    defs.push(`// ${inst.label} (${part.name})`);
    for (const pin of part.pins) {
      if (pin.role === "none" || pin.role === "contact") continue;
      if (pin.role === "i2c-sda" || pin.role === "i2c-scl") needsWire = true;
      if (pin.role.startsWith("spi-")) needsSpi = true;
      const ref = cleanRef(inst.connections[pin.id]);
      if (!ref) continue;
      if (SHARED_RAILS.has(ref) || ref === "EN") {
        defs.push(`//   ${pin.label} -> ${ref}`);
        continue;
      }
      const n = gpioNumber(ref);
      defs.push(`const int ${prefix}_${pin.id} = ${n ?? `"${ref}"`};`);
    }
  }

  if (needsWire) lines.push("#include <Wire.h>");
  if (needsSpi) lines.push("#include <SPI.h>");
  lines.push("", ...defs, "", "void setup() {", "  Serial.begin(115200);");
  if (needsWire) {
    const sda = parts.flatMap((i) => getPart(i.partId).pins.filter((p) => p.role === "i2c-sda").map((p) => i.connections[p.id])).find(Boolean);
    const scl = parts.flatMap((i) => getPart(i.partId).pins.filter((p) => p.role === "i2c-scl").map((p) => i.connections[p.id])).find(Boolean);
    const sdaN = sda ? gpioNumber(sda) : null;
    const sclN = scl ? gpioNumber(scl) : null;
    lines.push(sdaN && sclN ? `  Wire.begin(${sdaN}, ${sclN});` : "  Wire.begin(21, 22);");
  }
  if (needsSpi) lines.push("  SPI.begin();");
  lines.push("}", "", "void loop() {", "  // Read sensors cleanly and delay between ultrasonic triggers.", "}");
  return lines.join("\n");
}

function estimatePower(parts: SystemPartInstance[], env: SystemEnvironment): SystemPowerBudget {
  const esp32Ma = env.wifiOn ? 240 : 85;
  let fiveVoltMa = esp32Ma;
  let threeThreeVoltMa = 0;
  const perPart: SystemPowerBreakdown[] = [];

  for (const inst of parts) {
    const spec = EST_MA[inst.partId] ?? { rail: "NONE", ma: 10 };
    const supply = cleanRef(inst.connections["VCC"] ?? inst.connections["3V3"]);
    const rail: "3V3" | "VIN" | "NONE" = supply === "3V3" ? "3V3" : supply === "VIN" ? "VIN" : spec.rail;
    if (rail === "3V3") {
      threeThreeVoltMa += spec.ma;
    } else if (rail === "VIN") {
      fiveVoltMa += spec.ma;
    }
    if (spec.ma > 0) {
      perPart.push({ instanceId: inst.instanceId, label: inst.label, rail, ma: spec.ma });
    }
  }

  const usbLimitMa = 500;
  const regulator3v3LimitMa = 300;
  const usbOverloaded = env.powerSource === "usb-5v" && fiveVoltMa >= usbLimitMa;
  const regulatorOverloaded = threeThreeVoltMa >= regulator3v3LimitMa;

  return { esp32Ma, fiveVoltMa, threeThreeVoltMa, usbLimitMa, regulator3v3LimitMa, usbOverloaded, regulatorOverloaded, perPart };
}

export function analyzeSystem(parts: SystemPartInstance[], env: SystemEnvironment): SystemResult {
  const pinClaims: Record<string, SystemPinClaim[]> = {};
  const partResults: Record<string, WiringResult> = {};
  const findings: SystemFinding[] = [];
  let incomplete = false;

  // 1. Run per-part validation & collect claims
  for (const inst of parts) {
    const res = checkWiring(inst.partId, inst.connections, inst.options);
    partResults[inst.instanceId] = res;
    if (res.verdict === "incomplete") incomplete = true;

    const part = getPart(inst.partId);
    for (const f of res.findings) {
      if (f.code.startsWith("wiring.not-connected")) {
        findings.push({
          id: `${inst.instanceId}:${f.code}:${f.pinId ?? ""}`,
          scope: "part",
          severity: "info",
          instanceId: inst.instanceId,
          pinId: f.pinId,
          title: `${inst.label}: ${f.title}`,
          detail: f.detail,
          fix: f.fix,
        });
        continue;
      }
      // Adjust ADC2 severity when Wi-Fi is intentionally switched off
      let severity = f.severity;
      let detail = f.detail;
      if (f.code === "esp32.adc2-wifi" && !env.wifiOn) {
        severity = "warning";
        detail = `${f.detail} Wi-Fi is off in this test, so ADC2 works now, but switching Wi-Fi on later will break analog readings.`;
      }
      findings.push({
        id: `${inst.instanceId}:${f.code}:${f.pinId ?? ""}:${f.esp32Pin ?? ""}`,
        scope: f.code === "esp32.adc2-wifi" ? "radio" : f.code.startsWith("esp32.strapping") || f.code.startsWith("esp32.uart0") ? "boot" : "part",
        severity,
        instanceId: inst.instanceId,
        pinId: f.pinId,
        esp32Pin: f.esp32Pin,
        title: `${inst.label}: ${f.title}`,
        detail,
        fix: f.fix,
      });
    }

    for (const p of part.pins) {
      const ref = cleanRef(inst.connections[p.id]);
      if (!ref) continue;
      const claim: SystemPinClaim = {
        instanceId: inst.instanceId,
        partId: inst.partId,
        label: inst.label,
        pinId: p.id,
        pinLabel: p.label,
        role: p.role,
        ref,
      };
      pinClaims[ref] = [...(pinClaims[ref] ?? []), claim];
    }
  }

  // 2. Cross-component GPIO & shared bus arbitration
  for (const [ref, claims] of Object.entries(pinClaims)) {
    if (SHARED_RAILS.has(ref) || claims.length < 2) continue;
    // Ignore same-instance conflicts already handled inside checkWiring unless distinct instances clash
    const distinctParts = new Set(claims.map((c) => c.instanceId));
    if (distinctParts.size < 2) continue;

    const allSda = claims.every((c) => BUS_I2C_SDA.has(c.role));
    const allScl = claims.every((c) => BUS_I2C_SCL.has(c.role));
    const spiBusRoles = claims.every((c) => BUS_SPI_SHARED.has(c.role)) && new Set(claims.map((c) => c.role)).size === 1;

    if (allSda || allScl) {
      findings.push({
        id: `bus:i2c:${ref}`,
        scope: "bus",
        severity: "info",
        esp32Pin: ref as Esp32Ref,
        title: `Shared I2C ${allSda ? "SDA" : "SCL"} bus on ${ref}`,
        detail: `${claims.map((c) => c.label).join(" and ")} share ${ref}. Multiple I2C devices can share SDA/SCL as long as each module uses a distinct I2C address.`,
      });
      continue;
    }

    if (spiBusRoles) {
      findings.push({
        id: `bus:spi:${ref}`,
        scope: "bus",
        severity: "info",
        esp32Pin: ref as Esp32Ref,
        title: `Shared SPI bus line on ${ref}`,
        detail: `${claims.map((c) => `${c.label} (${c.pinLabel})`).join(" and ")} share ${ref}. Keep separate CS/SS pins for each SPI module.`,
      });
      continue;
    }

    const spiSsConflict = claims.every((c) => c.role === "spi-ss");
    findings.push({
      id: `conflict:${ref}`,
      scope: "conflict",
      severity: "error",
      esp32Pin: ref as Esp32Ref,
      title: spiSsConflict ? `Two SPI devices share Chip Select on ${ref}` : `GPIO collision on ${ref}`,
      detail: `${claims.map((c) => `${c.label} (${c.pinLabel})`).join(", ")} are all wired to ${ref}. Assigning two active signals to one GPIO corrupts data and can damage an output pin.`,
      fix: "Move one conflicting signal onto a free header GPIO, or tap Auto-assign free safe pins.",
      autoFixLabel: "Resolve conflict",
    });
  }

  // 3. I2C address collision & multi-module usability checks
  const oleds = parts.filter((p) => p.partId === "oled");
  if (oleds.length > 1) {
    findings.push({
      id: "usability:dual-oled",
      scope: "usability",
      severity: "warning",
      title: "Two OLED displays default to address 0x3C",
      detail: "Standard SSD1306 0.96 inch modules share I2C address 0x3C. Without changing one module’s address jumper to 0x3D or adding a TCA9548A multiplexer, both screens show the same image.",
      fix: "Keep one OLED per I2C bus, or confirm one module has its 0x3D resistor moved.",
    });
  }

  const sonars = parts.filter((p) => p.partId === "hcsr04");
  if (sonars.length > 1) {
    findings.push({
      id: "usability:dual-sonar",
      scope: "usability",
      severity: "info",
      title: "Stagger multiple ultrasonic triggers by 60 ms",
      detail: `${sonars.length} HC-SR04 sensors running together will pick up each other’s echoes unless you fire them one at a time about 60 ms apart.`,
    });
  }

  // 4. Power & USB current limit
  const power = estimatePower(parts, env);
  if (power.usbOverloaded) {
    findings.push({
      id: "power:usb-brownout",
      scope: "power",
      severity: "warning",
      title: `Combined peak load (~${power.fiveVoltMa} mA) exceeds 500 mA USB current limit`,
      detail: "With ESP32 Wi-Fi active plus high-draw parts (servo sweeps, MQ-2 heater, or relay coils), laptop USB 5 V can dip and trigger brownout resets.",
      fix: "Use a powered 5 V external rail / power bank for servos and heaters while sharing GND with the ESP32.",
    });
  }
  if (power.regulatorOverloaded) {
    findings.push({
      id: "power:3v3-ldo",
      scope: "power",
      severity: "warning",
      title: `High load on ESP32 3V3 pin (~${power.threeThreeVoltMa} mA)`,
      detail: "Several 3.3 V modules pull from the DevKit’s onboard regulator alongside the ESP32 radio. Watch for warm LDO heat or sensor dropouts.",
      fix: "Move 5 V-compatible modules onto VIN where allowed, or use an external regulated 3.3 V supply.",
    });
  }

  // 5. Sort & aggregate stats
  findings.sort((a, b) => SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity]);
  const usedGpios = ALL_BOARD_GPIOS.filter((r) => (pinClaims[r]?.length ?? 0) > 0);
  const freeGpios = ALL_BOARD_GPIOS.filter((r) => {
    const n = gpioNumber(r);
    if (!n) return false;
    const g = GPIO_INFO[n];
    if (!g || g.flash || g.uart0 || n === 12) return false;
    return (pinClaims[r]?.length ?? 0) === 0;
  });

  const hasError = findings.some((f) => f.severity === "error");
  const hasWarn = findings.some((f) => f.severity === "warning");
  const verdict: SystemResult["verdict"] = hasError
    ? "errors"
    : hasWarn
      ? "warnings"
      : parts.length === 0 || incomplete
        ? "incomplete"
        : "ok";

  return {
    verdict,
    findings,
    pinClaims,
    partResults,
    power,
    usableGpioCount: freeGpios.length + usedGpios.length,
    usedGpios,
    freeGpios,
    starterCode: buildStarterCode(parts, env),
  };
}

export interface HardwareBom {
  modules: { partId: PartId; label: string; count: number }[];
  signalWires: number;
  powerGroundWires: number;
  totalJumperWires: number;
  resistorPairs: { partLabel: string; description: string }[];
  needsBreadboardRails: boolean;
  needsExternal5vSupply: boolean;
}

/** Computes exact physical BOM, jumper wire quantities, resistor dividers, and rail needs from the active assembly. */
export function estimateHardwareBom(parts: SystemPartInstance[], result: SystemResult, env: SystemEnvironment): HardwareBom {
  const counts = new Map<PartId, { label: string; count: number }>();
  let signalWires = 0;
  let powerGroundWires = 0;
  const resistorPairs: { partLabel: string; description: string }[] = [];

  for (const inst of parts) {
    const prev = counts.get(inst.partId);
    counts.set(inst.partId, { label: PART_SHORT[inst.partId], count: (prev?.count ?? 0) + 1 });

    const guide = getPart(inst.partId);
    for (const pin of guide.pins) {
      if (pin.role === "none" || pin.role === "contact") continue;
      const ref = cleanRef(inst.connections[pin.id]);
      if (!ref) continue;
      if (SHARED_RAILS.has(ref)) powerGroundWires += 1;
      else signalWires += 1;
    }

    if (inst.partId === "hcsr04" && cleanRef(inst.connections.ECHO)) {
      resistorPairs.push({ partLabel: inst.label, description: "1 kOhm + 2 kOhm (or 10 kOhm + 20 kOhm) divider on Echo (5 V -> 3.3 V)" });
    }
    if (inst.partId === "mq2" && (cleanRef(inst.connections.AO) || cleanRef(inst.connections.DO))) {
      resistorPairs.push({ partLabel: inst.label, description: "1 kOhm + 2 kOhm (or 10 kOhm + 20 kOhm) divider on MQ-2 analog/digital output" });
    }
  }

  return {
    modules: Array.from(counts.entries()).map(([partId, meta]) => ({ partId, label: meta.label, count: meta.count })),
    signalWires,
    powerGroundWires,
    totalJumperWires: signalWires + powerGroundWires,
    resistorPairs,
    needsBreadboardRails: parts.length >= 2 && powerGroundWires >= 3,
    needsExternal5vSupply: env.powerSource === "external-5v" || result.power.usbOverloaded,
  };
}

/** Auto-assigns conflict-free, electrically safe ESP32 pins for every component currently on the bench. */
export function autoRouteSystem(parts: SystemPartInstance[], env: SystemEnvironment): SystemPartInstance[] {
  const claimedNonShared = new Set<Esp32Ref>();

  const pickSafeGpio = (role: PinRole): Esp32Ref | undefined => {
    // 1. Hardware default buses first where compatible
    if (role === "i2c-sda") return "GPIO21";
    if (role === "i2c-scl") return "GPIO22";
    if (role === "spi-sck") return "GPIO18";
    if (role === "spi-miso") return "GPIO19";
    if (role === "spi-mosi") return "GPIO23";
    if (role === "spi-ss" && !claimedNonShared.has("GPIO5")) {
      claimedNonShared.add("GPIO5");
      return "GPIO5";
    }

    // 2. Analog pins respect Wi-Fi ADC1 requirement
    if (role === "adc" || role === "adc-5v") {
      const pool = env.wifiOn ? ADC1_PINS : [...ADC1_PINS, ...PREFERRED_SAFE_GPIOS];
      for (const ref of pool) {
        const n = gpioNumber(ref);
        if (!n) continue;
        const g = GPIO_INFO[n];
        if (!g?.adc || (env.wifiOn && g.adc.unit !== 1)) continue;
        if (!claimedNonShared.has(ref)) {
          claimedNonShared.add(ref);
          return ref;
        }
      }
    }

    // 3. Input roles can safely consume input-only pins 34/35/36/39 before outputs run low (unless pull-up needed)
    if (role === "gpio-in" || role === "gpio-in-5v") {
      for (const ref of [...PREFERRED_SAFE_GPIOS, ...INPUT_ONLY_PINS]) {
        if (!claimedNonShared.has(ref)) {
          claimedNonShared.add(ref);
          return ref;
        }
      }
    }

    // 4. Outputs and bidirectional pins avoid input-only GPIOs 34..39
    for (const ref of PREFERRED_SAFE_GPIOS) {
      const n = gpioNumber(ref);
      const g = n ? GPIO_INFO[n] : undefined;
      if (!g || g.inputOnly || g.flash || g.uart0) continue;
      if (!claimedNonShared.has(ref)) {
        claimedNonShared.add(ref);
        return ref;
      }
    }

    return undefined;
  };

  // Reserve dedicated bus GPIOs first so non-I2C/SPI components never squat on 21/22/18/19/23
  const hasI2c = parts.some((inst) => getPart(inst.partId).pins.some((p) => p.role === "i2c-sda" || p.role === "i2c-scl"));
  const hasSpi = parts.some((inst) => getPart(inst.partId).pins.some((p) => p.role.startsWith("spi-")));
  if (hasI2c) {
    claimedNonShared.add("GPIO21");
    claimedNonShared.add("GPIO22");
  }
  if (hasSpi) {
    claimedNonShared.add("GPIO18");
    claimedNonShared.add("GPIO19");
    claimedNonShared.add("GPIO23");
  }

  return parts.map((inst) => {
    const part = getPart(inst.partId);
    const nextConn: Connections = {};
    const nextOpts: Record<string, boolean> = { ...(inst.options ?? {}) };

    for (const p of part.pins) {
      if (p.role === "none" || p.role === "contact") continue;
      if (p.role === "ground") {
        nextConn[p.id] = "GND";
      } else if (p.role === "power-3v3" || p.role === "power-3v3-or-5v") {
        nextConn[p.id] = "3V3";
      } else if (p.role === "power-5v") {
        nextConn[p.id] = "VIN";
      } else {
        // Skip secondary optional output on dual-output sensors (e.g., connect AO and skip DO unless already set)
        if ((inst.partId === "ldr" || inst.partId === "mq2") && p.id === "DO") continue;
        if (inst.partId === "rc522" && p.id === "IRQ") continue;
        const ref = pickSafeGpio(p.role);
        if (ref) nextConn[p.id] = ref;
      }
    }

    for (const opt of part.wiringOptions) {
      nextOpts[opt.id] = true;
    }

    return {
      ...inst,
      connections: nextConn,
      options: Object.keys(nextOpts).length ? nextOpts : undefined,
    };
  });
}
