import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { PART_IDS } from "@/content/part-types";
import { PARTS, getPart } from "@/content/parts";
import { PART_HINTS } from "@/content/hints";
import { PART_QUIZZES } from "@/content/quizzes";
import { SIMPLE_GUIDES } from "@/content/simple-guides";
import { ERROR_PATTERNS } from "@/content/errors";
import { POWER_CHECK_ITEMS } from "@/content/power-checklist";
import { nextSteps, type NextStepsInput } from "@/lib/domain/next-steps";
import { needsPowerChecklist, selectPowerChecklist } from "@/lib/domain/power-checklist";
import { matchErrorPattern } from "@/lib/domain/error-match";
import { lookupPinQuestion } from "@/lib/domain/pin-lookup";
import { buildCommandEntries, searchCommandItems } from "@/lib/command-index";

describe("Phase 4 Tier A: pre-made content and rules", () => {
  it("covers every part guide with 3-step hints matching tryThis titles", () => {
    for (const id of PART_IDS) {
      const guide = getPart(id);
      const ladders = PART_HINTS[id];
      expect(ladders, `hints for ${id}`).toHaveLength(guide.tryThis.length);
      guide.tryThis.forEach((task, idx) => {
        expect(ladders[idx].taskTitle).toBe(task.title);
        expect(ladders[idx].hints).toHaveLength(3);
        expect(ladders[idx].hints.every((h) => h.trim().length > 10)).toBe(true);
        expect(ladders[idx].reviewed).toBe(false);
      });
    }
  });

  it("covers every part guide with 4 valid MCQs with distinct options", () => {
    for (const id of PART_IDS) {
      const quiz = PART_QUIZZES[id];
      expect(quiz).toHaveLength(4);
      for (const item of quiz) {
        expect(item.options).toHaveLength(4);
        expect(new Set(item.options.map((o) => o.trim().toLowerCase())).size).toBe(4);
        expect(item.answer).toBeGreaterThanOrEqual(0);
        expect(item.answer).toBeLessThanOrEqual(3);
        expect(item.explain.trim().length).toBeGreaterThan(10);
        expect(item.reviewed).toBe(false);
      }
    }
  });

  it("covers every part guide with a simple plain-English rewrite", () => {
    for (const id of PART_IDS) {
      const s = SIMPLE_GUIDES[id];
      expect(s.what.length).toBeGreaterThan(20);
      expect(s.why.length).toBeGreaterThan(15);
      expect(s.comparison.length).toBeGreaterThan(15);
      expect(s.how.length).toBeGreaterThanOrEqual(2);
      expect(s.reviewed).toBe(false);
    }
  });

  it("has >=25 error patterns, each matching a real error string", () => {
    expect(ERROR_PATTERNS.length).toBeGreaterThanOrEqual(25);
    const samples: Record<string, string> = {
      "upload-connecting-dots": "A fatal error occurred: Failed to connect to ESP32: Timed out waiting for packet header",
      "upload-port-not-found": "Failed uploading: uploading error: Serial port /dev/ttyUSB0 does not exist",
      "upload-permission-denied": "serial.serialutil.SerialException: [Errno 13] Permission denied: '/dev/ttyUSB0'",
      "serial-brownout": "Brownout detector was triggered\nets Jun 8 2016",
      "serial-guru-meditation": "Guru Meditation Error: Core 1 panic'ed (LoadProhibited). Exception was unhandled.",
      "serial-watchdog-wdt": "E (10523) task_wdt: Task watchdog got triggered.",
      "serial-flash-boot-fail": "invalid header: 0xffffffff",
      "serial-garbage-baud": "Serial output garbled: \uFFFD\uFFFD\uFFFD\uFFFD",
      "compile-missing-header": "fatal error: Adafruit_SSD1306.h: No such file or directory",
      "compile-undeclared-id": "error: 'TRIG_PIN' was not declared in this scope",
      "compile-expected-semicolon": "error: expected ';' before 'digitalWrite'",
      "compile-redefinition": "error: redefinition of 'void setup()'",
      "compile-expected-brace": "error: expected '}' at end of input",
      "compile-no-matching-function": "error: no matching function for call to 'Adafruit_SSD1306::begin(int)'",
      "compile-esp32-servo-conflict": "WARNING: servo library is not supported on this architecture",
      "compile-ledc-v3-api": "error: 'ledcSetup' was not declared in this scope",
      "compile-sketch-too-big": "Sketch too big; see https://support.arduino.cc",
      "compile-wrong-board": "error: 'D2' was not declared in this scope",
      "serial-dht-nan": "Failed to read from DHT sensor!",
      "serial-oled-blank": "SSD1306 allocation failed",
      "serial-rfid-0xff": "WARNING: Communication failure, is the MFRC522 properly connected? 0xFF",
      "serial-wifi-fail": "WiFi disconnected, WL_NO_SSID_AVAIL",
      "serial-adc2-wifi-conflict": "analogRead on ADC2 failed with WiFi on",
      "serial-ultrasonic-zero": "Distance: 0 cm",
      "serial-i2c-busy-timeout": "E i2c_master_cmd_begin timeout",
      "compile-missing-return": "warning: control reaches end of non-void function",
      "compile-missing-brace-class": "error: expected primary-expression before ')' token",
      "upload-md5-or-usb-disconnect": "device reports readiness to read but returned no data",
    };
    for (const pat of ERROR_PATTERNS) {
      expect(pat.reviewed).toBe(false);
      expect(pat.fixes.length).toBeGreaterThanOrEqual(2);
      for (const pid of pat.partIds) expect(PART_IDS).toContain(pid);
      const sample = samples[pat.id];
      expect(sample, `sample missing for ${pat.id}`).toBeTruthy();
      expect(matchErrorPattern(sample)?.id, `pattern ${pat.id} failed to match`).toBe(pat.id);
    }
  });

  it("triggers power-up checklist for every guide mentioning relay or battery in safety text", () => {
    expect(Object.keys(POWER_CHECK_ITEMS).length).toBeGreaterThanOrEqual(7);
    for (const p of PARTS) {
      const txt = p.safety.join(" ").toLowerCase();
      if (/\brelay\b/.test(txt) || p.id === "relay") {
        expect(needsPowerChecklist([p.id])).toBe(true);
        expect(selectPowerChecklist([p.id]).some((i) => i.id === "no-mains")).toBe(true);
      }
      if (/\bbatter(y|ies)\b|\blipo\b|\b18650\b|\b9\s*v\b/.test(txt)) {
        expect(needsPowerChecklist([p.id])).toBe(true);
        expect(selectPowerChecklist([p.id]).some((i) => i.id === "battery")).toBe(true);
      }
    }
    expect(selectPowerChecklist(["hcsr04"]).some((i) => i.id === "divider-check")).toBe(true);
    expect(selectPowerChecklist(["basic-kit"]).some((i) => i.id === "led-resistor")).toBe(true);
  });

  it("answers deterministic pin lookups without AI", () => {
    const adc = lookupPinQuestion("can GPIO34 do ADC?");
    expect(adc.matched).toBe(true);
    expect(adc.answer).toMatch(/ADC1/);

    const i2c = lookupPinQuestion("what are the I2C pins?");
    expect(i2c.matched).toBe(true);
    expect(i2c.gpios).toEqual([21, 22]);

    const part = lookupPinQuestion("which pin for HC-SR04", 1);
    expect(part.matched).toBe(true);
    expect(part.rows.length).toBeGreaterThanOrEqual(3);

    const open = lookupPinQuestion("how do I design a smart garden app?");
    expect(open.matched).toBe(false);
  });

  it("matches shared next-steps JSON fixtures", () => {
    const fixtures = JSON.parse(readFileSync("tests/fixtures/next-steps.json", "utf8")) as {
      name: string;
      input: NextStepsInput;
      expectedReasons: string[];
    }[];
    for (const fx of fixtures) {
      expect(nextSteps(fx.input).map((s) => s.reason), fx.name).toEqual(fx.expectedReasons);
    }
  });

  it("finds guides and tools from plain-language symptom synonyms", () => {
    const entries = buildCommandEntries("member");
    expect(searchCommandItems("servo twitching", entries).some((e) => e.id === "part:sg90")).toBe(true);
    expect(searchCommandItems("led not lighting", entries).some((e) => e.id === "part:basic-kit")).toBe(true);
    expect(searchCommandItems("won't upload", entries).some((e) => e.id === "route:help" || e.id === "part:usb-cable")).toBe(true);
  });
});
