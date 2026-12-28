"use client";
// The part studio: the 3D model on one side and the guide on the other, in five tabs.
// One piece of state, the wiring the student has chosen, is shared by the 3D view, the wiring check, the diagram and the starter code.

import Link from "@/components/link";
import { Box, Cable, Code2, Layers, ShieldAlert, Sliders, type LucideIcon } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Connections, PartId } from "@/content/part-types";
import { getPart } from "@/content/parts";
import { PART_HINTS } from "@/content/hints";
import { PART_QUIZZES } from "@/content/quizzes";
import { SIMPLE_GUIDES } from "@/content/simple-guides";
import { getLocalizedGuide, TRANSLATION_NOTE } from "@/content/i18n";
import { selectPowerChecklist, needsPowerChecklist } from "@/lib/domain/power-checklist";
import { checkWiring, isCheckable } from "@/lib/wiring";
import { mistakeDemos, pinName, type Fix, type MistakeDemo } from "@/lib/wiring/suggest";
import { hotspotsFor } from "../three/hotspots";
import type { PickedPin } from "../three/PartViewer";
import { PartViewerLazy } from "../three/PartViewerLazy";
import { btn, cn } from "../styles";
import { Badge, Notice, Panel, SectionTitle, TrackChip } from "../ui";
import { CodePanel } from "./code-panel";
import { PinList, rowId } from "./pin-list";
import { ResistorTool } from "./resistor-tool";
import { Simulator, hasSim } from "./sims";
import { AskGuidePanel, PinQaPanel } from "./learning-help-ui";
import { GuideLevelSwitch, GuideLocalePicker, HintLadderButton, PartQuizCard, PowerUpChecklist, useGuideLevel, useGuideLocale } from "./tier-a-panels";
import { TAB_IDS, VIEW_IDS, type TabId, type ViewId } from "./tabs";
import { WiringDiagram } from "./wiring-diagram";
import { WiringLab, type LabPlan, type Loaded } from "./wiring-lab";

export interface StudioProps {
  partId: PartId;
  /** wirings from the plan of the student's own track */
  plans: LabPlan[];
  yourTrackId: number | null;
  teamId?: string | null;
  savedQuiz?: { score: number; total: number } | null;
  initialTab?: TabId;
  initialView?: ViewId;
}

const TAB_LABEL: Record<TabId, string> = { guide: "3D guide", try: "Try it", wiring: "Pinout and wiring", code: "Starter code", safety: "Safety and mistakes", tracks: "Used in tracks" };
const TAB_ICON: Record<TabId, LucideIcon> = { guide: Box, try: Sliders, wiring: Cable, code: Code2, safety: ShieldAlert, tracks: Layers };
const VIEW_LABEL: Record<ViewId, string> = { pinout: "Pinout", diagram: "Wiring diagram", check: "Check my wiring" };

function Segmented<T extends string>({ label, items, value, onChange, idPrefix, className }: { label: string; items: { id: T; label: string; icon?: LucideIcon }[]; value: T; onChange: (id: T) => void; idPrefix: string; className?: string }) {
  const move = (e: React.KeyboardEvent, i: number) => {
    const d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!d) return;
    e.preventDefault();
    const next = items[(i + d + items.length) % items.length];
    onChange(next.id);
    document.getElementById(`${idPrefix}-${next.id}`)?.focus();
  };
  return (
    <div role="tablist" aria-label={label} className={cn("plate flex gap-1 overflow-x-auto rounded-[10px] border border-line bg-paper-2 p-1", className)}>
      {items.map((t, i) => {
        const Icon = t.icon;
        return (
          <button
            key={t.id}
            id={`${idPrefix}-${t.id}`}
            role="tab"
            type="button"
            aria-selected={t.id === value}
            aria-controls={`${idPrefix}-panel`}
            tabIndex={t.id === value ? 0 : -1}
            onClick={() => onChange(t.id)}
            onKeyDown={(e) => move(e, i)}
            className={cn(
              "flex min-h-9 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-md px-3 text-sm font-medium transition-colors",
              t.id === value ? "plate border border-line-strong bg-paper text-fg" : "border border-transparent text-muted hover:bg-paper-3 hover:text-fg",
            )}
          >
            {Icon ? <Icon aria-hidden className="h-4 w-4 shrink-0" /> : null}
            {t.label}
          </button>
        );
      })}
    </div>
  );
}

