import { describe, expect, it } from "vitest";
import { PART_IDS, PART_NAMES, PART_PINS, PART_SHORT, TRACK_IDS, type PartGuide } from "@/content/part-types";
import { PARTS, getPart, searchParts } from "@/content/parts";
import { tracksUsing } from "@/content/tracks";
import { checkWiring, isCheckable } from "@/lib/wiring";

const sentences = (t: string) => t.split(/(?<=[.!?])\s+/).filter(Boolean).length;

/** Every string a reader sees, without the code samples. */
function prose(p: PartGuide): string[] {
  return [
    p.name,
    p.short,
    p.tagline,
    p.what,
    p.why,
    ...p.how,
    ...p.tryThis.flatMap((t) => [t.title, t.task]),
    ...p.specs.flatMap((s) => [s.label, s.value]),
    ...p.pins.flatMap((x) => [x.does, x.connectTo, x.note ?? ""]),
    ...p.wiringOptions.flatMap((o) => [o.label, o.help]),
    ...p.wiring.flatMap((w) => [w.title, ...(w.extraParts ?? []), ...w.notes]),
    ...p.code.flatMap((c) => [c.title, ...c.explain]),
    ...p.safety,
    ...p.mistakes.flatMap((m) => [m.mistake, m.fix]),
    ...p.usedIn.map((u) => u.role),
    p.recognitionHints,
  ];
}

describe("part library", () => {
  it("has one guide per part id, in order", () => {
    expect(PARTS.map((p) => p.id)).toEqual([...PART_IDS]);
    for (const id of PART_IDS) expect(getPart(id).id).toBe(id);
  });

  it.each(PART_IDS.map((id) => [id]))("%s matches the shared names", (id) => {
    const p = getPart(id);
    expect(p.name).toBe(PART_NAMES[id]);
    expect(p.short).toBe(PART_SHORT[id]);
    expect(p.aliases.length).toBeGreaterThan(0);
  });

  it.each(PART_IDS.map((id) => [id]))("%s has complete content", (id) => {
    const p = getPart(id);
    expect(p.tagline.length).toBeGreaterThan(10);
    expect(sentences(p.what)).toBeGreaterThanOrEqual(2);
    expect(sentences(p.what)).toBeLessThanOrEqual(4);
    expect(sentences(p.why)).toBeGreaterThanOrEqual(2);
    expect(sentences(p.why)).toBeLessThanOrEqual(4);
    expect(p.how.length).toBeGreaterThanOrEqual(4);
    expect(p.how.length).toBeLessThanOrEqual(7);
    expect(p.tryThis).toHaveLength(3);
    expect(p.specs.length).toBeGreaterThanOrEqual(3);
    expect(p.safety.length).toBeGreaterThanOrEqual(2);
    expect(p.mistakes.length).toBeGreaterThanOrEqual(3);
    expect(p.recognitionHints.length).toBeGreaterThan(60);
  });

  it.each(PART_IDS.map((id) => [id]))("%s pin guides match the shared pin ids", (id) => {
    const p = getPart(id);
    const defs = PART_PINS[id].map((d) => d.id);
    if (id === "esp32") {
      expect(p.pins.map((x) => x.id).sort()).toEqual([...defs].sort());
      return;
    }
    expect(p.pins.map((x) => x.id)).toEqual(defs);
    for (const pin of p.pins) {
      const def = PART_PINS[id].find((d) => d.id === pin.id);
      expect(pin.label).toBe(def?.label);
    }
  });

  it.each(PART_IDS.map((id) => [id]))("%s says which tracks use it, consistent with the kits", (id) => {
    const p = getPart(id);
    const fromTracks = tracksUsing(id).map((t) => t.id).sort();
    expect(p.usedIn.map((u) => u.trackId).sort()).toEqual(fromTracks);
    for (const u of p.usedIn) expect(TRACK_IDS).toContain(u.trackId);
  });

  it("never mentions prices, cost, budget, reserve or spare, and never uses an em dash", () => {
    const banned = /\b(spares?|reserves?|budget|prices?|pricing|costs?|costly|rs\.?\s?\d|inr)\b|₹|—/i;
    for (const p of PARTS) {
      for (const s of prose(p)) expect(s, `${p.id}: "${s}"`).not.toMatch(banned);
    }
  });

  it("searches by name and alias", () => {
    expect(searchParts("ultrasonic").map((p) => p.id)).toContain("hcsr04");
    expect(searchParts("servo").map((p) => p.id)).toContain("sg90");
    expect(searchParts("rfid").map((p) => p.id)).toContain("rc522");
    expect(searchParts("")).toHaveLength(PARTS.length);
    expect(searchParts("zzzz-no-such-part")).toHaveLength(0);
  });
});

describe("wiring examples", () => {
  const withWiring = PARTS.filter((p) => p.wiring.length > 0);

  it("exist for every part that has pins to check", () => {
    for (const p of PARTS) {
      if (isCheckable(p.id)) expect(p.wiring.length, p.id).toBeGreaterThan(0);
    }
  });

  for (const p of withWiring) {
    for (const w of p.wiring) {
      it(`${p.id} / ${w.id} passes the checker with no errors and no warnings`, () => {
        const r = checkWiring(p.id, w.connections, w.options);
        const bad = r.findings.filter((f) => f.severity !== "info");
        expect(bad, JSON.stringify(bad)).toEqual([]);
        expect(r.verdict).toBe("ok");
      });
    }
  }

  it("the first example's pins appear in the first code sample", () => {
    for (const p of withWiring) {
      const first = p.wiring[0];
      const code = p.code[0]?.code ?? "";
      for (const ref of Object.values(first.connections)) {
        const m = /^GPIO(\d+)$/.exec(ref ?? "");
        if (!m) continue;
        expect(new RegExp(`\\b${m[1]}\\b`).test(code), `${p.id} code should mention GPIO ${m[1]}`).toBe(true);
      }
    }
  });
});

describe("code samples", () => {
  const CORE_HEADERS = new Set(["WiFi.h", "SPI.h", "Wire.h", "Arduino.h"]);
  for (const p of PARTS) {
    for (const c of p.code) {
      it(`${p.id} / ${c.id} looks like a complete sketch`, () => {
        expect(c.filename).toMatch(/\.ino$/);
        expect(c.code).toContain("void setup()");
        expect(c.code).toContain("void loop()");
        expect(c.explain.length).toBeGreaterThanOrEqual(2);
        const includes = [...c.code.matchAll(/#include\s*<([^>]+)>/g)].map((m) => m[1]);
        if (includes.some((h) => !CORE_HEADERS.has(h))) expect(c.libraries.length, `${p.id}/${c.id} should list its libraries`).toBeGreaterThan(0);
        // Arduino-ESP32 3.x: the old LEDC calls were removed
        expect(c.code).not.toMatch(/ledcSetup|ledcAttachPin/);
        // never ship a real-looking secret
        expect(c.code).not.toMatch(/AIza|sk-[a-z0-9]{10}/i);
      });
    }
  }
});
