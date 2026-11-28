// Deterministic wiring checker. Pure TypeScript, no Node APIs, runs in the browser.
// Input: which ESP32 pin each pin of a part is wired to. Output: findings, a status per pin and one verdict.
// The rules are driven by the PinRole of every PinGuide plus a few part-specific tables below.

import {
  PART_SHORT,
  type Connections,
  type Esp32Ref,
  type Finding,
  type PartId,
  type PinGuide,
  type PinRole,
  type PinStatus,
  type Severity,
  type WiringResult,
} from "../../content/part-types";
import { GPIO_INFO, gpioNumber, isBoardRef } from "../../content/esp32";
import { getPart } from "../../content/parts";

// ───────────────────────── part-specific tables ─────────────────────────

/** Pins that may stay unconnected without making the wiring "incomplete". */
const OPTIONAL: Partial<Record<PartId, readonly string[]>> = { rc522: ["IRQ"] };

/** Groups where at least ONE pin must be connected (analog or digital output). */
const ANY_OF: Partial<Record<PartId, readonly (readonly string[])[]>> = {
  ldr: [["AO", "DO"]],
  mq2: [["AO", "DO"]],
};

/** Modules whose signal level follows their own supply. On VIN (5 V) these signals reach 5 V. */
const FOLLOWS_VCC: Partial<Record<PartId, readonly string[]>> = {
  "ir-obstacle": ["OUT"],
  dht11: ["DATA"],
  ldr: ["DO", "AO"],
  oled: ["SDA", "SCL"],
};

const FOLLOWS_WHY: Partial<Record<PartId, string>> = {
  "ir-obstacle": "The IR module's output is pulled up to its own supply, so it swings to 5 V when the module runs on VIN.",
  dht11: "The DHT11 module has a pull-up resistor to its own supply, so the data line sits at 5 V when the module runs on VIN.",
  ldr: "The LDR module's outputs follow its own supply, so they reach 5 V when the module runs on VIN.",
  oled: "The OLED module has pull-up resistors on SDA and SCL to its own supply, so both lines sit at 5 V when it runs on VIN.",
};

interface FiveV {
  option: string;
  title: string;
  detail: string;
  fix: string;
  divider: string;
}

/** Pins that carry up to 5 V and need a voltage divider. Keyed "part.PIN". */
const FIVE_V: Record<string, FiveV> = {
  "hcsr04.ECHO": {
    option: "echoDivider",
    title: "ECHO sends 5 V into the ESP32",
    detail: "The HC-SR04 sends a 5 V pulse on ECHO. ESP32 pins are 3.3 V only and are not 5 V tolerant, so this can damage the pin.",
    fix: "Add a voltage divider: a 1 kΩ resistor from ECHO to the GPIO, and a 2 kΩ resistor from that GPIO to GND. Then tick the divider box.",
    divider: "Divider on ECHO: 1 kΩ from ECHO to the GPIO, then 2 kΩ from the GPIO to GND. The GPIO then sees about 3.3 V.",
  },
  "mq2.AO": {
    option: "aoDivider",
    title: "AO can reach about 5 V",
    detail: "The MQ-2 heater runs on 5 V, so the analog output AO can rise to about 5 V. The ESP32 ADC pin is 3.3 V only, so this can damage it.",
    fix: "Add a divider: a 10 kΩ resistor from AO to the ADC pin, and a 20 kΩ resistor from that pin to GND. Then tick the AO divider box.",
    divider: "Divider on AO: 10 kΩ from AO to the ADC pin, then 20 kΩ from the ADC pin to GND. The pin then sees at most about 3.3 V.",
  },
  "mq2.DO": {
    option: "doDivider",
    title: "DO sends 5 V into the ESP32",
    detail: "With the MQ-2 on 5 V, the digital output DO swings to 5 V. ESP32 pins are 3.3 V only, so this can damage the pin.",
    fix: "Add a divider: a 10 kΩ resistor from DO to the GPIO, and a 20 kΩ resistor from that GPIO to GND. Then tick the DO divider box.",
    divider: "Divider on DO: 10 kΩ from DO to the GPIO, then 20 kΩ from the GPIO to GND. The GPIO then sees about 3.3 V.",
  },
};