export function PartStudio({ partId, plans, yourTrackId, teamId = null, savedQuiz = null, initialTab = "guide", initialView = "pinout" }: StudioProps) {
  const part = getPart(partId);
  const simple = SIMPLE_GUIDES[partId];
  const hints = PART_HINTS[partId];
  const quiz = PART_QUIZZES[partId];
  const powerChecklist = useMemo(() => (needsPowerChecklist([partId]) ? selectPowerChecklist([partId]) : []), [partId]);
  const [guideLevel, setGuideLevel] = useGuideLevel();
  const [guideLocale, setGuideLocale] = useGuideLocale();
  const localized = useMemo(() => getLocalizedGuide(guideLocale, partId), [guideLocale, partId]);
  const hasPins = part.pins.length > 0;
  const canWire = isCheckable(partId) && part.wiring.length > 0;
  const hasCode = part.code.length > 0;
  const allSpots = useMemo(() => hotspotsFor(partId), [partId]);

  const tabs = TAB_IDS.filter((t) => (t === "wiring" ? hasPins : t === "code" ? hasCode : t === "try" ? hasSim(partId) : true));
  const views = VIEW_IDS.filter((v) => (v === "pinout" ? hasPins : canWire));
  const [tab, setTab] = useState<TabId>(tabs.includes(initialTab) ? initialTab : "guide");
  const [view, setView] = useState<ViewId>(views.includes(initialView) ? initialView : (views[0] ?? "pinout"));

  const [conn, setConn] = useState<Record<string, string>>({});
  const [opts, setOpts] = useState<Record<string, boolean>>({});
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [armed, setArmed] = useState<string | null>(null);
  const [nudge, setNudge] = useState<string | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  const [pinned, setPinned] = useState<string | null>(null);
  const [spot, setSpot] = useState<string | null>(null);
  const [src, setSrc] = useState(0);
  const stage = useRef<HTMLDivElement>(null);

  // the web address follows the tab, so a link opens the same view and the back button does not pile up steps
  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    sp.set("tab", tab);
    if (tab === "wiring") sp.set("view", view);
    else sp.delete("view");
    window.history.replaceState(window.history.state, "", `${window.location.pathname}?${sp.toString()}`);
  }, [tab, view]);

  // ── the wiring the student is working on ──
  const result = useMemo(() => checkWiring(partId, conn as Connections, opts), [partId, conn, opts]);
  const load = useCallback((c: Connections, o: Record<string, boolean> | undefined, info: Loaded | null) => {
    const next: Record<string, string> = {};
    for (const [k, v] of Object.entries(c)) if (v) next[k] = v;
    setConn(next);
    setOpts(o ?? {});
    setLoaded(info);
    setArmed(null);
    setNudge(null);
  }, []);
  const setPin = useCallback((pinId: string, ref: string) => {
    setConn((c) => {
      const next = { ...c };
      if (ref) next[pinId] = ref;
      else delete next[pinId];
      return next;
    });
    setLoaded((l) => (l?.demo ? null : l));
    setNudge(null);
  }, []);
  const applyFix = useCallback(
    (fix: Fix) => {
      load(fix.connections, fix.options, null);
    },
    [load],
  );

  // ── the wirings the diagram can show ──
  const sources = useMemo(
    () => [
      ...plans.map((pl) => ({ id: `plan:${pl.label}`, label: `Your track: ${pl.label}`, connections: pl.connections, options: pl.options, notes: [] as string[], extra: [] as string[] })),
      ...part.wiring.map((ex) => ({ id: ex.id, label: ex.title, connections: ex.connections, options: ex.options, notes: ex.notes, extra: ex.extraParts ?? [] })),
    ],
    [plans, part],
  );
  const source = sources[Math.min(src, Math.max(0, sources.length - 1))];
  const sourceResult = useMemo(() => (source ? checkWiring(partId, source.connections, source.options) : null), [partId, source]);

  // ── what the 3D view shows ──
  const onWiring = tab === "wiring" && canWire && (view === "diagram" || view === "check");
  const checking = onWiring && view === "check";
  const viewerWiring = useMemo(() => {
    if (!onWiring) return null;
    if (view === "check") return { connections: conn as Connections, pinStatus: result.pinStatus };
    return source && sourceResult ? { connections: source.connections, pinStatus: sourceResult.pinStatus } : null;
  }, [onWiring, view, conn, result, source, sourceResult]);
  const spots = tab === "guide" ? allSpots : tab === "safety" ? allSpots.filter((h) => h.tone === "warn") : undefined;
  const pinNames = !(tab === "guide" || tab === "safety" || tab === "tracks" || tab === "try");

  const armedRef = useRef(armed);
  armedRef.current = armed;
  const onPick = useCallback(
    (p: PickedPin) => {
      if (checking) {
        if (p.on === "part") {
          setArmed((a) => (a === p.id ? null : p.id));
          setNudge(null);
        } else if (armedRef.current) {
          setPin(armedRef.current, p.id);
          setArmed(null);
        } else setNudge("Click a pin of the part first, then the ESP32 pin it goes to.");
        return;
      }
      if (p.on === "part") {
        setPinned(p.id);
        document.getElementById(rowId(p.id))?.scrollIntoView({ block: "nearest", behavior: "smooth" });
      }
    },
    [checking, setPin],
  );

  const demos = useMemo(() => (canWire ? mistakeDemos(partId, 5) : []), [partId, canWire]);
  const showDemo = (d: MistakeDemo) => {
    load(d.connections, d.options, { title: d.title, notes: [], extra: [], demo: d });
    setTab("wiring");
    setView("check");
    stage.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  const openLab = () => {
    setTab("wiring");
    setView("check");
  };

  return (
    <div>
      <Segmented label="Sections of this guide" idPrefix="studio-tab" className="w-full lg:w-fit" items={tabs.map((t) => ({ id: t, label: TAB_LABEL[t], icon: TAB_ICON[t] }))} value={tab} onChange={setTab} />
      <div className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:gap-7">
      <div ref={stage} className={cn("min-w-0 scroll-mt-20", onWiring ? "sticky top-[calc(4rem+env(safe-area-inset-top))] z-10 -mx-4 bg-bg/95 px-4 pb-2 pt-2 backdrop-blur sm:-mx-6 sm:px-6 lg:top-24 lg:mx-0 lg:self-start lg:bg-transparent lg:p-0 lg:backdrop-blur-none" : "lg:sticky lg:top-24 lg:self-start")}>
        <PartViewerLazy
          partId={partId}
          wiring={viewerWiring}
          focusPin={hover ?? pinned}
          hotspots={spots}
          activeHotspot={spot}
          onHotspot={setSpot}
          selectedPin={checking ? armed : null}
          onPinClick={onPick}
          pickBoard={onWiring}
          pinNames={pinNames}
          heightClass={onWiring ? "h-[300px] sm:h-[430px]" : "h-[360px] sm:h-[430px]"}
          className={cn("ticks plate", onWiring ? "lg:h-[470px]" : "lg:h-[560px]")}
        />
        {canWire ? (
          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs text-muted">Want to combine {part.short} with other kit parts?</span>
            <Link href={`/w/iot/workzone/bench?add=${partId}`} className={btn("ghost", "sm", "h-8 px-3 text-xs")}>
              Combine in 3D system bench
            </Link>
          </div>
        ) : null}

        {tab === "guide" && allSpots.length > 0 ? (
          <div className="mt-3">
            <p className="mb-1.5 text-sm font-bold text-soft">Parts of the {part.short}. Pick one to see it in 3D.</p>
            <ul className="flex flex-wrap gap-1.5">
              {allSpots.map((h) => (
                <li key={h.id}>
                  <button type="button" aria-pressed={spot === h.id} onClick={() => setSpot(spot === h.id ? null : h.id)} className={cn("rounded-full border px-3 py-1 text-sm font-bold transition", spot === h.id ? "border-blue bg-blue/15 text-blue-t" : h.tone === "warn" ? "border-yellow/50 text-yellow-t hover:bg-yellow/10" : "border-line text-soft hover:border-blue/60")}>
                    {h.label}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        {checking ? (
          <p className="mt-2 text-sm leading-relaxed text-muted" aria-live="polite">
            {nudge ?? "Click a pin on the part, then the ESP32 pin it goes to. Hover any ESP32 pin to read what it can do."}
          </p>
        ) : onWiring ? (
          <p className="mt-2 text-sm leading-relaxed text-muted">Hover any pin on the ESP32 to read what it can do.</p>
        ) : null}
      </div>

      <div className="min-w-0">
        <div role="tabpanel" id="studio-tab-panel" aria-labelledby={`studio-tab-${tab}`} tabIndex={-1} className="outline-none">
          {tab === "guide" ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-medium text-muted">
                  {localized ? TRANSLATION_NOTE : guideLevel === "simple" ? "Plain-English view" : "Standard technical guide"}
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  <GuideLocalePicker locale={guideLocale} onChange={setGuideLocale} />
                  {!localized ? <GuideLevelSwitch level={guideLevel} onChange={setGuideLevel} /> : null}
                </div>
              </div>
              <Panel accent="blue">
                <h2 className="font-sans text-lg font-bold">What it is</h2>
                <div className="prose-aurix mt-2" lang={guideLocale}>
                  <p>{localized ? localized.what : guideLevel === "simple" ? simple.what : part.what}</p>
                  {!localized && guideLevel === "simple" ? <p className="text-sm text-muted">{simple.comparison}</p> : null}
                </div>
              </Panel>
              <Panel accent="green">
                <h2 className="font-sans text-lg font-bold">Why we use it</h2>
                <div className="prose-aurix mt-2" lang={guideLocale}>
                  <p>{localized ? localized.why : guideLevel === "simple" ? simple.why : part.why}</p>
                </div>
              </Panel>
              {part.specs.length > 0 ? (
                <Panel>
                  <h2 className="font-sans text-lg font-bold">Key facts</h2>
                  <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
                    {part.specs.map((s) => (
                      <div key={s.label} className="contents">
                        <dt className="text-muted">{s.label}</dt>
                        <dd className="font-bold">{s.value}</dd>
                      </div>
                    ))}
                  </dl>
                </Panel>
              ) : null}

              <SectionTitle title="How to use it" />
              <ol className="grid gap-3" lang={guideLocale}>
                {(localized ? localized.how : guideLevel === "simple" ? simple.how : part.how).map((step, i) => (
                  <li key={step} className="bento-bay flex gap-4 p-4">
                    <span aria-hidden className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-blue/15 text-sm font-bold text-blue-t">
                      {i + 1}
                    </span>
                    <p className="pt-0.5 leading-relaxed text-soft">{step}</p>
                  </li>
                ))}
              </ol>

              <SectionTitle title="What to build with it">Three exercises, from easy to harder. Do them in order.</SectionTitle>
              <ol className="grid gap-3">
                {part.tryThis.map((t, i) => (
                  <li key={t.title}>
                    <Panel accent={(["green", "yellow", "red"] as const)[i % 3]}>
                      <p className="text-sm font-bold text-muted">{["Easy", "Next", "Harder"][i] ?? `Step ${i + 1}`}</p>
                      <h3 className="mt-1 font-sans text-lg font-bold leading-snug" lang={guideLocale}>
                        {localized?.taskTitles[i] ?? t.title}
                      </h3>
                      <p className="mt-2 text-sm leading-relaxed text-soft">{t.task}</p>
                      {hints[i] ? <HintLadderButton ladder={hints[i]} /> : null}
                    </Panel>
                  </li>
                ))}
              </ol>

              <PartQuizCard partId={partId} questions={quiz} teamId={teamId} savedScore={savedQuiz} />
              <AskGuidePanel partId={partId} partShort={part.short} />
            </div>
          ) : null}

          {tab === "wiring" ? (
            <div id="studio-view-panel">
              {views.length > 1 ? <Segmented label="Pinout or wiring" idPrefix="studio-view" items={views.map((v) => ({ id: v, label: VIEW_LABEL[v] }))} value={view} onChange={setView} /> : null}
              <div className={views.length > 1 ? "mt-4" : ""}>
                {view === "pinout" || !canWire ? (
                  <>
                    <p className="mb-3 text-sm leading-relaxed text-muted">{partId === "esp32" ? "Point at a row, or tap it, to mark that pin on the model." : "Point at a pin, or tap it, to mark it on the model. You can also click a pin on the model."}</p>
                    <PinList pins={part.pins} focus={hover ?? pinned} onHover={setHover} onPin={(id) => setPinned((p) => (p === id ? null : id))} />
                  </>
                ) : null}

                {view === "diagram" && canWire && source ? (
                  <div className="space-y-4">
                    {sources.length > 1 ? (
                      <div className="flex flex-wrap gap-2" role="group" aria-label="Which wiring to show">
                        {sources.map((s, i) => (
                          <button key={s.id} type="button" aria-pressed={source.id === s.id} onClick={() => setSrc(i)} className={cn("rounded-full border px-3.5 py-1.5 text-sm font-bold transition", source.id === s.id ? "border-blue bg-blue/15 text-blue-t" : "border-line text-soft hover:border-blue/60")}>
                            {s.label}
                          </button>
                        ))}
                      </div>
                    ) : null}
                    <WiringDiagram partId={partId} connections={source.connections} status={sourceResult?.pinStatus} caption={`${source.label}. The 3D view shows the same wires.`} />
                    {source.extra.length > 0 ? (
                      <Notice tone="yellow" title="You also need">
                        {source.extra.join(", ")}
                      </Notice>
                    ) : null}
                    {source.notes.length > 0 ? (
                      <ul className="list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-soft">
                        {source.notes.map((n) => (
                          <li key={n}>{n}</li>
                        ))}
                      </ul>
                    ) : null}
                    <button type="button" className={btn("soft", "md")} onClick={() => (load(source.connections, source.options, { title: source.label, notes: source.notes, extra: source.extra }), setView("check"))}>
                      Test in wiring check
                    </button>
                  </div>
                ) : null}

                {view === "check" && canWire ? (
                  <WiringLab
                    partId={partId}
                    plans={plans}
                    conn={conn}
                    opts={opts}
                    result={result}
                    loaded={loaded}
                    armed={armed}
                    onSet={(id, ref) => (setPin(id, ref), setArmed(null))}
                    onOptions={(id, on) => setOpts((o) => ({ ...o, [id]: on }))}
                    onLoad={load}
                    onClear={() => load({}, undefined, null)}
                    onApplyFix={applyFix}
                    onArm={setArmed}
                    onFocus={setHover}
                  />
                ) : null}
              </div>
              <PinQaPanel trackId={yourTrackId} />
            </div>
          ) : null}

          {tab === "try" ? <Simulator partId={partId} /> : null}

          {tab === "code" ? <CodePanel partId={partId} conn={conn as Connections} onFocus={setHover} onOpenLab={canWire ? openLab : undefined} /> : null}

          {tab === "safety" ? (
            <div className="space-y-4">
              {localized ? <Notice tone="yellow" title="Translation note">{TRANSLATION_NOTE}</Notice> : null}
              {powerChecklist.length > 0 ? <PowerUpChecklist items={powerChecklist} /> : null}
              <Panel tone="red">
                <h2 className="flex items-center gap-2 font-sans text-lg font-bold text-red-t">
                  <ShieldAlert aria-hidden className="h-5 w-5" />
                  Stay safe
                </h2>
                <ul className="mt-3 list-disc space-y-2 pl-5 leading-relaxed text-soft" lang={guideLocale}>
                  {(localized ? localized.safety : part.safety).map((s) => (
                    <li key={s}>{s}</li>
                  ))}
                </ul>
              </Panel>
              <Panel>
                <h2 className="font-sans text-lg font-bold">Mistakes to avoid</h2>
                <ul className="mt-3 divide-y divide-line" lang={guideLocale}>
                  {part.mistakes.map((m, idx) => (
                    <li key={m.mistake} className="py-3 first:pt-0 last:pb-0">
                      <p className="font-bold leading-snug">{localized?.mistakes[idx] ?? m.mistake}</p>
                      <p className="mt-1 text-sm leading-relaxed text-soft">
                        <span className="font-bold text-green-t">Fix: </span>
                        {m.fix}
                      </p>
                    </li>
                  ))}
                </ul>
              </Panel>
              {demos.length > 0 ? (
                <>
                  <SectionTitle title="See a wiring mistake in 3D">Each button wires the part wrongly on purpose. The model marks the wrong wire in red and the wiring check explains why.</SectionTitle>
                  <ul className="grid gap-3">
                    {demos.map((d) => (
                      <li key={d.id}>
                        <Panel tone={d.severity === "error" ? "red" : "yellow"}>
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="font-bold">{d.title}</p>
                            <Badge tone={d.severity === "error" ? "red" : "yellow"}>{d.severity === "error" ? "Can cause damage" : "May not work"}</Badge>
                          </div>
                          <p className="mt-1.5 text-sm leading-relaxed text-soft">{d.why}</p>
                          <button type="button" className={btn("soft", "sm", "mt-3")} onClick={() => showDemo(d)}>
                            Show it in 3D
                          </button>
                        </Panel>
                      </li>
                    ))}
                  </ul>
                </>
              ) : null}
              {partId === "hcsr04" || partId === "mq2" ? (
                <div className="bento-bay p-4">
                  <ResistorTool compact />
                </div>
              ) : null}
            </div>
          ) : null}

          {tab === "tracks" ? (
            <div className="space-y-4">
              {part.usedIn.length > 0 ? (
                <>
                  <p className="text-sm leading-relaxed text-muted">The tracks that use this part, and what it does in each.</p>
                  <ul className="grid gap-3">
                    {part.usedIn.map((u) => (
                      <li key={u.trackId} className={cn("bento-bay p-4", yourTrackId === u.trackId ? "border-blue/60" : "")}>
                        <div className="flex flex-wrap items-center gap-2">
                          <TrackChip trackId={u.trackId} />
                          {yourTrackId === u.trackId ? <Badge tone="blue">Your track</Badge> : null}
                        </div>
                        <p className="mt-2 text-sm leading-relaxed text-soft">{u.role}</p>
                      </li>
                    ))}
                  </ul>
                </>
              ) : (
                <Notice title="A shared lab item">Every team can use it from the lab desk. It is not tied to one track.</Notice>
              )}
              {plans.length > 0 ? (
                <Panel accent="blue">
                  <h2 className="font-sans text-lg font-bold">Your track&apos;s wiring for this part</h2>
                  <p className="mt-1 text-sm text-muted">The pins your track&apos;s plan uses, so no two parts share a GPIO.</p>
                  {plans.map((pl) => (
                    <div key={pl.label} className="mt-3">
                      <p className="font-bold">{pl.label}</p>
                      <ul className="mt-1.5 grid gap-1 text-sm sm:grid-cols-2">
                        {Object.entries(pl.connections)
                          .filter(([, ref]) => ref)
                          .map(([pinId, ref]) => (
                            <li key={pinId} className="flex justify-between gap-3 rounded-lg bg-fg/5 px-3 py-1.5">
                              <span className="text-soft">{part.pins.find((p) => p.id === pinId)?.label ?? pinId}</span>
                              <span className="font-bold">{pinName(ref as string)}</span>
                            </li>
                          ))}
                      </ul>
                      {canWire ? (
                        <div className="mt-3 flex flex-wrap gap-2">
                          <button type="button" className={btn("soft", "sm")} onClick={() => (load(pl.connections, pl.options, { title: `Your track's plan: ${pl.label}`, notes: [], extra: [] }), openLab())}>
                            Open wiring check
                          </button>
                          <Link href={`/w/iot/workzone/bench?add=${partId}`} className={btn("ghost", "sm")}>
                            Test in full bench
                          </Link>
                        </div>
                      ) : null}
                    </div>
                  ))}
                </Panel>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>
      </div>
    </div>
  );
}
