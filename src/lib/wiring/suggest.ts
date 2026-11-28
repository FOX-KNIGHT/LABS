// Helpers built on top of the wiring checker: pins that are known to work, one-click fixes, and "see it go wrong" examples.
// Everything here asks the checker, so the advice can never disagree with the red and amber marks on the 3D model.

import type { Connections, Esp32Ref, Finding, PartId } from "../../content/part-types";
import { ESP32_PIN_OPTIONS } from "../../content/esp32";
import { getPart } from "../../content/parts";
import { checkWiring, wiringPins } from "./index";

export interface PlanLike {
  connections: Connections;
  options?: Record<string, boolean>;
}

/** "GPIO 25 (D25)" for a GPIO, the plain name for power and ground. The name printed on the board, so a student can find the pin with a finger. */
export function pinName(ref: string): string {
  if (/^GPIO\d+$/.test(ref)) return ESP32_PIN_OPTIONS.find((o) => o.ref === ref)?.label ?? refText(ref);
  return ref;
}

/** The short name printed next to the pin on the board: "D25", "TX2", "VP". */
export function boardLabel(ref: string): string {
  const m = /\((.+)\)$/.exec(ESP32_PIN_OPTIONS.find((o) => o.ref === ref)?.label ?? "");
  return m ? m[1] : ref;
}

/** "GPIO 25" for a GPIO ref, the plain name for power and ground. */
export function refText(ref: string): string {
  return /^GPIO\d+$/.test(ref) ? ref.replace("GPIO", "GPIO ") : ref;
}

const pinLabel = (partId: PartId, pinId: string): string => getPart(partId).pins.find((p) => p.id === pinId)?.label ?? pinId;

/** ESP32 pins that are known to work for one pin of the part: the ones the guide and the track plans use. In the order they appear. */
export function recommendedRefs(partId: PartId, pinId: string, extra: PlanLike[] = []): Esp32Ref[] {
  const out: Esp32Ref[] = [];
  const add = (r: Esp32Ref | "" | undefined) => {
    if (r && !out.includes(r)) out.push(r);
  };
  for (const ex of getPart(partId).wiring) add(ex.connections[pinId]);
  for (const p of extra) add(p.connections[pinId]);
  return out;
}

type Opts = Record<string, boolean>;

function score(findings: Finding[]): number {
  return findings.reduce((n, f) => n + (f.severity === "error" ? 10 : f.severity === "warning" ? 3 : 0), 0);
}

export interface Fix {
  /** what the button says */
  label: string;
  connections: Connections;
  options: Opts;
}

/**
 * One change that removes this finding without creating a worse one: move a wire to a pin that is known to work,
 * swap two wires, or mark that an extra part (a divider) is built. Returns null when no single change does it.
 */
