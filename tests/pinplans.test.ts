import { describe, expect, it } from "vitest";
import { PIN_PLANS, boardUsage, planConflicts, planForTrack, planRows } from "@/content/pinplans";
import { TRACKS } from "@/content/tracks";
import { checkWiring } from "@/lib/wiring";
import type { PartId } from "@/content/part-types";

describe("pin plans", () => {
  it("has exactly one plan per track", () => {
    expect(PIN_PLANS.map((p) => p.trackId)).toEqual(TRACKS.map((t) => t.id));
    expect(planForTrack(3)?.trackId).toBe(3);
    expect(planForTrack(null)).toBeNull();
    expect(planForTrack(9)).toBeNull();
  });

  for (const plan of PIN_PLANS) {
    describe(`track ${plan.trackId}`, () => {
      it("never uses one GPIO for two wires", () => {
        expect(planConflicts(plan)).toEqual([]);
      });

      it("covers every part of the track, in the right quantity", () => {
        const track = TRACKS.find((t) => t.id === plan.trackId)!;
        const count = new Map<PartId, number>();
        for (const p of plan.parts) count.set(p.partId, (count.get(p.partId) ?? 0) + 1);
        for (const [part, qty] of Object.entries(track.uses) as [PartId, number][]) {
          if (["esp32", "breadboard", "jumpers", "usb-cable", "storage-box"].includes(part)) continue;
          expect(count.get(part) ?? 0, `${part} in track ${plan.trackId}`).toBe(qty);
        }
        for (const part of count.keys()) expect(track.uses[part] ?? 0, `${part} is not part of track ${plan.trackId}`).toBeGreaterThan(0);
      });

      it("passes the wiring checker for every part", () => {
        for (const p of plan.parts) {
          const r = checkWiring(p.partId, p.connections, p.options);
          const bad = r.findings.filter((f) => f.severity !== "info");
          expect(bad, `${p.label}: ${JSON.stringify(bad)}`).toEqual([]);
          expect(r.verdict, p.label).toBe("ok");
        }
      });

      it("lists the wires and the ESP32 pins it uses", () => {
        const rows = planRows(plan);
        expect(rows.length).toBeGreaterThan(5);
        const usage = boardUsage(plan);
        expect(usage.some((u) => u.board === "GND")).toBe(true);
        // GPIOs come first and in numeric order, power pins last
        const gpio = usage.filter((u) => u.board.startsWith("GPIO")).map((u) => Number(u.board.slice(4)));
        expect(gpio).toEqual([...gpio].sort((a, b) => a - b));
      });
    });
  }
});
