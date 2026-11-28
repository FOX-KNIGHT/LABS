// The small calculations behind the "Try it" simulations in the part guides.
// They are plain functions with no React in them, so they can be tested.

export const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));
const round = (v: number, digits = 0): number => {
  const k = 10 ** digits;
  return Math.round(v * k) / k;
};

// ───────── HC-SR04 ultrasonic sensor ─────────
export const SOUND_CM_PER_US = 0.0343;
export const ULTRASONIC_MIN_CM = 2;
export const ULTRASONIC_MAX_CM = 400;
/** The ECHO pulse lasts as long as the sound takes to go out and come back. */
export function echoMicros(cm: number): number {
  return Math.round((2 * cm) / SOUND_CM_PER_US);
}
export function cmFromEcho(us: number): number {
  return round((us * SOUND_CM_PER_US) / 2, 1);
}
export function ultrasonicSees(cm: number): boolean {
  return cm >= ULTRASONIC_MIN_CM && cm <= ULTRASONIC_MAX_CM;
}

// ───────── SG90 servo ─────────
export const SERVO_MIN_US = 500;
export const SERVO_MAX_US = 2400;
export const SERVO_PERIOD_US = 20000;
/** A pulse every 20 ms; the width of the pulse sets the angle. */
export function servoPulseUs(angle: number): number {
  return Math.round(SERVO_MIN_US + (clamp(angle, 0, 180) / 180) * (SERVO_MAX_US - SERVO_MIN_US));
}
export function servoDutyPercent(us: number): number {
  return round((us / SERVO_PERIOD_US) * 100, 1);
}

// ───────── IR obstacle sensor ─────────
/** The module pulls OUT low when it sees something. A black surface reflects little, so it is seen from much closer. */
export function irOutput(distanceCm: number, reachCm: number, blackObject: boolean): "LOW" | "HIGH" {
  const reach = blackObject ? reachCm * 0.4 : reachCm;
  return distanceCm <= reach ? "LOW" : "HIGH";
}

// ───────── PIR motion sensor ─────────
export interface PirState {
  out: boolean;
  holdLeftMs: number;
}
/** Output goes high on movement in range and stays high for the hold time after the last movement. */
export function pirStep(s: PirState, movingInRange: boolean, holdMs: number, dtMs: number): PirState {
  if (movingInRange) return { out: true, holdLeftMs: holdMs };
  if (!s.out) return s;
  const left = s.holdLeftMs - dtMs;
  return left > 0 ? { out: true, holdLeftMs: left } : { out: false, holdLeftMs: 0 };
}

// ───────── DHT11 ─────────
/** The five bytes the sensor sends: humidity, a zero, temperature, a zero, then a check byte. */
export function dht11Frame(tempC: number, humidity: number): number[] {
  const h = Math.round(clamp(humidity, 20, 90));
  const t = Math.round(clamp(tempC, 0, 50));
  return [h, 0, t, 0, (h + 0 + t + 0) & 0xff];
}
export function dht11Valid(bytes: number[]): boolean {
  return bytes.length === 5 && ((bytes[0] + bytes[1] + bytes[2] + bytes[3]) & 0xff) === bytes[4];
}
export const bits8 = (n: number): string => (n & 0xff).toString(2).padStart(8, "0");

// ───────── analog readings on the ESP32 ─────────
/** The ESP32 reads 0 to 3.3 V as 0 to 4095. */
export function adc12(volts: number): number {
  return Math.round((clamp(volts, 0, 3.3) / 3.3) * 4095);
}
export function divider(vin: number, rTop: number, rBottom: number): number {
  return round((vin * rBottom) / (rTop + rBottom), 2);
}

// ───────── LDR module ─────────
/** A photoresistor falls from about 200 kΩ in the dark to about 1 kΩ in bright light. */
export function ldrOhms(lightPercent: number): number {
  return Math.round(200000 * Math.pow(1000 / 200000, clamp(lightPercent, 0, 100) / 100));
}
/** Which way the number moves depends on the module, so the simulation can show both. */
export function ldrVolts(lightPercent: number, risesInLight: boolean, vcc = 3.3, fixedOhms = 10000): number {
  const r = ldrOhms(lightPercent);
  return round(risesInLight ? (vcc * fixedOhms) / (fixedOhms + r) : (vcc * r) / (fixedOhms + r), 2);
}

// ───────── MQ-2 gas and smoke sensor ─────────
/** The module's analog pin rises with the gas level and can reach about 5 V. */
export function mq2Analog(levelPercent: number): number {
  return round(0.2 + 4.3 * (clamp(levelPercent, 0, 100) / 100), 2);
}
/** Most modules pull DO low when the level is over the screw setting. */
export function mq2Digital(levelPercent: number, tripPercent: number): "LOW" | "HIGH" {
  return levelPercent >= tripPercent ? "LOW" : "HIGH";
}

