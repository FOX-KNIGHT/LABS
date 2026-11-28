"use client";
// Electronic parts that appear on several boards: switches, sockets, crystals, LEDs, resistors, screw terminals.
// Each one sits with its base at the origin of its group, so place it at the height of the surface it stands on.

import { useMemo } from "react";
import { Ao, Ball, Box, Cyl, Decal, Glow, Lathe, M, Tube, type V3 } from "./primitives";
import { chipTexture, printTexture } from "./pcbart";

/** A 6 mm tactile switch: a metal frame with a round black plunger. */
export function Tact({ pos, rot = 0, scale = 1 }: { pos: V3; rot?: number; scale?: number }) {
  return (
    <group position={pos} rotation={[0, rot, 0]} scale={scale}>
      <Ao pos={[0, 0, 0]} size={[0.64, 0.64]} />
      <Box size={[0.62, 0.17, 0.62]} pos={[0, 0.085, 0]} {...M.steel} r={0.045} />
      <Box size={[0.5, 0.03, 0.5]} pos={[0, 0.175, 0]} color="#14161b" rough={0.5} r={0.02} />
      <Cyl r={0.2} h={0.13} pos={[0, 0.235, 0]} color="#16181d" rough={0.4} coat={0.3} bevel={0.045} />
    </group>
  );
}

/** A micro-USB socket. The opening faces +Z. */
export function UsbMicro({ pos }: { pos: V3 }) {
  return (
    <group position={pos}>
      <Ao pos={[0, 0, 0]} size={[0.86, 0.96]} />
      <Box size={[0.8, 0.3, 0.9]} pos={[0, 0.15, 0]} {...M.silver} rough={0.26} r={0.045} />
      <Box size={[0.66, 0.15, 0.06]} pos={[0, 0.15, 0.44]} color="#050608" rough={0.8} r={0.012} />
      <Box size={[0.5, 0.034, 0.05]} pos={[0, 0.15, 0.455]} {...M.silver} rough={0.4} r={0.004} />
      <Box size={[0.04, 0.12, 0.3]} pos={[-0.41, 0.15, -0.1]} {...M.silver} rough={0.4} r={0.01} />
      <Box size={[0.04, 0.12, 0.3]} pos={[0.41, 0.15, -0.1]} {...M.silver} rough={0.4} r={0.01} />
    </group>
  );
}

/** A metal-can crystal lying along X. */
export function Crystal({ pos, rot = 0, length = 0.62 }: { pos: V3; rot?: number; length?: number }) {
  return (
    <group position={pos} rotation={[0, rot, 0]}>
      <Ao pos={[0, 0, 0]} size={[length, 0.34]} strength={0.45} />
      <Box size={[length, 0.33, 0.2]} pos={[0, 0.17, 0]} {...M.silver} rough={0.28} r={0.095} />
      <Box size={[length * 0.9, 0.035, 0.24]} pos={[0, 0.03, 0]} color="#1b1c20" rough={0.6} r={0.01} />
    </group>
  );
}

/** A SOT-223 voltage regulator: a black body, three legs on one side and a metal tab on the other. Faces +X. */
export function Sot223({ pos, rot = 0, text = ["1117"] }: { pos: V3; rot?: number; text?: string[] }) {
  const map = useMemo(() => chipTexture(`sot:${text.join("|")}`, 0.62, 0.34, text, { dot: false }), [text]);
  return (
    <group position={pos} rotation={[0, rot, 0]}>
      <Ao pos={[0, 0, 0]} size={[0.9, 0.5]} strength={0.45} />
      <Box size={[0.62, 0.15, 0.34]} pos={[0, 0.1, 0]} {...M.blackPlastic} r={0.02} />
      <Decal size={[0.58, 0.3]} pos={[0, 0.176, 0]} map={map} />
      <Box size={[0.22, 0.03, 0.32]} pos={[0.4, 0.035, 0]} {...M.silver} rough={0.4} r={0.008} />
      {[-0.11, 0, 0.11].map((z) => (
        <Box key={z} size={[0.14, 0.022, 0.05]} pos={[-0.36, 0.03, z * 1.6]} {...M.silver} rough={0.4} r={0.006} />
      ))}
    </group>
  );
}