export function suggestFix(partId: PartId, conn: Connections, opts: Opts, finding: Finding, extra: PlanLike[] = []): Fix | null {
  const part = getPart(partId);
  const base = checkWiring(partId, conn, opts);
  const baseScore = score(base.findings);
  const gone = (findings: Finding[]) => !findings.some((f) => f.code === finding.code && f.pinId === finding.pinId);
  const pins = wiringPins(partId);
  const order = [...(finding.pinId ? [finding.pinId] : []), ...part.pins.map((p) => p.id).filter((id) => id !== finding.pinId)];

  // 1. move one wire to a pin that is known to work
  for (const pinId of order) {
    for (const ref of recommendedRefs(partId, pinId, extra)) {
      if (conn[pinId] === ref) continue;
      const trial: Connections = { ...conn, [pinId]: ref };
      const r = checkWiring(partId, trial, opts);
      if (gone(r.findings) && score(r.findings) < baseScore) return { label: `Put the ${pinLabel(partId, pinId)} wire on ${refText(ref)}`, connections: trial, options: opts };
    }
  }

  // 2. take a load-side wire off the ESP32 (the relay's COM, NO and NC never connect to it)
  for (const pinId of order) {
    if (part.pins.find((p) => p.id === pinId)?.role !== "contact" || !conn[pinId]) continue;
    const trial: Connections = { ...conn, [pinId]: "" };
    const r = checkWiring(partId, trial, opts);
    if (gone(r.findings) && score(r.findings) < baseScore) return { label: `Take the ${pinLabel(partId, pinId)} wire off the ESP32`, connections: trial, options: opts };
  }

  // 3. swap two wires (SDA and SCL, MOSI and MISO). Both wires must land on pins that are known to work.
  const wired = pins.filter((id) => conn[id]);
  const known = (pinId: string, ref: Esp32Ref | "" | undefined) => {
    const list = recommendedRefs(partId, pinId, extra);
    return list.length === 0 || (!!ref && list.includes(ref));
  };
  for (let i = 0; i < wired.length; i++) {
    for (let j = i + 1; j < wired.length; j++) {
      const [a, b] = [wired[i], wired[j]];
      if (conn[a] === conn[b] || !known(a, conn[b]) || !known(b, conn[a])) continue;
      const trial: Connections = { ...conn, [a]: conn[b], [b]: conn[a] };
      const r = checkWiring(partId, trial, opts);
      if (gone(r.findings) && score(r.findings) < baseScore) return { label: `Swap the ${pinLabel(partId, a)} and ${pinLabel(partId, b)} wires`, connections: trial, options: opts };
    }
  }

  // 4. an extra part (a divider) that is not built yet
  for (const o of part.wiringOptions) {
    const on = o.id in opts ? opts[o.id] : !!o.default;
    if (on) continue;
    const trial = { ...opts, [o.id]: true };
    const r = checkWiring(partId, conn, trial);
    if (gone(r.findings) && score(r.findings) < baseScore) return { label: `I built it: ${o.label.replace(/^I built (a |an |the )?/i, "")}`, connections: conn, options: trial };
  }
  return null;
}

// ───────────────────────── "see it go wrong" ─────────────────────────

export interface MistakeDemo {
  id: string;
  title: string;
  /** what goes wrong, in plain words */
  why: string;
  fix: string;
  severity: "error" | "warning";
  pinId: string;
  connections: Connections;
  options: Opts;
}

const FREE_GPIO: Esp32Ref[] = ["GPIO13", "GPIO18", "GPIO19", "GPIO23", "GPIO32"];

/** What kind of mistake a trial makes. The most useful kinds come first, and each kind is shown once before any repeats. */
type Kind = "divider" | "swap" | "conflict" | "contact" | "rail" | "capability" | "short" | "ground" | "signal-on-power";
const PRIORITY: Kind[] = ["divider", "swap", "rail", "conflict", "contact", "capability", "short", "ground", "signal-on-power"];

/**
 * Wrong wirings made from the guide's own known-good wiring by changing one thing, kept only when the checker
 * really flags them. Used to show a student what a mistake looks like on the model and what the check says about it.
 */
