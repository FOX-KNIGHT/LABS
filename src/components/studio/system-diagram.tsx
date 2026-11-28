"use client";
// Multi-part schematic SVG + PNG exporter using live page CSS tokens.

import { Download } from "lucide-react";
import { useId, useRef } from "react";
import { getPart } from "@/content/parts";
import { PART_SHORT } from "@/content/part-types";
import type { SystemPartInstance, SystemResult } from "@/lib/wiring/system";
import { btn } from "../styles";

const W = 760;
const ROW_H = 34;

interface WireRow {
  instanceLabel: string;
  pinLabel: string;
  boardRef: string;
  color: string;
}

const SIGNAL = ["var(--blue)", "var(--green)", "var(--yellow)", "var(--purple)"];

function colorForPin(role: string, ref: string, conflict: boolean, sigIndex: number): string {
  if (conflict) return "var(--red)";
  if (role.startsWith("power") || ref === "VIN" || ref === "3V3") return "var(--red)";
  if (role === "ground" || ref === "GND") return "var(--muted-c)";
  return SIGNAL[sigIndex % SIGNAL.length];
}

async function downloadSvgAsPng(svg: SVGSVGElement, name: string, height: number) {
  const css = getComputedStyle(document.documentElement);
  const serialized = new XMLSerializer().serializeToString(svg).replace(/var\((--[a-z0-9-]+)\)/g, (_, v: string) => css.getPropertyValue(v).trim() || "#888888");
  const blob = new Blob([serialized.replace("<svg ", `<svg width="${W}" height="${height}" `)], { type: "image/svg+xml;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image();
    await new Promise<void>((ok, fail) => {
      img.onload = () => ok();
      img.onerror = () => fail(new Error("Could not render schematic image."));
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
    const out = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, "image/png"));
    if (!out) return;
    const a = document.createElement("a");
    a.href = URL.createObjectURL(out);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function SystemDiagram({ parts, result }: { parts: SystemPartInstance[]; result: SystemResult }) {
  const id = useId();
  const svgRef = useRef<SVGSVGElement>(null);

  const conflictPins = new Set(result.findings.filter((f) => f.scope === "conflict" && f.esp32Pin).map((f) => f.esp32Pin as string));
  const rows: WireRow[] = [];
  let sigIdx = 0;

  for (const inst of parts) {
    const guide = getPart(inst.partId);
    for (const p of guide.pins) {
      const ref = inst.connections[p.id];
      if (!ref) continue;
      rows.push({
        instanceLabel: inst.label || PART_SHORT[inst.partId],
        pinLabel: p.label,
        boardRef: ref,
        color: colorForPin(p.role, ref, conflictPins.has(ref), sigIdx++),
      });
    }
  }

  if (rows.length === 0) {
    return (
      <p className="rounded-lg border border-dashed border-line px-4 py-8 text-center text-sm text-muted">
        Connect at least one wire or load a preset to render the full-system schematic.
      </p>
    );
  }

  const top = 64;
  const H = top + rows.length * ROW_H + 54;

  return (
    <figure className="m-0">
      <svg
        ref={svgRef}
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-labelledby={`${id}-t`}
        className="h-auto w-full rounded-xl border border-line"
        style={{ fontFamily: "IBM Plex Sans, ui-sans-serif, system-ui, sans-serif" }}
      >
        <title id={`${id}-t`}>{`ESP32 system schematic for ${parts.length} connected components`}</title>
        <rect width={W} height={H} style={{ fill: "var(--paper-2)" }} />
        <text x={24} y={32} fontSize={15} fontWeight={700} style={{ fill: "var(--ink)" }}>
          ESP32-WROOM system netlist ({parts.length} modules, {rows.length} wires)
        </text>

        <rect x={24} y={top - 10} width={186} height={rows.length * ROW_H + 20} rx={8} style={{ fill: "var(--paper)", stroke: "var(--rule-2)", strokeWidth: 1.5 }} />
        <rect x={W - 260} y={top - 10} width={236} height={rows.length * ROW_H + 20} rx={8} style={{ fill: "var(--paper)", stroke: "var(--rule-2)", strokeWidth: 1.5 }} />

        {rows.map((r, i) => {
          const y = top + 14 + i * ROW_H;
          return (
            <g key={`${r.instanceLabel}-${r.pinLabel}-${i}`}>
              <line x1={210} y1={y} x2={W - 260} y2={y} stroke={r.color} strokeWidth={2.5} strokeLinecap="round" />
              <circle cx={210} cy={y} r={4} fill={r.color} />
              <circle cx={W - 260} cy={y} r={4} fill={r.color} />
              <text x={38} y={y + 4} fontSize={12.5} fontWeight={700} style={{ fill: "var(--ink)", fontFamily: "JetBrains Mono Variable, ui-monospace, monospace" }}>
                {r.boardRef}
              </text>
              <text x={W - 246} y={y + 4} fontSize={12.5} fontWeight={500} style={{ fill: "var(--ink)" }}>
                {`${r.instanceLabel} - ${r.pinLabel}`}
              </text>
            </g>
          );
        })}

        <text x={24} y={H - 18} fontSize={11.5} style={{ fill: "var(--muted-c)" }}>
          Red wires carry power or have a pin conflict. Export PNG to keep at your lab desk.
        </text>
      </svg>

      <div className="mt-3 flex justify-end">
        <button type="button" className={btn("ghost", "sm")} onClick={() => svgRef.current && void downloadSvgAsPng(svgRef.current, "aurix-system-schematic.png", H)}>
          <Download aria-hidden className="h-4 w-4" />
          Download schematic PNG
        </button>
      </div>
    </figure>
  );
}
