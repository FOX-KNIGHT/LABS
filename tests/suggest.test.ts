import { describe, expect, it } from "vitest";
import { PART_IDS, type Connections } from "@/content/part-types";
import { getPart } from "@/content/parts";
import { PIN_PLANS } from "@/content/pinplans";
import { checkWiring, isCheckable, wiringPins } from "@/lib/wiring";
import { codeForWiring, codePins } from "@/lib/wiring/code-pins";
import { mistakeDemos, pinName, recommendedRefs, refText, suggestFix } from "@/lib/wiring/suggest";

const CHECKABLE = PART_IDS.filter((id) => isCheckable(id) && id !== "esp32" && getPart(id).wiring.length > 0);
const planParts = (id: (typeof PART_IDS)[number]) => PIN_PLANS.flatMap((p) => p.parts.filter((x) => x.partId === id));

describe("recommended pins", () => {
  it("lists the pins the guide uses, first wiring first", () => {
    expect(recommendedRefs("hcsr04", "TRIG")[0]).toBe("GPIO25");
    expect(recommendedRefs("hcsr04", "ECHO")).toContain("GPIO26");
    expect(recommendedRefs("hcsr04", "VCC")).toContain("VIN");
  });

  it("adds the pins of the track plans without repeats", () => {
    const refs = recommendedRefs("hcsr04", "TRIG", planParts("hcsr04"));
    expect(new Set(refs).size).toBe(refs.length);
    expect(refs[0]).toBe("GPIO25");
  });

  it("names pins the way the board does", () => {
    expect(refText("GPIO25")).toBe("GPIO 25");
    expect(refText("VIN")).toBe("VIN");
    expect(pinName("GPIO25")).toMatch(/^GPIO 25 \(/);
    expect(pinName("GND")).toBe("GND");
  });
});

describe("see it go wrong", () => {
  it("makes at least two checked mistakes for every part with pins", () => {
    for (const id of CHECKABLE) {
      const demos = mistakeDemos(id);
      expect(demos.length, `${id} has too few demos`).toBeGreaterThanOrEqual(2);
    }
  });

  it("every demo is flagged by the checker, with the severity it claims", () => {
    for (const id of CHECKABLE) {
      for (const d of mistakeDemos(id)) {
        const r = checkWiring(id, d.connections, d.options);
        const worst = r.findings.some((f) => f.severity === "error") ? "error" : "warning";
        expect(r.findings.some((f) => f.severity !== "info"), `${id}: ${d.title}`).toBe(true);
        expect(d.severity, `${id}: ${d.title}`).toBe(r.findings.find((f) => f.severity !== "info")?.severity === "error" ? "error" : "warning");
        expect(["error", "warning"]).toContain(worst);
        expect(d.title.length).toBeGreaterThan(5);
        expect(d.why.length).toBeGreaterThan(10);
      }
    }
  });

  it("each demo differs from the known-good wiring", () => {
    for (const id of CHECKABLE) {
      const good = getPart(id).wiring[0];
      for (const d of mistakeDemos(id)) {
        const same = JSON.stringify(d.connections) === JSON.stringify(good.connections) && JSON.stringify(d.options) === JSON.stringify(good.options ?? {});
        expect(same, `${id}: ${d.title}`).toBe(false);
      }
    }
  });

  it("never shows the same finding twice for one part", () => {
    for (const id of CHECKABLE) {
      const titles = mistakeDemos(id).map((d) => d.title);
      expect(new Set(titles).size, id).toBe(titles.length);
    }
  });
});

describe("one-click fixes", () => {
  it("a fix removes the finding and does not make things worse", () => {
    let fixed = 0;
    let total = 0;
    for (const id of CHECKABLE) {
      for (const d of mistakeDemos(id)) {
        const before = checkWiring(id, d.connections, d.options);
        const f = before.findings.find((x) => x.severity !== "info");
        if (!f) continue;
        total++;
        const fix = suggestFix(id, d.connections, d.options, f, planParts(id));
        if (!fix) continue;
        fixed++;
        const after = checkWiring(id, fix.connections, fix.options);
        expect(after.findings.some((x) => x.code === f.code && x.pinId === f.pinId), `${id}: ${fix.label}`).toBe(false);
        const sev = (r: typeof after) => r.findings.filter((x) => x.severity === "error").length;
        expect(sev(after)).toBeLessThanOrEqual(sev(before));
        expect(fix.label.length).toBeGreaterThan(3);
      }
    }
    // most mistakes can be fixed in one move
    expect(fixed / total).toBeGreaterThan(0.6);
  });

  it("suggests moving ECHO off an input-only pin to a known pin", () => {
    const conn: Connections = { VCC: "VIN", TRIG: "GPIO25", ECHO: "GPIO6", GND: "GND" };
    const r = checkWiring("hcsr04", conn, { echoDivider: true });
    const f = r.findings.find((x) => x.severity === "error" && x.pinId === "ECHO");
    expect(f).toBeTruthy();
    const fix = suggestFix("hcsr04", conn, { echoDivider: true }, f!);
    expect(fix?.connections.ECHO).toBe("GPIO26");
    expect(fix?.label).toBe("Put the Echo wire on GPIO 26");
  });

  it("offers to mark the divider as built when ECHO has none", () => {
    const conn: Connections = { VCC: "VIN", TRIG: "GPIO25", ECHO: "GPIO26", GND: "GND" };
    const r = checkWiring("hcsr04", conn, {});
    const f = r.findings.find((x) => x.severity === "error");
    expect(f).toBeTruthy();
    const fix = suggestFix("hcsr04", conn, {}, f!);
    expect(fix?.options.echoDivider).toBe(true);
  });

  it("takes a relay terminal off the ESP32", () => {
    const base = getPart("relay").wiring[0].connections;
    const conn: Connections = { ...base, COM: "GPIO13" };
    const f = checkWiring("relay", conn, {}).findings.find((x) => x.severity === "error");
    expect(f?.code).toMatch(/contact/);
    const fix = suggestFix("relay", conn, {}, f!);
    expect(fix?.connections.COM).toBe("");
    expect(fix?.label).toBe("Take the COM wire off the ESP32");
  });

  it("swaps MOSI and MISO, not an unrelated wire", () => {
    const base = getPart("rc522").wiring[0].connections;
    const conn: Connections = { ...base, MISO: base.MOSI, MOSI: base.MISO };
    const f = checkWiring("rc522", conn, {}).findings.find((x) => x.severity === "error");
    expect(f).toBeTruthy();
    const fix = suggestFix("rc522", conn, {}, f!);
    expect(fix?.label).toBe("Swap the MISO and MOSI wires");
    expect(fix?.connections.MISO).toBe(base.MISO);
  });

  it("swaps SDA and SCL when they are the wrong way round", () => {
    const conn: Connections = { GND: "GND", VCC: "3V3", SCL: "GPIO21", SDA: "GPIO22" };
    const r = checkWiring("oled", conn, {});
    const f = r.findings.find((x) => x.severity !== "info");
    expect(f).toBeTruthy();
    const fix = suggestFix("oled", conn, {}, f!);
    expect(fix?.connections.SDA).toBe("GPIO21");
    expect(fix?.connections.SCL).toBe("GPIO22");
  });
});

describe("starter code with my pins", () => {
  it("finds the pin numbers of every wire in the first sample of each part", () => {
    for (const id of CHECKABLE) {
      const g = getPart(id);
      const ex = g.wiring[0];
      const gpioPins = Object.entries(ex.connections).filter(([, r]) => r && /^GPIO\d+$/.test(r)).map(([k]) => k);
      if (g.code.length === 0 || gpioPins.length === 0) continue;
      const found = new Set(codePins(g.code[0].code, ex.connections).map((c) => c.pinId));
      for (const pin of gpioPins) expect(found.has(pin), `${id}: ${pin} not found in ${g.code[0].filename}`).toBe(true);
    }
  });

  it("returns the same code when the wiring is the guide's own", () => {
    for (const id of CHECKABLE) {
      const g = getPart(id);
      for (const c of g.code) {
        const out = codeForWiring(c.code, g.wiring[0].connections, g.wiring[0].connections);
        expect(out.code, `${id}/${c.filename}`).toBe(c.code);
        expect(out.changed).toEqual([]);
      }
    }
  });

  it("replaces one number and leaves every other line alone", () => {
    const g = getPart("hcsr04");
    const sample = g.code[0].code;
    const out = codeForWiring(sample, g.wiring[0].connections, { ...g.wiring[0].connections, TRIG: "GPIO18" });
    expect(out.changed).toEqual([{ name: "TRIG_PIN", from: 25, to: 18 }]);
    const a = sample.split("\n");
    const b = out.code.split("\n");
    expect(b.length).toBe(a.length);
    const diff = a.map((l, i) => (l === b[i] ? null : i)).filter((x) => x !== null);
    expect(diff.length).toBe(1);
    expect(b[diff[0] as number]).toContain("TRIG_PIN = 18");
  });

  it("changes a number inside the keypad pin lists", () => {
    const g = getPart("keypad4x4");
    const out = codeForWiring(g.code[0].code, g.wiring[0].connections, { ...g.wiring[0].connections, R1: "GPIO13", C4: "GPIO14" });
    expect(out.code).toContain("rowPins[ROWS] = {13, 17, 21, 25};");
    expect(out.code).toContain("colPins[COLS] = {26, 27, 32, 14};");
  });

  it("keeps the guide's number for a wire that is not on a GPIO yet", () => {
    const g = getPart("hcsr04");
    const out = codeForWiring(g.code[0].code, g.wiring[0].connections, { VCC: "VIN", GND: "GND" });
    expect(out.code).toBe(g.code[0].code);
    expect(out.unwired.sort()).toEqual(["ECHO", "TRIG"]);
  });

  it("wiring pins and example pins agree", () => {
    for (const id of CHECKABLE) for (const p of Object.keys(getPart(id).wiring[0].connections)) expect(wiringPins(id).concat(getPart(id).pins.map((x) => x.id))).toContain(p);
  });
});
