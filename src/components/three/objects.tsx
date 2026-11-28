"use client";
// The loose items of the kit: jumper wires, USB cable, storage box, parts tray and multimeter.

import * as THREE from "three";
import { useMemo } from "react";
import { Ao, Box, C, Cyl, Decal, Lathe, M, Pot, Tube, type V3 } from "./primitives";
import { ElectroCap, Led5, Resistor, Tact } from "./kit";
import { labelTexture, type Silk } from "./pcbart";
import { meterPlate } from "./modtex";
import { meterScreen } from "./textures";
import { Esp32Model } from "./esp32";
import { BreadboardModel, BuzzerModel, Hcsr04Model } from "./modules";

// ───────────── jumper wires: a rainbow of seven, arching between two ends ─────────────
const WIRE_COLORS = ["#4285f4", "#ea4335", "#fbbc04", "#34a853", "#f2f0ea", "#f08a24", "#8e5ad7"];
const WIRE_X0 = -4.0;
const WIRE_X1 = 3.8;
const WIRES = WIRE_COLORS.map((col, i) => {
  const z = -2.1 + i * 0.7;
  const apex = 2.5 + (i % 3) * 0.45;
  const pts: V3[] = [
    [WIRE_X0, 1.78, z],
    [WIRE_X0 + 0.3, 2.3, z],
    [(WIRE_X0 + WIRE_X1) / 2, apex, z + 0.12],
    [WIRE_X1 - 0.3, 2.3, z + 0.06],
    [WIRE_X1, 1.78, z + 0.06],
  ];
  return { col, z, pts };
});

/** One end of a jumper: a metal pin, a coloured plastic shell and a collar where the wire goes in. The pin points down. */
function WireEnd({ pos, color }: { pos: V3; color: string }) {
  return (
    <group position={pos}>
      <Box size={[0.064, 0.66, 0.064]} pos={[0, 0.33, 0]} {...M.silver} rough={0.28} r={0.012} />
      <Box size={[0.27, 0.92, 0.27]} pos={[0, 1.1, 0]} color={color} rough={0.4} coat={0.35} r={0.05} />
      <Box size={[0.3, 0.07, 0.3]} pos={[0, 0.66, 0]} color={color} rough={0.45} coat={0.3} r={0.02} />
      <Cyl r={0.075} rTop={0.13} h={0.26} pos={[0, 1.7, 0]} rot={[Math.PI, 0, 0]} color={color} rough={0.45} coat={0.25} bevel={0.01} seg={16} />
    </group>
  );
}

export function JumpersModel() {
  return (
    <group>
      {WIRES.map((w) => (
        <group key={w.col}>
          <Tube points={w.pts} r={0.07} color={w.col} seg={44} rough={0.4} coat={0.45} />
          <WireEnd pos={[WIRE_X0, 0, w.z]} color={w.col} />
          <WireEnd pos={[WIRE_X1, 0, w.z + 0.06]} color={w.col} />
        </group>
      ))}
    </group>
  );
}

// ───────────── USB data cable: micro-B at one end, USB-A at the other ─────────────
const USB_PTS: V3[] = [[-3.4, 0.24, 1.3], [-2.2, 0.17, 0.5], [-0.9, 0.17, -1.2], [0.6, 0.17, -0.9], [1.8, 0.17, 0.9], [2.5, 0.3, 0.95], [2.65, 0.38, 0.95]];

