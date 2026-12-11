"use client";

import { BatteryCharging, Check, Copy, Download, Pause, Play, RotateCcw, SkipForward } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { EDGE_AI_TIER, PLAYBOOKS, PROBLEM_LANDSCAPE } from "@/content/sih27";
import { estimateBatteryDays, generateTestLogCsvTemplate } from "@/lib/sih27";
import { hapticConfirm, hapticTap } from "@/lib/client/haptics";
import { cn, TONE } from "../styles";
import { Badge, Notice } from "../ui";

/** Visualizes the 2023-2026 category trajectory and 2026 hardware ask shares without invented figures. */
export function LandscapeCharts() {
  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <section className="bento-bay plate p-4 sm:p-5" aria-labelledby="chart-shifts-title">
        <div className="mb-4 flex items-center justify-between gap-2">
          <div>
            <h3 id="chart-shifts-title" className="text-base font-bold text-fg">
              Category shifts across 156 hardware problems
            </h3>
            <p className="mt-0.5 text-xs text-muted">12 kinds audited across 2023 to 2026 (2025 treated as a floor)</p>
          </div>
          <Badge tone="blue">156 reviewed</Badge>
        </div>

        <ul className="space-y-3.5">
          {PROBLEM_LANDSCAPE.categoryShifts.map((row) => {
            const maxBar = 14;
            const prevW = row.fromCount != null ? Math.round((row.fromCount / maxBar) * 100) : 0;
            const curVal = row.toCount ?? 0;
            const curW = Math.round((curVal / maxBar) * 100);
            return (
              <li key={row.id} className="space-y-1.5 border-b border-line pb-3 last:border-b-0 last:pb-0">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <span className="text-sm font-medium text-fg">{row.label}</span>
                  <span className={cn("font-mono text-xs font-medium tabular-nums", TONE[row.tone].text)}>{row.summary}</span>
                </div>
                <div className="grid gap-1">
                  {row.fromCount != null ? (
                    <div className="flex items-center gap-2 text-[11px] text-muted">
                      <span className="w-12 shrink-0">{row.fromYear}</span>
                      <div className="h-2 flex-1 overflow-hidden rounded-full bg-paper-3">
                        <div className="h-full rounded-full bg-muted/40" style={{ width: `${prevW}%` }} />
                      </div>
                      <span className="font-mono w-5 text-right tabular-nums">{row.fromCount}</span>
                    </div>
                  ) : null}
                  <div className="flex items-center gap-2 text-[11px] text-soft">
                    <span className="w-12 shrink-0">{row.toYear ?? "Scope"}</span>
                    <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-paper-3">
                      <div className={cn("h-full rounded-full", TONE[row.tone].solid)} style={{ width: `${Math.max(curW, curVal > 0 ? 4 : 0)}%` }} />
                    </div>
                    <span className="font-mono w-5 text-right font-bold tabular-nums">{curVal}</span>
                  </div>
                </div>
                <p className="text-xs leading-relaxed text-muted">{row.detail}</p>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="bento-bay plate flex flex-col justify-between p-4 sm:p-5" aria-labelledby="chart-signals-title">
        <div>
          <div className="mb-4 flex items-center justify-between gap-2">
            <div>
              <h3 id="chart-signals-title" className="text-base font-bold text-fg">
                2026 requirements &amp; named hardware asks
              </h3>
              <p className="mt-0.5 text-xs text-muted">Sensors, wireless links, offline Edge AI, and commodity boards</p>
            </div>
            <Badge tone="green">38 device briefs in 2026</Badge>
          </div>

          <div className="space-y-3">
            {PROBLEM_LANDSCAPE.shareMetrics2026.map((m, idx) => {
              const barTone = idx === 0 ? "bg-blue" : idx === 1 ? "bg-green" : idx === 2 ? "bg-yellow" : "bg-red";
              return (
                <div key={m.label}>
                  <div className="mb-1 flex items-baseline justify-between gap-2 text-xs">
                    <span className="font-medium text-soft">{m.label}</span>
                    <span className="font-mono font-bold tabular-nums text-fg">{m.ratio}</span>
                  </div>
                  <div className="h-2.5 overflow-hidden rounded-full bg-paper-3">
                    <div className={cn("h-full rounded-full", barTone)} style={{ width: `${m.pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>

          <div className="mt-5 grid gap-3 sm:grid-cols-3">
            <div className="rounded-lg border border-line bg-paper p-3">
              <p className="text-xs text-muted">Corpus pool</p>
              <p className="font-mono mt-1 text-lg font-bold tabular-nums text-fg">156 / 12</p>
              <p className="mt-0.5 text-[11px] text-muted">problems / kinds</p>
            </div>
            <div className="rounded-lg border border-line bg-paper p-3">
              <p className="text-xs text-muted">Software-only tag</p>
              <p className="font-mono mt-1 text-lg font-bold tabular-nums text-yellow-t">14 of 156</p>
              <p className="mt-0.5 text-[11px] text-muted">0 platform time</p>
            </div>
            <div className="rounded-lg border border-line bg-paper p-3">
              <p className="text-xs text-muted">2026 coverage</p>
              <p className="font-mono mt-1 text-lg font-bold tabular-nums text-green-t">16 of 38</p>
              <p className="mt-0.5 text-[11px] text-muted">22 outside 8 ideas</p>
            </div>
          </div>
        </div>

        <Notice tone="blue" title="Build order conclusion" className="mt-5">
          {PROBLEM_LANDSCAPE.buildOrder}
        </Notice>
      </section>
    </div>
  );
}

/** Interactive ESP32-S3 Sleep & Solar Cell Autonomy Estimator paired with the worked plan example. */
export function PowerBudgetCalculator() {
  const [awakeSec, setAwakeSec] = useState(3);
  const [intervalMin, setIntervalMin] = useState(5);
  const [awakeMa, setAwakeMa] = useState(120);
  const [sleepMa, setSleepMa] = useState(1);
  const [capacityMah, setCapacityMah] = useState(3000);

  const res = useMemo(
    () => estimateBatteryDays({ awakeSec, intervalMin, awakeMa, sleepMa, capacityMah }),
    [awakeSec, intervalMin, awakeMa, sleepMa, capacityMah],
  );

  return (
    <div className="bento-bay plate p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="flex items-center gap-2 text-base font-bold text-fg">
            <BatteryCharging aria-hidden className="h-4 w-4 text-green-t" />
            Interactive duty-cycle &amp; 18650 autonomy calculator
          </h3>
          <p className="mt-0.5 text-xs text-muted">
            Preloaded with the plan&apos;s worked example (3 s at 120 mA every 5 min, 1 mA sleep, 3,000 mAh cell)
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            hapticTap();
            setAwakeSec(3);
            setIntervalMin(5);
            setAwakeMa(120);
            setSleepMa(1);
            setCapacityMah(3000);
          }}
          className="chip cursor-pointer hover:border-line-strong hover:text-fg"
        >
          Reset defaults
        </button>
      </div>

      <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <label className="block text-xs">
          <span className="font-medium text-soft">Awake (s)</span>
          <input
            type="number"
            min={0.5}
            max={120}
            step={0.5}
            value={awakeSec}
            onChange={(e) => setAwakeSec(Math.max(0.5, Number(e.target.value) || 0.5))}
            className="field font-mono mt-1 h-10 text-sm"
          />
        </label>
        <label className="block text-xs">
          <span className="font-medium text-soft">Interval (min)</span>
          <input
            type="number"
            min={0.5}
            max={60}
            step={0.5}
            value={intervalMin}
            onChange={(e) => setIntervalMin(Math.max(0.5, Number(e.target.value) || 0.5))}
            className="field font-mono mt-1 h-10 text-sm"
          />
        </label>
        <label className="block text-xs">
          <span className="font-medium text-soft">Active draw (mA)</span>
          <input
            type="number"
            min={5}
            max={2000}
            step={5}
            value={awakeMa}
            onChange={(e) => setAwakeMa(Math.max(1, Number(e.target.value) || 1))}
            className="field font-mono mt-1 h-10 text-sm"
          />
        </label>
        <label className="block text-xs">
          <span className="font-medium text-soft">Sleep draw (mA)</span>
          <input
            type="number"
            min={0.05}
            max={100}
            step={0.1}
            value={sleepMa}
            onChange={(e) => setSleepMa(Math.max(0.05, Number(e.target.value) || 0.05))}
            className="field font-mono mt-1 h-10 text-sm"
          />
        </label>
        <label className="block text-xs">
          <span className="font-medium text-soft">Cell capacity (mAh)</span>
          <input
            type="number"
            min={200}
            max={20000}
            step={100}
            value={capacityMah}
            onChange={(e) => setCapacityMah(Math.max(100, Number(e.target.value) || 100))}
            className="field font-mono mt-1 h-10 text-sm"
          />
        </label>
      </div>

      <dl className="mt-4 grid gap-3 sm:grid-cols-4">
        <div className="rounded-lg border border-line bg-paper p-3">
          <dt className="text-xs text-muted">Duty cycle</dt>
          <dd className="font-mono mt-1 text-lg font-bold tabular-nums text-fg">{res.dutyPct}%</dd>
        </div>
        <div className="rounded-lg border border-line bg-paper p-3">
          <dt className="text-xs text-muted">Average draw</dt>
          <dd className="font-mono mt-1 text-lg font-bold tabular-nums text-blue-t">{res.averageMa} mA</dd>
        </div>
        <div className="rounded-lg border border-line bg-paper p-3">
          <dt className="text-xs text-muted">On-paper battery life</dt>
          <dd className="font-mono mt-1 text-lg font-bold tabular-nums text-fg">~{Math.round(res.paperDays)} days</dd>
        </div>
        <div className="rounded-lg border border-green/40 bg-green/10 p-3">
          <dt className="text-xs text-green-t">Field estimate (50% rule)</dt>
          <dd className="font-mono mt-1 text-lg font-bold tabular-nums text-green-t">~{res.fieldDays} days</dd>
        </div>
      </dl>

      <p className="mt-3 text-xs leading-relaxed text-muted">
        {EDGE_AI_TIER.confidenceRule} Always measure real board draw with the INA219 before quoting field battery endurance.
      </p>
    </div>
  );
}

/** Interactive 180-second Finale Demo Cue Timer across Siddhant's 6 beats + CSV test log generator + August problem scorer. */
export function PlaybookInteractiveTools() {
  const beats = PLAYBOOKS.threeMinuteDemo;
  const totalSec = useMemo(() => beats.reduce((n, b) => n + b.seconds, 0), [beats]);
  const [elapsed, setElapsed] = useState(0);
  const [running, setRunning] = useState(false);
  const [openQ, setOpenQ] = useState<number | null>(0);
  const [copiedCsv, setCopiedCsv] = useState(false);

  // 7-question August scorer persisted locally ($0 cloud cost)
  const [probName, setProbName] = useState("");
  const [checks, setChecks] = useState<boolean[]>(() => Array(7).fill(false));

  useEffect(() => {
    try {
      const raw = localStorage.getItem("aurix-sih27-scorer-v1");
      if (raw) {
        const parsed = JSON.parse(raw) as { name?: string; checks?: boolean[] };
        if (typeof parsed.name === "string") setProbName(parsed.name);
        if (Array.isArray(parsed.checks) && parsed.checks.length === 7) setChecks(parsed.checks.map(Boolean));
      }
    } catch {
      /* ignore private browsing */
    }
  }, []);

  function saveScorer(nextName: string, nextChecks: boolean[]) {
    try {
      localStorage.setItem("aurix-sih27-scorer-v1", JSON.stringify({ name: nextName, checks: nextChecks }));
    } catch {
      /* ignore */
    }
  }

  useEffect(() => {
    if (!running) return;
    const t = window.setInterval(() => {
      setElapsed((e) => {
        if (e + 1 >= totalSec) {
          setRunning(false);
          hapticConfirm();
          return totalSec;
        }
        return e + 1;
      });
    }, 1000);
    return () => window.clearInterval(t);
  }, [running, totalSec]);

  let acc = 0;
  let activeBeat = beats[beats.length - 1];
  let beatRem = 0;
  for (const b of beats) {
    if (elapsed < acc + b.seconds) {
      activeBeat = b;
      beatRem = acc + b.seconds - elapsed;
      break;
    }
    acc += b.seconds;
  }

  const remainingTotal = Math.max(0, totalSec - elapsed);
  const mm = String(Math.floor(remainingTotal / 60)).padStart(1, "0");
  const ss = String(remainingTotal % 60).padStart(2, "0");

  function jumpNextBeat() {
    hapticTap();
    let offset = 0;
    for (const b of beats) {
      offset += b.seconds;
      if (offset > elapsed) {
        setElapsed(offset);
        return;
      }
    }
    setElapsed(0);
    setRunning(false);
  }

  async function copyCsv() {
    hapticConfirm();
    await navigator.clipboard.writeText(generateTestLogCsvTemplate());
    setCopiedCsv(true);
    window.setTimeout(() => setCopiedCsv(false), 1800);
  }

  function downloadCsv() {
    hapticConfirm();
    const blob = new Blob([generateTestLogCsvTemplate()], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "aurix-sih27-test-log-template.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  const scoreQuestions = [
    "1. Sponsor value: is this a genuine high-pain field problem worth 6 months?",
    "2. Fit against the 8 ideas: fits as is or needs at most 1 new sensor?",
    "3. Team skill coverage: firmware, hardware, backend, and AI seats cover it?",
    "4. Demo impact: produces a clear physical before/after difference in 3 minutes?",
    "5. Dataset & ground truth: can we capture real test data ourselves?",
    "6. Hardware sourcing (check 1): sponsor sensor or stand-in obtainable within 2 weeks?",
    "7. Bench verification (check 2): can we write a physical N-of-M or error limit criterion?",
  ];
  const passedCount = checks.filter(Boolean).length;

  return (
    <div className="space-y-6">
      <section className="bento-bay plate p-4 sm:p-5" aria-labelledby="demo-timer-title">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 id="demo-timer-title" className="text-base font-bold text-fg">
              The three-minute finale demo timer &amp; cue runner
            </h3>
            <p className="mt-0.5 text-xs text-muted">{PLAYBOOKS.demoBackupRule}</p>
          </div>
          <div className="flex items-center gap-2">
            <span className="font-mono rounded-lg border border-line bg-paper px-3 py-1.5 text-lg font-bold tabular-nums text-fg">
              {mm}:{ss}
            </span>
            <button
              type="button"
              onClick={() => {
                hapticTap();
                if (elapsed >= totalSec) setElapsed(0);
                setRunning((r) => !r);
              }}
              className="plate inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-lg border border-accent bg-accent px-3.5 text-sm font-medium text-accent-ink hover:bg-accent-hi"
            >
              {running ? <Pause aria-hidden className="h-4 w-4" /> : <Play aria-hidden className="h-4 w-4" />}
              {running ? "Pause" : elapsed > 0 && elapsed < totalSec ? "Resume" : "Start 3:00"}
            </button>
            <button
              type="button"
              onClick={jumpNextBeat}
              title="Skip to next beat"
              className="inline-flex h-10 cursor-pointer items-center gap-1 rounded-lg border border-line bg-paper-3 px-3 text-xs font-medium text-soft hover:text-fg"
            >
              <SkipForward aria-hidden className="h-4 w-4" />
              Next
            </button>
            <button
              type="button"
              onClick={() => {
                hapticTap();
                setRunning(false);
                setElapsed(0);
              }}
              title="Reset timer"
              className="inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-lg border border-line bg-paper-3 text-soft hover:text-fg"
              aria-label="Reset 3-minute timer"
            >
              <RotateCcw aria-hidden className="h-4 w-4" />
            </button>
          </div>
        </div>

        <ol className="mt-4 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {beats.map((b) => {
            const isNow = activeBeat.step === b.step && elapsed < totalSec;
            return (
              <li
                key={b.step}
                className={cn(
                  "rounded-lg border p-3 transition-colors",
                  isNow ? "border-blue bg-blue/12" : "border-line bg-paper",
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-bold text-blue-t">
                    Beat 0{b.step}
                  </span>
                  <span className="font-mono text-xs tabular-nums text-muted">
                    {isNow ? `${beatRem}s left (${b.label})` : b.label}
                  </span>
                </div>
                <p className="mt-1.5 text-sm leading-relaxed text-soft">{b.action}</p>
              </li>
            );
          })}
        </ol>
      </section>

      <div className="grid gap-5 lg:grid-cols-2">
        <section className="bento-bay plate p-4 sm:p-5" aria-labelledby="judge-qa-title">
          <h3 id="judge-qa-title" className="text-base font-bold text-fg">
            Questions judges ask (tap to inspect evidence source)
          </h3>
          <ul className="mt-3 space-y-2">
            {PLAYBOOKS.judgeQuestions.map((q, idx) => {
              const open = openQ === idx;
              return (
                <li key={q.question}>
                  <button
                    type="button"
                    aria-expanded={open}
                    onClick={() => {
                      hapticTap();
                      setOpenQ(open ? null : idx);
                    }}
                    className={cn(
                      "w-full cursor-pointer rounded-lg border p-3 text-left transition-colors",
                      open ? "border-blue/60 bg-blue/10" : "border-line bg-paper hover:border-line-strong",
                    )}
                  >
                    <p className="text-sm font-bold text-fg">{q.question}</p>
                    {open ? <p className="mt-1.5 text-xs leading-relaxed text-blue-t">{q.answerLocation}</p> : null}
                  </button>
                </li>
              );
            })}
          </ul>
        </section>

        <section className="bento-bay plate p-4 sm:p-5" aria-labelledby="august-scorer-title">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 id="august-scorer-title" className="text-base font-bold text-fg">
                3-day problem mapping &amp; hardware gate worksheet
              </h3>
              <p className="mt-0.5 text-xs text-muted">5 plan questions + 2 hardware gates (saved locally)</p>
            </div>
            <Badge tone={passedCount >= 6 ? "green" : passedCount >= 4 ? "yellow" : "neutral"}>
              <span className="font-mono tabular-nums">{passedCount}/7</span>
            </Badge>
          </div>

          <label className="mt-3 block text-xs">
            <span className="font-medium text-soft">Problem ID or short title under evaluation</span>
            <input
              type="text"
              value={probName}
              onChange={(e) => {
                setProbName(e.target.value);
                saveScorer(e.target.value, checks);
              }}
              placeholder="e.g. SIH 26xxx sensor node"
              className="field mt-1 h-9 text-sm"
            />
          </label>

          <ul className="mt-3 space-y-1.5">
            {scoreQuestions.map((label, i) => (
              <li key={label}>
                <label className="flex cursor-pointer items-start gap-2.5 rounded-md border border-line bg-paper px-3 py-2 text-xs leading-snug text-soft">
                  <input
                    type="checkbox"
                    className="check mt-0.5"
                    checked={checks[i]}
                    onChange={(e) => {
                      hapticTap();
                      const next = checks.map((v, idx) => (idx === i ? e.target.checked : v));
                      setChecks(next);
                      saveScorer(probName, next);
                    }}
                  />
                  <span>{label}</span>
                </label>
              </li>
            ))}
          </ul>

          <div className="mt-4 flex flex-wrap gap-2 border-t border-line pt-3">
            <button
              type="button"
              onClick={() => void copyCsv()}
              className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-line bg-paper-3 px-3 text-xs font-medium text-fg hover:border-line-strong"
            >
              {copiedCsv ? <Check aria-hidden className="h-3.5 w-3.5 text-green-t" /> : <Copy aria-hidden className="h-3.5 w-3.5" />}
              {copiedCsv ? "Copied CSV" : "Copy test-log CSV"}
            </button>
            <button
              type="button"
              onClick={downloadCsv}
              className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-line bg-paper-3 px-3 text-xs font-medium text-fg hover:border-line-strong"
            >
              <Download aria-hidden className="h-3.5 w-3.5" />
              Download test-log template
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
