import { describe, expect, it } from "vitest";
import {
  adc12, beepGapMs, bits8, breadboardNet, cmFromEcho, dht11Frame, dht11Valid, divider, echoMicros, formatOhms, irOutput, ldrOhms, ldrVolts, ledCurrentMa, ledVerdict,
  mq2Analog, mq2Digital, oledLines, pirStep, relayEnergised, resistorBands, rfidRead, servoDutyPercent, servoPulseUs, ultrasonicSees, uidCheck, DEMO_CARDS, KEYPAD_LAYOUT,
} from "@/lib/sim";

describe("sensor simulations", () => {
  it("turns distance into an echo time and back", () => {
    expect(echoMicros(60)).toBe(3499);
    expect(cmFromEcho(echoMicros(60))).toBeCloseTo(60, 0);
    expect(ultrasonicSees(1)).toBe(false);
    expect(ultrasonicSees(400)).toBe(true);
    expect(ultrasonicSees(401)).toBe(false);
  });

  it("makes servo pulses from 0.5 to 2.4 ms every 20 ms", () => {
    expect(servoPulseUs(0)).toBe(500);
    expect(servoPulseUs(180)).toBe(2400);
    expect(servoPulseUs(90)).toBe(1450);
    expect(servoPulseUs(400)).toBe(2400);
    expect(servoDutyPercent(500)).toBe(2.5);
    expect(servoDutyPercent(2000)).toBe(10);
  });

  it("pulls the IR output low when an object is seen, and sees black objects only when close", () => {
    expect(irOutput(10, 15, false)).toBe("LOW");
    expect(irOutput(10, 15, true)).toBe("HIGH");
    expect(irOutput(5, 15, true)).toBe("LOW");
    expect(irOutput(20, 15, false)).toBe("HIGH");
  });

  it("holds the PIR output for the hold time after the last movement", () => {
    let s = pirStep({ out: false, holdLeftMs: 0 }, true, 3000, 100);
    expect(s).toEqual({ out: true, holdLeftMs: 3000 });
    s = pirStep(s, false, 3000, 1000);
    expect(s.out).toBe(true);
    s = pirStep(s, false, 3000, 2500);
    expect(s).toEqual({ out: false, holdLeftMs: 0 });
    expect(pirStep(s, false, 3000, 100)).toEqual({ out: false, holdLeftMs: 0 });
  });

  it("builds a DHT11 frame whose check byte adds up, and spots a flipped bit", () => {
    const f = dht11Frame(27, 60);
    expect(f).toEqual([60, 0, 27, 0, 87]);
    expect(dht11Valid(f)).toBe(true);
    expect(dht11Valid([60, 0, 27, 0, 86])).toBe(false);
    expect(dht11Frame(99, 5)).toEqual([20, 0, 50, 0, 70]);
    expect(bits8(87)).toBe("01010111");
  });

  it("converts volts to ESP32 readings", () => {
    expect(adc12(0)).toBe(0);
    expect(adc12(3.3)).toBe(4095);
    expect(adc12(1.65)).toBe(2048);
    expect(adc12(5)).toBe(4095);
    expect(divider(5, 10000, 20000)).toBe(3.33);
  });

  it("moves the LDR reading both ways depending on the module", () => {
    expect(ldrOhms(0)).toBe(200000);
    expect(ldrOhms(100)).toBe(1000);
    expect(ldrVolts(100, true)).toBeGreaterThan(ldrVolts(0, true));
    expect(ldrVolts(100, false)).toBeLessThan(ldrVolts(0, false));
    expect(ldrVolts(50, true) + ldrVolts(50, false)).toBeCloseTo(3.3, 1);
  });

  it("raises the MQ-2 level with gas and trips the digital pin at the set level", () => {
    expect(mq2Analog(0)).toBe(0.2);
    expect(mq2Analog(100)).toBe(4.5);
    expect(mq2Digital(40, 50)).toBe("HIGH");
    expect(mq2Digital(50, 50)).toBe("LOW");
  });

  it("switches the relay on the right level for either kind of module", () => {
    expect(relayEnergised("LOW", true)).toBe(true);
    expect(relayEnergised("HIGH", true)).toBe(false);
    expect(relayEnergised("HIGH", false)).toBe(true);
  });

  it("makes the beeps faster as something gets closer", () => {
    expect(beepGapMs(100)).toBe(700);
    expect(beepGapMs(10)).toBe(80);
    expect(beepGapMs(55)).toBeGreaterThan(beepGapMs(20));
    expect(beepGapMs(1)).toBe(80);
  });

  it("checks card numbers and reading distance", () => {
    for (const c of DEMO_CARDS) expect(uidCheck(c.uid)).toBe(c.uid[0] ^ c.uid[1] ^ c.uid[2] ^ c.uid[3]);
    expect(DEMO_CARDS.filter((c) => c.registered)).toHaveLength(2);
    expect(rfidRead(2)).toBe("reads");
    expect(rfidRead(4)).toBe("flaky");
    expect(rfidRead(8)).toBe("none");
  });

  it("lays out sixteen keypad keys", () => {
    expect(KEYPAD_LAYOUT.flat()).toHaveLength(16);
    expect(new Set(KEYPAD_LAYOUT.flat()).size).toBe(16);
    expect(KEYPAD_LAYOUT[3]).toEqual(["*", "0", "#", "D"]);
  });

  it("wraps OLED text to the screen", () => {
    expect(oledLines("Hello", 1)).toEqual(["Hello"]);
    expect(oledLines("a".repeat(25), 1)).toEqual(["a".repeat(21), "aaaa"]);
    expect(oledLines("1\n2\n3\n4\n5", 2)).toHaveLength(4);
  });
});