/** A plug that points along +X from its origin, where the cable comes in. */
function MicroPlug() {
  return (
    <group>
      <Cyl r={0.17} rTop={0.3} h={0.6} pos={[0.3, 0, 0]} rot={[0, 0, -Math.PI / 2]} color="#14161b" rough={0.5} coat={0.2} bevel={0.02} seg={24} />
      <Box size={[1.0, 0.44, 0.86]} pos={[1.1, 0.02, 0]} color="#14161b" rough={0.45} coat={0.3} r={0.1} />
      <Box size={[0.62, 0.2, 0.7]} pos={[1.9, 0.0, 0]} {...M.silver} rough={0.24} r={0.06} />
      <Box size={[0.03, 0.12, 0.56]} pos={[2.21, 0.0, 0]} color="#050608" rough={0.8} r={0.01} />
    </group>
  );
}
function UsbAPlug() {
  return (
    <group>
      <Cyl r={0.17} rTop={0.4} h={0.7} pos={[0.35, 0, 0]} rot={[0, 0, -Math.PI / 2]} color="#14161b" rough={0.5} coat={0.2} bevel={0.02} seg={24} />
      <Box size={[1.5, 0.7, 1.5]} pos={[1.4, 0.02, 0]} color="#14161b" rough={0.45} coat={0.3} r={0.14} />
      {[0.55, 0.9, 1.25].map((x) => (
        <Box key={x} size={[0.05, 0.5, 1.56]} pos={[x + 0.4, 0.02, 0]} color="#0b0c10" rough={0.6} r={0.012} />
      ))}
      <Box size={[1.35, 0.46, 1.22]} pos={[2.8, 0.0, 0]} {...M.silver} rough={0.24} r={0.05} />
      <Box size={[0.03, 0.34, 1.06]} pos={[3.49, -0.02, 0]} color="#050608" rough={0.8} r={0.01} />
      <Box size={[0.5, 0.05, 0.9]} pos={[3.3, -0.09, 0]} color="#e8eaee" rough={0.5} r={0.01} />
      {[-0.33, -0.11, 0.11, 0.33].map((z) => (
        <Box key={z} size={[0.4, 0.012, 0.09]} pos={[3.34, -0.062, z]} {...M.gold} r={0.004} />
      ))}
      <Box size={[0.16, 0.012, 0.12]} pos={[2.5, 0.236, 0]} color="#bfc4cd" metal={1} rough={0.3} r={0.005} />
    </group>
  );
}

export function UsbCableModel() {
  const { a, b } = useMemo(() => {
    const curve = new THREE.CatmullRomCurve3(USB_PTS.map((p) => new THREE.Vector3(...p)), false, "catmullrom", 0.5);
    const t0 = curve.getTangent(0);
    const t1 = curve.getTangent(1);
    return { a: Math.atan2(t0.z, -t0.x), b: Math.atan2(-t1.z, t1.x) };
  }, []);
  return (
    <group>
      <Tube points={USB_PTS} r={0.15} color="#17191f" seg={80} rough={0.5} coat={0.3} />
      <group position={USB_PTS[0]} rotation={[0, a, 0]}>
        <MicroPlug />
      </group>
      <group position={USB_PTS[USB_PTS.length - 1]} rotation={[0, b, 0]}>
        <UsbAPlug />
      </group>
    </group>
  );
}

// ───────────── storage box with the kit inside ─────────────
const GLASS = { color: "#a8c6f0", opacity: 0.2, rough: 0.08, coat: 1, double: true } as const;
const LID_LABEL: Silk[] = [
  { text: "AURIX", x: -0.4, z: -0.14, size: 0.64, bold: true },
  { text: "IoT lab kit", x: -0.4, z: 0.46, size: 0.26, bold: true },
  { ring: 0.1, x: 1.3, z: 0.0, fill: true, color: "#4285f4" },
  { ring: 0.1, x: 1.56, z: 0.0, fill: true, color: "#ea4335" },
  { ring: 0.1, x: 1.82, z: 0.0, fill: true, color: "#fbbc04" },
  { ring: 0.1, x: 2.08, z: 0.0, fill: true, color: "#34a853" },
];

