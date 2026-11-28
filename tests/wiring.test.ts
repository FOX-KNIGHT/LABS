import { describe, expect, it } from "vitest";
import { checkWiring, isCheckable, optionalPins, requiredPins, wiringPins } from "@/lib/wiring";
import type { Connections } from "@/content/part-types";

const codes = (r: ReturnType<typeof checkWiring>, sev?: string) => r.findings.filter((f) => !sev || f.severity === sev).map((f) => f.code);

describe("wiring checker: power and ground", () => {
  it("flags the RC522 on 5 V as an error", () => {
    const r = checkWiring("rc522", { "3V3": "VIN", GND: "GND", RST: "GPIO22", MISO: "GPIO19", MOSI: "GPIO23", SCK: "GPIO18", SDA: "GPIO5" });
    expect(codes(r, "error")).toContain("rc522.vcc-5v");
    expect(r.verdict).toBe("errors");
    expect(r.pinStatus["3V3"]).toBe("error");
  });

  it("warns when a 5 V servo is on 3V3", () => {
    const r = checkWiring("sg90", { SIG: "GPIO13", VCC: "3V3", GND: "GND" });
    expect(codes(r, "warning")).toContain("power.5v-part-on-3v3");
    expect(r.verdict).toBe("warnings");
  });

  it("flags power wired to a GPIO or to GND", () => {
    expect(codes(checkWiring("pir", { VCC: "GPIO14", OUT: "GPIO27", GND: "GND" }), "error")).toContain("power.on-gpio");
    expect(codes(checkWiring("pir", { VCC: "GND", OUT: "GPIO27", GND: "GND" }), "error")).toContain("power.short-to-gnd");
  });

  it("flags ground that is not on GND", () => {
    expect(codes(checkWiring("pir", { VCC: "VIN", OUT: "GPIO27", GND: "3V3" }), "error")).toContain("ground.not-gnd");
    expect(codes(checkWiring("pir", { VCC: "VIN", OUT: "GPIO27", GND: "GPIO4" }), "error")).toContain("ground.not-gnd");
  });
});

describe("wiring checker: ESP32 pin rules", () => {
  const buzzer = (pin: string): Connections => ({ POS: pin as never, NEG: "GND" });

  it("rejects flash pins", () => {
    expect(codes(checkWiring("buzzer", buzzer("GPIO6")), "error")).toContain("esp32.flash-pin");
    expect(codes(checkWiring("buzzer", buzzer("GPIO11")), "error")).toContain("esp32.flash-pin");
  });

  it("rejects input-only pins for outputs", () => {
    expect(codes(checkWiring("buzzer", buzzer("GPIO34")), "error")).toContain("esp32.input-only-output");
    expect(codes(checkWiring("sg90", { SIG: "GPIO35", VCC: "VIN", GND: "GND" }), "error")).toContain("esp32.input-only-output");
  });

  it("warns about the boot and serial pins", () => {
    expect(codes(checkWiring("buzzer", buzzer("GPIO12")), "warning")).toContain("esp32.strapping-pin");
    expect(codes(checkWiring("buzzer", buzzer("GPIO2")), "warning")).toContain("esp32.strapping-pin");
    expect(codes(checkWiring("buzzer", buzzer("GPIO1")), "warning")).toContain("esp32.uart0-pin");
  });

  it("accepts the safe pins", () => {
    for (const pin of ["GPIO4", "GPIO13", "GPIO25", "GPIO26", "GPIO27", "GPIO32", "GPIO33"]) {
      const r = checkWiring("buzzer", buzzer(pin));
      expect(r.verdict, pin).toBe("ok");
    }
  });

  it("rejects pins that do not exist or are not on the board", () => {
    expect(codes(checkWiring("buzzer", buzzer("GPIO99")), "error")).toContain("esp32.no-such-gpio");
    expect(codes(checkWiring("buzzer", buzzer("GPIO20")), "error")).toContain("esp32.no-such-gpio");
    expect(codes(checkWiring("buzzer", buzzer("GPIO37")), "error").length).toBeGreaterThan(0);
    expect(codes(checkWiring("buzzer", buzzer("D5")), "error")).toContain("esp32.unknown-pin");
  });

  it("rejects EN as a signal and a power pin as a signal", () => {
    expect(codes(checkWiring("buzzer", buzzer("EN")), "error")).toContain("esp32.en-as-signal");
    expect(codes(checkWiring("buzzer", buzzer("VIN")), "error")).toContain("esp32.signal-on-power-pin");
  });
});

