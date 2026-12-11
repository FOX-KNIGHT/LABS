import { describe, expect, it } from "vitest";
import { buildCommandEntries, searchCommandItems } from "@/lib/command-index";
import { estimateBatteryDays, filterSihIdeas, generateTestLogCsvTemplate } from "@/lib/sih27";
import {
  BUYING_NOTES,
  CHAPTER_OPERATIONS,
  CORE_SUBSYSTEMS,
  EDGE_AI_TIER,
  GDGOC_WORKSHOP_PAIRS,
  IDEAS_NOTES,
  ITER_TEAM,
  PLATFORM_RULES,
  PLATFORM_TIERS,
  PLAYBOOKS,
  PROBLEM_LANDSCAPE,
  RISK_REGISTER,
  SIH27_IDEAS,
  SIH27_META,
  STAGED_PURCHASING,
  TRUST_CAVEATS,
} from "@/content/sih27";

describe("SIH'27 plan dataset completeness", () => {
  it("preserves headline figures, landscape counts, and external artifact links", () => {
    expect(SIH27_META.label).toBe("SIH'27 plan");
    expect(SIH27_META.sources).toHaveLength(2);
    expect(PROBLEM_LANDSCAPE.totals.totalReviewed).toBe(156);
    expect(PROBLEM_LANDSCAPE.totals.kindsCount).toBe(12);
    expect(PROBLEM_LANDSCAPE.totals.nonDeviceExcluded).toBe(14);
    expect(PROBLEM_LANDSCAPE.totals.deviceProblems2026).toBe(38);
    expect(PROBLEM_LANDSCAPE.totals.answered2026FullOrPart).toBe(16);
    expect(PROBLEM_LANDSCAPE.totals.outside2026).toBe(22);
    expect(PLATFORM_RULES).toHaveLength(5);
    expect(PLATFORM_TIERS).toHaveLength(4);
    expect(CORE_SUBSYSTEMS).toHaveLength(7);
    expect(EDGE_AI_TIER.levels).toHaveLength(3);
  });

  it("includes all eight ranked project ideas and outside problem groups", () => {
    expect(SIH27_IDEAS).toHaveLength(8);
    expect(SIH27_IDEAS.map((i) => i.name)).toEqual([
      "Chill Watch",
      "Pocket Lab",
      "Deep Guard",
      "Rover",
      "Edge Eye",
      "Hazard Net",
      "Signal Bench",
      "Pulse Band",
    ]);
    const answered = new Set(SIH27_IDEAS.flatMap((i) => [...i.answersFull, ...i.answersPart]));
    for (const id of ["26005", "26232", "26040", "26025", "26112", "26180", "26178", "26172", "26181"]) {
      expect(answered.has(id)).toBe(true);
    }
    expect(IDEAS_NOTES.outside22.examples.flatMap((e) => e.problems)).toEqual(
      expect.arrayContaining(["26029", "26030", "26049", "26050", "26185", "26058", "26064", "26144"]),
    );
  });

  it("matches exact hours, workshop pairs, playbooks, staged buys, risks, and trust caveats", () => {
    const sumSeatHours = ITER_TEAM.seats.reduce((n, s) => n + (s.hours ?? 0), 0);
    expect(sumSeatHours).toBe(270);
    expect(ITER_TEAM.fullPath.breakdown.reduce((n, b) => n + b.hours, 0)).toBe(270);
    expect(ITER_TEAM.fallbackPath.breakdown.reduce((n, b) => n + b.hours, 0)).toBe(165);
    expect(GDGOC_WORKSHOP_PAIRS).toHaveLength(6);
    expect(CHAPTER_OPERATIONS).toHaveLength(6);
    expect(PLAYBOOKS.threeMinuteDemo.reduce((n, b) => n + b.seconds, 0)).toBe(180);
    expect(PLAYBOOKS.judgeQuestions).toHaveLength(6);
    expect(PLAYBOOKS.drill36h).toHaveLength(6);
    expect(STAGED_PURCHASING).toHaveLength(6);
    expect(BUYING_NOTES.waitBeforeBuying).toHaveLength(4);
    expect(RISK_REGISTER).toHaveLength(7);
    expect(TRUST_CAVEATS).toHaveLength(6);
  });
});

describe("SIH'27 calculators, filters, and Cmd+K search", () => {
  it("reproduces the worked battery sleep example (~2.2 mA / ~57 days)", () => {
    const r = estimateBatteryDays({ awakeSec: 3, intervalMin: 5, awakeMa: 120, sleepMa: 1, capacityMah: 3000 });
    expect(r.averageMa).toBeCloseTo(2.19, 1);
    expect(Math.round(r.paperDays)).toBe(57);
    expect(r.fieldDays).toBeCloseTo(28.5, 0);
  });

  it("filters ideas accurately by tier, owner, and problem ID search", () => {
    expect(filterSihIdeas(SIH27_IDEAS, { owner: "iter" })).toHaveLength(5);
    expect(filterSihIdeas(SIH27_IDEAS, { owner: "gdgoc" })).toHaveLength(6);
    expect(filterSihIdeas(SIH27_IDEAS, { query: "26178" }).map((i) => i.id)).toEqual(["hazard-net"]);
    expect(filterSihIdeas(SIH27_IDEAS, { tier: "tier-3" }).map((i) => i.id)).toEqual(["edge-eye"]);
  });

  it("generates a valid test-log CSV template and surfaces SIH'27 routes in Cmd+K", () => {
    const csv = generateTestLogCsvTemplate();
    expect(csv).toContain("idea,module,trial,reference_instrument,expected,measured,abs_error,pass_or_fail,notes");
    for (const scope of ["public", "member", "host"] as const) {
      const entries = buildCommandEntries(scope);
      expect(searchCommandItems("sih27", entries).some((e) => e.href.startsWith("/sih-27"))).toBe(true);
      expect(searchCommandItems("chill watch", entries).some((e) => e.id === "sih27:idea:chill-watch")).toBe(true);
    }
  });
});
