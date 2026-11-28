"use client";
// 3D-first multi-component ESP32 usability workbench.
// Connects mounted 3D modules, interactive pin-to-pin 3D jumper routing, Wi-Fi/power toggles,
// usability finding camera fly-to, 2-way pin table sync, schematic export, and starter Arduino code.

import {
  Cable,
  CheckCircle2,
  CircleAlert,
  Cpu,
  Crosshair,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
  TriangleAlert,
  Wrench,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ESP32_PIN_OPTIONS } from "@/content/esp32";
import { getPart } from "@/content/parts";
import { ESP32_BOARD, PART_SHORT, type Esp32Ref, type PartId } from "@/content/part-types";
import { TRACKS } from "@/content/tracks";
import {
  analyzeSystem,
  autoRouteSystem,
  createBlankPartInstance,
  createTrackPreset,
  partsForBench,
  type SystemEnvironment,
  type SystemFinding,
  type SystemPartInstance,
} from "@/lib/wiring/system";
import { CopyButton } from "../forms";
import { PartThumb } from "../part-thumb";
import { btn, cn } from "../styles";
import type { ArmedPin, SystemFocusRequest } from "../three/SystemViewer3D";
import { SystemViewer3DLazy } from "../three/SystemViewer3DLazy";
import { resolveFindingFocus, solveSystemLayout } from "../three/system-layout";
import { Badge, Notice, type Tone } from "../ui";
import { SystemDiagram } from "./system-diagram";

type InspectorTab = "checks" | "modules" | "code";

const TABS: { id: InspectorTab; label: string }[] = [
  { id: "checks", label: "Usability" },
  { id: "modules", label: "Modules & pins" },
  { id: "code", label: "Netlist & sketch" },
];

const VERDICT_META: Record<"ok" | "warnings" | "errors" | "incomplete", { tone: Tone; label: string }> = {
  ok: { tone: "green", label: "Ready to wire" },
  warnings: { tone: "yellow", label: "Usability warnings" },
  errors: { tone: "red", label: "Unsafe or conflict" },
  incomplete: { tone: "blue", label: "Connect pins" },
};

