import { describe, expect, it } from "vitest";
import { allSteps, stepsFor } from "@/content/path";
import { PART_IDS } from "@/content/part-types";
import { MILESTONES } from "@/content/schedule";
import { TRACKS } from "@/content/tracks";
import { pathSummary, thisWeek } from "@/lib/domain/path";

const BANNED = /reserve|spare|budget|extra cost|[₹$€£]/i;

describe("build path content", () => {
  it("gives every track four weeks of 5 to 7 steps, ending with that week's checkpoint", () => {
    for (const t of TRACKS) {
      const weeks = stepsFor(t.id);
      expect(weeks.map((w) => w.week)).toEqual([1, 2, 3, 4]);
      weeks.forEach((w, i) => {
        expect(w.steps.length).toBeGreaterThanOrEqual(5);
        expect(w.steps.length).toBeLessThanOrEqual(7);
        expect(w.steps.at(-1)?.milestone).toBe(MILESTONES[i].id);
      });
    }
  });

  it("uses unique ids, real parts and clean wording", () => {
    for (const t of TRACKS) {
      const steps = allSteps(t.id);
      expect(new Set(steps.map((s) => s.id)).size).toBe(steps.length);
      for (const s of steps) {
        expect(s.title.length).toBeLessThanOrEqual(60);
        for (const p of s.partIds) expect(PART_IDS as readonly string[]).toContain(p);
        expect(`${s.title} ${s.why} ${s.how}`).not.toMatch(BANNED);
        expect(s.why.length).toBeGreaterThan(10);
        expect(s.how.length).toBeGreaterThan(10);
      }
    }
  });

  it("only mentions parts the track really uses in its track-specific steps", () => {
    for (const t of TRACKS) {
      const used = new Set(Object.keys(t.uses));
      for (const s of allSteps(t.id)) for (const p of s.partIds) expect(used.has(p), `${t.name}: ${s.title} uses ${p}`).toBe(true);
    }
  });
});

describe("build path progress", () => {
  it("summarises ticks per week and finds the next step", () => {
    const first = stepsFor(3)[0].steps;
    const sum = pathSummary(3, { done: { [first[0].id]: { by: "a", byName: "A", at: "x" }, [first[1].id]: { by: "a", byName: "A", at: "x" } } });
    expect(sum.weeks[0].done).toBe(2);
    expect(sum.next?.step.id).toBe(first[2].id);
    expect(sum.percent).toBeGreaterThan(0);
    expect(pathSummary(null, null)).toMatchObject({ total: 0, percent: 0, next: null });
  });

  it("shows the current week, clamped to the event", () => {
    expect(thisWeek(1, null, 2)?.week).toBe(2);
    expect(thisWeek(1, null, 0)?.week).toBe(1);
    expect(thisWeek(1, null, 5)?.week).toBe(4);
    expect(thisWeek(null, null, 2)).toBeNull();
  });
});
