"use client";
// The sensor and module models. Units are centimetres, Y is up, every part lies flat. Each model exports the position of
// the tip of every pin (the anchors), which the wiring view uses to draw wires: do not move a pin without moving its anchor.

import * as THREE from "three";
import { useMemo } from "react";
import { Ao, Ball, Box, C, Chip, Cyl, Decal, Disc, Extrude, Header, Led, M, PCB_TOP, Pcb, Pot, Smd, Tube, roundRect, rowOf, type SmdItem, type V3 } from "./primitives";
import { Crystal, Dip4, Led5, Terminal } from "./kit";
import { netDisc, perfDisc, printTexture, type PcbArt, type Silk } from "./pcbart";
import { breadboardHalf, dhtFace, keypadLabels, ldrCell, relayTop, ribbonLines, servoLabel } from "./modtex";
import { oledScreen } from "./textures";

const TIP = 0.62;
const BLUE = "#1c5fb6";
const zip = (ids: string[], tips: V3[]): Record<string, V3> => Object.fromEntries(ids.map((id, i) => [id, tips[i]]));
/** Pin names printed beside a row of pins that runs along X. The text reads along Z. */
const nameRowX = (tips: V3[], names: string[], z: number, rot = 90, size = 0.1): Silk[] => tips.map((t, i) => ({ text: names[i], x: t[0], z, size, rot, bold: true }));
/** Pin names beside a row of pins that runs along Z. The text reads along X and starts or ends at x. */
const nameRowZ = (tips: V3[], names: string[], x: number, align: CanvasTextAlign, size = 0.1): Silk[] => tips.map((t, i) => ({ text: names[i], x, z: t[2], size, bold: true, align }));

/** A short row of header pins with a black cap over `cap` of them: the jumper that picks a mode on a module. Pins run along X. */
function JumperBlock({ pos, n = 3, cap = 2 }: { pos: V3; n?: number; cap?: number }) {
  const tips = rowOf(n, [0, 0], "x", 0.5);
  return (
    <group position={pos}>
      <Header tips={tips} base={PCB_TOP} />
      <Box size={[0.254 * cap - 0.02, 0.3, 0.27]} pos={[tips[0][0] + (cap - 1) * 0.127, PCB_TOP + 0.4, 0]} color="#15171c" rough={0.45} coat={0.3} r={0.03} />
    </group>
  );
}

/** A 5 mm LED lying on its side, its lens pointing +X over the edge of the board. `pos` is the centre of its back. */
function LedSide({ pos, color, clear = false }: { pos: V3; color: string; clear?: boolean }) {
  return (
    <group position={pos}>
      <Led5 pos={[0, 0, 0]} rot={[0, 0, -Math.PI / 2]} color={color} clear={clear} legs={false} />
      {[-0.08, 0.08].map((dz) => (
        <Box key={dz} size={[0.034, 0.34, 0.034]} pos={[-0.02, -0.15, dz]} {...M.steel} rough={0.3} r={0.004} />
      ))}
    </group>
  );
}

// ───────────── HC-SR04 ultrasonic ranger ─────────────
const HC_TIPS = rowOf(4, [0, 0.82], "x", TIP);
export const HCSR04_ANCHORS = zip(["VCC", "TRIG", "ECHO", "GND"], HC_TIPS);

const HC_ART: PcbArt = {
  key: "hcsr04",
  traces: 44,
  clear: [[-1.15, -0.05, 1.7, 1.7], [1.15, -0.05, 1.7, 1.7], [0, -0.55, 0.7, 0.4], [0, 0.12, 0.7, 0.4]],
  silk: [
    ...nameRowX(HC_TIPS, ["VCC", "TRIG", "ECHO", "GND"], 0.52),
    { text: "T", x: -1.15, z: 0.91, size: 0.14, bold: true },
    { text: "R", x: 1.15, z: 0.91, size: 0.14, bold: true },
    { ring: 0.87, x: -1.15, z: -0.05, lw: 0.016 },
    { ring: 0.87, x: 1.15, z: -0.05, lw: 0.016 },
  ],
};
const HC_SMD: SmdItem[] = [
  { x: -0.22, z: -0.28, rot: Math.PI / 2, kind: "r" }, { x: 0.22, z: -0.28, rot: Math.PI / 2, kind: "c" },
  { x: -2.1, z: -0.5, rot: Math.PI / 2, kind: "c" }, { x: -2.1, z: 0.35, rot: Math.PI / 2, kind: "r" }, { x: 2.1, z: -0.5, rot: Math.PI / 2, kind: "r" }, { x: 2.1, z: 0.35, rot: Math.PI / 2, kind: "c" },
];