export function mistakeDemos(partId: PartId, max = 5): MistakeDemo[] {
  const part = getPart(partId);
  const ex = part.wiring[0];
  if (!ex) return [];
  const base = ex.connections;
  const baseOpts: Opts = ex.options ?? {};
  const wired = wiringPins(partId);
  const used = new Set(Object.values(base).filter(Boolean) as string[]);
  const free = FREE_GPIO.find((g) => !used.has(g)) ?? "GPIO13";

  const trials: { kind: Kind; pinId: string; connections: Connections; options: Opts }[] = [];
  const set = (kind: Kind, pinId: string, ref: Esp32Ref) => trials.push({ kind, pinId, connections: { ...base, [pinId]: ref }, options: baseOpts });

  for (const p of part.pins) {
    if (!wired.includes(p.id) || !base[p.id]) continue;
    switch (p.role) {
      case "power-3v3":
        set("rail", p.id, "VIN");
        set("short", p.id, "GND");
        break;
      case "power-5v":
        set("rail", p.id, "3V3");
        set("short", p.id, "GND");
        break;
      case "power-3v3-or-5v":
        set("short", p.id, "GND");
        break;
      case "ground":
        set("ground", p.id, "3V3");
        set("ground", p.id, free);
        break;
      case "gpio-out":
      case "pwm":
      case "spi-sck":
      case "spi-mosi":
      case "spi-ss":
      case "gpio-in-pullup":
        set("capability", p.id, "GPIO34");
        set("capability", p.id, "GPIO6");
        break;
      case "adc":
      case "adc-5v":
        set("capability", p.id, "GPIO4");
        break;
      case "gpio-in":
      case "gpio-in-5v":
      case "gpio-any":
      case "spi-miso":
      case "i2c-sda":
      case "i2c-scl":
        set("capability", p.id, "GPIO6");
        break;
      default:
        break;
    }
    if (!p.role.startsWith("power") && p.role !== "ground") set("signal-on-power", p.id, "3V3");
  }

  // a divider that was not built
  for (const o of part.wiringOptions) {
    if (baseOpts[o.id]) trials.push({ kind: "divider", pinId: "", connections: base, options: { ...baseOpts, [o.id]: false } });
  }
  // two wires swapped
  const sda = part.pins.find((p) => p.role === "i2c-sda");
  const scl = part.pins.find((p) => p.role === "i2c-scl");
  if (sda && scl && base[sda.id] && base[scl.id]) trials.push({ kind: "swap", pinId: sda.id, connections: { ...base, [sda.id]: base[scl.id], [scl.id]: base[sda.id] }, options: baseOpts });
  const miso = part.pins.find((p) => p.role === "spi-miso");
  const mosi = part.pins.find((p) => p.role === "spi-mosi");
  if (miso && mosi && base[miso.id] && base[mosi.id]) trials.push({ kind: "swap", pinId: mosi.id, connections: { ...base, [miso.id]: base[mosi.id], [mosi.id]: base[miso.id] }, options: baseOpts });
  // two signals on one pin
  const signals = part.pins.filter((p) => wired.includes(p.id) && !p.role.startsWith("power") && p.role !== "ground" && base[p.id]);
  if (signals.length >= 2) trials.push({ kind: "conflict", pinId: signals[1].id, connections: { ...base, [signals[1].id]: base[signals[0].id] }, options: baseOpts });
  // a load-side terminal wired to the ESP32
  for (const p of part.pins) if (p.role === "contact") trials.push({ kind: "contact", pinId: p.id, connections: { ...base, [p.id]: free }, options: baseOpts });

  type Candidate = MistakeDemo & { kind: Kind };
  const candidates: Candidate[] = [];
  const seen = new Set<string>();
  for (const t of trials) {
    const r = checkWiring(partId, t.connections, t.options);
    const bad = r.findings.filter((f) => f.severity !== "info");
    if (bad.length === 0 || bad.length > 3) continue; // a clean example of one mistake
    const f = bad[0];
    if (seen.has(f.code)) continue;
    seen.add(f.code);
    candidates.push({ kind: t.kind, id: "", title: f.title, why: f.detail, fix: f.fix ?? "", severity: f.severity === "error" ? "error" : "warning", pinId: f.pinId ?? t.pinId, connections: t.connections, options: t.options });
  }
  candidates.sort((a, b) => PRIORITY.indexOf(a.kind) - PRIORITY.indexOf(b.kind));

  // one of each kind first, then whatever is left
  const picked: Candidate[] = [];
  const kinds = new Set<Kind>();
  for (const c of candidates) {
    if (picked.length < max && !kinds.has(c.kind)) {
      kinds.add(c.kind);
      picked.push(c);
    }
  }
  for (const c of candidates) if (picked.length < max && !picked.includes(c)) picked.push(c);
  return picked.map(({ kind: _kind, ...d }, i) => ({ ...d, id: `${partId}-${i}` }));
}