/** A four-pin DIP optocoupler. */
export function Dip4({ pos, rot = 0, text = ["PC817"] }: { pos: V3; rot?: number; text?: string[] }) {
  const map = useMemo(() => chipTexture(`dip4:${text.join("|")}`, 0.64, 0.46, text), [text]);
  return (
    <group position={pos} rotation={[0, rot, 0]}>
      <Ao pos={[0, 0, 0]} size={[0.74, 0.62]} strength={0.45} />
      <Box size={[0.64, 0.3, 0.46]} pos={[0, 0.2, 0]} {...M.blackPlastic} r={0.03} />
      <Decal size={[0.6, 0.42]} pos={[0, 0.352, 0]} map={map} />
      {[-0.127, 0.127].flatMap((x) => [-0.27, 0.27].map((z) => <Box key={`${x}${z}`} size={[0.05, 0.1, 0.04]} pos={[x, 0.05, z]} {...M.silver} rough={0.4} r={0.008} />))}
    </group>
  );
}

/** An axial resistor. `bands` are the colour bands from one end. It lies along X; `len` is the body length. */
const BAND_COLOURS: Record<string, string> = { black: "#15151a", brown: "#6b3a1a", red: "#d4372c", orange: "#f08a24", yellow: "#f4cf2f", green: "#2e8b4b", blue: "#2f62c8", violet: "#7d4cc2", grey: "#8b909a", white: "#f1f1ee", gold: "#cfa43a" };
const BODY_PROFILE: [number, number][] = [[0.04, -0.34], [0.1, -0.31], [0.135, -0.26], [0.145, -0.2], [0.145, 0.2], [0.135, 0.26], [0.1, 0.31], [0.04, 0.34]];
export function Resistor({ pos, rot = 0, bands = ["brown", "black", "red", "gold"], body = "#d8c18a", lead = 0.42 }: { pos: V3; rot?: number; bands?: string[]; body?: string; lead?: number }) {
  return (
    <group position={pos} rotation={[0, rot, 0]}>
      <group rotation={[0, 0, Math.PI / 2]}>
        <Lathe profile={BODY_PROFILE} color={body} rough={0.55} coat={0.18} seg={28} />
        {bands.map((b, i) => {
          const y = -0.2 + i * 0.1 + (i === bands.length - 1 ? 0.06 : 0);
          return <Lathe key={i} profile={[[0.147, y - 0.026], [0.149, y - 0.026], [0.149, y + 0.026], [0.147, y + 0.026]]} color={BAND_COLOURS[b] ?? b} rough={0.5} seg={24} />;
        })}
      </group>
      {[-1, 1].map((s) => (
        <Cyl key={s} r={0.026} h={lead} pos={[s * (0.34 + lead / 2), 0, 0]} rot={[0, 0, Math.PI / 2]} {...M.steel} rough={0.3} seg={10} bevel={0} />
      ))}
    </group>
  );
}

/** A 5 mm LED with leads, standing on the surface. `lit` makes it glow. Colour is the colour of the light. */
export function Led5({ pos, color, clear = false, lit = false, rot = [0, 0, 0], legs = true }: { pos: V3; color: string; clear?: boolean; lit?: boolean; rot?: V3; legs?: boolean }) {
  return (
    <group position={pos} rotation={rot}>
      <Cyl r={0.3} h={0.06} pos={[0, 0.03, 0]} color={color} opacity={0.82} rough={0.15} coat={0.6} bevel={0.012} />
      <Cyl r={0.25} h={0.42} pos={[0, 0.27, 0]} color={color} opacity={clear ? 0.38 : 0.82} rough={0.12} coat={0.8} bevel={0.01} />
      <Ball r={0.25} half pos={[0, 0.48, 0]} color={color} opacity={clear ? 0.38 : 0.82} rough={0.08} coat={1} />
      <Box size={[0.05, 0.3, 0.04]} pos={[-0.08, 0.3, 0]} {...M.silver} rough={0.4} r={0.008} />
      <Box size={[0.05, 0.38, 0.04]} pos={[0.08, 0.34, 0]} {...M.silver} rough={0.4} r={0.008} />
      <Box size={[0.2, 0.05, 0.14]} pos={[0.08, 0.53, 0]} {...M.silver} rough={0.4} r={0.01} />
      {lit ? <Glow pos={[0, 0.5, 0]} color={color} size={1.1} opacity={0.6} /> : null}
      {legs ? <Box size={[0.03, 0.55, 0.03]} pos={[-0.08, -0.22, 0]} {...M.steel} rough={0.3} r={0.004} /> : null}
      {legs ? <Box size={[0.03, 0.4, 0.03]} pos={[0.08, -0.14, 0]} {...M.steel} rough={0.3} r={0.004} /> : null}
    </group>
  );
}