/** An ultrasonic transducer: an aluminium can with a perforated grille set into its face. */
function Transducer({ pos }: { pos: V3 }) {
  const grille = useMemo(() => perfDisc(), []);
  return (
    <group position={pos}>
      <Ao pos={[0, 0, 0]} size={[1.64, 1.64]} strength={0.75} />
      <Cyl r={0.83} h={0.08} pos={[0, 0.04, 0]} {...M.silver} rough={0.42} seg={56} bevel={0.02} />
      <Cyl r={0.8} h={1.15} pos={[0, 0.575, 0]} {...M.silver} rough={0.3} seg={56} bevel={0.05} />
      <Cyl r={0.715} h={0.012} pos={[0, 1.153, 0]} color="#0c0e12" rough={0.7} seg={56} bevel={0} />
      <Disc r={0.67} pos={[0, 1.16, 0]} map={grille} rough={0.38} metal={0.4} />
    </group>
  );
}

export function Hcsr04Model() {
  return (
    <group>
      <Pcb size={[4.5, 2.0]} color={BLUE} art={HC_ART} radius={0.1} />
      <Transducer pos={[-1.15, PCB_TOP, -0.05]} />
      <Transducer pos={[1.15, PCB_TOP, -0.05]} />
      <Crystal pos={[0, PCB_TOP, -0.55]} />
      <Chip pos={[0, PCB_TOP, 0.12]} size={[0.62, 0.1, 0.3]} text={["LM324"]} leads={7} />
      <Smd items={HC_SMD} />
      <Header tips={HC_TIPS} base={PCB_TOP} />
    </group>
  );
}

// ───────────── IR obstacle sensor (FC-51 style), pins on the -X end ─────────────
const IR_TIPS = rowOf(3, [-1.38, 0], "z", TIP);
export const IR_ANCHORS = zip(["VCC", "GND", "OUT"], IR_TIPS);
const IR_ART: PcbArt = {
  key: "ir",
  traces: 26,
  clear: [[0.05, 0.05, 0.9, 0.9], [-0.68, 0.4, 0.7, 0.5], [1.3, 0, 0.9, 1.3]],
  silk: [
    ...nameRowZ(IR_TIPS, ["VCC", "GND", "OUT"], -1.2, "left"),
    { text: "FC-51", x: 0.5, z: -0.52, size: 0.12, bold: true },
    { ring: 0.46, x: 0.05, z: 0.05, lw: 0.012 },
  ],
};
const IR_SMD: SmdItem[] = [
  { x: -0.2, z: 0.55, kind: "r" }, { x: 0.8, z: 0.5, rot: Math.PI / 2, kind: "r" }, { x: 0.8, z: -0.5, rot: Math.PI / 2, kind: "c" }, { x: -1.0, z: -0.52, rot: Math.PI / 2, kind: "r" }, { x: 0.5, z: 0.52, kind: "c" },
];

export function IrModel() {
  return (
    <group>
      <Pcb size={[3.2, 1.4]} color={BLUE} art={IR_ART} radius={0.1} holes={[[-1.3, 0.58]]} />
      <Pot pos={[0.05, PCB_TOP, 0.05]} />
      <Chip pos={[-0.68, PCB_TOP, 0.4]} size={[0.5, 0.14, 0.39]} text={["LM393"]} leads={4} />
      <Led pos={[-0.7, PCB_TOP, -0.45]} color={C.red} />
      <Led pos={[-0.35, PCB_TOP, -0.45]} color={C.green} />
      <LedSide pos={[1.15, PCB_TOP + 0.3, -0.38]} color="#e9f2f5" clear />
      <LedSide pos={[1.15, PCB_TOP + 0.3, 0.38]} color="#2a1c33" />
      <Smd items={IR_SMD} />
      <Header tips={IR_TIPS} base={PCB_TOP} />
    </group>
  );
}

// ───────────── SG90 servo: three wires to a 3-hole connector at the -X end ─────────────
const SG_Z = [-0.254, 0, 0.254];
const SG_END = -4.45;
export const SG90_ANCHORS: Record<string, V3> = { SIG: [SG_END, 0.32, SG_Z[0]], VCC: [SG_END, 0.32, SG_Z[1]], GND: [SG_END, 0.32, SG_Z[2]] };
const SG_BLUE = "#2e6bd0";
const SG_WIRES = ([["#f08a24", SG_Z[0]], ["#d63a30", SG_Z[1]], ["#6b4426", SG_Z[2]]] as [string, number][]).map(([col, z]) => ({
  col,
  pts: [[-1.12, 0.62, z * 0.4], [-1.7, 0.5, z * 0.7], [-2.7, 0.33, z], [-3.6, 0.32, z]] as V3[],
}));

