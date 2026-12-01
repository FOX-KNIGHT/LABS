"use client";
// Zero-cost interactive 4-band resistor color decoder and 5 V -> 3.3 V ESP32 level-shifter divider calculator.

import { CheckCircle2, ShieldAlert } from "lucide-react";
import { useMemo, useState } from "react";
import { cn } from "../styles";
import { Badge } from "../ui";

export interface BandColor {
  id: string;
  label: string;
  digit?: number;
  mult?: number;
  tol?: string;
  swatch: string;
}

const BANDS: BandColor[] = [
  { id: "black", label: "Black (0)", digit: 0, mult: 1, swatch: "var(--dark-ink)" },
  { id: "brown", label: "Brown (1)", digit: 1, mult: 10, tol: "+/-1%", swatch: "var(--red)" },
  { id: "red", label: "Red (2)", digit: 2, mult: 100, tol: "+/-2%", swatch: "var(--red)" },
  { id: "orange", label: "Orange (3)", digit: 3, mult: 1000, swatch: "var(--yellow)" },
  { id: "yellow", label: "Yellow (4)", digit: 4, mult: 10000, swatch: "var(--yellow)" },
  { id: "green", label: "Green (5)", digit: 5, mult: 100000, tol: "+/-0.5%", swatch: "var(--green)" },
  { id: "blue", label: "Blue (6)", digit: 6, mult: 1000000, tol: "+/-0.25%", swatch: "var(--blue)" },
  { id: "violet", label: "Violet (7)", digit: 7, swatch: "var(--purple)" },
  { id: "grey", label: "Grey (8)", digit: 8, swatch: "var(--muted-c)" },
  { id: "white", label: "White (9)", digit: 9, swatch: "var(--ink)" },
  { id: "gold", label: "Gold (x0.1, +/-5%)", mult: 0.1, tol: "+/-5%", swatch: "var(--yellow-t)" },
  { id: "silver", label: "Silver (+/-10%)", mult: 0.01, tol: "+/-10%", swatch: "var(--rule-2)" },
];

export function formatOhms(ohms: number): string {
  if (ohms >= 1_000_000) return `${Number((ohms / 1_000_000).toFixed(2))} MOhm`;
  if (ohms >= 1_000) return `${Number((ohms / 1_000).toFixed(2))} kOhm`;
  return `${Number(ohms.toFixed(2))} Ohm`;
}

export function computeDividerOutput(vin: number, r1Ohms: number, r2Ohms: number): { vout: number; currentMa: number; safeForEsp32: boolean } {
  const total = r1Ohms + r2Ohms;
  if (total <= 0 || r1Ohms <= 0 || r2Ohms <= 0 || vin <= 0) return { vout: 0, currentMa: 0, safeForEsp32: false };
  const vout = vin * (r2Ohms / total);
  const currentMa = (vin / total) * 1000;
  return { vout, currentMa, safeForEsp32: vout <= 3.45 && vout >= 2.2 };
}

