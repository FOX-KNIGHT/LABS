"use client";
// "Check my wiring": pick the ESP32 pin for each wire of the part and see at once, on the 3D model and in plain words, what is right and what is not.
// The state lives in the part studio, so the 3D view, the starter code and the mistake gallery all use the same wiring.

import { CircleAlert, Info, MousePointerClick, RotateCcw, TriangleAlert, Wrench, X } from "lucide-react";
import { useMemo } from "react";
import { ESP32_PIN_OPTIONS, describeRef } from "@/content/esp32";
import type { Connections, Finding, PartId, PinGuide, WiringResult } from "@/content/part-types";
import { getPart } from "@/content/parts";
import { wiringPins } from "@/lib/wiring";
import { recommendedRefs, refText, suggestFix, type Fix, type MistakeDemo } from "@/lib/wiring/suggest";
import { btn, cn } from "../styles";
import { Notice, type Tone } from "../ui";

export interface LabPlan {
  label: string;
  connections: Connections;
  options?: Record<string, boolean>;
}

/** What was loaded into the wiring check, so the page can say what it is and what to look at. */
export interface Loaded {
  title: string;
  notes: string[];
  extra: string[];
  demo?: MistakeDemo;
}

const VERDICT: Record<WiringResult["verdict"], { tone: Tone; title: string; text: string }> = {
  ok: { tone: "green", title: "Your wiring looks right", text: "Every connection passes the check. Power the board and try the starter code." },
  warnings: { tone: "yellow", title: "It can work, but check these", text: "Nothing here will damage the board, but it may not behave the way you expect." },
  errors: { tone: "red", title: "Fix this before you plug in the USB cable", text: "At least one connection can damage the part or the ESP32, or stop it from working." },
  incomplete: { tone: "blue", title: "Nothing wrong so far", text: "Connect the pins that are still empty. The check runs as you go." },
};

const SEVERITY: Record<Finding["severity"], { tone: Tone; icon: typeof Info }> = {
  error: { tone: "red", icon: CircleAlert },
  warning: { tone: "yellow", icon: TriangleAlert },
  info: { tone: "blue", icon: Info },
};

const DOT = { ok: "bg-green", warn: "bg-yellow", error: "bg-red", unset: "bg-line" } as const;