/** The double-arm horn: a hub and two tapered arms, hulled by hand. */
function hornOutline(): THREE.Shape {
  const R = 0.42;
  const r = 0.14;
  const d = 1.0;
  const a = Math.acos((R - r) / d);
  const s = new THREE.Shape();
  s.absarc(d, 0, r, -a, a, false);
  s.absarc(0, 0, R, a, Math.PI - a, false);
  s.absarc(-d, 0, r, Math.PI - a, Math.PI + a, false);
  s.absarc(0, 0, R, Math.PI + a, 2 * Math.PI - a, false);
  for (const x of [-0.84, -0.62, 0.62, 0.84]) {
    const p = new THREE.Path();
    p.absarc(x, 0, 0.045, 0, Math.PI * 2, true);
    s.holes.push(p);
  }
  return s;
}

export function Sg90Model() {
  const label = useMemo(() => servoLabel(), []);
  return (
    <group>
      <Ao pos={[0, 0, 0]} size={[2.3, 1.2]} strength={0.7} />
      {/* case, mounting flange with its two holes, and the gear housing on top */}
      <Box size={[2.28, 1.5, 1.18]} pos={[0, 0.75, 0]} color={SG_BLUE} rough={0.42} coat={0.45} r={0.07} />
      <Extrude id="sg-flange" outline={() => roundRect(3.3, 1.18, 0.1, [{ x: -1.4, z: 0, r: 0.1 }, { x: 1.4, z: 0, r: 0.1 }])} depth={0.2} bevel={0.02} pos={[0, 1.45, 0]} color={SG_BLUE} rough={0.42} coat={0.45} />
      <Box size={[2.28, 0.5, 1.18]} pos={[0, 1.9, 0]} color={SG_BLUE} rough={0.42} coat={0.45} r={0.07} />
      <Cyl r={0.56} h={0.26} pos={[0.55, 2.28, 0]} color={SG_BLUE} rough={0.4} coat={0.5} bevel={0.03} seg={48} />
      <Cyl r={0.36} h={0.18} pos={[-0.35, 2.24, 0]} color={SG_BLUE} rough={0.4} coat={0.5} bevel={0.03} seg={40} />
      {/* output shaft, horn and its screw */}
      <Cyl r={0.26} h={0.24} pos={[0.55, 2.5, 0]} color="#f1efe8" rough={0.5} bevel={0.02} seg={32} />
      <Extrude id="sg-horn" outline={hornOutline} depth={0.12} bevel={0.012} pos={[0.55, 2.62, 0]} color="#f1efe8" rough={0.42} coat={0.35} />
      <Cyl r={0.11} h={0.07} pos={[0.55, 2.775, 0]} {...M.silver} rough={0.35} seg={24} bevel={0.02} />
      <Box size={[0.13, 0.012, 0.025]} pos={[0.55, 2.815, 0]} color="#2a2d33" r={0.004} />
      <Box size={[0.025, 0.012, 0.13]} pos={[0.55, 2.815, 0]} color="#2a2d33" r={0.004} />
      {/* sticker on the side */}
      <Decal size={[1.8, 0.9]} pos={[-0.18, 0.78, 0.592]} rot={[0, 0, 0]} map={label} />
      {/* cable and its three-way connector */}
      <Box size={[0.22, 0.36, 0.5]} pos={[-1.2, 0.6, 0]} color={SG_BLUE} rough={0.5} r={0.06} />
      {SG_WIRES.map((w) => (
        <Tube key={w.col} r={0.07} color={w.col} points={w.pts} seg={24} />
      ))}
      <group position={[SG_END + 0.5, 0.32, 0]}>
        <Box size={[1.0, 0.56, 0.95]} color="#101114" rough={0.5} coat={0.25} r={0.05} />
        <Box size={[0.42, 0.07, 0.34]} pos={[0.08, 0.3, 0]} color="#101114" rough={0.5} coat={0.25} r={0.02} />
        {SG_Z.map((z) => (
          <group key={z}>
            <Box size={[0.03, 0.17, 0.17]} pos={[-0.5, 0, z]} color="#000000" rough={0.9} r={0.01} />
            <Box size={[0.02, 0.07, 0.07]} pos={[-0.49, 0, z]} {...M.gold} r={0.005} />
          </group>
        ))}
      </group>
    </group>
  );
}