export function SystemBench({
  initialParts,
  initialTrackId,
  initialTrackName,
}: {
  initialParts: SystemPartInstance[];
  initialTrackId: number | null;
  initialTrackName: string | null;
}) {
  const [parts, setParts] = useState<SystemPartInstance[]>(initialParts);
  const [env, setEnv] = useState<SystemEnvironment>({ wifiOn: true, powerSource: "usb-5v" });
  const [showBreadboard, setShowBreadboard] = useState<boolean>(initialParts.length >= 3);
  const [tab, setTab] = useState<InspectorTab>("checks");
  const [addPartId, setAddPartId] = useState<PartId>("hcsr04");
  const [selectedInstanceId, setSelectedInstanceId] = useState<string | null>(initialParts[0]?.instanceId ?? null);
  const [armedPin, setArmedPin] = useState<ArmedPin | null>(null);
  const [focusRequest, setFocusRequest] = useState<SystemFocusRequest | null>(null);
  const [selectedBusRef, setSelectedBusRef] = useState<Esp32Ref | null>(null);
  const [undoSnapshot, setUndoSnapshot] = useState<{ label: string; parts: SystemPartInstance[] } | null>(null);

  const undoTimer = useRef<number | null>(null);
  const focusCounter = useRef(0);

  const result = useMemo(() => analyzeSystem(parts, env), [parts, env]);
  const layoutPlan = useMemo(() => solveSystemLayout(parts, result, env, showBreadboard), [parts, result, env, showBreadboard]);
  const availableParts = useMemo(() => partsForBench(), []);
  const vMeta = VERDICT_META[result.verdict];

  useEffect(() => {
    return () => {
      if (undoTimer.current) window.clearTimeout(undoTimer.current);
    };
  }, []);

  const recordUndo = (label: string, snapshot: SystemPartInstance[]) => {
    setUndoSnapshot({ label, parts: snapshot });
    if (undoTimer.current) window.clearTimeout(undoTimer.current);
    undoTimer.current = window.setTimeout(() => setUndoSnapshot(null), 8000);
  };

  const addPart = () => {
    const inst = createBlankPartInstance(addPartId, parts);
    setParts((prev) => [...prev, inst]);
    setSelectedInstanceId(inst.instanceId);
    setTab("modules");
  };

  const removePart = (instanceId: string, label: string) => {
    recordUndo(`Removed ${label}`, parts);
    setParts((prev) => prev.filter((p) => p.instanceId !== instanceId));
    if (selectedInstanceId === instanceId) setSelectedInstanceId(null);
    if (armedPin?.instanceId === instanceId) setArmedPin(null);
  };

  const loadPreset = (trackId: number | "sample" | "clear") => {
    if (parts.length > 0) recordUndo("Replaced current bench", parts);
    setArmedPin(null);
    setFocusRequest(null);
    if (trackId === "clear") {
      setParts([]);
      setSelectedInstanceId(null);
      return;
    }
    if (trackId === "sample") {
      const sample = autoRouteSystem(
        [
          createBlankPartInstance("hcsr04", []),
          createBlankPartInstance("oled", []),
          createBlankPartInstance("sg90", []),
          createBlankPartInstance("buzzer", []),
        ],
        env,
      );
      setParts(sample);
      setSelectedInstanceId(sample[0]?.instanceId ?? null);
      return;
    }
    const next = createTrackPreset(trackId);
    setParts(next);
    setSelectedInstanceId(next[0]?.instanceId ?? null);
  };

  const setPin = useCallback((instanceId: string, pinId: string, ref: string) => {
    setParts((prev) =>
      prev.map((p) => (p.instanceId === instanceId ? { ...p, connections: { ...p.connections, [pinId]: ref as Esp32Ref | "" } } : p)),
    );
  }, []);

  const setOption = (instanceId: string, optId: string, value: boolean) => {
    setParts((prev) =>
      prev.map((p) => (p.instanceId === instanceId ? { ...p, options: { ...(p.options ?? {}), [optId]: value } } : p)),
    );
  };

  const applyAutoRoute = () => {
    if (parts.length === 0) return;
    recordUndo("Auto-routed safe GPIOs", parts);
    setArmedPin(null);
    setParts((prev) => autoRouteSystem(prev, env));
  };

  const handlePickPartPin = useCallback(
    (pin: { instanceId: string; pinId: string; partLabel: string; pinLabel: string }) => {
      setSelectedInstanceId(pin.instanceId);
      setArmedPin((prev) =>
        prev && prev.instanceId === pin.instanceId && prev.pinId === pin.pinId
          ? null
          : { instanceId: pin.instanceId, pinId: pin.pinId, partLabel: pin.partLabel, pinLabel: pin.pinLabel },
      );
    },
    [],
  );

  const handlePickEspPin = useCallback(
    (espRef: Esp32Ref) => {
      if (armedPin) {
        setPin(armedPin.instanceId, armedPin.pinId, espRef);
        setArmedPin(null);
        return;
      }
      setSelectedBusRef(espRef);
      const pin3d = layoutPlan.espPins.find((p) => p.espRef === espRef);
      if (pin3d) {
        setFocusRequest({
          n: ++focusCounter.current,
          point: pin3d.world,
          zoom: 0.44,
          espRef,
        });
      }
    },
    [armedPin, layoutPlan.espPins, setPin],
  );

  const focusFindingIn3D = (f: SystemFinding) => {
    const resolved = resolveFindingFocus(f, layoutPlan);
    if (resolved.instanceId) setSelectedInstanceId(resolved.instanceId);
    if (resolved.espRef) setSelectedBusRef(resolved.espRef as Esp32Ref);
    setFocusRequest({
      n: ++focusCounter.current,
      point: resolved.point,
      zoom: resolved.zoom,
      instanceId: resolved.instanceId,
      pinId: resolved.pinId,
      espRef: resolved.espRef,
    });
  };

  const errorCount = result.findings.filter((f) => f.severity === "error").length;
  const warnCount = result.findings.filter((f) => f.severity === "warning").length;

  const groupedPins = useMemo(
    () => ({
      Power: ESP32_PIN_OPTIONS.filter((o) => o.group === "Power"),
      Ground: ESP32_PIN_OPTIONS.filter((o) => o.group === "Ground"),
      GPIO: ESP32_PIN_OPTIONS.filter((o) => o.group === "GPIO"),
    }),
    [],
  );

  const severityIcon = (f: SystemFinding) => {
    if (f.severity === "error") return <CircleAlert aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-red-t" />;
    if (f.severity === "warning") return <TriangleAlert aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-yellow-t" />;
    return <CheckCircle2 aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-blue-t" />;
  };

  return (
    <div className="space-y-5">
      {/* Top command bar: mount components, load presets, toggle operating environment */}
      <div className="plate rounded-[10px] border border-line bg-paper-2 p-3.5 sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {initialTrackId ? (
              <button type="button" onClick={() => loadPreset(initialTrackId)} className={btn("soft", "sm")}>
                Track {initialTrackId}
                {initialTrackName ? `: ${initialTrackName}` : ""}
              </button>
            ) : null}
            <button type="button" onClick={() => loadPreset("sample")} className={btn("ghost", "sm")}>
              4-part starter kit
            </button>
            <select
              aria-label="Load any track preset"
              defaultValue=""
              onChange={(e) => {
                const id = Number(e.target.value);
                if (id >= 1 && id <= 6) {
                  loadPreset(id);
                  e.target.value = "";
                }
              }}
              className="field h-9 w-auto min-w-[10.5rem] text-sm"
            >
              <option value="" disabled>
                Load track 1 to 6…
              </option>
              {TRACKS.map((t) => (
                <option key={t.id} value={t.id}>
                  Track {t.id}: {t.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Choose component to mount in 3D"
              value={addPartId}
              onChange={(e) => setAddPartId(e.target.value as PartId)}
              className="field h-9 w-auto min-w-[11.5rem] text-sm"
            >
              {availableParts.map((pid) => (
                <option key={pid} value={pid}>
                  {getPart(pid).name}
                </option>
              ))}
            </select>
            <button type="button" onClick={addPart} className={btn("primary", "sm")}>
              <Plus aria-hidden className="h-4 w-4" />
              Mount part
            </button>
            <button type="button" onClick={applyAutoRoute} disabled={parts.length === 0} className={btn("soft", "sm")}>
              <Sparkles aria-hidden className="h-4 w-4" />
              Auto-route
            </button>
            <button type="button" onClick={() => loadPreset("clear")} disabled={parts.length === 0} aria-label="Clear all parts" className={btn("ghost", "sm")}>
              <RotateCcw aria-hidden className="h-4 w-4" />
              <span className="max-sm:sr-only">Clear</span>
            </button>
          </div>
        </div>

        {/* Operating constraint switches & 4-cell hardware telemetry bar */}
        <div className="mt-3.5 grid gap-3 border-t border-line pt-3.5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)] lg:items-center">
          <div className="grid gap-2.5 sm:grid-cols-2">
            <button
              type="button"
              role="switch"
              aria-checked={env.wifiOn}
              onClick={() => setEnv((prev) => ({ ...prev, wifiOn: !prev.wifiOn }))}
              className={cn(
                "plate flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-lg border px-3 py-2 text-left transition-colors",
                env.wifiOn ? "border-blue/45 bg-blue/10" : "border-line bg-paper",
              )}
            >
              <span className="min-w-0">
                <span className="block text-xs font-bold text-fg">Wi-Fi radio {env.wifiOn ? "ON" : "OFF"}</span>
                <span className="block truncate text-[11px] text-muted">{env.wifiOn ? "Blocks ADC2 analog pins" : "ADC2 pins usable offline"}</span>
              </span>
              <span className={cn("inline-flex h-5 w-9 shrink-0 items-center rounded-full border border-line-strong p-0.5 transition-colors", env.wifiOn ? "bg-accent" : "bg-paper-3")}>
                <span className={cn("h-3.5 w-3.5 rounded-full bg-paper transition-transform duration-[var(--dur-short)]", env.wifiOn ? "translate-x-4" : "translate-x-0")} />
              </span>
            </button>

            <button
              type="button"
              role="switch"
              aria-checked={env.powerSource === "external-5v"}
              onClick={() => setEnv((prev) => ({ ...prev, powerSource: prev.powerSource === "usb-5v" ? "external-5v" : "usb-5v" }))}
              className={cn(
                "plate flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-lg border px-3 py-2 text-left transition-colors",
                env.powerSource === "external-5v" ? "border-green/45 bg-green/10" : "border-line bg-paper",
              )}
            >
              <span className="min-w-0">
                <span className="block text-xs font-bold text-fg">{env.powerSource === "external-5v" ? "External 5 V rail" : "USB 5 V (500 mA)"}</span>
                <span className="block truncate text-[11px] text-muted">{env.powerSource === "external-5v" ? "Common GND servo power" : "Laptop USB current cap"}</span>
              </span>
              <span className={cn("inline-flex h-5 w-9 shrink-0 items-center rounded-full border border-line-strong p-0.5 transition-colors", env.powerSource === "external-5v" ? "bg-green" : "bg-paper-3")}>
                <span className={cn("h-3.5 w-3.5 rounded-full bg-paper transition-transform duration-[var(--dur-short)]", env.powerSource === "external-5v" ? "translate-x-4" : "translate-x-0")} />
              </span>
            </button>
          </div>

          <dl className="grid grid-cols-2 divide-y divide-line overflow-hidden rounded-lg border border-line bg-paper sm:grid-cols-4 sm:divide-x sm:divide-y-0">
            <div className="px-3 py-2">
              <dt className="text-[11px] font-medium text-muted">Verdict</dt>
              <dd className="mt-1">
                <Badge tone={vMeta.tone}>{vMeta.label}</Badge>
              </dd>
            </div>
            <div className="border-l border-line px-3 py-2 sm:border-l-0">
              <dt className="text-[11px] font-medium text-muted">GPIOs used</dt>
              <dd className="font-mono mt-0.5 text-lg font-bold tabular-nums text-fg">
                {result.usedGpios.length}
                <span className="text-xs font-normal text-muted">/{result.usableGpioCount}</span>
              </dd>
            </div>
            <div className="px-3 py-2">
              <dt className="text-[11px] font-medium text-muted">5 V current</dt>
              <dd className={cn("font-mono mt-0.5 text-lg font-bold tabular-nums", result.power.usbOverloaded ? "text-yellow-t" : "text-fg")}>
                {result.power.fiveVoltMa} <span className="text-xs font-normal text-muted">mA</span>
              </dd>
            </div>
            <div className="border-l border-line px-3 py-2 sm:border-l-0">
              <dt className="text-[11px] font-medium text-muted">3.3 V LDO</dt>
              <dd className={cn("font-mono mt-0.5 text-lg font-bold tabular-nums", result.power.regulatorOverloaded ? "text-yellow-t" : "text-fg")}>
                {result.power.threeThreeVoltMa} <span className="text-xs font-normal text-muted">mA</span>
              </dd>
            </div>
          </dl>
        </div>
      </div>

      {undoSnapshot ? (
        <div role="status" className="plate flex flex-wrap items-center justify-between gap-3 rounded-lg border border-blue/40 bg-blue/10 px-4 py-2.5 text-sm">
          <span className="text-fg">{undoSnapshot.label}.</span>
          <button
            type="button"
            className={btn("soft", "sm")}
            onClick={() => {
              setParts(undoSnapshot.parts);
              setUndoSnapshot(null);
            }}
          >
            Undo change
          </button>
        </div>
      ) : null}

      {/* Main 3D-first workbench split: interactive 3D hardware scene (7fr) + docked usability/pin drawer (5fr) */}
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
        {/* Left/primary 3D viewport */}
        <section aria-label="Interactive 3D system workspace" className="min-w-0 space-y-2.5 lg:sticky lg:top-20">
          <SystemViewer3DLazy
            plan={layoutPlan}
            armedPin={armedPin}
            selectedInstanceId={selectedInstanceId}
            focusRequest={focusRequest}
            showBreadboard={showBreadboard}
            onToggleBreadboard={() => setShowBreadboard((b) => !b)}
            onSelectPart={(id) => {
              if (id && id === selectedInstanceId && tab !== "modules") setTab("modules");
              setSelectedInstanceId(id);
            }}
            onPickPartPin={handlePickPartPin}
            onPickEspPin={handlePickEspPin}
            onDisconnectArmed={
              armedPin
                ? () => {
                    setPin(armedPin.instanceId, armedPin.pinId, "");
                    setArmedPin(null);
                  }
                : undefined
            }
            onClearArm={() => setArmedPin(null)}
            fallbackDiagram={<SystemDiagram parts={parts} result={result} />}
          />
          {parts.length === 0 ? (
            <p className="text-xs text-muted">Use Mount part or Load a track preset above to place modules around the 3D ESP32 board.</p>
          ) : (
            <p className="text-xs text-muted">
              Click any glowing pin dot on a module to arm a wire, then click any of the 30 ESP32 header pins to connect and validate usability in 3D.
            </p>
          )}
        </section>

        {/* Right docked usability and pin configuration drawer */}
        <aside aria-labelledby="bench-drawer-heading" className="min-w-0 space-y-4">
          <h2 id="bench-drawer-heading" className="sr-only">
            System usability checks and pin assignments
          </h2>

          <div role="tablist" aria-label="Bench inspector tabs" className="plate flex gap-1 overflow-x-auto rounded-[10px] border border-line bg-paper-2 p-1">
            {TABS.map((t, idx) => {
              const count = t.id === "checks" ? errorCount + warnCount : t.id === "modules" ? parts.length : undefined;
              return (
                <button
                  key={t.id}
                  role="tab"
                  type="button"
                  aria-selected={tab === t.id}
                  tabIndex={tab === t.id ? 0 : -1}
                  onClick={() => setTab(t.id)}
                  onKeyDown={(e) => {
                    const d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
                    if (!d) return;
                    e.preventDefault();
                    setTab(TABS[(idx + d + TABS.length) % TABS.length].id);
                  }}
                  className={cn(
                    "flex min-h-9 flex-1 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-md px-3 text-sm font-medium transition-colors",
                    tab === t.id ? "plate border border-line-strong bg-paper text-fg" : "border border-transparent text-muted hover:bg-paper-3 hover:text-fg",
                  )}
                >
                  {t.label}
                  {count ? (
                    <span className={cn("font-mono rounded px-1.5 py-0.5 text-[11px] tabular-nums", t.id === "checks" && errorCount > 0 ? "bg-red/20 text-red-t" : "bg-fg/10 text-muted")}>
                      {count}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>

          {tab === "checks" ? (
            <div className="plate space-y-3 rounded-[10px] border border-line bg-paper-2 p-4">
              {parts.length === 0 ? (
                <Notice tone="blue" title="Mount modules to test usability">
                  Add sensors, displays, or servos above to inspect GPIO conflicts, Wi-Fi ADC2 compatibility, and USB 5 V limits in 3D.
                </Notice>
              ) : result.findings.length === 0 ? (
                <Notice tone="green" title="All system usability checks pass">
                  Zero pin conflicts, Wi-Fi ADC1 rules satisfied, and supply current stays within margins.
                </Notice>
              ) : (
                <ul className="divide-y divide-line">
                  {result.findings.map((f) => (
                    <li key={f.id} className="py-3 first:pt-0 last:pb-0">
                      <div className="flex items-start gap-2.5">
                        {severityIcon(f)}
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="text-sm font-medium text-fg">{f.title}</p>
                            {f.esp32Pin ? <span className="font-mono rounded border border-line bg-paper-3 px-1.5 py-0.5 text-[11px] text-muted">{f.esp32Pin}</span> : null}
                          </div>
                          <p className="mt-1 text-xs leading-relaxed text-muted">{f.detail}</p>
                          {f.fix ? <p className="mt-1.5 text-xs font-medium text-soft">Fix: {f.fix}</p> : null}
                          <div className="mt-2 flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => focusFindingIn3D(f)}
                              className="inline-flex cursor-pointer items-center gap-1 rounded border border-line bg-paper px-2 py-1 text-[11px] font-medium text-blue-t transition-colors hover:border-blue/50"
                            >
                              <Crosshair aria-hidden className="h-3 w-3" />
                              Inspect in 3D
                            </button>
                            {f.autoFixLabel ? (
                              <button type="button" onClick={applyAutoRoute} className={btn("soft", "sm", "h-7 px-2.5 text-xs")}>
                                <Wrench aria-hidden className="h-3 w-3" />
                                Auto-resolve
                              </button>
                            ) : null}
                          </div>
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ) : null}

          {tab === "modules" ? (
            <div className="space-y-3">
              {parts.length === 0 ? (
                <div className="plate rounded-[10px] border border-dashed border-line-strong bg-paper-2 p-8 text-center">
                  <Cpu aria-hidden className="mx-auto h-8 w-8 text-muted" />
                  <p className="mt-3 font-medium text-fg">No components mounted</p>
                  <p className="mt-1 text-sm text-muted">Pick a component in the top bar or load a track preset to begin wiring in 3D.</p>
                </div>
              ) : (
                <ul className="space-y-3">
                  {parts.map((inst) => {
                    const guide = getPart(inst.partId);
                    const partRes = result.partResults[inst.instanceId];
                    const modLayout = layoutPlan.placed.find((m) => m.instanceId === inst.instanceId);
                    const isSelected = selectedInstanceId === inst.instanceId;
                    const badgeTone: Tone =
                      modLayout?.verdict === "errors"
                        ? "red"
                        : modLayout?.verdict === "warnings"
                          ? "yellow"
                          : modLayout?.verdict === "incomplete"
                            ? "blue"
                            : "green";
                    const badgeLabel =
                      modLayout?.verdict === "errors"
                        ? "Conflict"
                        : modLayout?.verdict === "warnings"
                          ? "Warning"
                          : modLayout?.verdict === "incomplete"
                            ? "Needs wires"
                            : "Ready";

                    return (
                      <li
                        key={inst.instanceId}
                        className={cn(
                          "plate rounded-[10px] border bg-paper-2 p-3.5 transition-colors",
                          isSelected ? "border-accent" : "border-line",
                        )}
                      >
                        <div className="flex items-start justify-between gap-2.5 border-b border-line pb-2.5">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedInstanceId(inst.instanceId);
                              if (modLayout) {
                                setFocusRequest({
                                  n: ++focusCounter.current,
                                  point: [modLayout.centerWorld[0], 0.65, modLayout.centerWorld[1]],
                                  zoom: 0.56,
                                  instanceId: inst.instanceId,
                                });
                              }
                            }}
                            className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 text-left"
                          >
                            <span className="stage block h-10 w-10 shrink-0 overflow-hidden rounded-lg border border-line p-1">
                              <PartThumb partId={inst.partId} />
                            </span>
                            <span className="min-w-0">
                              <span className="flex flex-wrap items-center gap-2">
                                <span className="truncate font-sans text-sm font-bold text-fg">{inst.label}</span>
                                <Badge tone={badgeTone}>{badgeLabel}</Badge>
                              </span>
                              <span className="block truncate text-xs text-muted">{PART_SHORT[inst.partId]}</span>
                            </span>
                          </button>

                          <button
                            type="button"
                            aria-label={`Remove ${inst.label}`}
                            onClick={() => removePart(inst.instanceId, inst.label)}
                            className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-transparent text-muted transition-colors hover:border-red/30 hover:bg-red/10 hover:text-red-t"
                          >
                            <Trash2 aria-hidden className="h-4 w-4" />
                          </button>
                        </div>

                        <div className="mt-2.5 space-y-2">
                          {guide.pins
                            .filter((p) => p.role !== "none")
                            .map((pin) => {
                              const currentRef = inst.connections[pin.id] ?? "";
                              const pStat = partRes.pinStatus[pin.id] ?? "unset";
                              const isArmed = armedPin?.instanceId === inst.instanceId && armedPin.pinId === pin.id;
                              const isClash = !!currentRef && result.findings.some((f) => f.scope === "conflict" && f.esp32Pin === currentRef);
                              return (
                                <div key={pin.id} className="grid grid-cols-[minmax(0,6.5rem)_minmax(0,1fr)_auto] items-center gap-2">
                                  <label htmlFor={`${inst.instanceId}-${pin.id}`} className="truncate text-xs font-medium text-soft" title={pin.label}>
                                    {pin.label}
                                  </label>
                                  <select
                                    id={`${inst.instanceId}-${pin.id}`}
                                    value={currentRef}
                                    onChange={(e) => setPin(inst.instanceId, pin.id, e.target.value)}
                                    className={cn(
                                      "field h-8 text-xs",
                                      isClash || pStat === "error" ? "border-red/60" : pStat === "warn" ? "border-yellow/60" : "",
                                    )}
                                  >
                                    <option value="">Not wired</option>
                                    {pin.role === "contact" ? null : (
                                      <>
                                        <optgroup label="Power">
                                          {groupedPins.Power.map((o) => (
                                            <option key={o.ref} value={o.ref}>
                                              {o.label}
                                            </option>
                                          ))}
                                        </optgroup>
                                        <optgroup label="Ground">
                                          {groupedPins.Ground.map((o) => (
                                            <option key={o.ref} value={o.ref}>
                                              {o.label}
                                            </option>
                                          ))}
                                        </optgroup>
                                        <optgroup label="GPIO">
                                          {groupedPins.GPIO.map((o) => {
                                            const claims = result.pinClaims[o.ref] ?? [];
                                            const usedByOther = claims.some((c) => c.instanceId !== inst.instanceId);
                                            return (
                                              <option key={o.ref} value={o.ref}>
                                                {o.label}
                                                {usedByOther ? ` (used: ${claims[0].label})` : o.hint ? ` (${o.hint})` : ""}
                                              </option>
                                            );
                                          })}
                                        </optgroup>
                                      </>
                                    )}
                                  </select>
                                  {pin.role !== "contact" ? (
                                    <button
                                      type="button"
                                      aria-pressed={isArmed}
                                      title={isArmed ? "Click ESP32 pin in 3D to finish wiring" : `Wire ${pin.label} in 3D`}
                                      onClick={() =>
                                        handlePickPartPin({
                                          instanceId: inst.instanceId,
                                          pinId: pin.id,
                                          partLabel: inst.label,
                                          pinLabel: pin.label,
                                        })
                                      }
                                      className={cn(
                                        "inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border transition-colors",
                                        isArmed ? "border-accent bg-accent text-accent-ink" : "border-line bg-paper text-muted hover:border-line-strong hover:text-fg",
                                      )}
                                    >
                                      <Cable aria-hidden className="h-3.5 w-3.5" />
                                    </button>
                                  ) : (
                                    <span className="w-8" />
                                  )}
                                </div>
                              );
                            })}

                          {guide.wiringOptions.length > 0 ? (
                            <div className="space-y-1.5 border-t border-line/70 pt-2">
                              {guide.wiringOptions.map((opt) => {
                                const checked = inst.options && opt.id in inst.options ? inst.options[opt.id] : !!opt.default;
                                return (
                                  <label key={opt.id} className="flex cursor-pointer items-start gap-2 text-xs leading-relaxed text-soft">
                                    <input
                                      type="checkbox"
                                      checked={checked}
                                      onChange={(e) => setOption(inst.instanceId, opt.id, e.target.checked)}
                                      className="check mt-0.5 h-4 w-4"
                                    />
                                    <span>{opt.label}</span>
                                  </label>
                                );
                              })}
                            </div>
                          ) : null}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          ) : null}

          {tab === "code" ? (
            <div className="space-y-4">
              <div className="plate rounded-[10px] border border-line bg-paper-2 p-4">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-medium text-fg">Starter Arduino sketch</p>
                  <CopyButton text={result.starterCode} label="Copy sketch" />
                </div>
                <pre className="max-h-72 overflow-auto rounded-lg border border-line bg-code-surface p-3.5 font-mono text-xs leading-relaxed text-code-ink">
                  <code>{result.starterCode}</code>
                </pre>
              </div>

              <div className="plate rounded-[10px] border border-line bg-paper-2 p-4">
                <SystemDiagram parts={parts} result={result} />
              </div>

              {/* Keyboard / screen-reader complete 30-pin bus table */}
              <div className="plate rounded-[10px] border border-line bg-paper-2 p-4">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <p className="text-sm font-medium text-fg">30-pin ESP32 bus map</p>
                  {selectedBusRef ? (
                    <button type="button" onClick={() => setSelectedBusRef(null)} className="text-xs font-medium text-blue-t hover:underline">
                      Clear focus
                    </button>
                  ) : null}
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  {([["Left pins", ESP32_BOARD.left], ["Right pins", ESP32_BOARD.right]] as const).map(([hdr, list]) => (
                    <div key={hdr} className="overflow-hidden rounded-lg border border-line bg-paper">
                      <p className="border-b border-line bg-paper-3 px-2.5 py-1.5 text-[11px] font-medium text-muted">{hdr}</p>
                      <ul className="divide-y divide-line">
                        {list.map((bp) => {
                          const claims = result.pinClaims[bp.ref] ?? [];
                          const clash = result.findings.some((f) => f.scope === "conflict" && f.esp32Pin === bp.ref);
                          return (
                            <li key={bp.id}>
                              <button
                                type="button"
                                onClick={() => handlePickEspPin(bp.ref)}
                                className={cn(
                                  "flex w-full cursor-pointer items-center justify-between gap-2 px-2.5 py-1.5 text-left text-[11px] transition-colors hover:bg-paper-2",
                                  selectedBusRef === bp.ref && "bg-accent/12",
                                )}
                              >
                                <span className="font-mono font-medium text-fg">{bp.label}</span>
                                <span className={cn("truncate", clash ? "font-medium text-red-t" : claims.length ? "text-blue-t" : "text-muted")}>
                                  {claims.length ? claims.map((c) => c.label).join(" + ") : "Free"}
                                </span>
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : null}
        </aside>
      </div>
    </div>
  );
}
