import { describe, expect, it } from "vitest";
import { getPart } from "@/content/parts";
import type { Connections } from "@/content/part-types";
import { PIN_PLANS } from "@/content/pinplans";
import { ESP32_PIN_TIPS, PART_GEOMETRY } from "@/components/three/anchors";
import {
  BREADBOARD_CENTER_Z,
  BREADBOARD_HALF_X,
  BREADBOARD_HALF_Z,
  ESP_HALF_X,
  ESP_HALF_Z,
  ESP_USB_WORLD,
  MODULE_CLEARANCE_CM,
  resolveFindingFocus,
  solveSystemLayout,
} from "@/components/three/system-layout";
import { analyzeSystem, autoRouteSystem, createBlankPartInstance, createTrackPreset, partsForBench, type SystemPartInstance } from "@/lib/wiring/system";

function rectDist(px: number, pz: number, cx: number, cz: number, hx: number, hz: number) {
  return Math.hypot(Math.max(0, Math.abs(px - cx) - hx), Math.max(0, Math.abs(pz - cz) - hz));
}

function assertZeroOverlaps(parts: SystemPartInstance[], showBreadboard: boolean, wifiOn = true) {
  const env = { wifiOn, powerSource: "usb-5v" as const };
  const result = analyzeSystem(parts, env);
  const plan = solveSystemLayout(parts, result, env, showBreadboard);
  expect(plan.placed).toHaveLength(parts.length);

  for (let i = 0; i < plan.placed.length; i++) {
    const a = plan.placed[i];
    expect(rectDist(a.centerWorld[0], a.centerWorld[1], 0, 0, ESP_HALF_X, ESP_HALF_Z)).toBeGreaterThanOrEqual(a.radius + 1.3);
    if (showBreadboard) {
      expect(rectDist(a.centerWorld[0], a.centerWorld[1], 0, BREADBOARD_CENTER_Z, BREADBOARD_HALF_X, BREADBOARD_HALF_Z)).toBeGreaterThanOrEqual(a.radius + 0.8);
    }
    for (let j = i + 1; j < plan.placed.length; j++) {
      const b = plan.placed[j];
      const gap = Math.hypot(a.centerWorld[0] - b.centerWorld[0], a.centerWorld[1] - b.centerWorld[1]);
      expect(gap).toBeGreaterThanOrEqual(a.radius + b.radius + MODULE_CLEARANCE_CM - 0.01);
    }
  }
  return { plan, result };
}

describe("3D multi-component layout solver", () => {
  it("defines 3D header anchors for every connectable pin across all bench components", () => {
    for (const partId of partsForBench()) {
      const guide = getPart(partId);
      const anchors = PART_GEOMETRY[partId].anchors;
      for (const pin of guide.pins) {
        if (pin.role === "none") continue;
        expect(anchors[pin.id], `${partId}.${pin.id} missing anchor`).toBeDefined();
      }
    }
    expect(Object.keys(ESP32_PIN_TIPS).length).toBe(30);
  });

  it("places every track pin plan without any 3D module overlap (breadboard on and off)", () => {
    for (const plan of PIN_PLANS) {
      const preset = createTrackPreset(plan.trackId);
      const withoutBb = assertZeroOverlaps(preset, false);
      const withBb = assertZeroOverlaps(preset, true);
      expect(withoutBb.plan.breadboardPos).toBeNull();
      expect(withBb.plan.breadboardPos).not.toBeNull();
      expect(withoutBb.plan.wires.length).toBeGreaterThan(0);
    }
  });

  it("places an 8-module heavy hardware assembly (including 4x4 keypad) with zero collisions", () => {
    const custom = autoRouteSystem(
      [
        createBlankPartInstance("keypad4x4", []),
        createBlankPartInstance("rc522", []),
        createBlankPartInstance("hcsr04", []),
        createBlankPartInstance("oled", []),
        createBlankPartInstance("mq2", []),
        createBlankPartInstance("relay", []),
        createBlankPartInstance("sg90", []),
        createBlankPartInstance("buzzer", []),
      ],
      { wifiOn: true, powerSource: "external-5v" },
    );
    const { plan, result } = assertZeroOverlaps(custom, true);
    expect(result.verdict).not.toBe("errors");
    expect(plan.hasError).toBe(false);
    expect(plan.wires.length).toBeGreaterThan(20);
  });

  it("flags conflicting 3D wires red, flips ADC2 on Wi-Fi toggle, and focuses finding targets cleanly", () => {
    const oledConn: Connections = { GND: "GND", VCC: "3V3", SDA: "GPIO21", SCL: "GPIO22" };
    const oled = { instanceId: "oled-1", partId: "oled" as const, label: "OLED", connections: oledConn };
    const buzzer = { instanceId: "bz-1", partId: "buzzer" as const, label: "Buzzer", connections: { POS: "GPIO21", NEG: "GND" } as Connections };
    const mq2 = {
      instanceId: "mq2-1",
      partId: "mq2" as const,
      label: "MQ-2",
      connections: { VCC: "VIN", GND: "GND", AO: "GPIO25" } as Connections,
      options: { aoDivider: true },
    };

    const parts = [oled, buzzer, mq2];
    const onEnv = { wifiOn: true, powerSource: "usb-5v" as const };
    const onRes = analyzeSystem(parts, onEnv);
    const onPlan = solveSystemLayout(parts, onRes, onEnv, false);

    const clashWire = onPlan.wires.find((w) => w.instanceId === "bz-1" && w.pinId === "POS");
    const mq2WireOn = onPlan.wires.find((w) => w.instanceId === "mq2-1" && w.pinId === "AO");
    expect(clashWire?.status).toBe("error");
    expect(mq2WireOn?.status).toBe("error");
    expect(onPlan.hasError).toBe(true);

    const conflictFinding = onRes.findings.find((f) => f.scope === "conflict" && f.esp32Pin === "GPIO21")!;
    const focus = resolveFindingFocus(conflictFinding, onPlan);
    expect(focus.point).toEqual(ESP32_PIN_TIPS.GPIO21);

    const powerFinding = { id: "power:usb-brownout", scope: "power" as const, severity: "warning" as const, title: "USB", detail: "USB" };
    expect(resolveFindingFocus(powerFinding, onPlan).point).toEqual(ESP_USB_WORLD);

    const offEnv = { wifiOn: false, powerSource: "usb-5v" as const };
    const offRes = analyzeSystem(parts, offEnv);
    const offPlan = solveSystemLayout(parts, offRes, offEnv, false);
    const mq2WireOff = offPlan.wires.find((w) => w.instanceId === "mq2-1" && w.pinId === "AO");
    expect(mq2WireOff?.status).toBe("warn");

    const bbPlan = solveSystemLayout(parts, onRes, onEnv, true);
    expect(bbPlan.wires.some((w) => w.key.startsWith("bb:"))).toBe(true);
    expect(bbPlan.resistors.length).toBeGreaterThanOrEqual(1);
  });
});