// ───────────── buzzer: legs hang below the body ─────────────
export const BUZZER_ANCHORS: Record<string, V3> = { POS: [-0.38, 0.16, 0], NEG: [0.38, 0.42, 0] };
const BUZZ_TOP: Silk[] = [
  { ring: 0.13, x: 0, z: 0, fill: true, color: "#000000" },
  { ring: 0.21, x: 0, z: 0, lw: 0.014, color: "#4a4e58" },
  { text: "+", x: -0.43, z: 0, size: 0.24, bold: true },
];

export function BuzzerModel() {
  const top = useMemo(() => printTexture("buzzer-top", 1.2, 1.2, BUZZ_TOP, "#f4f4ef", 220), []);
  return (
    <group>
      <Cyl r={0.62} h={0.95} pos={[0, 1.375, 0]} color="#17191e" rough={0.36} coat={0.4} bevel={0.07} seg={56} />
      <Cyl r={0.6} h={0.05} pos={[0, 0.925, 0]} color="#0b0c0f" rough={0.7} seg={56} bevel={0.01} />
      <Decal size={[1.2, 1.2]} pos={[0, 1.853, 0]} map={top} />
      <Cyl r={0.03} h={0.95} pos={[-0.38, 0.475, 0]} {...M.silver} rough={0.3} seg={10} bevel={0} />
      <Cyl r={0.03} h={0.6} pos={[0.38, 0.65, 0]} {...M.silver} rough={0.3} seg={10} bevel={0} />
    </group>
  );
}

// ───────────── RC522 RFID reader ─────────────
const RC_ORDER = ["SDA", "SCK", "MOSI", "MISO", "IRQ", "GND", "RST", "3V3"];
const RC_TIPS = rowOf(8, [0, 2.7], "x", TIP);
export const RC522_ANCHORS = zip(RC_ORDER, RC_TIPS);
const COIL: Silk[] = [0, 1, 2, 3].map((i) => ({ box: [3.2 - i * 0.2, 3.45 - i * 0.2] as [number, number], x: 0, z: -0.975, r: 0.3 - i * 0.04, lw: 0.07, color: "#e2dcc4" }));
const RC_ART: PcbArt = {
  key: "rc522",
  traces: 60,
  clear: [[0, -0.975, 3.4, 3.6], [0.55, 1.6, 0.7, 0.7], [-0.75, 1.6, 0.7, 0.45]],
  silk: [
    ...COIL,
    ...nameRowX(RC_TIPS, ["SDA", "SCK", "MOSI", "MISO", "IRQ", "GND", "RST", "3.3V"], 2.27, 90, 0.1),
    { text: "RFID-RC522", x: 0, z: 1.0, size: 0.17, bold: true },
    { box: [0.62, 0.62], x: 0.55, z: 1.6, lw: 0.012 },
    { text: "13.56MHz", x: 0, z: 2.0, size: 0.1, bold: true },
  ],
};
const RC_SMD: SmdItem[] = [
  { x: 0.0, z: 1.3, kind: "c" }, { x: -0.25, z: 1.95, kind: "r" }, { x: 0.95, z: 1.15, rot: Math.PI / 2, kind: "c" }, { x: 1.25, z: 1.9, kind: "r" }, { x: -1.4, z: 1.3, rot: Math.PI / 2, kind: "r" },
  { x: -1.4, z: 1.75, rot: Math.PI / 2, kind: "c" }, { x: 1.6, z: 1.45, rot: Math.PI / 2, kind: "c" }, { x: -1.15, z: 1.95, kind: "r" }, { x: 0.4, z: 2.0, kind: "r" }, { x: 0.85, z: 2.02, kind: "c" },
  { x: -0.2, z: 1.2, kind: "d" }, { x: 1.0, z: 1.55, rot: Math.PI / 2, kind: "r" },
];

export function Rc522Model() {
  return (
    <group>
      <Pcb size={[4.0, 6.0]} color="#1e5db2" art={RC_ART} radius={0.14} />
      <Chip pos={[0.55, PCB_TOP, 1.6]} size={[0.52, 0.07, 0.52]} text={["MFRC", "522"]} />
      <Crystal pos={[-0.75, PCB_TOP, 1.6]} length={0.48} />
      <Smd items={RC_SMD} />
      <Header tips={RC_TIPS} base={PCB_TOP} />
    </group>
  );
}

