"use client";
// Every pin of the part. Point at one, or tap it, and it is marked on the 3D model next to it.

import type { PinGuide, PinRole } from "@/content/part-types";
import { Badge, type Tone } from "../ui";
import { cn } from "../styles";

const ROLE: Record<PinRole, [string, Tone]> = {
  "power-3v3": ["3.3 V power", "red"],
  "power-5v": ["5 V power", "red"],
  "power-3v3-or-5v": ["Power, 3.3 V or 5 V", "red"],
  ground: ["Ground", "neutral"],
  "gpio-out": ["Signal from the ESP32", "blue"],
  "gpio-in": ["Signal to the ESP32", "blue"],
  "gpio-in-pullup": ["Signal to the ESP32", "blue"],
  "gpio-in-5v": ["5 V signal to the ESP32", "yellow"],
  adc: ["Analog signal", "green"],
  "adc-5v": ["5 V analog signal", "yellow"],
  pwm: ["Control signal", "blue"],
  "i2c-sda": ["I2C data", "purple"],
  "i2c-scl": ["I2C clock", "purple"],
  "spi-sck": ["SPI clock", "purple"],
  "spi-mosi": ["SPI data out", "purple"],
  "spi-miso": ["SPI data in", "purple"],
  "spi-ss": ["SPI select", "purple"],
  "gpio-any": ["Any GPIO", "blue"],
  contact: ["Load side, not the ESP32", "yellow"],
  none: ["", "neutral"],
};

export const rowId = (pinId: string) => `pin-row-${pinId}`;

export function PinList({ pins, focus, onHover, onPin }: { pins: PinGuide[]; focus: string | null; onHover: (id: string | null) => void; onPin: (id: string) => void }) {
  if (pins.length > 12) {
    // the ESP32 itself: a compact table
    return (
      <div className="overflow-x-auto rounded-2xl border border-line bg-panel shadow-card">
        <table className="tbl min-w-[520px]">
          <thead>
            <tr>
              <th>Pin</th>
              <th>What it does</th>
              <th>Connect to</th>
            </tr>
          </thead>
          <tbody onMouseLeave={() => onHover(null)}>
            {pins.map((p) => (
              <tr key={p.id} id={rowId(p.id)} tabIndex={0} onMouseEnter={() => onHover(p.id)} onFocus={() => onHover(p.id)} onBlur={() => onHover(null)} onClick={() => onPin(p.id)} className={cn("cursor-pointer outline-offset-[-2px]", focus === p.id && "bg-blue/10")}>
                <td className="whitespace-nowrap font-bold">{p.label}</td>
                <td className="text-soft">{p.does}</td>
                <td className="text-soft">{p.connectTo}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }
  return (
    <ul className="grid gap-3 sm:grid-cols-2" onMouseLeave={() => onHover(null)}>
      {pins.map((p) => {
        const [label, tone] = ROLE[p.role];
        return (
          <li
            key={p.id}
            id={rowId(p.id)}
            tabIndex={0}
            onMouseEnter={() => onHover(p.id)}
            onFocus={() => onHover(p.id)}
            onBlur={() => onHover(null)}
            onClick={() => onPin(p.id)}
            className={cn("cursor-pointer rounded-xl border bg-panel p-4 shadow-card outline-offset-2 transition", focus === p.id ? "border-blue/70 bg-blue/10 ring-1 ring-inset ring-blue/25" : "border-line hover:border-blue/50")}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-bold">{p.label}</p>
              {label ? <Badge tone={tone}>{label}</Badge> : null}
            </div>
            <p className="mt-1.5 text-sm leading-relaxed text-soft">{p.does}</p>
            <p className="mt-2 text-sm leading-relaxed">
              <span className="font-bold">Connect to: </span>
              <span className="text-soft">{p.connectTo}</span>
            </p>
            {p.note ? <p className="mt-1.5 text-sm leading-relaxed text-muted">{p.note}</p> : null}
          </li>
        );
      })}
    </ul>
  );
}
