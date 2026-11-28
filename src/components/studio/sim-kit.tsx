"use client";
// The building blocks the "Try it" simulations share: a card, a figure, a slider, a choice, a switch and a row of readouts.

import { useEffect, useId, useState, type ReactNode } from "react";
import { cn } from "@/components/styles";

/** Seconds since the clock was switched on. It stands still while off, and for people who asked for less motion. */
export function useClock(on: boolean): number {
  const [t, setT] = useState(0);
  useEffect(() => {
    if (!on || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let raf = 0;
    let last = performance.now();
    const loop = (now: number) => {
      setT((x) => x + (now - last) / 1000);
      last = now;
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [on]);
  return t;
}

export function SimCard({ lead, children, code, note }: { lead: string; children: ReactNode; code?: string; note?: string }) {
  return (
    <div className="space-y-4">
      <p className="leading-relaxed text-soft">{lead}</p>
      <div className="space-y-5 rounded-xl border border-line bg-paper-2 p-4 sm:p-5">{children}</div>
      {code ? (
        <div>
          <p className="mb-1.5 text-xs font-medium text-muted">ESP32 snippet</p>
          <pre className="overflow-x-auto rounded-lg border border-line bg-code-surface p-3.5 font-mono text-[13px] leading-relaxed text-code-ink">
            <code>{code}</code>
          </pre>
        </div>
      ) : null}
      {note ? <p className="rounded-xl bg-yellow/12 px-3.5 py-3 text-sm leading-relaxed text-yellow-t">{note}</p> : null}
    </div>
  );
}

export function Figure({ children, label }: { children: ReactNode; label: string }) {
  return (
    <figure role="img" aria-label={label} className="stage overflow-hidden rounded-2xl border border-line p-2 sm:p-3">
      {children}
    </figure>
  );
}

export function Range({ label, value, min, max, step = 1, unit = "", onChange, hint }: { label: string; value: number; min: number; max: number; step?: number; unit?: string; onChange: (v: number) => void; hint?: string }) {
  const id = useId();
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={id} className="text-sm font-bold">
          {label}
        </label>
        <output htmlFor={id} className="font-display text-lg font-bold tabular-nums">
          {value}
          {unit}
        </output>
      </div>
      <input id={id} type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} className="mt-0.5 h-11 w-full cursor-pointer accent-blue" />
      {hint ? <p className="-mt-1 text-xs text-muted">{hint}</p> : null}
    </div>
  );
}

export function Choice<T extends string>({ label, items, value, onChange }: { label: string; items: { id: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  return (
    <div>
      <p className="mb-1.5 text-sm font-bold">{label}</p>
      <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-1.5">
        {items.map((it) => (
          <button
            key={it.id}
            type="button"
            role="radio"
            aria-checked={it.id === value}
            onClick={() => onChange(it.id)}
            className={cn("min-h-10 cursor-pointer rounded-full border px-3.5 text-sm font-bold transition", it.id === value ? "border-blue bg-blue/12 text-blue-t" : "border-line bg-panel text-muted hover:text-fg")}
          >
            {it.label}
          </button>
        ))}
      </div>
    </div>
  );
}

export function Switch({ label, on, onChange, hint }: { label: string; on: boolean; onChange: (v: boolean) => void; hint?: string }) {
  const id = useId();
  return (
    <div className="flex min-h-12 items-center justify-between gap-3 rounded-lg border border-line bg-paper-3 px-3.5 py-2">
      <div id={id}>
        <span className="block text-sm font-medium text-fg">{label}</span>
        {hint ? <span className="block text-xs text-muted">{hint}</span> : null}
      </div>
      <button
        type="button"
        role="switch"
        aria-labelledby={id}
        aria-checked={on}
        onClick={() => onChange(!on)}
        className={cn(
          "relative h-7 w-12 shrink-0 cursor-pointer rounded-full border border-line-strong transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus active:translate-y-px",
          on ? "bg-accent" : "bg-paper-2",
        )}
      >
        <span
          aria-hidden
          className={cn(
            "block h-5 w-5 translate-x-0.5 rounded-full bg-paper transition-transform duration-[var(--dur-short)] ease-[var(--ease-out)] motion-reduce:transition-none",
            on && "translate-x-5.5",
          )}
        />
      </button>
    </div>
  );
}

export type StatTone = "good" | "warn" | "bad";
const STAT_TONE: Record<StatTone, string> = { good: "text-green-t", warn: "text-yellow-t", bad: "text-red-t" };

export function Stats({ items }: { items: { label: string; value: ReactNode; tone?: StatTone }[] }) {
  return (
    <dl className="grid grid-cols-2 gap-2.5">
      {items.map((x) => (
        <div key={x.label} className="rounded-lg border border-line bg-paper-3 px-3 py-2.5">
          <dt className="text-xs font-medium text-muted">{x.label}</dt>
          <dd className={cn("font-display mt-0.5 text-lg font-bold leading-snug tabular-nums", x.tone && STAT_TONE[x.tone])}>{x.value}</dd>
        </div>
      ))}
    </dl>
  );
}