describe("kit simulations", () => {
  it("reads resistor colours", () => {
    expect(resistorBands(220)).toEqual(["red", "red", "brown", "gold"]);
    expect(resistorBands(1000)).toEqual(["brown", "black", "red", "gold"]);
    expect(resistorBands(4700)).toEqual(["yellow", "violet", "red", "gold"]);
    expect(resistorBands(10000)).toEqual(["brown", "black", "orange", "gold"]);
    expect(resistorBands(330)).toEqual(["orange", "orange", "brown", "gold"]);
    expect(formatOhms(220)).toBe("220 Ω");
    expect(formatOhms(4700)).toBe("4.7 kΩ");
  });

  it("works out LED current and whether it is safe", () => {
    expect(ledCurrentMa(3.3, 2.0, 220)).toBe(5.9);
    expect(ledVerdict(5.9)).toBe("good");
    expect(ledVerdict(ledCurrentMa(3.3, 2.0, 10))).toBe("high");
    expect(ledVerdict(ledCurrentMa(3.3, 3.1, 1000))).toBe("off");
    expect(ledVerdict(1.5)).toBe("dim");
    expect(ledCurrentMa(3.3, 3.6, 100)).toBe(0);
  });

  it("joins breadboard holes the way the metal strips do", () => {
    expect(breadboardNet({ kind: "main", col: 5, row: "a" })).toBe(breadboardNet({ kind: "main", col: 5, row: "e" }));
    expect(breadboardNet({ kind: "main", col: 5, row: "a" })).not.toBe(breadboardNet({ kind: "main", col: 5, row: "f" }));
    expect(breadboardNet({ kind: "main", col: 5, row: "f" })).toBe(breadboardNet({ kind: "main", col: 5, row: "j" }));
    expect(breadboardNet({ kind: "main", col: 5, row: "a" })).not.toBe(breadboardNet({ kind: "main", col: 6, row: "a" }));
    expect(breadboardNet({ kind: "rail", rail: "top+" })).not.toBe(breadboardNet({ kind: "rail", rail: "top-" }));
  });
});