/** A blue screw-terminal block with `n` positions along Z. Wires enter from the -X face. */
export function Terminal({ pos, n = 3, pitch = 0.62, color = "#2a74d4" }: { pos: V3; n?: number; pitch?: number; color?: string }) {
  const depth = n * pitch + 0.16;
  const zs = Array.from({ length: n }, (_, i) => (i - (n - 1) / 2) * pitch);
  return (
    <group position={pos}>
      <Ao pos={[0, 0, 0]} size={[1.0, depth]} />
      <Box size={[1.0, 0.9, depth]} pos={[0, 0.45, 0]} color={color} rough={0.35} coat={0.45} r={0.06} />
      <Box size={[0.9, 0.08, depth - 0.12]} pos={[0.02, 0.9, 0]} color={color} rough={0.35} coat={0.45} r={0.03} />
      {zs.map((z) => (
        <group key={z} position={[0.06, 0.92, z]}>
          <Cyl r={0.21} h={0.1} pos={[0, 0.04, 0]} {...M.silver} rough={0.3} bevel={0.03} />
          <Box size={[0.3, 0.035, 0.05]} pos={[0, 0.1, 0]} color="#2a2d33" metal={1} rough={0.5} r={0.008} rot={[0, 0.5, 0]} />
          <Box size={[0.05, 0.035, 0.3]} pos={[0, 0.1, 0]} color="#2a2d33" metal={1} rough={0.5} r={0.008} rot={[0, 0.5, 0]} />
          <Box size={[0.06, 0.4, 0.44]} pos={[-0.56, -0.54, 0]} color="#07080b" rough={0.8} r={0.01} />
        </group>
      ))}
      {zs.slice(0, -1).map((z) => (
        <Box key={`d${z}`} size={[1.0, 0.7, 0.04]} pos={[0, 0.55, z + pitch / 2]} color={shadeBlue(color)} rough={0.4} r={0.005} />
      ))}
    </group>
  );
}
const shadeBlue = (c: string) => (c === "#2a74d4" ? "#1f5db0" : c);

/** A 5 mm radial electrolytic capacitor with a silver, scored top. */
export function ElectroCap({ pos, r = 0.27, h = 0.55, color = "#14161c" }: { pos: V3; r?: number; h?: number; color?: string }) {
  const top = useMemo(() => printTexture(`capx:${r}`, r * 2, r * 2, [{ x: 0, z: 0, box: [r * 1.2, 0.004], lw: 0.018, fill: true }, { x: 0, z: 0, box: [0.004, r * 1.2], lw: 0.018, fill: true }], "#586070"), [r]);
  return (
    <group position={pos}>
      <Ao pos={[0, 0, 0]} size={[r * 2, r * 2]} />
      <Cyl r={r} h={h} pos={[0, h / 2, 0]} color={color} rough={0.45} coat={0.3} bevel={0.03} />
      <Cyl r={r * 0.9} h={0.012} pos={[0, h + 0.002, 0]} {...M.silver} rough={0.4} bevel={0} />
      <Decal size={[r * 1.8, r * 1.8]} pos={[0, h + 0.012, 0]} map={top} />
      <Box size={[0.05, h * 0.8, r * 0.5]} pos={[-r + 0.002, h / 2, 0]} color="#c9ced8" rough={0.6} r={0.01} />
    </group>
  );
}

/** A short two-wire lead. Used for a cable that comes off a part. */
export function Lead({ points, color, r = 0.065 }: { points: V3[]; color: string; r?: number }) {
  return <Tube points={points} r={r} color={color} seg={40} rough={0.4} coat={0.4} />;
}

/** Tiny gold-edged pad ring, for solder joints where a leg comes through the board. */
export function Solder({ pos, r = 0.1 }: { pos: V3; r?: number }) {
  return <Cyl r={r} h={0.05} pos={pos} {...M.silver} rough={0.3} seg={14} bevel={0.012} />;
}
