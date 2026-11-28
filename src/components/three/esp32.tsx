"use client";

import { useMemo } from "react";
import { ESP32_BOARD } from "@/content/part-types";
import { Ao, Box, Chip, Decal, Header, Led, M, PCB_TOP, Pcb, Smd, type SmdItem, type V3 } from "./primitives";
import { Sot223, Tact, UsbMicro } from "./kit";
import { printTexture, type PcbArt, type Silk } from "./pcbart";

// 30-pin ESP32 DevKit. Antenna end at -Z, USB socket at +Z. Pin rows run along Z, 15 pins per side, 2.54 mm apart.
const W = 2.8;
const L = 5.1;
const Z0 = -1.55;
const STEP = 0.254;
const ROW_X = 1.27;
const TIP = 0.62;

const side = (list: typeof ESP32_BOARD.left, x: number): [string, V3][] => list.map((p, i) => [p.id, [x, TIP, Z0 + i * STEP]]);

/** Tip of every board pin, keyed by the pin id used in part-types (GND_L, GND_R, GPIO25, 3V3 ...). */
export const ESP32_ANCHORS: Record<string, V3> = Object.fromEntries([...side(ESP32_BOARD.left, -ROW_X), ...side(ESP32_BOARD.right, ROW_X)]);

// the printed antenna is a zig-zag of tinned copper at the -Z end
const ANTENNA: Silk[] = (() => {
  const pts: [number, number][] = [];
  let x = -0.8;
  let up = true;
  pts.push([x, -2.0]);
  while (x < 0.85) {
    pts.push([x, up ? -2.46 : -2.0]);
    x += 0.2;
    pts.push([x, up ? -2.46 : -2.0]);
    up = !up;
  }
  pts.push([0.85, -2.0]);
  return pts.slice(1).map((p, i) => ({ x: pts[i][0], z: pts[i][1], to: p, lw: 0.075, color: "#d7dce6" }));
})();

const LABELS: Silk[] = [
  ...ESP32_BOARD.left.map((p, i): Silk => ({ text: p.label, x: -0.99, z: Z0 + i * STEP, size: 0.1, rot: 90, bold: true })),
  ...ESP32_BOARD.right.map((p, i): Silk => ({ text: p.label, x: 0.99, z: Z0 + i * STEP, size: 0.1, rot: -90, bold: true })),
];

const ART: PcbArt = {
  key: "esp32",
  traces: 90,
  clear: [[0, -0.95, 1.9, 2.0], [0, 2.3, 1.0, 0.9], [0, 1.2, 0.7, 0.7]],
  silk: [
    ...ANTENNA,
    ...LABELS,
    { text: "ESP32 DEVKIT V1", x: 0, z: 0.22, size: 0.13, bold: true },
    { text: "EN", x: -0.7, z: 1.8, size: 0.09, bold: true },
    { text: "BOOT", x: 0.7, z: 1.8, size: 0.09, bold: true },
    { box: [0.55, 0.55], x: 0.58, z: 0.45, lw: 0.012 },
    { box: [0.8, 0.8], x: 0, z: 1.2, lw: 0.012 },
    { text: "+", x: -0.82, z: 0.55, size: 0.12, bold: true },
  ],
};

// a handful of resistors and capacitors around the chips
const SMDS: SmdItem[] = [
  { x: 0.4, z: 1.0, kind: "c" }, { x: 0.4, z: 1.38, kind: "c" }, { x: -0.45, z: 1.0, rot: Math.PI / 2, kind: "r" }, { x: -0.45, z: 1.35, rot: Math.PI / 2, kind: "r" },
  { x: 0.82, z: 0.9, rot: Math.PI / 2, kind: "c" }, { x: 0.82, z: 1.3, rot: Math.PI / 2, kind: "r" }, { x: -0.18, z: 0.5, kind: "r" }, { x: 0.12, z: 0.7, kind: "c" },
  { x: -0.82, z: 0.9, rot: Math.PI / 2, kind: "r" }, { x: -0.82, z: 0.3, rot: Math.PI / 2, kind: "r" }, { x: 0.85, z: 0.25, rot: Math.PI / 2, kind: "c" },
  { x: -0.3, z: 1.78, kind: "r" }, { x: 0.3, z: 1.78, kind: "r" }, { x: -0.1, z: 1.78, kind: "c" },
];

const SHIELD: Silk[] = [
  { text: "ESP32", x: 0, z: -0.45, size: 0.36, bold: true },
  { text: "WROOM-32", x: 0, z: -0.08, size: 0.17, bold: true },
  { text: "FCC ID: 2AC7Z-ESPWROOM32", x: 0, z: 0.34, size: 0.075 },
  { text: "IC: 21098-ESPWROOM32", x: 0, z: 0.5, size: 0.075 },
  { box: [1.64, 1.74], x: 0, z: 0, lw: 0.015 },
];

export function Esp32Model() {
  const left = ESP32_BOARD.left.map((p) => ESP32_ANCHORS[p.id]);
  const right = ESP32_BOARD.right.map((p) => ESP32_ANCHORS[p.id]);
  const shield = useMemo(() => printTexture("esp32-shield", 1.8, 1.9, SHIELD, "#2e333d"), []);
  return (
    <group>
      <Pcb size={[W, L]} color="#14161d" art={ART} radius={0.12} />

      {/* module: metal shield with its markings, over the printed antenna */}
      <Ao pos={[0, PCB_TOP, -0.95]} size={[1.8, 1.9]} strength={0.6} />
      <Box size={[1.8, 0.26, 1.9]} pos={[0, PCB_TOP + 0.13, -0.95]} {...M.silver} rough={0.3} r={0.035} />
      <Box size={[1.7, 0.02, 1.8]} pos={[0, PCB_TOP + 0.265, -0.95]} color="#dfe3ea" metal={1} rough={0.22} r={0.01} />
      <Decal size={[1.8, 1.9]} pos={[0, PCB_TOP + 0.278, -0.95]} map={shield} />
      <Box size={[0.9, 0.025, 0.05]} pos={[0, PCB_TOP + 0.01, -1.93]} {...M.gold} r={0.01} />

      <UsbMicro pos={[0, PCB_TOP, L / 2 - 0.2]} />
      <Tact pos={[-0.7, PCB_TOP, 2.2]} scale={0.82} />
      <Tact pos={[0.7, PCB_TOP, 2.2]} scale={0.82} />
      <Chip pos={[0, PCB_TOP, 1.2]} size={[0.52, 0.09, 0.52]} text={["CP2102", "GM"]} />
      <Sot223 pos={[0.58, PCB_TOP, 0.45]} rot={Math.PI} />
      <Led pos={[-0.55, PCB_TOP, 0.55]} color="#4f8cff" />
      <Led pos={[-0.55, PCB_TOP, 0.82]} color="#ff4b3a" />
      <Smd items={SMDS} />

      <Header tips={left} base={PCB_TOP} />
      <Header tips={right} base={PCB_TOP} />
    </group>
  );
}