/** Part-aware text for a 5 V part that was wired to 3V3. */
const UNDER_POWERED: Partial<Record<PartId, string>> = {
  hcsr04: "The HC-SR04 is built for 5 V. On 3.3 V it often reads nothing or gives wrong distances.",
  sg90: "The SG90 servo needs about 5 V. On 3.3 V it is weak, it jitters and it may not move at all.",
  pir: "The HC-SR501 PIR needs 5 V on VCC (its OUT pin is still 3.3 V). On 3.3 V it may never trigger.",
  mq2: "The MQ-2 heater needs 5 V. On 3.3 V the heater stays too cold, so the readings are low and wrong.",
  relay: "A 5 V relay module needs 5 V for its coil. On 3.3 V the relay may click weakly or not switch at all.",
};

const NEEDS_OUTPUT: ReadonlySet<PinRole> = new Set<PinRole>(["gpio-out", "pwm", "spi-sck", "spi-mosi", "spi-ss", "i2c-sda", "i2c-scl"]);
const POWER_ROLES: ReadonlySet<PinRole> = new Set<PinRole>(["power-3v3", "power-5v", "power-3v3-or-5v"]);
const SHARED_REFS: ReadonlySet<string> = new Set(["GND", "3V3", "VIN"]);
const ADC1_LIST = "GPIO 32, 33, 34, 35, 36 or 39";

// ───────────────────────── public helpers ─────────────────────────

/** Pins that need an ESP32 connection: every role except "none" and "contact". */
export function wiringPins(partId: PartId): string[] {
  return getPart(partId)
    .pins.filter((p) => p.role !== "none" && p.role !== "contact")
    .map((p) => p.id);
}

/** True when the part has pins that the checker can test. */
export function isCheckable(partId: PartId): boolean {
  return wiringPins(partId).length > 0;
}

/** Pins that may stay unconnected. */
export function optionalPins(partId: PartId): string[] {
  const groups = (ANY_OF[partId] ?? []).flat();
  return [...(OPTIONAL[partId] ?? []), ...groups];
}

/** Pins that must be connected for the wiring to count as complete (the "at least one of" groups are separate). */
export function requiredPins(partId: PartId): string[] {
  const skip = new Set(optionalPins(partId));
  return wiringPins(partId).filter((id) => !skip.has(id));
}

// ───────────────────────── internals ─────────────────────────

type Target = { kind: "3V3" | "VIN" | "GND" | "EN" } | { kind: "gpio"; n: number };

function clean(v: unknown): string | undefined {
  if (typeof v !== "string") return undefined;
  const t = v.trim();
  return t === "" ? undefined : t;
}

function parseTarget(raw: string): Target | null {
  if (raw === "3V3" || raw === "VIN" || raw === "GND" || raw === "EN") return { kind: raw };
  const n = gpioNumber(raw);
  return n === null ? null : { kind: "gpio", n };
}

function stripDot(s: string): string {
  return s.replace(/\.$/, "");
}

const SEVERITY_RANK: Record<Severity, number> = { error: 0, warning: 1, info: 2 };

// ───────────────────────── the checker ─────────────────────────