describe("wiring checker: analog pins", () => {
  it("rejects an ADC2 pin for analog reading", () => {
    const r = checkWiring("ldr", { VCC: "3V3", GND: "GND", AO: "GPIO25" });
    expect(codes(r, "error")).toContain("esp32.adc2-wifi");
  });

  it("rejects a pin with no analog converter", () => {
    const r = checkWiring("ldr", { VCC: "3V3", GND: "GND", AO: "GPIO16" });
    expect(codes(r, "error")).toContain("esp32.not-adc");
  });

  it("accepts the ADC1 pins", () => {
    for (const pin of ["GPIO32", "GPIO33", "GPIO34", "GPIO35", "GPIO36", "GPIO39"]) {
      expect(checkWiring("ldr", { VCC: "3V3", GND: "GND", AO: pin as never }).verdict, pin).toBe("ok");
    }
  });
});

describe("wiring checker: 5 V signals", () => {
  it("needs a divider on HC-SR04 ECHO", () => {
    const wiring: Connections = { VCC: "VIN", TRIG: "GPIO25", ECHO: "GPIO26", GND: "GND" };
    expect(codes(checkWiring("hcsr04", wiring), "error")).toContain("hcsr04.echo-5v");
    const ok = checkWiring("hcsr04", wiring, { echoDivider: true });
    expect(ok.verdict).toBe("ok");
    expect(codes(ok)).toContain("hcsr04.echo-divider");
  });

  it("needs a divider on MQ-2 AO and DO", () => {
    expect(codes(checkWiring("mq2", { VCC: "VIN", GND: "GND", AO: "GPIO34" }), "error")).toContain("mq2.ao-5v");
    expect(checkWiring("mq2", { VCC: "VIN", GND: "GND", AO: "GPIO34" }, { aoDivider: true }).verdict).toBe("ok");
    expect(codes(checkWiring("mq2", { VCC: "VIN", GND: "GND", DO: "GPIO33" }), "error")).toContain("mq2.do-5v");
  });

  it("flags modules whose signal follows a 5 V supply", () => {
    expect(codes(checkWiring("ir-obstacle", { VCC: "VIN", GND: "GND", OUT: "GPIO33" }), "error")).toContain("ir-obstacle.out-5v");
    expect(codes(checkWiring("dht11", { VCC: "VIN", GND: "GND", DATA: "GPIO27" }), "error")).toContain("dht11.data-5v");
    expect(codes(checkWiring("oled", { VCC: "VIN", GND: "GND", SDA: "GPIO21", SCL: "GPIO22" }), "error")).toContain("oled.sda-5v");
  });
});

describe("wiring checker: I2C, SPI and keypad", () => {
  it("catches swapped I2C pins and notes custom ones", () => {
    const swapped = checkWiring("oled", { VCC: "3V3", GND: "GND", SDA: "GPIO22", SCL: "GPIO21" });
    expect(codes(swapped, "error")).toContain("i2c.swapped");
    const custom = checkWiring("oled", { VCC: "3V3", GND: "GND", SDA: "GPIO16", SCL: "GPIO17" });
    expect(codes(custom, "info")).toContain("i2c.custom-pins");
    expect(custom.verdict).toBe("ok");
  });

  it("catches swapped SPI data pins and warns about custom ones", () => {
    const base = { "3V3": "3V3", GND: "GND", RST: "GPIO22", SCK: "GPIO18", SDA: "GPIO5" } as const;
    expect(codes(checkWiring("rc522", { ...base, MOSI: "GPIO19", MISO: "GPIO23" }), "error")).toContain("spi.mosi-miso-swapped");
    const custom = checkWiring("rc522", { ...base, MOSI: "GPIO23", MISO: "GPIO19", SCK: "GPIO14" });
    expect(codes(custom, "warning")).toContain("spi.custom-pins");
  });

  it("keeps the RC522 IRQ pin optional", () => {
    expect(optionalPins("rc522")).toContain("IRQ");
    expect(requiredPins("rc522")).not.toContain("IRQ");
  });

  it("needs a pull-up on keypad rows", () => {
    const r = checkWiring("keypad4x4", { R1: "GPIO34", R2: "GPIO17", R3: "GPIO21", R4: "GPIO25", C1: "GPIO26", C2: "GPIO27", C3: "GPIO32", C4: "GPIO33" });
    expect(codes(r, "error")).toContain("esp32.no-internal-pullup");
  });
});