// ───────────── 4x4 keypad: ribbon leads to an 8-pin header at +Z ─────────────
const KP_TIPS = rowOf(8, [0, 6.15], "x", 0.6);
export const KEYPAD_ANCHORS = zip(["R1", "R2", "R3", "R4", "C1", "C2", "C3", "C4"], KP_TIPS);
const KP_KEYS = Array.from({ length: 16 }, (_, i) => ({ x: ((i % 4) - 1.5) * 1.675, z: (Math.floor(i / 4) - 1.5) * 1.675, col: i % 4 === 3 ? "#343a49" : "#444b5d" }));

export function KeypadModel() {
  const labels = useMemo(() => keypadLabels(), []);
  const ribbon = useMemo(() => ribbonLines(), []);
  return (
    <group>
      <Ao pos={[0, 0, 0]} size={[6.9, 6.9]} strength={0.5} />
      <Box size={[6.9, 0.3, 6.9]} pos={[0, 0.15, 0]} color="#1e2129" rough={0.5} coat={0.25} r={0.14} />
      <Box size={[2.3, 0.05, 3.1]} pos={[0, 0.1, 4.9]} color="#c18f3a" rough={0.4} coat={0.4} r={0.015} />
      <Decal size={[2.3, 3.1]} pos={[0, 0.1265, 4.9]} map={ribbon} />
      {KP_KEYS.map((k, i) => (
        <Box key={i} size={[1.35, 0.1, 1.35]} pos={[k.x, 0.35, k.z]} color={k.col} rough={0.38} coat={0.5} r={0.12} />
      ))}
      <Decal size={[6.7, 6.7]} pos={[0, 0.4025, 0]} map={labels} />
      <Header tips={KP_TIPS} base={0.125} />
    </group>
  );
}

// ───────────── PIR motion sensor ─────────────
const PIR_TIPS = rowOf(3, [0, 1.05], "x", TIP);
export const PIR_ANCHORS = zip(["VCC", "OUT", "GND"], PIR_TIPS);
const PIR_ART: PcbArt = {
  key: "pir",
  traces: 40,
  clear: [[0, -0.2, 2.3, 2.3], [-1.2, 0.95, 0.9, 0.9], [1.2, 0.95, 0.9, 0.9], [1.2, -0.85, 0.5, 0.9]],
  silk: [
    { text: "SENS", x: -1.2, z: 0.5, size: 0.1, bold: true },
    { text: "TIME", x: 1.2, z: 0.5, size: 0.1, bold: true },
    { text: "H", x: 1.2, z: -0.28, size: 0.09, bold: true },
    { text: "L", x: 1.2, z: -1.35, size: 0.09, bold: true },
  ],
};

export function PirModel() {
  return (
    <group>
      <Pcb size={[3.2, 2.7]} color={C.pcbGreen} pos={[0, 0, -0.15]} art={PIR_ART} radius={0.1} />
      <group position={[0, PCB_TOP, -0.35]}>
        <Ao pos={[0, 0, 0]} size={[2.2, 2.2]} strength={0.6} />
        <Cyl r={1.1} h={0.16} pos={[0, 0.08, 0]} {...M.silver} rough={0.35} seg={56} bevel={0.03} />
        <Cyl r={1.06} h={0.1} pos={[0, 0.2, 0]} color="#e7e5dc" rough={0.45} seg={56} bevel={0.02} />
        <Ball r={1.03} half pos={[0, 0.24, 0]} facets={[16, 5]} flat color="#f6f4ee" rough={0.38} coat={0.55} />
      </group>
      <Pot pos={[-1.2, PCB_TOP, 0.85]} color={C.orange} rot={0.4} />
      <Pot pos={[1.2, PCB_TOP, 0.85]} color={C.orange} rot={-0.4} />
      <JumperBlock pos={[1.2, 0, -0.78]} n={3} cap={2} />
      <Header tips={PIR_TIPS} base={PCB_TOP} />
    </group>
  );
}

// ───────────── DHT11 (3-pin module) ─────────────
const DHT_TIPS = rowOf(3, [0, 0.8], "x", TIP);
export const DHT11_ANCHORS = zip(["VCC", "DATA", "GND"], DHT_TIPS);
const DHT_ART: PcbArt = {
  key: "dht11",
  traces: 14,
  clear: [[0, -0.4, 1.7, 0.7]],
  silk: [...nameRowX(DHT_TIPS, ["VCC", "DATA", "GND"], 0.5), { text: "DHT11", x: 0.55, z: 0.15, size: 0.1, bold: true }],
};
const DHT_SMD: SmdItem[] = [{ x: 0.62, z: 0.42, rot: Math.PI / 2, kind: "r" }, { x: 0.9, z: 0.42, rot: Math.PI / 2, kind: "c" }];