export function checkWiring(partId: PartId, connections: Connections, options?: Record<string, boolean>): WiringResult {
  if (!isCheckable(partId)) return { findings: [], pinStatus: {}, verdict: "ok" };

  const part = getPart(partId);
  const short = PART_SHORT[partId];
  const opts: Record<string, boolean> = options ?? {};
  const findings: Finding[] = [];

  const refs: Record<string, string | undefined> = {};
  for (const p of part.pins) refs[p.id] = clean(connections ? connections[p.id] : undefined);

  const opt = (id: string): boolean => {
    if (id in opts) return opts[id] === true;
    return part.wiringOptions.find((w) => w.id === id)?.default === true;
  };

  const add = (code: string, severity: Severity, pinId: string | undefined, esp32Pin: string | undefined, title: string, detail: string, fix?: string): void => {
    const f: Finding = { code, severity, title, detail };
    if (pinId !== undefined) f.pinId = pinId;
    if (esp32Pin !== undefined) f.esp32Pin = esp32Pin as Esp32Ref;
    if (fix !== undefined) f.fix = fix;
    findings.push(f);
  };

  const vccRef = refs["VCC"] ?? refs["3V3"];

  // ── power ──
  const checkPower = (pin: PinGuide, role: PinRole, t: Target, raw: string): void => {
    const L = pin.label;
    const goodPin = role === "power-5v" ? "the VIN pin (5 V from USB)" : "the 3V3 pin";
    if (t.kind === "GND") {
      add("power.short-to-gnd", "error", pin.id, raw, `${L} is wired to GND`, `${L} is a power pin. Wired to GND it makes a short circuit, so the part gets no power and the USB port can overheat.`, `Unplug the USB cable, then move it to ${goodPin}.`);
    } else if (t.kind === "gpio") {
      add("power.on-gpio", "error", pin.id, raw, `${L} is wired to a GPIO pin`, `A GPIO pin can only supply a few milliamps. The part will not get enough power and the pin can be damaged.`, `Move it to ${goodPin}.`);
    } else if (role === "power-3v3" && t.kind === "VIN") {
      if (partId === "rc522") {
        add("rc522.vcc-5v", "error", pin.id, raw, "RC522 must run on 3.3 V", "VIN is 5 V. The RC522 chip is made for 3.3 V only, and 5 V can destroy it in seconds.", "Unplug the USB cable now. Move the 3.3V pin to the ESP32 3V3 pin.");
      } else {
        add("power.3v3-part-on-vin", "error", pin.id, raw, `${short} must run on 3.3 V`, `VIN is 5 V. The ${short} is made for 3.3 V only, and 5 V can destroy it.`, "Unplug the USB cable. Move the power wire to the ESP32 3V3 pin.");
      }
    } else if (role === "power-5v" && t.kind === "3V3") {
      add(
        "power.5v-part-on-3v3",
        "warning",
        pin.id,
        raw,
        `${short} needs 5 V`,
        UNDER_POWERED[partId] ?? `The ${short} is made for 5 V. On 3.3 V it is under-powered and may not work.`,
        `Move ${L} to the VIN pin (5 V from USB).`,
      );
    }
  };

  // ── ground ──
  const checkGround = (pin: PinGuide, t: Target, raw: string): void => {
    if (t.kind === "GND") return;
    const power = t.kind === "3V3" || t.kind === "VIN";
    add(
      "ground.not-gnd",
      "error",
      pin.id,
      raw,
      `${pin.label} must go to GND`,
      power ? `Ground is wired to a power pin. That is a short circuit and can damage the part or the board.` : `Ground must be a real GND pin. A GPIO pin cannot carry the return current, so the part will not work properly.`,
      "Unplug the USB cable, then move it to any GND pin on the ESP32.",
    );
  };

  // ── signals on a GPIO ──
  const checkGpio = (pin: PinGuide, role: PinRole, n: number, raw: string): void => {
    const L = pin.label;
    const g = GPIO_INFO[n];
    if (!g) {
      add("esp32.no-such-gpio", "error", pin.id, raw, `GPIO ${n} does not exist`, `The ESP32-WROOM-32 has no GPIO ${n}.`, "Pick a pin from the list.");
      return;
    }
    if (g.flash) {
      add("esp32.flash-pin", "error", pin.id, raw, `GPIO ${n} is a flash pin`, `GPIO 6 to 11 are wired to the flash memory that holds your program. Using one crashes the chip.`, "Move it to a free GPIO, for example one of the safe pins in the pin plan.");
      return;
    }
    if (n !== 0 && !isBoardRef(`GPIO${n}`)) {
      add("esp32.not-on-board", "error", pin.id, raw, `GPIO ${n} is not on this board`, `GPIO ${n} exists inside the chip, but this 30-pin board does not bring it out to a header pin.`, "Pick a pin from the list.");
      return;
    }

    // direction
    if (NEEDS_OUTPUT.has(role) && g.inputOnly) {
      add("esp32.input-only-output", "error", pin.id, raw, `GPIO ${n} cannot send signals`, `GPIO 34 to 39 are input only. ${L} needs the ESP32 to send a signal out.`, "Move it to an output pin such as GPIO 13, 14, 25, 26 or 27.");
    }
    if (role === "gpio-in-pullup" && g.noInternalPull) {
      add("esp32.no-internal-pullup", "error", pin.id, raw, `GPIO ${n} has no internal pull-up`, `GPIO 34 to 39 have no internal pull-up resistor, and ${L} relies on one.`, "Move it to another GPIO, or add an external 10 kΩ resistor from the pin to 3V3.");
    }

    // USB serial and boot pins
    if (g.uart0) {
      add("esp32.uart0-pin", "warning", pin.id, raw, `GPIO ${n} is a USB serial pin`, `GPIO 1 (TX0) and GPIO 3 (RX0) carry the USB serial link. A part on them can break uploads and the Serial Monitor.`, "Use another GPIO, for example GPIO 16 or 17.");
    }
    if (n === 5) {
      if (role !== "spi-ss") {
        add("esp32.gpio5-boot-pin", "info", pin.id, raw, "GPIO 5 is a boot pin", "GPIO 5 is HIGH when the board starts, which is harmless for most parts. It is also the default SPI chip-select pin.", "No change needed. Just remember it when you pick other pins.");
      }
    } else if (g.strapping) {
      if (n === 0) {
        add("esp32.strapping-pin", "warning", pin.id, raw, "GPIO 0 is the upload-mode pin", "If GPIO 0 is held LOW when the board starts, the board waits in upload mode and does not run your program.", "Use another GPIO.");
      } else if (n === 2) {
        add("esp32.strapping-pin", "warning", pin.id, raw, "GPIO 2 is a boot pin", "GPIO 2 must be LOW or unconnected when the board starts. A part that holds it HIGH can make uploads fail. The on-board LED is also on this pin.", "Use another GPIO.");
      } else if (n === 12) {
        add("esp32.strapping-pin", "warning", pin.id, raw, "GPIO 12 can stop the board from starting", "GPIO 12 sets the flash voltage at start-up. If a part pulls it HIGH while the board boots, the board may not start at all and looks dead.", "Do not use GPIO 12. Move it to another GPIO.");
      } else if (n === 15) {
        add("esp32.strapping-pin", "warning", pin.id, raw, "GPIO 15 is a boot pin", "GPIO 15 is HIGH at start-up. If a part holds it LOW at start-up, the boot messages on the serial port are switched off.", "Use another GPIO if you can.");
      }
    }

    // analog
    if (role === "adc" || role === "adc-5v") {
      if (!g.adc) {
        add("esp32.not-adc", "error", pin.id, raw, `GPIO ${n} cannot read analog`, `${L} is an analog signal and GPIO ${n} has no analog converter.`, `Move it to an ADC1 pin: ${ADC1_LIST}.`);
      } else if (g.adc.unit === 2) {
        add("esp32.adc2-wifi", "error", pin.id, raw, `GPIO ${n} cannot be read while Wi-Fi is on`, `GPIO ${n} is on ADC2, and the Wi-Fi radio uses ADC2. analogRead gives errors or nothing while Wi-Fi is on, and every AURIX track uses Wi-Fi.`, `Move it to an ADC1 pin: ${ADC1_LIST}.`);
      }
    }

    // 5 V signals that need a divider
    if (role === "gpio-in-5v" || role === "adc-5v") {
      const info = FIVE_V[`${partId}.${pin.id}`];
      const code = `${partId}.${pin.id.toLowerCase()}`;
      const divided = info ? opt(info.option) : false;
      if (divided) {
        add(`${code}-divider`, "info", pin.id, raw, `Divider on ${L}`, info ? info.divider : "A voltage divider brings the level down to 3.3 V.", "Check the resistor values with the multimeter before you power the board.");
      } else if (vccRef !== "3V3") {
        add(
          `${code}-5v`,
          "error",
          pin.id,
          raw,
          info ? info.title : `${L} can send 5 V`,
          info ? info.detail : `${L} can reach 5 V. ESP32 pins are 3.3 V only, so this can damage the pin.`,
          info ? info.fix : "Add a voltage divider (a 1 kΩ and a 2 kΩ resistor) before the GPIO.",
        );
      }
    }
  };

  // ── per-pin pass ──
  for (const pin of part.pins) {
    const raw = refs[pin.id];
    const role = pin.role;
    if (raw === undefined || role === "none") continue;
    const t = parseTarget(raw);
    if (!t) {
      add("esp32.unknown-pin", "error", pin.id, undefined, `"${raw}" is not a pin on the ESP32`, `The wiring check does not know a pin called "${raw}".`, "Pick a pin from the list: 3V3, VIN, GND or a GPIO.");
      continue;
    }
    if (role === "contact") {
      add("contact.on-esp32", "error", pin.id, raw, `${pin.label} must never touch the ESP32`, `${pin.label} is on the load side of the relay. The load side is a separate circuit and must never connect to the ESP32.`, "Remove this wire. Connect only VCC, GND and IN to the ESP32.");
      continue;
    }
    if (t.kind === "EN") {
      add("esp32.en-as-signal", "error", pin.id, raw, "EN is the reset pin", "Pulling EN low restarts the ESP32. A signal on it would keep resetting the board.", "Use a GPIO pin instead.");
      continue;
    }
    if (POWER_ROLES.has(role)) {
      checkPower(pin, role, t, raw);
    } else if (role === "ground") {
      checkGround(pin, t, raw);
    } else if (t.kind !== "gpio") {
      const why = t.kind === "VIN" ? "VIN carries 5 V. Putting 5 V on a signal line can damage the part or the ESP32." : t.kind === "3V3" ? "The line would be stuck at 3.3 V and could never change." : "The line would be stuck at 0 V and could never change.";
      add("esp32.signal-on-power-pin", "error", pin.id, raw, `${pin.label} is a signal pin`, `${pin.label} carries a signal, but it is wired to a power pin. ${why}`, "Connect it to a GPIO pin.");
    } else {
      checkGpio(pin, role, t.n, raw);
    }
  }

  // ── modules whose signals follow VCC ──
  if (refs["VCC"] === "VIN") {
    for (const id of FOLLOWS_VCC[partId] ?? []) {
      const raw = refs[id];
      const t = raw ? parseTarget(raw) : null;
      if (!raw || !t || t.kind !== "gpio") continue;
      const pin = part.pins.find((p) => p.id === id) as PinGuide;
      add(
        `${partId}.${id.toLowerCase()}-5v`,
        "error",
        id,
        raw,
        `${pin.label} would carry 5 V`,
        `${FOLLOWS_WHY[partId] ?? "This signal follows the supply voltage."} ESP32 pins are 3.3 V only, so a 5 V signal can damage the pin.`,
        `Move VCC to the 3V3 pin. The ${short} works on 3.3 V.`,
      );
    }
  }

  // ── I2C pair ──
  const sdaPin = part.pins.find((p) => p.role === "i2c-sda");
  const sclPin = part.pins.find((p) => p.role === "i2c-scl");
  if (sdaPin && sclPin) {
    const sda = refs[sdaPin.id];
    const scl = refs[sclPin.id];
    if (sda === "GPIO22" && scl === "GPIO21") {
      for (const p of [sdaPin, sclPin]) {
        add("i2c.swapped", "error", p.id, refs[p.id], "SDA and SCL are swapped", "SDA is on GPIO 22 and SCL is on GPIO 21. The default I2C pins are the other way round (SDA 21, SCL 22), so the part will not answer.", "Swap the two wires: SDA to GPIO 21 and SCL to GPIO 22.");
      }
    } else {
      for (const [p, ref, def] of [[sdaPin, sda, "GPIO21"], [sclPin, scl, "GPIO22"]] as const) {
        const t = ref ? parseTarget(ref) : null;
        if (!ref || !t || t.kind !== "gpio" || ref === def) continue;
        const n = t.n;
        const g = GPIO_INFO[n];
        if (!g || g.flash || g.inputOnly || (n !== 0 && !isBoardRef(`GPIO${n}`))) continue; // other rules already reported it
        add("i2c.custom-pins", "info", p.id, ref, `${p.label} is not on the default I2C pin`, "The default I2C pins are SDA on GPIO 21 and SCL on GPIO 22. Other pins can work, but your code must say so.", "Call Wire.begin(SDA_PIN, SCL_PIN) in setup() with your own pin numbers.");
      }
    }
  }

  // ── SPI group ──
  const spiRoles: Record<string, string> = { "spi-sck": "GPIO18", "spi-miso": "GPIO19", "spi-mosi": "GPIO23", "spi-ss": "GPIO5" };
  const spiPins = part.pins.filter((p) => p.role in spiRoles);
  if (spiPins.length > 0) {
    const misoPin = part.pins.find((p) => p.role === "spi-miso");
    const mosiPin = part.pins.find((p) => p.role === "spi-mosi");
    const swapped = !!misoPin && !!mosiPin && refs[mosiPin.id] === "GPIO19" && refs[misoPin.id] === "GPIO23";
    if (swapped && misoPin && mosiPin) {
      for (const p of [misoPin, mosiPin]) {
        add("spi.mosi-miso-swapped", "error", p.id, refs[p.id], "MOSI and MISO are swapped", "MOSI is on GPIO 19 and MISO is on GPIO 23. The default SPI pins are the other way round (MOSI 23, MISO 19), so the data goes the wrong way and the part will not answer.", "Put MOSI on GPIO 23 and MISO on GPIO 19.");
      }
    }
    for (const p of spiPins) {
      const ref = refs[p.id];
      if (!ref || (swapped && (p === misoPin || p === mosiPin))) continue;
      const t = parseTarget(ref);
      if (!t || t.kind !== "gpio" || ref === spiRoles[p.role]) continue;
      const g = GPIO_INFO[t.n];
      if (!g || g.flash || (t.n !== 0 && !isBoardRef(`GPIO${t.n}`))) continue;
      add("spi.custom-pins", "warning", p.id, ref, `${p.label} is not on the default SPI pin`, "The default SPI pins (VSPI) are SCK 18, MISO 19, MOSI 23 and SS 5. Other pins can work, but your code must say so.", "Call SPI.begin(sck, miso, mosi, ss) with your own pin numbers in setup(), before you start the part.");
    }
  }

  // ── relay notes ──
  if (partId === "relay" && refs["IN"] !== undefined) {
    add("relay.active-low", "info", "IN", refs["IN"], "Most relay modules switch ON when IN is LOW", "On an active-LOW module the relay turns on when IN is LOW and turns off when IN is HIGH. Test yours with a short sketch to be sure.", "In your code, write LOW to switch the load on and HIGH to switch it off.");
    if (refs["VCC"] === "VIN") {
      add("relay.logic-high-off", "info", "IN", refs["IN"], "3.3 V HIGH may not switch some relays fully off", "With the module on 5 V, a 3.3 V HIGH from the ESP32 can leave some modules slightly on. If your relay stays on, this is the reason.", "Test the relay with the multimeter in continuity mode. Ask a mentor if it will not switch off.");
    }
  }

  // ── conflicts: one ESP32 pin used for two pins of the same part ──
  const byRef = new Map<string, string[]>();
  for (const p of part.pins) {
    const r = refs[p.id];
    if (r === undefined || !parseTarget(r)) continue;
    byRef.set(r, [...(byRef.get(r) ?? []), p.id]);
  }
  for (const [r, ids] of byRef) {
    if (ids.length < 2 || SHARED_REFS.has(r)) continue;
    const labels = ids.map((id) => (part.pins.find((p) => p.id === id) as PinGuide).label);
    const names = labels.length === 2 ? `${labels[0]} and ${labels[1]} are both` : `${labels.slice(0, -1).join(", ")} and ${labels[labels.length - 1]} are all`;
    for (const id of ids) {
      add("wiring.pin-conflict", "error", id, r, `${labels.length === 2 ? "Two" : "Several"} pins share ${r}`, `${names} wired to ${r}. One pin can only do one job at a time.`, "Give each pin its own GPIO.");
    }
  }

  // ── completeness ──
  const missing: string[] = [];
  for (const id of requiredPins(partId)) {
    if (refs[id] !== undefined) continue;
    missing.push(id);
    const pin = part.pins.find((p) => p.id === id) as PinGuide;
    add("wiring.not-connected", "info", id, undefined, `${pin.label} is not connected yet`, `${pin.label} still has no wire.`, `Suggested connection: ${stripDot(pin.connectTo)}.`);
  }
  for (const group of ANY_OF[partId] ?? []) {
    if (group.some((id) => refs[id] !== undefined)) continue;
    missing.push(...group);
    const labels = group.map((id) => (part.pins.find((p) => p.id === id) as PinGuide).label);
    add("wiring.not-connected-group", "info", group[0], undefined, `${labels.join(" or ")} is not connected yet`, `Connect at least one of ${labels.join(" and ")}. The first gives a number, the second a yes or no.`, "Connect the one your project needs.");
  }

  // ── result ──
  findings.sort((a, b) => SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity]);

  const pinStatus: Record<string, PinStatus> = {};
  for (const p of part.pins) {
    if (refs[p.id] === undefined) {
      pinStatus[p.id] = "unset";
      continue;
    }
    const mine = findings.filter((f) => f.pinId === p.id);
    pinStatus[p.id] = mine.some((f) => f.severity === "error") ? "error" : mine.some((f) => f.severity === "warning") ? "warn" : "ok";
  }

  const verdict: WiringResult["verdict"] = findings.some((f) => f.severity === "error")
    ? "errors"
    : findings.some((f) => f.severity === "warning")
      ? "warnings"
      : missing.length > 0
        ? "incomplete"
        : "ok";

  return { findings, pinStatus, verdict };
}
