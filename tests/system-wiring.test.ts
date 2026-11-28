import { describe, expect, it } from "vitest";
import type { Connections } from "@/content/part-types";
import { PIN_PLANS } from "@/content/pinplans";
import { analyzeSystem, autoRouteSystem, createBlankPartInstance, createTrackPreset, type SystemPartInstance } from "@/lib/wiring/system";

describe("multi-component system wiring and usability checker", () => {
  it("loads every built-in track pin plan with zero electrical errors and zero GPIO collisions", () => {
    for (const plan of PIN_PLANS) {
      const parts = createTrackPreset(plan.trackId);
      const res = analyzeSystem(parts, { wifiOn: true, powerSource: "external-5v" });
      const errors = res.findings.filter((f) => f.severity === "error");
      expect(errors, `track ${plan.trackId}: ${JSON.stringify(errors)}`).toEqual([]);
      expect(res.starterCode).toContain("void setup()");
    }
  });

  it("catches cross-component GPIO collisions while allowing shared I2C bus pins", () => {
    const oledConn: Connections = { GND: "GND", VCC: "3V3", SDA: "GPIO21", SCL: "GPIO22" };
    const buzzerConn: Connections = { POS: "GPIO21", NEG: "GND" };
    const oled: SystemPartInstance = { ...createBlankPartInstance("oled", []), connections: oledConn };
    const buzzerClash: SystemPartInstance = { ...createBlankPartInstance("buzzer", [oled]), connections: buzzerConn };
    const res = analyzeSystem([oled, buzzerClash], { wifiOn: true, powerSource: "usb-5v" });
    expect(res.verdict).toBe("errors");
    expect(res.findings.some((f) => f.scope === "conflict" && f.esp32Pin === "GPIO21")).toBe(true);
  });

  it("allows two I2C parts to share SDA/SCL while flagging duplicate OLED 0x3C addresses", () => {
    const oledConn: Connections = { GND: "GND", VCC: "3V3", SDA: "GPIO21", SCL: "GPIO22" };
    const oled1: SystemPartInstance = { instanceId: "oled-1", partId: "oled", label: "OLED 1", connections: oledConn };
    const oled2: SystemPartInstance = { instanceId: "oled-2", partId: "oled", label: "OLED 2", connections: { ...oledConn } };
    const res = analyzeSystem([oled1, oled2], { wifiOn: true, powerSource: "usb-5v" });
    expect(res.findings.some((f) => f.scope === "conflict")).toBe(false);
    expect(res.findings.some((f) => f.id === "bus:i2c:GPIO21" && f.severity === "info")).toBe(true);
    expect(res.findings.some((f) => f.id === "usability:dual-oled" && f.severity === "warning")).toBe(true);
  });

  it("flags ADC2 analog usage as an error when Wi-Fi is active and warns about USB 5 V brownouts", () => {
    const mq2: SystemPartInstance = {
      instanceId: "mq2-1",
      partId: "mq2",
      label: "MQ-2",
      connections: { VCC: "VIN", GND: "GND", AO: "GPIO25" },
      options: { aoDivider: true },
    };
    const servo: SystemPartInstance = {
      instanceId: "servo-1",
      partId: "sg90",
      label: "Servo",
      connections: { VCC: "VIN", GND: "GND", SIG: "GPIO13" },
    };
    const usbRes = analyzeSystem([mq2, servo], { wifiOn: true, powerSource: "usb-5v" });
    expect(usbRes.findings.some((f) => f.scope === "radio" && f.severity === "error")).toBe(true);
    expect(usbRes.power.usbOverloaded).toBe(true);
    expect(usbRes.findings.some((f) => f.id === "power:usb-brownout" && f.severity === "warning")).toBe(true);

    const extRes = analyzeSystem([mq2, servo], { wifiOn: false, powerSource: "external-5v" });
    expect(extRes.power.usbOverloaded).toBe(false);
    expect(extRes.findings.some((f) => f.scope === "radio" && f.severity === "warning")).toBe(true);
  });

  it("auto-routes mixed sensors, displays, servos, and relays without conflicts", () => {
    const parts = [
      createBlankPartInstance("hcsr04", []),
      createBlankPartInstance("oled", []),
      createBlankPartInstance("mq2", []),
      createBlankPartInstance("ldr", []),
      createBlankPartInstance("sg90", []),
      createBlankPartInstance("relay", []),
      createBlankPartInstance("buzzer", []),
    ];
    const routed = autoRouteSystem(parts, { wifiOn: true, powerSource: "external-5v" });
    const res = analyzeSystem(routed, { wifiOn: true, powerSource: "external-5v" });
    const errors = res.findings.filter((f) => f.severity === "error");
    expect(errors).toEqual([]);
    expect(routed.find((p) => p.partId === "oled")?.connections.SDA).toBe("GPIO21");
    expect(routed.find((p) => p.partId === "mq2")?.connections.AO).not.toBe("GPIO25");
  });
});