export function WiringLab({
  partId,
  plans,
  conn,
  opts,
  result,
  loaded,
  armed,
  onSet,
  onOptions,
  onLoad,
  onClear,
  onApplyFix,
  onArm,
  onFocus,
}: {
  partId: PartId;
  plans: LabPlan[];
  conn: Record<string, string>;
  opts: Record<string, boolean>;
  result: WiringResult;
  loaded: Loaded | null;
  armed: string | null;
  onSet: (pinId: string, ref: string) => void;
  onOptions: (id: string, on: boolean) => void;
  onLoad: (c: Connections, o: Record<string, boolean> | undefined, info: Loaded | null) => void;
  onClear: () => void;
  onApplyFix: (fix: Fix) => void;
  onArm: (pinId: string | null) => void;
  onFocus: (pinId: string | null) => void;
}) {
  const part = getPart(partId);
  const pins = wiringPins(partId).map((id) => part.pins.find((p) => p.id === id) as PinGuide);
  const anyWire = Object.values(conn).some(Boolean);
  const verdict = VERDICT[result.verdict];
  const problems = useMemo(() => result.findings.filter((f) => !f.code.startsWith("wiring.not-connected")), [result]);
  const missing = result.findings.filter((f) => f.code.startsWith("wiring.not-connected"));
  const fixes = useMemo(() => problems.map((f) => (f.severity === "info" ? null : suggestFix(partId, conn as Connections, opts, f, plans))), [partId, conn, opts, problems, plans]);
  const optionOn = (id: string) => (id in opts ? opts[id] : !!part.wiringOptions.find((o) => o.id === id)?.default);
  const good = part.wiring[0];

  return (
    <div>
      <div className="flex flex-wrap gap-2">
        {part.wiring.map((ex) => (
          <button key={ex.id} type="button" className={btn("soft", "sm")} onClick={() => onLoad(ex.connections, ex.options, { title: ex.title, notes: ex.notes, extra: ex.extraParts ?? [] })}>
            Load: {ex.title}
          </button>
        ))}
        {plans.map((pl) => (
          <button key={pl.label} type="button" className={btn("soft", "sm")} onClick={() => onLoad(pl.connections, pl.options, { title: `Your track's plan: ${pl.label}`, notes: [], extra: [] })}>
            Your track&apos;s plan: {pl.label}
          </button>
        ))}
        <button type="button" className={btn("ghost", "sm")} onClick={onClear} disabled={!anyWire}>
          <RotateCcw aria-hidden className="h-4 w-4" />
          Clear
        </button>
      </div>

      {loaded?.demo ? (
        <Notice className="mt-3" tone={loaded.demo.severity === "error" ? "red" : "yellow"} title={`A common mistake: ${loaded.demo.title}`}>
          <p>{loaded.demo.why}</p>
          <p className="mt-1.5">
            <span className="font-bold">Fix: </span>
            {loaded.demo.fix}
          </p>
          {good ? (
            <button type="button" className={btn("soft", "sm", "mt-3")} onClick={() => onLoad(good.connections, good.options, { title: good.title, notes: good.notes, extra: good.extraParts ?? [] })}>
              Put it right
            </button>
          ) : null}
        </Notice>
      ) : loaded && (loaded.notes.length > 0 || loaded.extra.length > 0) ? (
        <Notice className="mt-3" title={loaded.title}>
          {loaded.extra.length > 0 ? (
            <p className="mb-1">
              <span className="font-bold">You also need: </span>
              {loaded.extra.join(", ")}
            </p>
          ) : null}
          {loaded.notes.length > 0 ? (
            <ul className="list-disc space-y-1 pl-5">
              {loaded.notes.map((n) => (
                <li key={n}>{n}</li>
              ))}
            </ul>
          ) : null}
        </Notice>
      ) : null}

      <ul className="bento-bay plate mt-4 divide-y divide-line px-4">
        {pins.map((p) => {
          const ref = conn[p.id] ?? "";
          const status = result.pinStatus[p.id] ?? "unset";
          const rec = recommendedRefs(partId, p.id, plans);
          const isArmed = armed === p.id;
          return (
            <li key={p.id} className={cn("grid gap-2 py-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,17rem)] sm:items-start", isArmed && "-mx-4 rounded-xl bg-blue/10 px-4 ring-2 ring-blue/60")} onMouseEnter={() => onFocus(p.id)} onMouseLeave={() => onFocus(null)}>
              <div className="min-w-0">
                <label htmlFor={`pin-${p.id}`} className="font-bold">
                  {p.label}
                </label>
                <p className="text-sm leading-snug text-muted">{p.does}</p>
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span aria-hidden className={cn("h-3 w-3 shrink-0 rounded-full", DOT[status])} />
                  <select id={`pin-${p.id}`} className="field" value={ref} onFocus={() => onFocus(p.id)} onBlur={() => onFocus(null)} onChange={(e) => onSet(p.id, e.target.value)}>
                    <option value="">Not connected</option>
                    {(["Power", "Ground", "GPIO"] as const).map((g) => (
                      <optgroup key={g} label={g === "GPIO" ? "GPIO pins" : g}>
                        {ESP32_PIN_OPTIONS.filter((o) => o.group === g).map((o) => (
                          <option key={o.ref} value={o.ref}>
                            {o.label}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                  <button type="button" onClick={() => onArm(isArmed ? null : p.id)} aria-pressed={isArmed} title="Pick this wire's pin on the 3D model" aria-label={`Pick the ${p.label} wire's pin on the 3D model`} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-line text-soft transition hover:bg-fg/10 aria-pressed:border-blue aria-pressed:bg-blue/15 aria-pressed:text-blue-t">
                    <MousePointerClick aria-hidden className="h-4 w-4" />
                  </button>
                </div>
                {rec.length > 0 ? (
                  <p className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs text-muted">
                    <span>Known to work:</span>
                    {rec.map((r) => (
                      <button key={r} type="button" onClick={() => onSet(p.id, r)} className={cn("rounded-full border px-2 py-0.5 font-bold transition", ref === r ? "border-green/60 bg-green/15 text-green-t" : "border-line text-soft hover:border-blue/60")}>
                        {refText(r)}
                      </button>
                    ))}
                  </p>
                ) : null}
                {ref ? <p className="mt-1.5 text-xs leading-relaxed text-muted">{describeRef(ref as never)}</p> : null}
              </div>
            </li>
          );
        })}
      </ul>
      {armed ? (
        <p className="mt-2 flex flex-wrap items-center gap-2 text-sm text-blue-t">
          <span className="font-bold">{part.pins.find((p) => p.id === armed)?.label} is picked.</span> Now click the ESP32 pin it goes to on the 3D model.
          <button type="button" onClick={() => onArm(null)} className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-muted hover:bg-fg/10 hover:text-fg">
            <X aria-hidden className="h-3.5 w-3.5" />
            Cancel
          </button>
        </p>
      ) : null}

      {part.wiringOptions.length > 0 ? (
        <fieldset className="bento-bay mt-4 space-y-3 p-4">
          <legend className="px-1 text-sm font-bold text-soft">Extra parts in your circuit</legend>
          {part.wiringOptions.map((o) => (
            <label key={o.id} className="flex cursor-pointer items-start gap-3">
              <input type="checkbox" className="check mt-0.5" checked={optionOn(o.id)} onChange={(e) => onOptions(o.id, e.target.checked)} />
              <span>
                <span className="block text-[15px] font-bold">{o.label}</span>
                <span className="block text-sm leading-relaxed text-muted">{o.help}</span>
              </span>
            </label>
          ))}
        </fieldset>
      ) : null}

      <div aria-live="polite" className="mt-5">
        {!anyWire ? (
          <Notice title="Pick the ESP32 pin for each wire">The check starts as soon as you choose a pin. Load a known-good wiring above and change one wire to see what breaks, or look at the common mistakes in the Safety tab.</Notice>
        ) : (
          <>
            <Notice tone={verdict.tone} title={verdict.title}>
              {verdict.text}
            </Notice>
            {problems.length > 0 ? (
              <ul className="mt-3 space-y-3">
                {problems.map((f, i) => {
                  const sev = SEVERITY[f.severity];
                  const Icon = sev.icon;
                  const fix = fixes[i];
                  return (
                    <li key={`${f.code}-${f.pinId}-${i}`}>
                      <Notice tone={sev.tone}>
                        <p className="flex items-start gap-2 font-bold text-fg">
                          <Icon aria-hidden className="mt-0.5 h-4 w-4 shrink-0" />
                          {f.title}
                        </p>
                        <p className="mt-1">{f.detail}</p>
                        {f.fix ? (
                          <p className="mt-1.5">
                            <span className="font-bold">Fix: </span>
                            {f.fix}
                          </p>
                        ) : null}
                        {fix ? (
                          <button type="button" className={btn("soft", "sm", "mt-3")} onClick={() => onApplyFix(fix)}>
                            <Wrench aria-hidden className="h-4 w-4" />
                            {fix.label}
                          </button>
                        ) : null}
                      </Notice>
                    </li>
                  );
                })}
              </ul>
            ) : null}
            {missing.length > 0 && result.verdict !== "errors" ? (
              <p className="mt-3 text-sm leading-relaxed text-muted">
                <span className="font-bold text-soft">Still to connect: </span>
                {missing.map((f) => f.title.replace(" is not connected yet", "")).join("; ")}
              </p>
            ) : null}
          </>
        )}
      </div>
    </div>
  );
}
