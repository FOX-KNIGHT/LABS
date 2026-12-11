"use client";

import Link from "@/components/link";
import {
  AlertTriangle,
  ArrowUpRight,
  Boxes,
  CheckCircle2,
  ChevronDown,
  Clock,
  Cpu,
  ExternalLink,
  Layers,
  Printer,
  Radio,
  Search,
  ShieldAlert,
  Users,
  Wrench,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { PART_SHORT } from "@/content/part-types";
import {
  BUYING_NOTES,
  CHAPTER_OPERATIONS,
  CORE_SUBSYSTEMS,
  EDGE_AI_TIER,
  GDGOC_WORKSHOP_PAIRS,
  IDEAS_NOTES,
  ITER_TEAM,
  PLATFORM_PRICE_CAVEAT,
  PLATFORM_RULES,
  PLATFORM_SUMMARY,
  PLATFORM_TIERS,
  PLAYBOOKS,
  PROBLEM_LANDSCAPE,
  RISK_REGISTER,
  SIH27_IDEAS,
  SIH27_META,
  STAGED_PURCHASING,
  TRUST_CAVEATS,
  type ForecastOdds,
  type SihIdea,
} from "@/content/sih27";
import { filterSihIdeas, SIH_TABS, type SihTabId } from "@/lib/sih27";
import { hapticTap } from "@/lib/client/haptics";
import { cn, TONE } from "../styles";
import { Badge, Notice, PageTitle, Panel, SectionTitle } from "../ui";
import { LandscapeCharts, PlaybookInteractiveTools, PowerBudgetCalculator } from "./sih27-tools";

export type { SihTabId };

const ODDS_TONE: Record<ForecastOdds, "green" | "blue" | "yellow"> = {
  "Very likely": "green",
  Likely: "blue",
  Possible: "yellow",
};

export function Sih27Workspace({
  initialTab = "landscape",
  offlineMode = false,
}: {
  initialTab?: SihTabId;
  offlineMode?: boolean;
}) {
  const [tab, setTab] = useState<SihTabId>(initialTab);
  const [printAll, setPrintAll] = useState(false);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  // Ideas filters
  const [tierFilter, setTierFilter] = useState<"all" | SihIdea["tierFilter"]>("all");
  const [oddsFilter, setOddsFilter] = useState<"all" | ForecastOdds>("all");
  const [ownerFilter, setOwnerFilter] = useState<"all" | "iter" | "gdgoc">("all");
  const [ideaQuery, setIdeaQuery] = useState("");
  const [expandedIdea, setExpandedIdea] = useState<string | null>("chill-watch");

  // Team fallback toggle & local procurement checkboxes
  const [fallbackHours, setFallbackHours] = useState(false);
  const [boughtIds, setBoughtIds] = useState<Record<string, boolean>>({});

  useEffect(() => {
    try {
      const raw = localStorage.getItem("aurix-sih27-bought-v1");
      if (raw) setBoughtIds(JSON.parse(raw) as Record<string, boolean>);
    } catch {
      /* ignore private browsing */
    }
  }, []);

  function toggleStageBought(id: string) {
    hapticTap();
    setBoughtIds((prev) => {
      const next = { ...prev, [id]: !prev[id] };
      try {
        localStorage.setItem("aurix-sih27-bought-v1", JSON.stringify(next));
      } catch {
        /* ignore */
      }
      return next;
    });
  }

  const filteredIdeas = useMemo(
    () => filterSihIdeas(SIH27_IDEAS, { tier: tierFilter, odds: oddsFilter, owner: ownerFilter, query: ideaQuery }),
    [tierFilter, oddsFilter, ownerFilter, ideaQuery],
  );

  const buyingProgress = useMemo(() => {
    let doneMin = 0;
    let doneMax = 0;
    let teamTotalMin = 0;
    let teamTotalMax = 0;
    for (const s of STAGED_PURCHASING) {
      if (!s.isChapterShelf) {
        teamTotalMin += s.minInr;
        teamTotalMax += s.maxInr;
      }
      if (boughtIds[s.id]) {
        doneMin += s.minInr;
        doneMax += s.maxInr;
      }
    }
    return { doneMin, doneMax, teamTotalMin, teamTotalMax, count: STAGED_PURCHASING.filter((s) => boughtIds[s.id]).length };
  }, [boughtIds]);

  const showSection = (id: SihTabId) => printAll || tab === id;

  function partHref(partId: string) {
    return offlineMode ? `/saved/${partId}` : `/w/iot/workzone/${partId}`;
  }

  function benchHref() {
    return offlineMode ? "/saved/bench" : "/w/iot/workzone/bench";
  }

  function renderPartLink(partId: string, label: string) {
    if (offlineMode) {
      return (
        <a key={partId} href={partHref(partId)} className="chip hover:border-blue/60 hover:text-blue-t">
          <Boxes aria-hidden className="h-3.5 w-3.5 text-blue-t" />
          {label}
        </a>
      );
    }
    return (
      <Link key={partId} href={partHref(partId)} className="chip hover:border-blue/60 hover:text-blue-t">
        <Boxes aria-hidden className="h-3.5 w-3.5 text-blue-t" />
        {label}
      </Link>
    );
  }

  return (
    <div className="space-y-8">
      <div className="cad-grid plate ticks -mx-4 rounded-xl border border-line px-4 py-6 sm:mx-0 sm:px-6">
        <PageTitle
          eyebrow={`${SIH27_META.label} | ${SIH27_META.date} | ${SIH27_META.author}`}
          title={SIH27_META.title}
          actions={
            <div className="no-print flex flex-wrap items-center gap-2">
              <button
                type="button"
                aria-pressed={printAll}
                onClick={() => {
                  hapticTap();
                  setPrintAll((v) => !v);
                }}
                className={cn(
                  "inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-lg border px-3 text-sm font-medium transition-colors",
                  printAll ? "border-blue bg-blue/15 text-blue-t" : "border-line bg-paper-2 text-soft hover:border-line-strong hover:text-fg",
                )}
              >
                <Layers aria-hidden className="h-4 w-4" />
                {printAll ? "Showing full handbook" : "Expand all sections"}
              </button>
              <button
                type="button"
                onClick={() => {
                  hapticTap();
                  setPrintAll(true);
                  window.setTimeout(() => window.print(), 120);
                }}
                className="plate inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-lg border border-line bg-paper-2 px-3.5 text-sm font-medium text-fg transition-colors hover:border-line-strong hover:bg-paper-3"
              >
                <Printer aria-hidden className="h-4 w-4 text-blue-t" />
                Print plan
              </button>
              {offlineMode ? (
                <a href={benchHref()} className="plate inline-flex h-10 items-center gap-1.5 rounded-lg border border-accent bg-accent px-3.5 text-sm font-medium text-accent-ink hover:bg-accent-hi">
                  <Cpu aria-hidden className="h-4 w-4" />
                  3D bench
                </a>
              ) : (
                <Link href={benchHref()} className="plate inline-flex h-10 items-center gap-1.5 rounded-lg border border-accent bg-accent px-3.5 text-sm font-medium text-accent-ink hover:bg-accent-hi">
                  <Cpu aria-hidden className="h-4 w-4" />
                  Open 3D bench
                </Link>
              )}
            </div>
          }
        >
          {PROBLEM_LANDSCAPE.intro}
        </PageTitle>

        <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-lg border border-line bg-paper-2/90 p-3.5">
            <dt className="text-xs text-muted">Hardware corpus (2023-2026)</dt>
            <dd className="font-mono mt-1 text-xl font-bold tabular-nums text-fg">156 problems / 12 kinds</dd>
            <dd className="mt-0.5 text-xs text-muted">14 non-device tagged problems excluded</dd>
          </div>
          <div className="rounded-lg border border-line bg-paper-2/90 p-3.5">
            <dt className="text-xs text-muted">Shared platform</dt>
            <dd className="font-mono mt-1 text-xl font-bold tabular-nums text-blue-t">4 tiers (0 to 3)</dd>
            <dd className="mt-0.5 text-xs text-muted">ESP32-S3 N16R8 + Heltec LoRa + Pi 5</dd>
          </div>
          <div className="rounded-lg border border-line bg-paper-2/90 p-3.5">
            <dt className="text-xs text-muted">2026 device coverage</dt>
            <dd className="font-mono mt-1 text-xl font-bold tabular-nums text-green-t">8 ideas &rarr; 16 / 38</dd>
            <dd className="mt-0.5 text-xs text-muted">ITER builds 5 (270h / 165h fallback) | GDGoC 6 pairs</dd>
          </div>
          <div className="rounded-lg border border-line bg-paper-2/90 p-3.5">
            <dt className="text-xs text-muted">Team hardware budget</dt>
            <dd className="font-mono mt-1 text-xl font-bold tabular-nums text-yellow-t">₹46.5k - 63.1k</dd>
            <dd className="mt-0.5 text-xs text-muted">₹51.2k - 69.4k with spares (+₹2,854 Tier 0)</dd>
          </div>
        </dl>
      </div>

      {!printAll ? (
        <div role="tablist" aria-label="SIH'27 plan sections" className="no-print -mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 sm:pb-0">
          {SIH_TABS.map((t) => {
            const on = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={on}
                onClick={() => {
                  hapticTap();
                  setTab(t.id);
                }}
                className={cn(
                  "plate shrink-0 cursor-pointer rounded-lg border px-3.5 py-2 text-sm font-medium transition-colors",
                  on ? "border-accent bg-accent/15 text-blue-t" : "border-line bg-paper-2 text-muted hover:border-line-strong hover:text-fg",
                )}
              >
                <span className="sm:hidden">{t.short}</span>
                <span className="hidden sm:inline">{t.label}</span>
              </button>
            );
          })}
        </div>
      ) : null}

      {/* SECTION 1: LANDSCAPE & 5 RULES */}
      {showSection("landscape") ? (
        <section aria-labelledby="sec-landscape" className="space-y-8">
          <SectionTitle id="sec-landscape" title="What the hardware problems asked for, 2023 to 2026">
            {PROBLEM_LANDSCAPE.corpusNote}
          </SectionTitle>

          <LandscapeCharts />

          <div>
            <h3 className="mb-3 text-lg font-bold text-fg">Three details matter more than the shares</h3>
            <div className="grid gap-4 lg:grid-cols-3">
              {PROBLEM_LANDSCAPE.crucialDetails.map((d) => (
                <Panel key={d.id} accent={d.id === "edge-ai" ? "blue" : d.id === "named-boards" ? "green" : "yellow"}>
                  <Badge tone={d.id === "edge-ai" ? "blue" : d.id === "named-boards" ? "green" : "yellow"}>{d.headlineStat}</Badge>
                  <h4 className="mt-2.5 text-base font-bold text-fg">{d.title}</h4>
                  <p className="mt-1.5 text-sm leading-relaxed text-soft">{d.summary}</p>
                  {d.boards ? (
                    <ul className="mt-3 space-y-1.5 border-t border-line pt-3 text-xs">
                      {d.boards.map((b) => (
                        <li key={b.name} className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-medium text-fg">
                            {b.name} (<span className="font-mono">{b.count}</span>)
                          </span>
                          <span className="font-mono text-muted">{b.problems.join(", ")}</span>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                  {d.problems.length > 0 && !d.boards ? (
                    <p className="font-mono mt-3 text-xs text-blue-t">{d.problems.join(", ")}</p>
                  ) : null}
                  {d.note ? <p className="mt-2 text-xs text-muted">{d.note}</p> : null}
                </Panel>
              ))}
            </div>
          </div>

          <div>
            <SectionTitle title="Five rules every node follows">
              Core engineering discipline shared by every ITER and GDGoC hardware build.
            </SectionTitle>
            <ol className="grid gap-3 md:grid-cols-2 lg:grid-cols-5">
              {PLATFORM_RULES.map((rule) => (
                <li key={rule.number} className="bento-bay plate p-4">
                  <p className="font-mono text-xs font-bold text-blue-t">Rule 0{rule.number}</p>
                  <h4 className="mt-1 text-base font-bold text-fg">{rule.title}</h4>
                  <p className="mt-1.5 text-xs leading-relaxed text-soft">{rule.body}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>
      ) : null}

      {/* SECTION 2: SHARED PLATFORM (TIERS 0-3 + SUBSYSTEMS + EDGE AI) */}
      {showSection("platform") ? (
        <section aria-labelledby="sec-platform" className="space-y-8">
          <SectionTitle id="sec-platform" title="The shared platform">
            {PLATFORM_SUMMARY}
          </SectionTitle>

          <div className="bento-bay plate overflow-x-auto">
            <table className="tbl min-w-[44rem]">
              <thead>
                <tr>
                  <th>Tier</th>
                  <th>What it adds</th>
                  <th>Parts</th>
                  <th className="text-right">Cost</th>
                </tr>
              </thead>
              <tbody>
                {PLATFORM_TIERS.map((t) => (
                  <tr key={t.tier}>
                    <td className="whitespace-nowrap font-bold text-fg">
                      <span className="font-mono mr-1.5 text-blue-t">{t.tier}.</span>
                      {t.name}
                    </td>
                    <td className="text-soft">{t.whatItAdds}</td>
                    <td className="text-soft">
                      {t.parts}
                      {t.optionalNote ? <span className="mt-1 block text-xs text-yellow-t">{t.optionalNote}</span> : null}
                    </td>
                    <td className="font-mono whitespace-nowrap text-right text-xs font-medium text-fg">{t.costLabel}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <Notice tone="yellow" title="Price & BOM confirmation note">
            {PLATFORM_PRICE_CAVEAT}
          </Notice>

          <div>
            <SectionTitle title="Core node, sensor bus, links & bench specifications" />
            <div className="grid gap-4 md:grid-cols-2">
              {CORE_SUBSYSTEMS.map((sub) => (
                <Panel key={sub.id} accent={sub.id === "links" ? "yellow" : sub.id === "power" ? "green" : "blue"}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-base font-bold text-fg">{sub.title}</h3>
                    <span className="font-mono rounded border border-line bg-paper px-2 py-0.5 text-[11px] font-medium text-blue-t">
                      {sub.keyBadge}
                    </span>
                  </div>
                  <p className="mt-2 text-sm leading-relaxed text-soft">{sub.summary}</p>
                  <ul className="mt-3 list-disc space-y-1 pl-5 text-xs leading-relaxed text-soft">
                    {sub.specs.map((line) => (
                      <li key={line}>{line}</li>
                    ))}
                  </ul>
                  {sub.watchout ? (
                    <p className="mt-3 rounded-lg border border-yellow/35 bg-yellow/10 px-3 py-2 text-xs leading-relaxed text-yellow-t">
                      <span className="font-bold">Watch-out: </span>
                      {sub.watchout}
                    </p>
                  ) : null}
                </Panel>
              ))}
            </div>
          </div>

          <PowerBudgetCalculator />

          <Panel accent="blue">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 text-lg font-bold text-fg">
                <Radio aria-hidden className="h-4 w-4 text-blue-t" />
                Edge AI tier (3-level escalation)
              </h3>
              <Badge tone="yellow">Mandatory &quot;can&apos;t tell&quot; threshold</Badge>
            </div>
            <p className="mt-1.5 text-sm text-soft">{EDGE_AI_TIER.intro}</p>
            <ol className="mt-4 grid gap-3 sm:grid-cols-3">
              {EDGE_AI_TIER.levels.map((lv) => (
                <li key={lv.level} className="rounded-lg border border-line bg-paper p-3.5">
                  <p className="font-mono text-xs font-bold text-blue-t">Level {lv.level}</p>
                  <p className="mt-1 font-bold text-fg">{lv.target}</p>
                  <p className="mt-1 text-xs leading-relaxed text-muted">{lv.useCases}</p>
                </li>
              ))}
            </ol>
            <p className="mt-4 text-xs leading-relaxed text-soft">{EDGE_AI_TIER.unoQNote}</p>
            <Notice tone="green" title="Abstention rule against false positives" className="mt-3">
              {EDGE_AI_TIER.confidenceRule}
            </Notice>
          </Panel>
        </section>
      ) : null}

      {/* SECTION 3: EIGHT PROJECT IDEAS + OUTSIDE 22 */}
      {showSection("ideas") ? (
        <section aria-labelledby="sec-ideas" className="space-y-6">
          <SectionTitle id="sec-ideas" title="Eight project ideas (ranked)">
            {IDEAS_NOTES.coverageSummary} {IDEAS_NOTES.rankingRule}
          </SectionTitle>

          <div className="bento-bay plate overflow-x-auto">
            <table className="tbl min-w-[46rem]">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Idea</th>
                  <th>2026 problems it answers</th>
                  <th>Best forecast odds</th>
                  <th>Platform</th>
                  <th className="text-right">Cost, about ₹</th>
                  <th className="text-right">Build hours</th>
                </tr>
              </thead>
              <tbody>
                {SIH27_IDEAS.map((idea) => (
                  <tr key={idea.id}>
                    <td className="font-mono font-bold tabular-nums">{idea.rank}</td>
                    <td>
                      <button
                        type="button"
                        onClick={() => {
                          hapticTap();
                          setExpandedIdea(idea.id);
                          document.getElementById(`idea-card-${idea.id}`)?.scrollIntoView({ behavior: "smooth", block: "nearest" });
                        }}
                        className="cursor-pointer font-bold text-blue-t hover:underline"
                      >
                        {idea.name}
                      </button>
                    </td>
                    <td className="font-mono text-xs text-soft">{idea.answersSummary}</td>
                    <td>
                      <Badge tone={ODDS_TONE[idea.bestOdds]}>{idea.bestOdds}</Badge>
                    </td>
                    <td className="whitespace-nowrap text-xs font-medium">{idea.platform}</td>
                    <td className="font-mono whitespace-nowrap text-right text-xs tabular-nums">{idea.costLabel}</td>
                    <td className="font-mono whitespace-nowrap text-right text-xs tabular-nums">{idea.buildHours}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <Notice tone="blue" title="Cost, hours & odds footnotes">
            <ul className="list-disc space-y-1 pl-5">
              {IDEAS_NOTES.costAndHourNotes.map((n) => (
                <li key={n}>{n}</li>
              ))}
              <li>
                Odds source:{" "}
                <a href={SIH27_META.sources[0].href} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-medium text-blue-t underline-offset-2 hover:underline">
                  {SIH27_META.sources[0].label}
                  <ExternalLink aria-hidden className="h-3 w-3" />
                </a>
              </li>
            </ul>
          </Notice>

          {/* Filters */}
          <div className="no-print bento-bay flex flex-wrap items-center gap-3 p-3.5">
            <div className="relative min-w-[14rem] flex-1">
              <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
              <input
                type="search"
                value={ideaQuery}
                onChange={(e) => setIdeaQuery(e.target.value)}
                placeholder="Filter by problem ID (26178), sensor (ADS1115), or limit..."
                className="field h-9 pl-9 text-sm"
                aria-label="Filter SIH 2027 ideas"
              />
            </div>
            <select aria-label="Filter by platform tier" value={tierFilter} onChange={(e) => setTierFilter(e.target.value as typeof tierFilter)} className="field h-9 w-auto text-xs">
              <option value="all">All platforms</option>
              <option value="tier-1">Tier 1 Core</option>
              <option value="tier-1-2">Tiers 1, 2 (LoRa)</option>
              <option value="tier-3">Tier 3 Edge AI</option>
              <option value="code">Code / BLE</option>
            </select>
            <select aria-label="Filter by forecast odds" value={oddsFilter} onChange={(e) => setOddsFilter(e.target.value as typeof oddsFilter)} className="field h-9 w-auto text-xs">
              <option value="all">All forecast odds</option>
              <option value="Very likely">Very likely</option>
              <option value="Likely">Likely</option>
              <option value="Possible">Possible</option>
            </select>
            <select aria-label="Filter by builder assignment" value={ownerFilter} onChange={(e) => setOwnerFilter(e.target.value as typeof ownerFilter)} className="field h-9 w-auto text-xs">
              <option value="all">All builders</option>
              <option value="iter">ITER builds (5)</option>
              <option value="gdgoc">GDGoC workshop pairs (6)</option>
            </select>
          </div>

          <div className="space-y-4">
            {filteredIdeas.length === 0 ? (
              <Panel>
                <p className="text-sm text-muted">No project idea matches those filters.</p>
              </Panel>
            ) : (
              filteredIdeas.map((idea) => {
                const isOpen = printAll || expandedIdea === idea.id;
                return (
                  <details
                    id={`idea-card-${idea.id}`}
                    key={idea.id}
                    open={isOpen}
                    className="bento-bay plate group overflow-hidden"
                  >
                    <summary
                      onClick={(e) => {
                        e.preventDefault();
                        hapticTap();
                        setExpandedIdea((cur) => (cur === idea.id ? null : idea.id));
                      }}
                      className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-3 p-4 sm:p-5 [&::-webkit-details-marker]:hidden"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-bold text-blue-t">0{idea.rank}</span>
                          <h3 className="text-lg font-bold text-fg">
                            {idea.name}: <span className="font-normal text-soft">{idea.tagline}</span>
                          </h3>
                        </div>
                        <div className="mt-2 flex flex-wrap items-center gap-2">
                          <Badge tone={ODDS_TONE[idea.bestOdds]}>{idea.bestOdds}</Badge>
                          <Badge tone="neutral">{idea.platform}</Badge>
                          <span className="font-mono text-xs text-muted">₹{idea.costLabel}</span>
                          <span className="font-mono text-xs text-muted">{idea.buildHours}h</span>
                          {idea.iterBuilds ? <Badge tone="blue">ITER reference</Badge> : null}
                          {idea.gdgocBuilds ? <Badge tone="green">GDGoC pair</Badge> : null}
                        </div>
                      </div>
                      <ChevronDown aria-hidden className={cn("h-5 w-5 shrink-0 text-muted transition-transform", isOpen && "rotate-180")} />
                    </summary>

                    <div className="space-y-4 border-t border-line bg-paper p-4 sm:p-5">
                      <p className="text-sm leading-relaxed text-fg">{idea.summary}</p>

                      {idea.oddsNote ? (
                        <Notice tone="yellow" title="Odds attribution">
                          {idea.oddsNote}
                        </Notice>
                      ) : null}

                      <div className="grid gap-4 lg:grid-cols-2">
                        <div className="rounded-lg border border-line bg-paper-2 p-3.5">
                          <h4 className="text-xs font-bold text-blue-t">Fits &amp; historical lineage</h4>
                          <p className="mt-1.5 text-sm leading-relaxed text-soft">{idea.fits}</p>
                        </div>
                        <div className="rounded-lg border border-line bg-paper-2 p-3.5">
                          <h4 className="text-xs font-bold text-green-t">Parts and cost</h4>
                          <p className="mt-1.5 text-sm leading-relaxed text-soft">{idea.partsAndCost}</p>
                          {idea.addOnOverTier1 ? <p className="mt-2 text-xs font-medium text-muted">{idea.addOnOverTier1}</p> : null}
                        </div>
                        <div className="rounded-lg border border-line bg-paper-2 p-3.5">
                          <h4 className="text-xs font-bold text-fg">Demo sequence</h4>
                          <p className="mt-1.5 text-sm leading-relaxed text-soft">{idea.demo}</p>
                        </div>
                        <div className="rounded-lg border border-red/35 bg-red/8 p-3.5">
                          <h4 className="text-xs font-bold text-red-t">Hard physical &amp; regulatory limits</h4>
                          <p className="mt-1.5 text-sm leading-relaxed text-soft">{idea.limits}</p>
                        </div>
                      </div>

                      {idea.aurixParts.length > 0 ? (
                        <div className="no-print flex flex-wrap items-center gap-2 border-t border-line pt-3">
                          <span className="text-xs font-medium text-muted">Inspect related parts in AURIX 3D Workzone:</span>
                          {idea.aurixParts.map((pid) => renderPartLink(pid, PART_SHORT[pid]))}
                        </div>
                      ) : null}
                    </div>
                  </details>
                );
              })
            )}
          </div>

          <Panel accent="red">
            <h3 className="flex items-center gap-2 text-base font-bold text-red-t">
              <AlertTriangle aria-hidden className="h-4 w-4" />
              What the eight do not cover ({IDEAS_NOTES.outside22.count} of {IDEAS_NOTES.outside22.total2026} device problems)
            </h3>
            <p className="mt-1.5 text-sm leading-relaxed text-soft">{IDEAS_NOTES.outside22.summary}</p>
            <ul className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
              {IDEAS_NOTES.outside22.examples.map((ex) => (
                <li key={ex.category} className="rounded-lg border border-line bg-paper p-2.5 text-xs">
                  <p className="font-medium text-fg">{ex.category}</p>
                  <p className="font-mono mt-1 text-red-t">{ex.problems.join(", ")}</p>
                </li>
              ))}
            </ul>
          </Panel>
        </section>
      ) : null}

      {/* SECTION 4: WHO BUILDS WHAT & STAGED BUYING */}
      {showSection("teams") ? (
        <section aria-labelledby="sec-teams" className="space-y-8">
          <SectionTitle id="sec-teams" title="Who builds what">
            {ITER_TEAM.summary}{" "}
            <a href={SIH27_META.sources[1].href} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-medium text-blue-t hover:underline">
              {SIH27_META.sources[1].label}
              <ExternalLink aria-hidden className="h-3 w-3" />
            </a>
          </SectionTitle>

          {/* ITER Reference Team + 270h / 165h toggle */}
          <div className="bento-bay plate p-4 sm:p-5">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="flex items-center gap-2 text-lg font-bold text-fg">
                  <Users aria-hidden className="h-4 w-4 text-blue-t" />
                  Your team (6 seats)
                </h3>
                <p className="mt-0.5 text-xs text-muted">
                  {fallbackHours ? `Fallback path: ${ITER_TEAM.fallbackPath.totalHours} hours (${ITER_TEAM.fallbackPath.weeklyRate})` : `Full reference path: ${ITER_TEAM.fullPath.totalHours} hours (${ITER_TEAM.fullPath.weeklyRate})`}
                </p>
              </div>
              <div className="no-print flex items-center gap-2">
                <button
                  type="button"
                  aria-pressed={!fallbackHours}
                  onClick={() => {
                    hapticTap();
                    setFallbackHours(false);
                  }}
                  className={cn("chip cursor-pointer", !fallbackHours && "border-blue bg-blue/15 text-blue-t")}
                >
                  <Clock aria-hidden className="h-3.5 w-3.5" />
                  Full path (270h)
                </button>
                <button
                  type="button"
                  aria-pressed={fallbackHours}
                  onClick={() => {
                    hapticTap();
                    setFallbackHours(true);
                  }}
                  className={cn("chip cursor-pointer", fallbackHours && "border-yellow bg-yellow/15 text-yellow-t")}
                >
                  <Clock aria-hidden className="h-3.5 w-3.5" />
                  Fallback path (165h)
                </button>
              </div>
            </div>

            <div className="overflow-x-auto rounded-lg border border-line bg-paper">
              <table className="tbl min-w-[36rem]">
                <thead>
                  <tr>
                    <th>Seat</th>
                    <th>Builds</th>
                    <th className="text-right">Hours</th>
                  </tr>
                </thead>
                <tbody>
                  {ITER_TEAM.seats.map((s) => (
                    <tr key={s.seat}>
                      <td className="whitespace-nowrap font-bold text-fg">{s.seat}</td>
                      <td className="text-soft">{s.builds}</td>
                      <td className="font-mono whitespace-nowrap text-right text-xs font-medium">
                        {s.hours != null ? s.hours : s.note}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="mt-4 flex flex-wrap gap-2">
              {(fallbackHours ? ITER_TEAM.fallbackPath.breakdown : ITER_TEAM.fullPath.breakdown).map((item) => (
                <span key={item.item} className="chip">
                  <span>{item.item}:</span>
                  <span className="font-mono font-bold text-blue-t">{item.hours}h</span>
                </span>
              ))}
            </div>

            <Notice tone="blue" title="Why these five" className="mt-4">
              {ITER_TEAM.whyTheseFive}
            </Notice>
          </div>

          {/* 12 GDGoC Workshop Teams */}
          <div>
            <SectionTitle title="The twelve workshop teams (6 theme pairs)">
              Each pair works from its lab pack plus a top-up and shares the common firmware library and test-log template.
            </SectionTitle>
            <div className="bento-bay plate overflow-x-auto">
              <table className="tbl min-w-[46rem]">
                <thead>
                  <tr>
                    <th>Lab theme and statements</th>
                    <th>Idea</th>
                    <th>How the pair splits it</th>
                    <th className="text-right">Top-up, about ₹</th>
                  </tr>
                </thead>
                <tbody>
                  {GDGOC_WORKSHOP_PAIRS.map((p) => (
                    <tr key={p.theme}>
                      <td className="font-medium text-fg">{p.theme}</td>
                      <td className="whitespace-nowrap font-bold text-blue-t">{p.idea}</td>
                      <td className="text-soft">{p.split}</td>
                      <td className="font-mono whitespace-nowrap text-right text-xs font-medium">{p.topUp}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {CHAPTER_OPERATIONS.map((op) => (
                <Panel key={op.title}>
                  <h4 className="text-sm font-bold text-fg">{op.title}</h4>
                  <p className="mt-1.5 text-xs leading-relaxed text-soft">{op.body}</p>
                </Panel>
              ))}
            </div>
          </div>

          {/* Staged Purchasing Checklist */}
          <div>
            <SectionTitle
              title="What to buy, and when (staged procurement)"
              actions={
                <Badge tone="green">
                  <span className="font-mono">
                    {buyingProgress.count}/{STAGED_PURCHASING.length} marked
                  </span>
                </Badge>
              }
            >
              {BUYING_NOTES.teamTotals}
            </SectionTitle>

            <div className="bento-bay plate overflow-x-auto">
              <table className="tbl min-w-[44rem]">
                <thead>
                  <tr>
                    <th className="w-10">Done</th>
                    <th>By</th>
                    <th>Buy</th>
                    <th className="text-right">About ₹</th>
                    <th>Why then</th>
                  </tr>
                </thead>
                <tbody>
                  {STAGED_PURCHASING.map((stage) => {
                    const checked = !!boughtIds[stage.id];
                    return (
                      <tr key={stage.id} className={checked ? "bg-green/6" : undefined}>
                        <td>
                          <input
                            type="checkbox"
                            className="check"
                            aria-label={`Mark ${stage.buy} as purchased`}
                            checked={checked}
                            onChange={() => toggleStageBought(stage.id)}
                          />
                        </td>
                        <td className="whitespace-nowrap font-bold text-fg">{stage.by}</td>
                        <td className="text-soft">
                          {stage.buy}
                          {stage.isChapterShelf ? (
                            <span className="ml-2 rounded border border-yellow/40 bg-yellow/10 px-1.5 py-0.5 text-[10px] font-medium text-yellow-t">
                              Chapter budget
                            </span>
                          ) : null}
                        </td>
                        <td className="font-mono whitespace-nowrap text-right text-xs font-bold tabular-nums">{stage.costLabel}</td>
                        <td className="text-xs leading-relaxed text-muted">{stage.whyThen}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {buyingProgress.doneMax > 0 ? (
              <p className="font-mono mt-2.5 text-xs text-green-t">
                Marked purchased total: ₹{buyingProgress.doneMin.toLocaleString("en-IN")} to ₹{buyingProgress.doneMax.toLocaleString("en-IN")} (saved locally in browser).
              </p>
            ) : null}

            <div className="mt-4">
              <Panel accent="yellow">
                <h4 className="text-base font-bold text-yellow-t">Wait before buying these</h4>
                <ul className="mt-3 grid gap-2.5 sm:grid-cols-2">
                  {BUYING_NOTES.waitBeforeBuying.map((w) => (
                    <li key={w.item} className="rounded-lg border border-line bg-paper p-3 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-fg">{w.item}</span>
                        <span className="font-mono text-yellow-t">{w.cost}</span>
                      </div>
                      <p className="mt-1 text-muted">{w.trigger}</p>
                    </li>
                  ))}
                </ul>
              </Panel>
            </div>
          </div>
        </section>
      ) : null}

      {/* SECTION 5: FROM PROBLEM TO DEMO & 36-HOUR DRILL */}
      {showSection("playbooks") ? (
        <section aria-labelledby="sec-playbooks" className="space-y-8">
          <SectionTitle id="sec-playbooks" title="From problem to demo">
            {PLAYBOOKS.runwayNote}
          </SectionTitle>

          <div className="grid gap-4 lg:grid-cols-2">
            <Panel accent="blue">
              <h3 className="text-base font-bold text-fg">Map the problem in three days</h3>
              <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm leading-relaxed text-soft">
                {PLAYBOOKS.mapInThreeDays.map((step) => (
                  <li key={step}>{step}</li>
                ))}
              </ol>
              <div className="mt-4 rounded-lg border border-line bg-paper p-3">
                <h4 className="text-xs font-bold text-blue-t">Write the pass criteria first</h4>
                <p className="mt-1 text-xs leading-relaxed text-soft">{PLAYBOOKS.passCriteriaFirst}</p>
              </div>
            </Panel>

            <Panel accent="red">
              <h3 className="text-base font-bold text-fg">What to cut, in order</h3>
              <ol className="mt-3 list-decimal space-y-1.5 pl-5 text-sm text-soft">
                {PLAYBOOKS.cutInOrder.map((c) => (
                  <li key={c}>{c}</li>
                ))}
              </ol>
              <div className="mt-4 rounded-lg border border-red/40 bg-red/10 p-3">
                <h4 className="text-xs font-bold text-red-t">Never cut</h4>
                <ul className="mt-1.5 list-disc space-y-1 pl-5 text-xs text-soft">
                  {PLAYBOOKS.neverCut.map((n) => (
                    <li key={n}>{n}</li>
                  ))}
                </ul>
              </div>
            </Panel>
          </div>

          <PlaybookInteractiveTools />

          <Panel accent="green">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 text-lg font-bold text-fg">
                <Wrench aria-hidden className="h-4 w-4 text-green-t" />
                The 36-hour drill
              </h3>
              <Badge tone="green">Mock Hackathon 2: 17-18 July + Finale</Badge>
            </div>
            <p className="mt-1 text-sm text-muted">{PLAYBOOKS.drill36hNote}</p>
            <ol className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {PLAYBOOKS.drill36h.map((d) => (
                <li key={d.window} className="rounded-lg border border-line bg-paper p-3.5">
                  <p className="font-mono text-xs font-bold text-green-t">{d.window}</p>
                  <p className="mt-1 text-sm leading-relaxed text-soft">{d.task}</p>
                </li>
              ))}
            </ol>
          </Panel>
        </section>
      ) : null}

      {/* SECTION 6: RISKS & HOW FAR TO TRUST THIS */}
      {showSection("risks") ? (
        <section aria-labelledby="sec-risks" className="space-y-8">
          <SectionTitle id="sec-risks" title="Risks & mitigation register">
            Pre-planned failure modes and fallback triggers across hardware sourcing, team hours, safety, and scope fit.
          </SectionTitle>

          <div className="bento-bay plate overflow-x-auto">
            <table className="tbl min-w-[44rem]">
              <thead>
                <tr>
                  <th>Risk</th>
                  <th>What it does</th>
                  <th>Fallback</th>
                </tr>
              </thead>
              <tbody>
                {RISK_REGISTER.map((r) => (
                  <tr key={r.risk}>
                    <td className="font-bold text-fg">{r.risk}</td>
                    <td className="text-red-t">{r.impact}</td>
                    <td className="text-soft">{r.fallback}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div>
            <SectionTitle title="How far to trust this">
              Exact methodological boundary for counts, fit tags, forecast odds, INR prices, builder hours, and illustrative physics numbers.
            </SectionTitle>
            <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
              {TRUST_CAVEATS.map((c) => (
                <Panel key={c.topic}>
                  <p className="flex items-center gap-1.5 text-sm font-bold text-fg">
                    <ShieldAlert aria-hidden className="h-4 w-4 text-yellow-t" />
                    {c.topic}
                  </p>
                  <p className="mt-1.5 text-xs leading-relaxed text-soft">{c.note}</p>
                </Panel>
              ))}
            </div>
          </div>

          <Panel accent="blue">
            <h3 className="text-sm font-bold text-fg">Linked reference artifacts</h3>
            <ul className="mt-2.5 grid gap-2 sm:grid-cols-2">
              {SIH27_META.sources.map((src) => (
                <li key={src.href}>
                  <a
                    href={src.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-between gap-2 rounded-lg border border-line bg-paper p-3 text-xs transition-colors hover:border-blue/50"
                  >
                    <span>
                      <span className="block font-bold text-blue-t">{src.label}</span>
                      <span className="mt-0.5 block text-muted">{src.note}</span>
                    </span>
                    <ArrowUpRight aria-hidden className="h-4 w-4 shrink-0 text-blue-t" />
                  </a>
                </li>
              ))}
            </ul>
          </Panel>
        </section>
      ) : null}

      <p className="flex items-center gap-2 border-t border-line pt-4 text-xs text-muted">
        <CheckCircle2 aria-hidden className="h-3.5 w-3.5 text-green-t" />
        Zero-cost static roadmap architecture: all calculators, timers, scorers, and purchase checklists execute client-side without Firestore reads or writes.
      </p>
    </div>
  );
}