export function StorageBoxModel() {
  const label = useMemo(() => labelTexture("kit-lid", 4.6, 1.5, "#f3f6fd", LID_LABEL, { ppc: 220, ink: "#1b2440" }), []);
  return (
    <group>
      {/* the bin: clear walls with a solid rim, and a lid with its label */}
      <Box size={[9, 3.9, 6]} pos={[0, 1.95, 0]} {...GLASS} r={0.4} />
      {[-1, 1].map((s) => (
        <group key={s}>
          <Box size={[9.1, 0.28, 0.3]} pos={[0, 3.86, s * 2.9]} color="#dbe7fb" rough={0.4} coat={0.3} r={0.1} shadow={false} />
          <Box size={[0.3, 0.28, 5.7]} pos={[s * 4.4, 3.86, 0]} color="#dbe7fb" rough={0.4} coat={0.3} r={0.1} shadow={false} />
        </group>
      ))}
      <Box size={[9.3, 0.4, 6.3]} pos={[0, 4.3, 0]} {...GLASS} opacity={0.3} r={0.2} />
      {[-1, 1].map((s) => (
        <group key={`l${s}`}>
          <Box size={[9.3, 0.14, 0.32]} pos={[0, 4.5, s * 3.0]} color="#eaf1fd" rough={0.4} coat={0.3} r={0.05} shadow={false} />
          <Box size={[0.32, 0.14, 5.9]} pos={[s * 4.5, 4.5, 0]} color="#eaf1fd" rough={0.4} coat={0.3} r={0.05} shadow={false} />
        </group>
      ))}
      <Decal size={[4.6, 1.5]} pos={[0, 4.52, 0]} map={label} />
      {[-2.2, 2.2].map((x) => (
        <group key={x} position={[x, 3.7, 3.18]}>
          <Box size={[1.3, 1.5, 0.2]} pos={[0, 0, 0]} color="#3a7bef" rough={0.4} coat={0.4} r={0.06} shadow={false} />
          <Box size={[1.1, 0.22, 0.34]} pos={[0, 0.78, -0.08]} color="#2b63cc" rough={0.4} coat={0.4} r={0.05} shadow={false} />
        </group>
      ))}
      {/* the kit: real models, shrunk to fit */}
      <group position={[-2.85, 0.1, 0]} scale={0.86}>
        <Esp32Model />
      </group>
      <group position={[0.6, 0.1, -2.05]} scale={0.7}>
        <Hcsr04Model />
      </group>
      <group position={[0.6, 0.1, 2.15]} scale={0.27}>
        <BreadboardModel />
      </group>
      <group position={[3.4, 0.1, 2.0]} scale={0.7}>
        <BuzzerModel />
      </group>
      <group position={[3.0, 0.1, -0.2]} scale={0.34}>
        <JumpersModel />
      </group>
    </group>
  );
}

// ───────────── parts tray: resistors, LEDs, buttons, capacitors ─────────────
const RESISTORS: { bands: string[]; body: string }[] = [
  { bands: ["brown", "black", "orange", "gold"], body: "#d8c18a" },
  { bands: ["red", "red", "brown", "gold"], body: "#d8c18a" },
  { bands: ["brown", "black", "red", "gold"], body: "#5b86d2" },
  { bands: ["orange", "orange", "brown", "gold"], body: "#d8c18a" },
  { bands: ["yellow", "violet", "red", "gold"], body: "#5b86d2" },
  { bands: ["brown", "black", "brown", "gold"], body: "#d8c18a" },
  { bands: ["yellow", "violet", "brown", "gold"], body: "#d8c18a" },
  { bands: ["red", "red", "red", "gold"], body: "#5b86d2" },
];
const TRAY_TOP = 0.25;

