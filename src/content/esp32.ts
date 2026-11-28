// Facts about the 30-pin ESP32 DevKit V1 (ESP32-WROOM-32). Pure TypeScript, safe to run in the browser.
// Used by the part guides, the wiring checker and the pin plans.

import { ESP32_BOARD, type Esp32Ref } from "./part-types";

export interface GpioInfo {
  gpio: number;
  /** can drive a signal out */
  outputOk: boolean;
  /** can be read as an input */
  inputOk: boolean;
  /** GPIO 34 to 39: input only */
  inputOnly: boolean;
  /** no internal pull-up or pull-down resistor (GPIO 34 to 39) */
  noInternalPull: boolean;
  adc: { unit: 1 | 2; channel: number } | null;
  touch: number | null;
  /** boot (strapping) pin: its level at start-up changes how the chip starts */
  strapping: boolean;
  /** GPIO 6 to 11: connected to the flash chip, never usable */
  flash: boolean;
  /** GPIO 1 and 3: the USB serial connection */
  uart0: boolean;
  i2cDefault: "sda" | "scl" | null;
  vspi: "sck" | "miso" | "mosi" | "ss" | null;
  notes: string[];
}

const ADC1: Record<number, number> = { 36: 0, 37: 1, 38: 2, 39: 3, 32: 4, 33: 5, 34: 6, 35: 7 };
const ADC2: Record<number, number> = { 4: 0, 0: 1, 2: 2, 15: 3, 13: 4, 12: 5, 14: 6, 27: 7, 25: 8, 26: 9 };
const TOUCH: Record<number, number> = { 4: 0, 0: 1, 2: 2, 15: 3, 13: 4, 12: 5, 14: 6, 27: 7, 33: 8, 32: 9 };
const VSPI: Record<number, "sck" | "miso" | "mosi" | "ss"> = { 18: "sck", 19: "miso", 23: "mosi", 5: "ss" };

/** GPIO numbers that exist on the ESP32 chip (20, 24 and 28 to 31 do not exist). */
const GPIO_NUMBERS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 21, 22, 23, 25, 26, 27, 32, 33, 34, 35, 36, 37, 38, 39];
const STRAPPING = [0, 2, 5, 12, 15];
const FLASH = [6, 7, 8, 9, 10, 11];
const INPUT_ONLY = [34, 35, 36, 37, 38, 39];

const NOTES: Record<number, string[]> = {
  0: [
    "Boot pin. If it is held LOW when the board starts, the board waits in upload mode and does not run your program.",
    "It is wired to the BOOT button and is not brought out to a header pin on this 30-pin board.",
  ],
  1: ["USB serial TX (TX0). The Serial Monitor and uploads use it, so a part on it can break both.", "It also prints start-up messages."],
  2: ["Boot pin. Keep it LOW or unconnected when the board starts, or uploads can fail.", "The blue on-board LED is wired to it on most DevKit V1 boards."],
  3: ["USB serial RX (RX0). The Serial Monitor and uploads use it, so a part on it can block uploads."],
  4: ["Analog-capable, but on ADC2, which stops working while Wi-Fi is on. Fine as a digital pin."],
  5: ["Boot pin, but it is HIGH at start-up, which is harmless for most parts.", "It is the default VSPI SS (chip select) pin, so it is the normal choice for the RC522 SDA pin."],
  6: ["Wired to the flash memory inside the module. Never use it, or the chip crashes."],
  7: ["Wired to the flash memory inside the module. Never use it, or the chip crashes."],
  8: ["Wired to the flash memory inside the module. Never use it, or the chip crashes."],
  9: ["Wired to the flash memory inside the module. Never use it, or the chip crashes."],
  10: ["Wired to the flash memory inside the module. Never use it, or the chip crashes."],
  11: ["Wired to the flash memory inside the module. Never use it, or the chip crashes."],
  12: [
    "Boot pin that sets the flash voltage. If a part pulls it HIGH when the board starts, the board can fail to boot.",
    "Avoid it. If you must use it, keep it LOW at start-up.",
  ],
  13: ["Analog-capable, but on ADC2, which stops working while Wi-Fi is on. Fine as a digital pin."],
  14: ["Analog-capable, but on ADC2, which stops working while Wi-Fi is on. Fine as a digital pin."],
  15: ["Boot pin. It is HIGH by default at start-up. Holding it LOW at start-up turns off the boot messages on the serial port."],
  16: ["UART2 RX (RX2). Free to use on the ESP32-WROOM-32."],
  17: ["UART2 TX (TX2). Free to use on the ESP32-WROOM-32."],
  18: ["Default VSPI SCK (clock) pin."],
  19: ["Default VSPI MISO pin (data from the part to the ESP32)."],
  21: ["Default I2C SDA (data) pin."],
  22: ["Default I2C SCL (clock) pin."],
  23: ["Default VSPI MOSI pin (data from the ESP32 to the part)."],
  25: ["Analog-capable on ADC2 (not with Wi-Fi). Also DAC output 1. Fine as a digital pin."],
  26: ["Analog-capable on ADC2 (not with Wi-Fi). Also DAC output 2. Fine as a digital pin."],
  27: ["Analog-capable, but on ADC2, which stops working while Wi-Fi is on. Fine as a digital pin."],
  32: ["ADC1 channel 4. Works for analog reading with Wi-Fi on. Also a normal output pin."],
  33: ["ADC1 channel 5. Works for analog reading with Wi-Fi on. Also a normal output pin."],
  34: ["Input only. It has no internal pull-up or pull-down resistor. ADC1 channel 6, works with Wi-Fi on."],
  35: ["Input only. It has no internal pull-up or pull-down resistor. ADC1 channel 7, works with Wi-Fi on."],
  36: ["Input only. It has no internal pull-up or pull-down resistor. ADC1 channel 0 (label VP), works with Wi-Fi on."],
  37: ["Input only. It exists on the chip but is not brought out on this board."],
  38: ["Input only. It exists on the chip but is not brought out on this board."],
  39: ["Input only. It has no internal pull-up or pull-down resistor. ADC1 channel 3 (label VN), works with Wi-Fi on."],
};