export function ResistorTool({ compact = false }: { compact?: boolean }) {
  const [b1, setB1] = useState("brown");
  const [b2, setB2] = useState("black");
  const [mult, setMult] = useState("red");
  const [tol, setTol] = useState("gold");

  const [r1, setR1] = useState(1000);
  const [r2, setR2] = useState(2000);

  const digits1 = BANDS.filter((b) => b.digit !== undefined && b.digit > 0);
  const digits2 = BANDS.filter((b) => b.digit !== undefined);
  const mults = BANDS.filter((b) => b.mult !== undefined);
  const tols = BANDS.filter((b) => b.tol !== undefined);

  const decoded = useMemo(() => {
    const d1 = BANDS.find((b) => b.id === b1)?.digit ?? 1;
    const d2 = BANDS.find((b) => b.id === b2)?.digit ?? 0;
    const m = BANDS.find((b) => b.id === mult)?.mult ?? 100;
    const t = BANDS.find((b) => b.id === tol)?.tol ?? "+/-5%";
    return { ohms: (d1 * 10 + d2) * m, tol: t };
  }, [b1, b2, mult, tol]);

  const divider = useMemo(() => computeDividerOutput(5.0, r1, r2), [r1, r2]);
  const colorOf = (id: string) => BANDS.find((b) => b.id === id)?.swatch ?? "var(--ink)";

  return (
    <div id="lab-tools" className={cn("bento-bay divide-y divide-line scroll-mt-24", !compact && "grid lg:grid-cols-2 lg:divide-x lg:divide-y-0")}>
      {/* 4-Band Resistor Color Decoder */}
      <div className="p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-sans text-base font-bold text-fg">4-band resistor decoder</h3>
            <p className="text-xs text-muted">Match painted rings from your kit tray before wiring.</p>
          </div>
          <span className="font-mono rounded border border-line bg-paper px-2.5 py-1 text-sm font-bold tabular-nums text-blue-t">
            {formatOhms(decoded.ohms)} <span className="text-xs font-normal text-muted">{decoded.tol}</span>
          </span>
        </div>

        <svg viewBox="0 0 320 68" className="my-4 h-16 w-full rounded-lg border border-line bg-paper p-2" role="img" aria-label={`Resistor with value ${formatOhms(decoded.ohms)}`}>
          <line x1="16" y1="34" x2="78" y2="34" stroke="var(--rule-2)" strokeWidth="4" />
          <line x1="242" y1="34" x2="304" y2="34" stroke="var(--rule-2)" strokeWidth="4" />
          <rect x="78" y="14" width="164" height="40" rx="12" fill="var(--paper-3)" stroke="var(--rule-2)" strokeWidth="1.5" />
          <rect x="102" y="15" width="14" height="38" fill={colorOf(b1)} />
          <rect x="132" y="15" width="14" height="38" fill={colorOf(b2)} />
          <rect x="162" y="15" width="14" height="38" fill={colorOf(mult)} />
          <rect x="206" y="15" width="12" height="38" fill={colorOf(tol)} />
        </svg>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <label className="text-xs text-muted">
            Band 1
            <select value={b1} onChange={(e) => setB1(e.target.value)} className="field mt-1 h-8 text-xs">
              {digits1.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.label}
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs text-muted">
            Band 2
            <select value={b2} onChange={(e) => setB2(e.target.value)} className="field mt-1 h-8 text-xs">
              {digits2.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.label}
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs text-muted">
            Multiplier
            <select value={mult} onChange={(e) => setMult(e.target.value)} className="field mt-1 h-8 text-xs">
              {mults.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.label}
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs text-muted">
            Tolerance
            <select value={tol} onChange={(e) => setTol(e.target.value)} className="field mt-1 h-8 text-xs">
              {tols.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.label}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      {/* 5 V -> 3.3 V Voltage Divider Verifier */}
      <div className="p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-sans text-base font-bold text-fg">5 V to 3.3 V divider check</h3>
            <p className="text-xs text-muted">Protects ESP32 GPIOs from 5 V ECHO or MQ-2 outputs.</p>
          </div>
          <Badge tone={divider.safeForEsp32 ? "green" : divider.vout > 3.6 ? "red" : "yellow"}>
            {divider.safeForEsp32 ? "Safe for ESP32" : divider.vout > 3.6 ? "Over-voltage" : "Too weak"}
          </Badge>
        </div>

        <div className="mt-3 flex flex-wrap gap-1.5">
          {[
            { label: "1 k + 2 k (Echo)", a: 1000, b: 2000 },
            { label: "10 k + 20 k (MQ-2)", a: 10000, b: 20000 },
            { label: "4.7 k + 10 k", a: 4700, b: 10000 },
          ].map((p) => (
            <button
              key={p.label}
              type="button"
              onClick={() => (setR1(p.a), setR2(p.b))}
              className="chip cursor-pointer transition-colors hover:border-line-strong hover:text-fg"
            >
              {p.label}
            </button>
          ))}
        </div>

        <div className="mt-3 grid grid-cols-2 gap-3">
          <label className="text-xs text-muted">
            R1 top (Sensor out to GPIO, Ohm)
            <input type="number" min={100} step={100} value={r1} onChange={(e) => setR1(Math.max(1, Number(e.target.value) || 0))} className="field font-mono mt-1 h-9 text-xs" />
          </label>
          <label className="text-xs text-muted">
            R2 bottom (GPIO to GND, Ohm)
            <input type="number" min={100} step={100} value={r2} onChange={(e) => setR2(Math.max(1, Number(e.target.value) || 0))} className="field font-mono mt-1 h-9 text-xs" />
          </label>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line bg-paper px-3 py-2 text-xs">
          <span className="flex items-center gap-1.5 font-medium text-fg">
            {divider.safeForEsp32 ? <CheckCircle2 aria-hidden className="h-4 w-4 text-green-t" /> : <ShieldAlert aria-hidden className="h-4 w-4 text-red-t" />}
            Output to GPIO: <strong className="font-mono text-sm tabular-nums">{divider.vout.toFixed(2)} V</strong>
          </span>
          <span className="font-mono tabular-nums text-muted">Current: {divider.currentMa.toFixed(2)} mA</span>
        </div>
      </div>
    </div>
  );
}