describe("wiring checker: relay", () => {
  it("never lets the load side touch the ESP32", () => {
    const r = checkWiring("relay", { VCC: "VIN", GND: "GND", IN: "GPIO26", COM: "GPIO4" });
    expect(codes(r, "error")).toContain("contact.on-esp32");
  });

  it("explains the active-LOW behaviour as information only", () => {
    const r = checkWiring("relay", { VCC: "VIN", GND: "GND", IN: "GPIO26" });
    expect(codes(r, "info")).toContain("relay.active-low");
    expect(r.verdict).toBe("ok");
  });

  it("does not count the contact terminals as pins to wire", () => {
    expect(wiringPins("relay")).toEqual(["VCC", "GND", "IN"]);
  });
});

describe("wiring checker: conflicts, completeness and verdicts", () => {
  it("catches two pins of one part on the same GPIO", () => {
    const r = checkWiring("hcsr04", { VCC: "VIN", TRIG: "GPIO25", ECHO: "GPIO25", GND: "GND" }, { echoDivider: true });
    expect(codes(r, "error")).toContain("wiring.pin-conflict");
  });

  it("does not call two GND wires a conflict", () => {
    const r = checkWiring("rc522", { "3V3": "3V3", GND: "GND", RST: "GPIO22", MISO: "GPIO19", MOSI: "GPIO23", SCK: "GPIO18", SDA: "GPIO5" });
    expect(codes(r)).not.toContain("wiring.pin-conflict");
  });

  it("is incomplete when required pins are missing and nothing is wrong", () => {
    const r = checkWiring("hcsr04", { VCC: "VIN" });
    expect(r.verdict).toBe("incomplete");
    expect(r.pinStatus.TRIG).toBe("unset");
    expect(r.pinStatus.VCC).toBe("ok");
  });

  it("needs at least one output for the analog and digital sensors", () => {
    expect(checkWiring("ldr", { VCC: "3V3", GND: "GND" }).verdict).toBe("incomplete");
    expect(checkWiring("ldr", { VCC: "3V3", GND: "GND", DO: "GPIO33" }).verdict).toBe("ok");
  });

  it("puts errors before warnings before info", () => {
    // VIN is right, GPIO 12 gives a warning, and ECHO with no divider gives an error
    const r = checkWiring("hcsr04", { VCC: "VIN", TRIG: "GPIO12", ECHO: "GPIO26", GND: "GND" });
    expect(r.findings.map((f) => f.severity)).toEqual(expect.arrayContaining(["error", "warning"]));
    const order = r.findings.map((f) => f.severity);
    const sorted = [...order].sort((a, b) => ({ error: 0, warning: 1, info: 2 }[a] - { error: 0, warning: 1, info: 2 }[b]));
    expect(order).toEqual(sorted);
    expect(r.verdict).toBe("errors");
  });

  it("ignores blank values and handles empty input", () => {
    expect(checkWiring("buzzer", { POS: "", NEG: undefined }).verdict).toBe("incomplete");
    expect(checkWiring("buzzer", {}).pinStatus).toEqual({ POS: "unset", NEG: "unset" });
  });

  it("treats parts without pins as fine", () => {
    expect(isCheckable("breadboard")).toBe(false);
    expect(checkWiring("breadboard", {}).verdict).toBe("ok");
    expect(checkWiring("esp32", {}).verdict).toBe("ok");
  });
});