export function BasicKitModel() {
  return (
    <group>
      {/* tray */}
      <Box size={[7.4, 0.25, 4.6]} pos={[0, 0.125, 0]} color="#efece2" rough={0.55} coat={0.2} r={0.1} />
      {[-1, 1].map((s) => (
        <group key={s}>
          <Box size={[7.4, 0.36, 0.16]} pos={[0, 0.43, s * 2.22]} color="#efece2" rough={0.55} coat={0.2} r={0.05} />
          <Box size={[0.16, 0.36, 4.6]} pos={[s * 3.62, 0.43, 0]} color="#efece2" rough={0.55} coat={0.2} r={0.05} />
        </group>
      ))}
      {/* resistors lie across the back */}
      {RESISTORS.map((r, i) => (
        <Resistor key={i} pos={[-2.8 + i * 0.8, TRAY_TOP + 0.15, -1.45]} rot={Math.PI / 2} bands={r.bands} body={r.body} />
      ))}
      {/* LEDs stand in a strip of foam */}
      <Ao pos={[-1.4, TRAY_TOP, 0.2]} size={[4.5, 0.9]} strength={0.5} />
      <Box size={[4.5, 0.4, 0.9]} pos={[-1.4, TRAY_TOP + 0.2, 0.2]} color="#232733" rough={0.9} r={0.05} />
      {[C.red, C.yellow, C.green, C.blue, "#f4f4f0"].map((col, i) => (
        <Led5 key={col} pos={[-3.1 + i * 0.85, TRAY_TOP + 0.4 + 0.35, 0.2]} color={col} clear={col === "#f4f4f0"} lit={false} />
      ))}
      {/* push buttons */}
      {[[1.6, 0.2], [2.9, 0.2], [1.6, 1.5], [2.9, 1.5]].map(([x, z]) => (
        <Tact key={`${x}${z}`} pos={[x, TRAY_TOP, z]} scale={1.35} />
      ))}
      {/* capacitors and a trimmer */}
      <ElectroCap pos={[-3.0, TRAY_TOP, 1.6]} />
      <ElectroCap pos={[-2.2, TRAY_TOP, 1.6]} r={0.32} h={0.75} color="#1a3a78" />
      <Pot pos={[-0.9, TRAY_TOP, 1.6]} />
      <Pot pos={[0.2, TRAY_TOP, 1.6]} color={C.orange} />
    </group>
  );
}

// ───────────── multimeter ─────────────
const PROBE_PROFILE: [number, number][] = [[0.0001, 0], [0.12, 0], [0.19, 0.18], [0.23, 0.7], [0.2, 1.8], [0.3, 1.9], [0.32, 2.0], [0.22, 2.12], [0.22, 2.4], [0.1, 2.52], [0.0001, 2.52]];
const BLACK_CABLE: V3[] = [[0, 2.45, 5.4], [0.2, 3.0, 6.5], [1.5, 1.1, 7.8], [4.2, 0.2, 7.3], [7.0, 0.2, 4.7], [8.4, 0.2, 3.6]];
const RED_CABLE: V3[] = [[1.7, 2.45, 5.4], [2.2, 3.0, 5.9], [4.2, 1.2, 5.6], [6.4, 0.2, 4.0], [8.4, 0.2, 0.8]];
const KNURL = Array.from({ length: 36 }, (_, i) => (i / 36) * Math.PI * 2);

function Probe({ pos, color, grip }: { pos: V3; color: string; grip: string }) {
  return (
    <group position={pos}>
      <group rotation={[0, 0, -Math.PI / 2]}>
        <Lathe profile={PROBE_PROFILE} color={color} rough={0.42} coat={0.35} seg={28} />
        <Lathe profile={[[0.0001, 0.9], [0.236, 0.9], [0.236, 1.6], [0.0001, 1.6]]} color={grip} rough={0.7} seg={28} />
        <Cyl r={0.07} rTop={0.018} h={1.3} pos={[0, 3.15, 0]} {...M.steel} rough={0.25} seg={14} bevel={0} />
      </group>
    </group>
  );
}