export function Dht11Model() {
  const face = useMemo(() => dhtFace(), []);
  return (
    <group>
      <Pcb size={[2.2, 2.0]} color={BLUE} art={DHT_ART} radius={0.1} />
      <Ao pos={[0, PCB_TOP, -0.4]} size={[1.55, 0.55]} strength={0.6} />
      <Box size={[1.55, 2.0, 0.55]} pos={[0, PCB_TOP + 1.0, -0.4]} color="#2a6fd0" rough={0.4} coat={0.55} r={0.07} />
      <Decal size={[1.4, 1.8]} pos={[0, PCB_TOP + 1.0, -0.4 + 0.278]} rot={[0, 0, 0]} map={face} />
      <Led pos={[-0.62, PCB_TOP, 0.42]} color={C.red} />
      <Smd items={DHT_SMD} />
      <Header tips={DHT_TIPS} base={PCB_TOP} />
    </group>
  );
}

// ───────────── LDR module (LM393), pins on the +X end ─────────────
const LDR_TIPS = rowOf(4, [1.45, 0], "z", TIP);
export const LDR_ANCHORS = zip(["VCC", "GND", "DO", "AO"], LDR_TIPS);
const LDR_ART: PcbArt = {
  key: "ldr",
  traces: 26,
  clear: [[-1.2, 0, 1.0, 1.0], [-0.35, 0, 0.9, 0.9], [0.4, -0.35, 0.6, 0.5]],
  silk: [...nameRowZ(LDR_TIPS, ["VCC", "GND", "DO", "AO"], 1.27, "right"), { text: "LDR", x: -1.2, z: 0.58, size: 0.1, bold: true }, { text: "LM393", x: 0.5, z: -0.62, size: 0.08, bold: true }],
};
const LDR_SMD: SmdItem[] = [{ x: 0.95, z: 0.55, rot: Math.PI / 2, kind: "r" }, { x: 0.15, z: 0.58, kind: "c" }, { x: 0.78, z: -0.52, rot: Math.PI / 2, kind: "r" }, { x: -0.75, z: 0.5, rot: Math.PI / 2, kind: "c" }];

export function LdrModel() {
  const cell = useMemo(() => ldrCell(), []);
  return (
    <group>
      <Pcb size={[3.2, 1.4]} color={BLUE} art={LDR_ART} radius={0.1} holes={[[-1.45, 0.52]]} />
      <Ao pos={[-1.2, PCB_TOP, 0]} size={[0.7, 0.7]} strength={0.6} />
      {[-0.12, 0.12].map((z) => (
        <Cyl key={z} r={0.03} h={0.5} pos={[-1.2, PCB_TOP + 0.25, z]} {...M.silver} rough={0.3} seg={10} bevel={0} />
      ))}
      <Cyl r={0.34} h={0.12} pos={[-1.2, PCB_TOP + 0.56, 0]} {...M.silver} rough={0.35} seg={40} bevel={0.03} />
      <Disc r={0.3} pos={[-1.2, PCB_TOP + 0.622, 0]} map={cell} rough={0.3} />
      <Pot pos={[-0.35, PCB_TOP, 0]} />
      <Chip pos={[0.4, PCB_TOP, -0.35]} size={[0.5, 0.14, 0.39]} text={["LM393"]} leads={4} />
      <Led pos={[0.4, PCB_TOP, 0.45]} color={C.red} />
      <Led pos={[0.75, PCB_TOP, 0.45]} color={C.green} />
      <Smd items={LDR_SMD} />
      <Header tips={LDR_TIPS} base={PCB_TOP} />
    </group>
  );
}