function build(n: number): GpioInfo {
  const flash = FLASH.includes(n);
  const inputOnly = INPUT_ONLY.includes(n);
  const a1 = ADC1[n];
  const a2 = ADC2[n];
  const adc = a1 !== undefined ? { unit: 1 as const, channel: a1 } : a2 !== undefined ? { unit: 2 as const, channel: a2 } : null;
  return {
    gpio: n,
    outputOk: !flash && !inputOnly,
    inputOk: !flash,
    inputOnly,
    noInternalPull: inputOnly,
    adc,
    touch: TOUCH[n] ?? null,
    strapping: STRAPPING.includes(n),
    flash,
    uart0: n === 1 || n === 3,
    i2cDefault: n === 21 ? "sda" : n === 22 ? "scl" : null,
    vspi: VSPI[n] ?? null,
    notes: NOTES[n] ?? [],
  };
}

export const GPIO_INFO: Record<number, GpioInfo> = Object.fromEntries(GPIO_NUMBERS.map((n) => [n, build(n)])) as Record<number, GpioInfo>;

// ───────────────────────── references ─────────────────────────

/** The number in a "GPIO12" style ref, or null when the text is not a GPIO ref. */
export function gpioNumber(ref: string): number | null {
  const m = /^GPIO(\d+)$/.exec(ref);
  return m ? Number(m[1]) : null;
}

const BOARD_PINS = [...ESP32_BOARD.left, ...ESP32_BOARD.right];
const BOARD_REFS = new Set<string>(BOARD_PINS.map((p) => p.ref));
const BOARD_LABEL = new Map<string, string>(BOARD_PINS.map((p) => [p.ref, p.label]));

/** True when the ref is a pin you can actually reach on the 30-pin board (EN, 3V3, VIN, GND and the listed GPIOs). */
export function isBoardRef(ref: string): boolean {
  return BOARD_REFS.has(ref);
}

// ───────────────────────── dropdown options ─────────────────────────

export interface PinOption {
  ref: Esp32Ref;
  label: string;
  group: "Power" | "Ground" | "GPIO";
  hint?: string;
  flags: ("input-only" | "strapping" | "adc2" | "uart0" | "i2c" | "spi")[];
}