export function MultimeterModel() {
  const plate = useMemo(() => meterPlate(), []);
  const screen = useMemo(() => meterScreen(), []);
  // the dial points at the DC volts range
  const dial: V3 = [0, 2.58, 0.9];
  const ptr = (Math.PI * 60) / 180;
  return (
    <group>
      <Ao pos={[0, 0, 0]} size={[7.4, 13.6]} strength={0.7} />
      {/* rubber boot, then the face plate with its printed legend */}
      <Box size={[7.4, 1.9, 13.6]} pos={[0, 0.95, 0]} color="#f2b620" rough={0.6} coat={0.15} r={0.65} />
      <Box size={[6.3, 0.5, 12.3]} pos={[0, 2.0, 0]} color="#23262e" rough={0.5} coat={0.2} r={0.2} />
      <Decal size={[6.2, 12.0]} pos={[0, 2.253, 0]} map={plate} />
      {/* display */}
      <Box size={[5.1, 0.12, 2.5]} pos={[0, 2.31, -4.4]} color="#0b0c10" rough={0.3} coat={0.5} r={0.05} />
      <Decal size={[4.5, 1.8]} pos={[0, 2.375, -4.4]} map={screen} basic />
      <Box size={[4.8, 0.03, 2.2]} pos={[0, 2.4, -4.4]} color="#cfe0ff" opacity={0.12} rough={0.05} coat={1} r={0.01} />
      {/* rotary switch */}
      <Cyl r={2.3} h={0.12} pos={[0, 2.31, 0.9]} color="#14161b" rough={0.5} seg={64} bevel={0.02} />
      <Cyl r={1.9} h={0.6} pos={[0, 2.55, 0.9]} color="#1b1e25" rough={0.4} coat={0.3} seg={64} bevel={0.06} />
      {KNURL.map((a) => (
        <Box key={a} size={[0.13, 0.5, 0.12]} pos={[dial[0] + Math.sin(a) * 1.9, 2.55, dial[2] + Math.cos(a) * 1.9]} rot={[0, a, 0]} color="#22252d" rough={0.45} r={0.02} />
      ))}
      <Cyl r={1.62} h={0.05} pos={[0, 2.875, 0.9]} color="#2a2d36" rough={0.35} coat={0.4} seg={64} bevel={0.01} />
      <Box size={[0.24, 0.05, 1.45]} pos={[dial[0] - Math.sin(ptr) * 0.8, 2.92, dial[2] - Math.cos(ptr) * 0.8]} rot={[0, ptr, 0]} color="#f4f4ef" rough={0.4} r={0.02} />
      <Cyl r={0.2} h={0.06} pos={[0, 2.9, 0.9]} {...M.steel} rough={0.3} seg={24} bevel={0.01} />
      {/* sockets */}
      {([[-1.7, "#d93a30"], [0, "#1b1d24"], [1.7, "#d93a30"]] as [number, string][]).map(([x, col]) => (
        <group key={x} position={[x, 2.26, 5.4]}>
          <Cyl r={0.42} h={0.1} pos={[0, 0.05, 0]} color={col} rough={0.4} coat={0.3} seg={32} bevel={0.025} />
          <Cyl r={0.24} h={0.02} pos={[0, 0.11, 0]} color="#050608" rough={0.8} seg={24} bevel={0} />
          <Cyl r={0.16} h={0.02} pos={[0, 0.115, 0]} {...M.gold} seg={20} bevel={0} />
        </group>
      ))}
      {/* leads: the black one goes in COM, the red one in V-ohm */}
      <Tube points={BLACK_CABLE} r={0.1} color="#1b1d24" seg={64} rough={0.5} coat={0.3} />
      <Tube points={RED_CABLE} r={0.1} color="#d93a30" seg={64} rough={0.5} coat={0.3} />
      <Probe pos={[8.4, 0.2, 3.6]} color="#1b1d24" grip="#2c2f38" />
      <Probe pos={[8.4, 0.2, 0.8]} color="#d93a30" grip="#e8594d" />
    </group>
  );
}