// ───────────── MQ-2 gas sensor module, pins on the -X end ─────────────
const MQ_TIPS = rowOf(4, [-1.55, 0], "z", TIP);
export const MQ2_ANCHORS = zip(["VCC", "GND", "DO", "AO"], MQ_TIPS);
const MQ_ART: PcbArt = {
  key: "mq2",
  traces: 32,
  clear: [[-0.15, 0, 1.9, 1.9], [0.98, -0.5, 0.9, 0.9], [1.0, 0.5, 0.6, 0.5]],
  silk: [...nameRowZ(MQ_TIPS, ["VCC", "GND", "DO", "AO"], -1.36, "left"), { text: "MQ-2", x: 1.1, z: 0.0, size: 0.12, bold: true }],
};
const MQ_SMD: SmdItem[] = [{ x: 1.4, z: 0.12, rot: Math.PI / 2, kind: "r" }, { x: 0.75, z: 0.12, rot: Math.PI / 2, kind: "c" }, { x: 1.35, z: 0.9, rot: Math.PI / 2, kind: "r" }, { x: 0.3, z: 1.0, kind: "c" }];

export function Mq2Model() {
  const net = useMemo(() => netDisc(), []);
  return (
    <group>
      <Pcb size={[3.4, 2.2]} color={BLUE} art={MQ_ART} radius={0.1} holes={[[1.52, -0.9], [1.52, 0.9]]} />
      <group position={[-0.15, PCB_TOP, 0]}>
        <Ao pos={[0, 0, 0]} size={[1.9, 1.9]} strength={0.7} />
        <Cyl r={0.9} h={0.32} pos={[0, 0.16, 0]} color="#2a2d34" rough={0.5} coat={0.2} seg={56} bevel={0.04} />
        <Cyl r={0.84} h={0.9} pos={[0, 0.72, 0]} {...M.steel} rough={0.34} seg={56} bevel={0.04} />
        <Cyl r={0.9} h={0.06} pos={[0, 0.3, 0]} {...M.steel} rough={0.38} seg={56} bevel={0.015} />
        <Cyl r={0.8} h={0.012} pos={[0, 1.172, 0]} {...M.steel} rough={0.4} seg={56} bevel={0} />
        <Disc r={0.74} pos={[0, 1.18, 0]} map={net} rough={0.45} metal={0.5} />
      </group>
      <Pot pos={[0.98, PCB_TOP, -0.5]} />
      <Chip pos={[1.0, PCB_TOP, 0.5]} size={[0.5, 0.14, 0.39]} text={["LM393"]} leads={4} />
      <Led pos={[0.55, PCB_TOP, 0.88]} color={C.red} />
      <Led pos={[0.9, PCB_TOP, 0.88]} color={C.green} />
      <Smd items={MQ_SMD} />
      <Header tips={MQ_TIPS} base={PCB_TOP} />
    </group>
  );
}

// ───────────── 1-channel relay: control pins at +X, load screws at -X ─────────────
const RL_TIPS = rowOf(3, [2.1, 0], "z", TIP);
const RL_SCREW_Y = PCB_TOP + 0.95;
export const RELAY_ANCHORS: Record<string, V3> = { ...zip(["VCC", "GND", "IN"], RL_TIPS), NO: [-2.0, RL_SCREW_Y, -0.62], COM: [-2.0, RL_SCREW_Y, 0], NC: [-2.0, RL_SCREW_Y, 0.62] };
const RL_ART: PcbArt = {
  key: "relay",
  traces: 60,
  clear: [[0.1, 0, 2.0, 1.7], [-2.06, 0, 1.1, 2.1], [1.45, -0.8, 0.8, 0.6]],
  silk: [
    ...nameRowZ(RL_TIPS, ["VCC", "GND", "IN"], 1.9, "right"),
    { text: "NO", x: -1.2, z: -0.62, size: 0.12, bold: true },
    { text: "COM", x: -1.2, z: 0, size: 0.12, bold: true },
    { text: "NC", x: -1.2, z: 0.62, size: 0.12, bold: true },
    { text: "RELAY MODULE", x: 0.1, z: 1.12, size: 0.12, bold: true },
    { text: "JD-VCC", x: -0.2, z: 0.93, size: 0.07, bold: true },
  ],
};
const RL_SMD: SmdItem[] = [
  { x: 1.0, z: -1.0, kind: "r" }, { x: 1.45, z: -1.15, rot: Math.PI / 2, kind: "r" }, { x: 1.2, z: 0.4, rot: Math.PI / 2, kind: "d" }, { x: 1.55, z: 0.4, rot: Math.PI / 2, kind: "r" }, { x: 1.85, z: -0.78, rot: Math.PI / 2, kind: "c" },
  { x: -0.7, z: 1.0, kind: "r" }, { x: 0.5, z: 1.0, kind: "c" }, { x: 1.9, z: 0.95, kind: "r" },
];

