import { describe, expect, it } from "vitest";
import { buildCommandEntries, searchCommandItems } from "@/lib/command-index";

describe("global Cmd+K lab command palette index", () => {
  it("indexes parts, 3D bench mounts, 30-pin ESP32 GPIO rules, tracks, and member routes", () => {
    const entries = buildCommandEntries("member");
    expect(entries.some((e) => e.href === "/w/iot/workzone/bench")).toBe(true);
    expect(entries.some((e) => e.href === "/saved/bench")).toBe(true);
    expect(entries.some((e) => e.href === "/w/iot/workzone/bench?add=oled")).toBe(true);
    expect(entries.some((e) => e.id === "gpio:GPIO25")).toBe(true);
  });

  it("finds Wi-Fi safe ADC1 pins and ultrasonicbench triggers cleanly", () => {
    const entries = buildCommandEntries("member");
    const adc1 = searchCommandItems("adc1", entries, 20);
    expect(adc1.some((e) => e.id === "gpio:GPIO34")).toBe(true);
    expect(adc1.some((e) => e.id === "gpio:GPIO25")).toBe(false);

    const oled = searchCommandItems("oled 3d", entries, 10);
    expect(oled[0]?.href).toBe("/w/iot/workzone/bench?add=oled");
  });

  it("includes host routes strictly in host scope and omits private routes in public scope", () => {
    const pub = buildCommandEntries("public");
    expect(pub.some((e) => e.href.startsWith("/host"))).toBe(false);
    const host = buildCommandEntries("host");
    expect(host.some((e) => e.href === "/host/desk")).toBe(true);
  });
});
