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

  it("finds Wi-Fi safe ADC1 pins and ultrasonic bench triggers cleanly", () => {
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
    expect(host.some((e) => e.href === "/host/reports")).toBe(true);
    expect(host.some((e) => e.href === "/host/scores/print")).toBe(true);
    expect(host.some((e) => e.href === "/host/announcements")).toBe(true);
    expect(host.some((e) => e.href === "/host/activity")).toBe(true);
    expect(host.some((e) => e.href === "/host/hosts")).toBe(true);
  });

  it("indexes feedback and offline SIH'27 pages with unique IDs, valid hrefs, and string keywords", () => {
    for (const scope of ["public", "member", "host"] as const) {
      const entries = buildCommandEntries(scope);
      const ids = entries.map((e) => e.id);
      expect(new Set(ids).size).toBe(ids.length);
      for (const entry of entries) {
        expect(entry.href.startsWith("/")).toBe(true);
        expect(typeof entry.keywords).toBe("string");
        expect(entry.keywords.trim().length).toBeGreaterThan(0);
      }
    }

    const member = buildCommandEntries("member");
    expect(searchCommandItems("feedback", member, 10).some((e) => e.href === "/w/iot/about")).toBe(true);
    expect(member.some((e) => e.href === "/saved/sih-27")).toBe(true);
  });
});