export function RelayModel() {
  const top = useMemo(() => relayTop(), []);
  return (
    <group>
      <Pcb size={[5.0, 2.6]} color="#1f58a8" art={RL_ART} radius={0.12} />
      <Ao pos={[0.1, PCB_TOP, 0]} size={[1.9, 1.55]} strength={0.65} />
      <Box size={[1.9, 1.55, 1.55]} pos={[0.1, PCB_TOP + 0.775, 0]} color="#2d6bd0" rough={0.38} coat={0.5} r={0.06} />
      <Decal size={[1.84, 1.49]} pos={[0.1, PCB_TOP + 1.553, 0]} map={top} />
      <Terminal pos={[-2.06, PCB_TOP, 0]} n={3} />
      <Dip4 pos={[1.45, PCB_TOP, -0.8]} rot={Math.PI / 2} />
      <Led pos={[1.15, PCB_TOP, 0.8]} color={C.red} />
      <Led pos={[1.5, PCB_TOP, 0.8]} color={C.green} />
      <JumperBlock pos={[-0.2, 0, 1.1]} n={3} cap={2} />
      <Smd items={RL_SMD} />
      <Header tips={RL_TIPS} base={PCB_TOP} />
    </group>
  );
}

// ───────────── 0.96 inch OLED, header on the -Z edge ─────────────
const OLED_TIPS = rowOf(4, [0, -1.2], "x", TIP);
export const OLED_ANCHORS = zip(["GND", "VCC", "SCL", "SDA"], OLED_TIPS);
const OLED_ART: PcbArt = {
  key: "oled",
  traces: 18,
  clear: [[0, 0.2, 2.6, 1.6]],
  silk: [...nameRowX(OLED_TIPS, ["GND", "VCC", "SCL", "SDA"], -0.9), { text: "0.96\" OLED", x: 0, z: 1.28, size: 0.1, bold: true }],
};
const OLED_SMD: SmdItem[] = [{ x: -1.05, z: -0.9, rot: Math.PI / 2, kind: "r" }, { x: 1.05, z: -0.9, rot: Math.PI / 2, kind: "r" }, { x: -1.05, z: -1.15, rot: Math.PI / 2, kind: "c" }, { x: 1.05, z: -1.15, rot: Math.PI / 2, kind: "c" }];

export function OledModel() {
  const screen = useMemo(() => oledScreen(), []);
  return (
    <group>
      <Pcb size={[2.8, 2.8]} color="#10296a" art={OLED_ART} radius={0.12} holes={[[-1.2, 1.2], [1.2, 1.2]]} />
      {/* the thin flexible strip that carries the display's driver chip */}
      <Box size={[1.5, 0.03, 0.34]} pos={[0, PCB_TOP + 0.015, -0.66]} color="#b8873a" rough={0.5} r={0.008} />
      <Box size={[0.9, 0.05, 0.2]} pos={[0, PCB_TOP + 0.055, -0.7]} color="#15171c" rough={0.4} coat={0.3} r={0.01} />
      <Ao pos={[0, PCB_TOP, 0.2]} size={[2.5, 1.5]} strength={0.55} />
      <Box size={[2.5, 0.12, 1.5]} pos={[0, PCB_TOP + 0.06 + 0.03, 0.2]} color="#05070b" rough={0.1} coat={1} r={0.03} />
      <Decal size={[2.2, 1.1]} pos={[0, PCB_TOP + 0.155, 0.25]} rot={[-Math.PI / 2, 0, Math.PI]} map={screen} basic />
      <Smd items={OLED_SMD} />
      <Header tips={OLED_TIPS} base={PCB_TOP} />
    </group>
  );
}

// ───────────── breadboard: 830 holes, two rails, a channel down the middle ─────────────
export function BreadboardModel() {
  const far = useMemo(() => breadboardHalf(true), []);
  const near = useMemo(() => breadboardHalf(false), []);
  return (
    <group>
      <Box size={[16.5, 0.55, 5.5]} pos={[0, 0.275, 0]} color="#e7e4da" rough={0.5} coat={0.25} r={0.1} />
      {[-1, 1].map((s) => (
        <Box key={s} size={[16.5, 0.3, 2.53]} pos={[0, 0.7, s * 1.485]} color="#ece9df" rough={0.45} coat={0.3} r={0.07} />
      ))}
      <Decal size={[16.5, 2.53]} pos={[0, 0.853, -1.485]} map={far} />
      <Decal size={[16.5, 2.53]} pos={[0, 0.853, 1.485]} map={near} />
    </group>
  );
}