// ───────── relay module ─────────
export function relayEnergised(inLevel: "HIGH" | "LOW", activeLow: boolean): boolean {
  return activeLow ? inLevel === "LOW" : inLevel === "HIGH";
}

// ───────── active buzzer ─────────
/** The closer something is, the faster the beeps: the pause shrinks from 700 ms at 100 cm to 80 ms at 10 cm. */
export function beepGapMs(distanceCm: number): number {
  return Math.round(80 + ((clamp(distanceCm, 10, 100) - 10) / 90) * 620);
}

// ───────── RC522 cards ─────────
export interface DemoCard {
  id: string;
  label: string;
  uid: number[];
  registered: boolean;
}
export const DEMO_CARDS: DemoCard[] = [
  { id: "card", label: "Card", uid: [0xa3, 0x5f, 0x9c, 0x12], registered: true },
  { id: "fob", label: "Key fob", uid: [0x5b, 0x1e, 0x77, 0xc4], registered: true },
  { id: "other", label: "Unknown card", uid: [0x04, 0xd2, 0x81, 0x6a], registered: false },
];
/** The fifth byte of a card number is the XOR of the other four. */
export function uidCheck(uid: number[]): number {
  return uid.reduce((a, b) => a ^ b, 0) & 0xff;
}
export const hex = (n: number): string => (n & 0xff).toString(16).toUpperCase().padStart(2, "0");
/** 3 cm reads every time, up to 5 cm it comes and goes, and beyond that there is nothing. */
export function rfidRead(distanceCm: number): "reads" | "flaky" | "none" {
  return distanceCm <= 3 ? "reads" : distanceCm <= 5 ? "flaky" : "none";
}

// ───────── 4x4 keypad ─────────
export const KEYPAD_LAYOUT: string[][] = [
  ["1", "2", "3", "A"],
  ["4", "5", "6", "B"],
  ["7", "8", "9", "C"],
  ["*", "0", "#", "D"],
];

// ───────── OLED text ─────────
/** Text size 1 fits 21 characters on 8 lines; size 2 fits 10 characters on 4 lines. */
export function oledLines(text: string, size: 1 | 2): string[] {
  const cols = size === 1 ? 21 : 10;
  const rows = size === 1 ? 8 : 4;
  const out: string[] = [];
  for (const raw of text.split("\n")) {
    let line = raw;
    do {
      out.push(line.slice(0, cols));
      line = line.slice(cols);
    } while (line.length > 0);
  }
  return out.slice(0, rows);
}

// ───────── resistor colours and LEDs ─────────
export const BAND_COLOURS = ["black", "brown", "red", "orange", "yellow", "green", "blue", "violet", "grey", "white"] as const;
export type BandColour = (typeof BAND_COLOURS)[number] | "gold";
export const BAND_HEX: Record<BandColour, string> = {
  black: "#1b1b1f",
  brown: "#7a4a21",
  red: "#d93025",
  orange: "#f57c00",
  yellow: "#f9ab00",
  green: "#188038",
  blue: "#1a73e8",
  violet: "#8430ce",
  grey: "#8a8f9a",
  white: "#f1f3f4",
  gold: "#c9a227",
};
/** Four bands: two digits, a multiplier, then gold for 5 per cent. Works from 10 Ω up. */
export function resistorBands(ohms: number): [BandColour, BandColour, BandColour, BandColour] {
  const exp = Math.max(0, Math.floor(Math.log10(Math.max(10, ohms))) - 1);
  const sig = Math.round(ohms / 10 ** exp);
  return [BAND_COLOURS[Math.floor(sig / 10) % 10], BAND_COLOURS[sig % 10], BAND_COLOURS[exp], "gold"];
}
export function ledCurrentMa(supplyV: number, forwardV: number, ohms: number): number {
  return round(Math.max(0, ((supplyV - forwardV) / ohms) * 1000), 1);
}
export function ledVerdict(mA: number): "off" | "dim" | "good" | "high" {
  return mA < 0.3 ? "off" : mA < 3 ? "dim" : mA <= 20 ? "good" : "high";
}
export const formatOhms = (ohms: number): string => (ohms >= 1000 ? `${round(ohms / 1000, 1)} kΩ` : `${ohms} Ω`);

// ───────── breadboard ─────────
export type BreadboardRow = "a" | "b" | "c" | "d" | "e" | "f" | "g" | "h" | "i" | "j";
/** Holes with the same key are joined by metal underneath. a to e share a column, f to j share another, and the gap in the middle keeps them apart. */
export function breadboardNet(hole: { kind: "main"; col: number; row: BreadboardRow } | { kind: "rail"; rail: "top+" | "top-" | "bottom+" | "bottom-" }): string {
  if (hole.kind === "rail") return `rail:${hole.rail}`;
  return `col:${hole.col}:${"abcde".includes(hole.row) ? "upper" : "lower"}`;
}
