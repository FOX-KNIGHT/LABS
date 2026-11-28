"use client";
// A flat wiring diagram of one wiring: the ESP32 pin on the left, the pin of the part on the right, one straight wire for each.
// It is made for the breadboard: a student can read it, and save it as a picture to keep next to the board.

import { Download } from "lucide-react";
import { useId, useRef } from "react";
import type { Connections, PartId, PinGuide, PinStatus } from "@/content/part-types";
import { getPart } from "@/content/parts";
import { pinName } from "@/lib/wiring/suggest";
import { btn } from "../styles";

const W = 640;
const ROW = 52;
const BOX_Y = 44;
const BOX_L = 16;
const BOX_R = 424;
const BOX_W = 200;

const SIGNAL = ["var(--blue)", "var(--yellow)", "var(--green)", "var(--purple)"];
const STATUS: Record<PinStatus, string> = { ok: "var(--green)", warn: "var(--yellow)", error: "var(--red)", unset: "var(--muted)" };

function espText(ref: string): string {
  if (ref === "VIN") return "VIN (5 V)";
  if (ref === "3V3") return "3V3 (3.3 V)";
  return pinName(ref);
}

interface Row {
  pin: PinGuide;
  ref: string;
  color: string;
}

function rowsFor(partId: PartId, connections: Connections): Row[] {
  let k = 0;
  return getPart(partId)
    .pins.filter((p) => connections[p.id])
    .map((pin) => {
      const color = pin.role.startsWith("power") ? "var(--red)" : pin.role === "ground" ? "var(--soft)" : SIGNAL[k++ % SIGNAL.length];
      return { pin, ref: connections[pin.id] as string, color };
    });
}

/** Turns the diagram into a PNG and downloads it. The colours are read from the page, so the picture matches the theme the student sees. */
async function savePng(svg: SVGSVGElement, name: string, height: number) {
  const css = getComputedStyle(document.documentElement);
  const markup = new XMLSerializer().serializeToString(svg).replace(/var\((--[a-z0-9-]+)\)/g, (_, v: string) => css.getPropertyValue(v).trim() || "#888888");
  const url = URL.createObjectURL(new Blob([markup.replace("<svg ", `<svg width="${W}" height="${height}" `)], { type: "image/svg+xml;charset=utf-8" }));
  try {
    const img = new Image();
    await new Promise<void>((ok, fail) => {
      img.onload = () => ok();
      img.onerror = () => fail(new Error("The picture could not be made."));
      img.src = url;
    });
    const scale = 2;
    const canvas = document.createElement("canvas");
    canvas.width = W * scale;
    canvas.height = height * scale;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.scale(scale, scale);
    ctx.drawImage(img, 0, 0, W, height);
    const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, "image/png"));
    if (!blob) return;
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function WiringDiagram({ partId, connections, status, caption }: { partId: PartId; connections: Connections; status?: Record<string, PinStatus>; caption?: string }) {
  const part = getPart(partId);
  const id = useId();
  const svg = useRef<SVGSVGElement>(null);
  const rows = rowsFor(partId, connections);
  if (rows.length === 0) return <p className="rounded-xl border border-dashed border-line px-4 py-6 text-center text-sm text-muted">No wire is set yet, so there is nothing to draw.</p>;

  const boxH = 68 + rows.length * ROW;
  const H = BOX_Y + boxH + 44;
  const yAt = (i: number) => BOX_Y + 70 + i * ROW;
  const desc = rows.map((r) => `${r.pin.label} to ${espText(r.ref)}`).join(". ");
  const fileName = `aurix-${partId}-wiring.png`;

  return (
    <figure>
      <svg ref={svg} viewBox={`0 0 ${W} ${H}`} role="img" aria-labelledby={`${id}-t ${id}-d`} className="h-auto w-full rounded-2xl border border-line" style={{ fontFamily: "Lato, ui-sans-serif, system-ui, sans-serif" }}>
        <title id={`${id}-t`}>{`Wiring diagram: ${part.short} to the ESP32`}</title>
        <desc id={`${id}-d`}>{desc}</desc>
        <rect width={W} height={H} style={{ fill: "var(--bg-2)" }} />
        <text x={BOX_L} y={26} fontSize={15} fontWeight={700} style={{ fill: "var(--fg)" }}>
          {`${part.name} wired to the ESP32`}
        </text>

        {([[BOX_L, "ESP32 DevKit"], [BOX_R, part.short]] as [number, string][]).map(([x, title]) => (
          <g key={x}>
            <rect x={x} y={BOX_Y} width={BOX_W} height={boxH} rx={14} style={{ fill: "var(--panel)", stroke: "var(--line)" }} />
            <text x={x + BOX_W / 2} y={BOX_Y + 30} textAnchor="middle" fontSize={15} fontWeight={700} style={{ fill: "var(--fg)" }}>
              {title}
            </text>
          </g>
        ))}

        {rows.map((r, i) => {
          const y = yAt(i);
          const st = status?.[r.pin.id];
          const dot = st && st !== "unset" ? STATUS[st] : r.color;
          return (
            <g key={r.pin.id}>
              <line x1={BOX_L + BOX_W} y1={y} x2={BOX_R} y2={y} strokeWidth={6} strokeLinecap="round" style={{ stroke: "var(--bg)" }} />
              <line x1={BOX_L + BOX_W} y1={y} x2={BOX_R} y2={y} strokeWidth={4} strokeLinecap="round" style={{ stroke: r.color }} />
              <circle cx={BOX_L + BOX_W} cy={y} r={7} style={{ fill: dot, stroke: "var(--bg)" }} strokeWidth={2} />
              <circle cx={BOX_R} cy={y} r={7} style={{ fill: dot, stroke: "var(--bg)" }} strokeWidth={2} />
              <text x={BOX_L + BOX_W - 18} y={y + 5} textAnchor="end" fontSize={14} fontWeight={700} style={{ fill: "var(--fg)" }}>
                {espText(r.ref)}
              </text>
              <text x={BOX_R + 18} y={y + 5} fontSize={14} fontWeight={700} style={{ fill: "var(--fg)" }}>
                {r.pin.label}
              </text>
            </g>
          );
        })}

        <text x={W / 2} y={H - 16} textAnchor="middle" fontSize={12} style={{ fill: "var(--muted)" }}>
          Wire colours are only a suggestion: red for power, black for ground, any colour for signals.
        </text>
      </svg>
      <figcaption className="mt-2 flex flex-wrap items-center justify-between gap-2 text-sm text-muted">
        <span>{caption ?? "Each line is one jumper wire."}</span>
        <button type="button" className={btn("ghost", "sm")} onClick={() => svg.current && savePng(svg.current, fileName, H)}>
          <Download aria-hidden className="h-4 w-4" />
          Save as picture
        </button>
      </figcaption>
    </figure>
  );
}
