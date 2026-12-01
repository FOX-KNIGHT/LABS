import { describe, expect, it } from "vitest";
import type { Connections } from "@/content/part-types";
import { computeDividerOutput, formatOhms } from "@/components/studio/resistor-tool";
import { decodeBlueprint, encodeBlueprint } from "@/lib/wiring/bench-storage";
import { detectSerialIssues } from "@/lib/wiring/serial-patterns";
import { analyzeSystem, createBlankPartInstance, createTrackPreset, estimateHardwareBom } from "@/lib/wiring/system";

describe("zero-cost hardware workbench utilities", () => {
  it("computes accurate BOM wire counts, voltage dividers, and rail flags", () => {
    const parts = createTrackPreset(1);
    const env = { wifiOn: true, powerSource: "usb-5v" as const };
    const result = analyzeSystem(parts, env);
    const bom = estimateHardwareBom(parts, result, env);

    expect(bom.modules.length).toBeGreaterThan(0);
    expect(bom.totalJumperWires).toBe(bom.signalWires + bom.powerGroundWires);
    expect(bom.resistorPairs.some((r) => r.description.includes("Echo"))).toBe(true);
    expect(bom.needsBreadboardRails).toBe(true);
  });

  it("encodes and decodes URL bench blueprints safely", () => {
    const hc = createBlankPartInstance("hcsr04", []);
    hc.connections = { VCC: "VIN", GND: "GND", TRIG: "GPIO25", ECHO: "GPIO26" } as Connections;
    const token = encodeBlueprint([hc], { wifiOn: false, powerSource: "external-5v" });
    const decoded = decodeBlueprint(token);

    expect(decoded).not.toBeNull();
    expect(decoded?.env).toEqual({ wifiOn: false, powerSource: "external-5v" });
    expect(decoded?.parts[0]?.partId).toBe("hcsr04");
    expect(decoded?.parts[0]?.connections.ECHO).toBe("GPIO26");
    expect(decodeBlueprint("not-valid-base64!!!")).toBeNull();
  });

  it("decodes ESP32 serial crash and brownout logs accurately", () => {
    const issues = detectSerialIssues([
      "rst:0x1 (POWERON_RESET),boot:0x13 (SPI_FAST_FLASH_BOOT)",
      "Brownout detector was triggered",
      "Guru Meditation Error: Core  1 panic'ed (LoadProhibited)",
    ]);
    expect(issues.some((i) => i.id === "brownout" && i.severity === "error")).toBe(true);
    expect(issues.some((i) => i.id === "panic" && i.severity === "error")).toBe(true);
  });

  it("calculates safe 5 V to 3.3 V resistor divider voltage and formats Ohms", () => {
    expect(formatOhms(1000)).toBe("1 kOhm");
    expect(formatOhms(2000)).toBe("2 kOhm");
    const safe = computeDividerOutput(5, 1000, 2000);
    expect(safe.safeForEsp32).toBe(true);
    expect(safe.vout).toBeCloseTo(3.33, 1);

    const unsafe = computeDividerOutput(5, 1000, 10000);
    expect(unsafe.safeForEsp32).toBe(false);
    expect(unsafe.vout).toBeGreaterThan(4.5);
  });
});