const HINTS: Record<number, string> = {
  1: "USB serial TX, avoid",
  2: "boot pin, on-board LED",
  3: "USB serial RX, avoid",
  4: "ADC2, not with Wi-Fi",
  5: "boot pin, default VSPI SS",
  12: "boot pin, avoid",
  13: "ADC2, not with Wi-Fi",
  14: "ADC2, not with Wi-Fi",
  15: "boot pin",
  16: "UART2 RX, free",
  17: "UART2 TX, free",
  18: "VSPI SCK",
  19: "VSPI MISO",
  21: "default I2C SDA",
  22: "default I2C SCL",
  23: "VSPI MOSI",
  25: "ADC2, not with Wi-Fi",
  26: "ADC2, not with Wi-Fi",
  27: "ADC2, not with Wi-Fi",
  32: "ADC1, good for analog",
  33: "ADC1, good for analog",
  34: "input only, ADC1",
  35: "input only, ADC1",
  36: "input only, ADC1",
  39: "input only, ADC1",
};

function flagsFor(n: number): PinOption["flags"] {
  const g = GPIO_INFO[n];
  const flags: PinOption["flags"] = [];
  if (g.inputOnly) flags.push("input-only");
  if (g.strapping) flags.push("strapping");
  if (g.adc && g.adc.unit === 2) flags.push("adc2");
  if (g.uart0) flags.push("uart0");
  if (g.i2cDefault) flags.push("i2c");
  if (g.vspi) flags.push("spi");
  return flags;
}

const gpioOptions: PinOption[] = BOARD_PINS.filter((p) => gpioNumber(p.ref) !== null)
  .map((p) => {
    const n = gpioNumber(p.ref) as number;
    return {
      ref: p.ref,
      label: `GPIO ${n} (${p.label})`,
      group: "GPIO" as const,
      hint: HINTS[n],
      flags: flagsFor(n),
      n,
    };
  })
  .sort((a, b) => a.n - b.n)
  .map(({ n: _n, ...opt }) => opt);

/** The pins a student can pick in a wiring dropdown: power first, then ground, then the GPIOs in ascending order. EN is left out. */
export const ESP32_PIN_OPTIONS: PinOption[] = [
  { ref: "3V3", label: "3V3 (3.3 V output)", group: "Power", hint: "safe 3.3 V supply", flags: [] },
  { ref: "VIN", label: "VIN (5 V from USB)", group: "Power", hint: "5 V when the board is powered by USB", flags: [] },
  { ref: "GND", label: "GND (ground)", group: "Ground", hint: "either GND pin, they are joined", flags: [] },
  ...gpioOptions,
];

// ───────────────────────── plain descriptions ─────────────────────────

/** A one-line plain description of any ref, including refs that are not on the board. */
export function describeRef(ref: Esp32Ref): string {
  if (ref === "3V3") return "3V3 pin: the 3.3 V supply, safe for 3.3 V parts.";
  if (ref === "VIN") return "VIN pin: 5 V straight from the USB socket. Never connect it to a GPIO.";
  if (ref === "GND") return "GND pin: ground, 0 V. The two GND pins on the board are joined.";
  if (ref === "EN") return "EN pin: the reset pin. Pulling it to GND restarts the board. Do not use it as a signal.";
  const n = gpioNumber(ref);
  if (n === null) return `${String(ref)}: not a pin on the ESP32.`;
  const g = GPIO_INFO[n];
  if (!g) return `GPIO ${n}: does not exist on the ESP32-WROOM-32.`;
  if (g.flash) return `GPIO ${n}: flash pin, never use.`;
  const label = BOARD_LABEL.get(ref);
  const name = label ? `GPIO ${n} (${label})` : `GPIO ${n}`;
  const bits: string[] = [];
  if (g.inputOnly) bits.push("input only, no internal pull-up");
  if (g.uart0) bits.push(n === 1 ? "USB serial TX, avoid" : "USB serial RX, avoid");
  if (g.strapping) bits.push(n === 12 ? "boot pin, avoid" : "boot pin");
  if (g.i2cDefault) bits.push(g.i2cDefault === "sda" ? "default I2C SDA" : "default I2C SCL");
  if (g.vspi) bits.push(`default VSPI ${g.vspi.toUpperCase()}`);
  if (g.adc) bits.push(g.adc.unit === 1 ? `ADC1 channel ${g.adc.channel}` : `ADC2 channel ${g.adc.channel}, not with Wi-Fi`);
  if (!label && n !== 0) bits.push("not brought out on this board");
  if (!label && n === 0) bits.push("not brought out on this board");
  if (bits.length === 0) bits.push("general purpose pin");
  return `${name}: ${bits.join(", ")}.`;
}
