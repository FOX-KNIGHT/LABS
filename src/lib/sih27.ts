// Pure engineering calculators, filters, and benchmark template exports for SIH'27 plan.
// Safe on server, client, offline pages, and Vitest with zero side effects.

import type { ForecastOdds, SihIdea } from "@/content/sih27";

export type SihTabId = "landscape" | "platform" | "ideas" | "teams" | "playbooks" | "risks";

export const SIH_TABS: { id: SihTabId; label: string; short: string }[] = [
  { id: "landscape", label: "Overview & 2023-26 trends", short: "Overview" },
  { id: "platform", label: "Shared platform (Tiers 0-3)", short: "Platform" },
  { id: "ideas", label: "Eight project ideas", short: "8 Ideas" },
  { id: "teams", label: "Teams & staged buying", short: "Teams & Budget" },
  { id: "playbooks", label: "Playbooks & 36h drill", short: "Playbooks" },
  { id: "risks", label: "Risks & trust audit", short: "Risks & Trust" },
];

/** Type guard for `?tab=` URL query parameter on `/sih-27`. */
export function isSihTab(v: string | undefined | null): v is SihTabId {
  return !!v && SIH_TABS.some((t) => t.id === v);
}

export interface BatteryBudgetInput {
  /** Awake duration in seconds per wake cycle */
  awakeSec: number;
  /** Wake interval in minutes */
  intervalMin: number;
  /** Active current draw in mA */
  awakeMa: number;
  /** Deep-sleep / idle current draw in mA */
  sleepMa: number;
  /** Battery cell capacity in mAh */
  capacityMah: number;
}

export interface BatteryBudgetResult {
  averageMa: number;
  paperDays: number;
  fieldDays: number;
  dutyPct: number;
}

/**
 * Estimates node power budget from duty cycle and cell capacity.
 * Illustrative default matches the SIH'27 plan reference (3 s @ 120 mA / 5 min + 1 mA sleep -> ~2.2 mA / ~57d paper / ~28.5d field).
 */
export function estimateBatteryDays(input: BatteryBudgetInput): BatteryBudgetResult {
  const intervalSec = Math.max(1, input.intervalMin * 60);
  const awake = Math.min(intervalSec, Math.max(0.1, input.awakeSec));
  const duty = awake / intervalSec;
  const avg = duty * Math.max(0, input.awakeMa) + (1 - duty) * Math.max(0, input.sleepMa);
  const hours = avg > 0 ? Math.max(0, input.capacityMah) / avg : 0;
  const paperDays = hours / 24;
  return {
    averageMa: Number(avg.toFixed(2)),
    paperDays: Number(paperDays.toFixed(1)),
    fieldDays: Number((paperDays * 0.5).toFixed(1)),
    dutyPct: Number((duty * 100).toFixed(2)),
  };
}

export interface IdeaFilter {
  tier?: "all" | SihIdea["tierFilter"];
  odds?: "all" | ForecastOdds;
  owner?: "all" | "iter" | "gdgoc";
  query?: string;
}

/** Deterministic client/server filter across the 8 SIH'27 project ideas. */
export function filterSihIdeas(ideas: readonly SihIdea[], filter: IdeaFilter): SihIdea[] {
  const q = (filter.query ?? "").trim().toLowerCase();
  return ideas.filter((idea) => {
    if (filter.tier && filter.tier !== "all" && idea.tierFilter !== filter.tier) return false;
    if (filter.odds && filter.odds !== "all" && idea.bestOdds !== filter.odds) return false;
    if (filter.owner === "iter" && !idea.iterBuilds) return false;
    if (filter.owner === "gdgoc" && !idea.gdgocBuilds) return false;
    if (!q) return true;
    const hay = [
      idea.name,
      idea.tagline,
      idea.answersSummary,
      idea.platform,
      idea.fits,
      idea.partsAndCost,
      idea.limits,
      ...idea.answersFull,
      ...idea.answersPart,
    ]
      .join(" ")
      .toLowerCase();
    return hay.includes(q);
  });
}

/** Generates the starter CSV calibration & validation template aligned to Rule 1 ("Measure, then claim"). */
export function generateTestLogCsvTemplate(): string {
  return [
    "idea,module,trial,reference_instrument,expected,measured,abs_error,pass_or_fail,notes",
    "Pocket Lab,pH probe + ADS1115,1,Buffer 7.00 pH,7.00,7.04,0.04,PASS,Calibrated before demo",
    "Pocket Lab,pH probe + ADS1115,2,Buffer 4.01 pH,4.01,4.05,0.04,PASS,Two-point slope stored",
    "Chill Watch,DS18B20 #1,1,Reference thermometer,8.0,8.2,0.2,PASS,Delta 17 C below ambient",
  ].join("\n");
}
