"use client";
// Building blocks for the part models. Units are centimetres, Y is up, parts lie flat on the floor (the XZ plane).
// Pin sides face +Z unless a model says otherwise. The ESP32 has its antenna at -Z and its USB socket at +Z.
// Everything has softly rounded edges and a physically based material, so the lights and reflections in the scene
// pick out the edges the way they do on a product photograph.

import type {} from "@react-three/fiber"; // brings in the JSX types for <mesh>, <group> and friends
import { useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { aoPatch, chipTexture, glowDot, pcbTexture, type PcbArt } from "./pcbart";

export type V3 = [number, number, number];

export const C = {
  pcbBlue: "#1b5fb8",
  pcbDeep: "#16407f",
  pcbGreen: "#18794f",
  pcbBlack: "#15171e",
  gold: "#e7c35f",
  silver: "#cfd3da",
  steel: "#8e949f",
  black: "#1a1c22",
  charcoal: "#2e323b",
  white: "#f2f0ea",
  red: "#e5483b",
  yellow: "#f7c02a",
  green: "#34a853",
  blue: "#4285f4",
  orange: "#f08a24",
  brown: "#6b4426",
  purple: "#8e5ad7",
} as const;

// ───────────────────────── shared geometry and materials ─────────────────────────
// Parts repeat (forty header pins, a dozen resistors), so geometry and materials are made once and shared.

const GEO = new Map<string, THREE.BufferGeometry>();
function geo<T extends THREE.BufferGeometry>(key: string, make: () => T): T {
  let g = GEO.get(key) as T | undefined;
  if (!g) {
    g = make();
    GEO.set(key, g);
  }
  return g;
}
const q = (n: number) => Math.round(n * 1000) / 1000;

/** A box with rounded edges. */
export function rboxGeo(w: number, h: number, d: number, r: number, seg = 2): THREE.BufferGeometry {
  const rr = Math.max(0.004, Math.min(r, Math.min(w, h, d) / 2 - 0.002));
  return geo(`rb:${q(w)}:${q(h)}:${q(d)}:${q(rr)}:${seg}`, () => new RoundedBoxGeometry(w, h, d, seg, rr));
}

/** A cylinder along Y with softly rounded rims. `rTop` makes it a cone. */
export function cylGeo(r: number, h: number, rTop: number, bevel: number, seg: number): THREE.BufferGeometry {
  return geo(`cy:${q(r)}:${q(h)}:${q(rTop)}:${q(bevel)}:${seg}`, () => {
    const b = Math.max(0, Math.min(bevel, r * 0.45, rTop * 0.45, h * 0.35));
    const hh = h / 2;
    const pts: THREE.Vector2[] = [new THREE.Vector2(0, -hh)];
    if (b > 0.002) {
      pts.push(new THREE.Vector2(r - b, -hh));
      for (let i = 1; i <= 3; i++) {
        const a = (i / 3) * (Math.PI / 2);
        pts.push(new THREE.Vector2(r - b + Math.sin(a) * b, -hh + b - Math.cos(a) * b));
      }
      pts.push(new THREE.Vector2(rTop, hh - b));
      for (let i = 1; i <= 3; i++) {
        const a = (i / 3) * (Math.PI / 2);
        pts.push(new THREE.Vector2(rTop - b + Math.cos(a) * b, hh - b + Math.sin(a) * b));
      }
    } else {
      pts.push(new THREE.Vector2(r, -hh), new THREE.Vector2(rTop, hh));
    }
    pts.push(new THREE.Vector2(0, hh));
    return new THREE.LatheGeometry(pts, seg);
  });
}

export interface MatProps {
  color: string;
  rough?: number;
  metal?: number;
  opacity?: number;
  emissive?: string;
  emissiveIntensity?: number;
  /** a clear lacquer over the colour: solder mask, plastic, paint */
  coat?: number;
  map?: THREE.Texture;
  /** draw on top of a surface that sits at the same height (printing, labels) */
  decal?: boolean;
  double?: boolean;
  /** show the facets of the surface instead of smoothing them (the dome of a motion sensor) */
  flat?: boolean;
}

const MATS = new Map<string, THREE.MeshPhysicalMaterial>();
/** A shared physically based material. */
export function material(p: MatProps): THREE.MeshPhysicalMaterial {
  const key = [p.color, p.rough, p.metal, p.opacity, p.emissive, p.emissiveIntensity, p.coat, p.map?.uuid, p.decal, p.double, p.flat].join("|");
  let m = MATS.get(key);
  if (!m) {
    const transparent = (p.opacity !== undefined && p.opacity < 1) || !!p.decal;
    m = new THREE.MeshPhysicalMaterial({
      color: p.color,
      roughness: p.rough ?? 0.5,
      metalness: p.metal ?? 0,
      clearcoat: p.coat ?? 0,
      clearcoatRoughness: 0.18,
      transparent,
      opacity: p.opacity ?? 1,
      emissive: p.emissive ?? "#000000",
      emissiveIntensity: p.emissiveIntensity ?? 0,
      depthWrite: !(p.opacity !== undefined && p.opacity < 1),
      map: p.map ?? null,
      polygonOffset: !!p.decal,
      polygonOffsetFactor: p.decal ? -2 : 0,
      polygonOffsetUnits: p.decal ? -2 : 0,
      side: p.double ? THREE.DoubleSide : THREE.FrontSide,
      flatShading: !!p.flat,
    });
    MATS.set(key, m);
  }
  return m;
}

const isGlass = (p: MatProps) => p.opacity !== undefined && p.opacity < 0.9;

/** Shades: the metals and plastics used all over the models. */
export const M = {
  gold: { color: C.gold, metal: 1, rough: 0.26 },
  silver: { color: C.silver, metal: 1, rough: 0.3 },
  steel: { color: "#aab0ba", metal: 1, rough: 0.38 },
  blackPlastic: { color: "#17191f", rough: 0.42, coat: 0.25 },
} as const;

// ───────────────────────── basic solids ─────────────────────────

export function Box({ size, pos = [0, 0, 0], rot, r, shadow = true, ...mat }: { size: V3; pos?: V3; rot?: V3; r?: number; shadow?: boolean } & MatProps) {
  const radius = r ?? Math.min(0.045, Math.min(...size) * 0.22);
  return <mesh position={pos} rotation={rot} geometry={rboxGeo(size[0], size[1], size[2], radius, radius > 0.05 ? 3 : 2)} material={material(mat)} castShadow={shadow && !isGlass(mat)} receiveShadow />;
}

/** A cylinder standing along Y. Give `rTop` for a cone. */
export function Cyl({ r, h, pos = [0, 0, 0], rot, rTop, seg = 36, bevel, ...mat }: { r: number; h: number; pos?: V3; rot?: V3; rTop?: number; seg?: number; bevel?: number } & MatProps) {
  const b = bevel ?? Math.min(0.03, r * 0.12, h * 0.2);
  return <mesh position={pos} rotation={rot} geometry={cylGeo(r, h, rTop ?? r, b, seg)} material={material(mat)} castShadow={!isGlass(mat)} receiveShadow />;
}

export function Ball({ r, pos = [0, 0, 0], half = false, scale, facets, ...mat }: { r: number; pos?: V3; half?: boolean; scale?: V3; facets?: [number, number] } & MatProps) {
  const [ws, hs] = facets ?? (half ? [40, 20] : [36, 24]);
  const g = geo(`ball:${q(r)}:${half}:${ws}:${hs}`, () => (half ? new THREE.SphereGeometry(r, ws, hs, 0, Math.PI * 2, 0, Math.PI / 2) : new THREE.SphereGeometry(r, ws, hs)));
  return <mesh position={pos} scale={scale} geometry={g} material={material(mat)} castShadow={!isGlass(mat)} receiveShadow />;
}

/** Any shape turned about the Y axis. `profile` is a list of [radius, height] going from the bottom to the top. */
export function Lathe({ profile, pos = [0, 0, 0], rot, seg = 48, ...mat }: { profile: [number, number][]; pos?: V3; rot?: V3; seg?: number } & MatProps) {
  const key = `lathe:${seg}:${profile.map(([a, b]) => `${q(a)},${q(b)}`).join(";")}`;
  const g = geo(key, () => new THREE.LatheGeometry(profile.map(([x, y]) => new THREE.Vector2(Math.max(0.0001, x), y)), seg));
  return <mesh position={pos} rotation={rot} geometry={g} material={material(mat)} castShadow={!isGlass(mat)} receiveShadow />;
}

/** A flat outline pushed up into a slab. The outline is drawn in the XZ plane (x across, z down the board) and rises along Y. */
export function Extrude({ id, outline, depth, bevel = 0.015, pos = [0, 0, 0], rot, ...mat }: { id: string; outline: () => THREE.Shape; depth: number; bevel?: number; pos?: V3; rot?: V3 } & MatProps) {
  const g = geo(`ex:${id}:${q(depth)}:${q(bevel)}`, () => {
    const e = new THREE.ExtrudeGeometry(outline(), { depth: Math.max(0.001, depth - bevel * 2), bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: 14 });
    e.rotateX(-Math.PI / 2); // shape y becomes -z, the slab rises along +y
    e.translate(0, bevel, 0);
    return e;
  });
  return <mesh position={pos} rotation={rot} geometry={g} material={material(mat)} castShadow={!isGlass(mat)} receiveShadow />;
}

/** A rounded rectangle outline, for Extrude. Centred on the origin. `y` of the shape is the board's -z. */
export function roundRect(w: number, d: number, r: number, holes: { x: number; z: number; r: number }[] = []): THREE.Shape {
  const s = new THREE.Shape();
  const x0 = -w / 2;
  const x1 = w / 2;
  const y0 = -d / 2;
  const y1 = d / 2;
  const rr = Math.min(r, w / 2, d / 2);
  s.moveTo(x0 + rr, y0);
  s.lineTo(x1 - rr, y0);
  s.absarc(x1 - rr, y0 + rr, rr, -Math.PI / 2, 0, false);
  s.lineTo(x1, y1 - rr);
  s.absarc(x1 - rr, y1 - rr, rr, 0, Math.PI / 2, false);
  s.lineTo(x0 + rr, y1);
  s.absarc(x0 + rr, y1 - rr, rr, Math.PI / 2, Math.PI, false);
  s.lineTo(x0, y0 + rr);
  s.absarc(x0 + rr, y0 + rr, rr, Math.PI, Math.PI * 1.5, false);
  for (const h of holes) {
    const p = new THREE.Path();
    p.absarc(h.x, -h.z, h.r, 0, Math.PI * 2, true);
    s.holes.push(p);
  }
  return s;
}

/** A flat plane lying on the XZ plane that shows a texture. Sits a hair above the surface. */
export function Decal({ size, pos, map, rot = [-Math.PI / 2, 0, 0], basic = false }: { size: [number, number]; pos: V3; map: THREE.Texture; rot?: V3; basic?: boolean }) {
  const g = geo(`plane:${q(size[0])}:${q(size[1])}`, () => new THREE.PlaneGeometry(size[0], size[1]));
  return basic ? (
    <mesh position={pos} rotation={rot} geometry={g}>
      <meshBasicMaterial map={map} toneMapped={false} />
    </mesh>
  ) : (
    <mesh position={pos} rotation={rot} geometry={g} material={material({ color: "#ffffff", map, rough: 0.5, decal: true, coat: 0.2 })} receiveShadow />
  );
}

/** A round picture lying on the floor plane, for a circular face. */
export function Disc({ r, pos, map, color = "#ffffff", rough = 0.45, metal = 0 }: { r: number; pos: V3; map?: THREE.Texture; color?: string; rough?: number; metal?: number }) {
  const g = geo(`disc:${q(r)}`, () => new THREE.CircleGeometry(r, 64));
  return <mesh position={pos} rotation={[-Math.PI / 2, 0, 0]} geometry={g} material={material({ color, map, rough, metal, decal: !!map })} receiveShadow />;
}

/** A round tube through points: a wire or a cable. */
export function Tube({ points, r = 0.06, color, seg = 48, rough = 0.42, coat = 0.35 }: { points: V3[]; r?: number; color: string; seg?: number; rough?: number; coat?: number }) {
  const g = useMemo(() => {
    const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)), false, "catmullrom", 0.5);
    return new THREE.TubeGeometry(curve, seg, r, 10, false);
  }, [points, r, seg]);
  return <mesh geometry={g} material={material({ color, rough, coat })} castShadow receiveShadow />;
}

// ───────────────────────── circuit boards ─────────────────────────

const PITCH = 0.254;
export const PCB_TOP = 0.16;

/** Positions of `n` header pins in a row, centred on `centre`, running along `axis`. Tip height is `tip`. */
export function rowOf(n: number, centre: [number, number], axis: "x" | "z", tip: number, pitch = PITCH): V3[] {
  return Array.from({ length: n }, (_, i) => {
    const off = (i - (n - 1) / 2) * pitch;
    return axis === "x" ? ([centre[0] + off, tip, centre[1]] as V3) : ([centre[0], tip, centre[1] + off] as V3);
  });
}

/** A strip of 2.54 mm header: a black plastic block for every pin, and a gold post standing in it. `tips` are the pin tip positions. */
export function Header({ tips, base }: { tips: V3[]; base: number }) {
  if (tips.length === 0) return null;
  const block = rboxGeo(PITCH - 0.01, 0.25, PITCH - 0.01, 0.032, 2);
  const blockMat = material({ ...M.blackPlastic, rough: 0.5 });
  const gold = material(M.gold);
  return (
    <group>
      {tips.map((t, i) => (
        <group key={i} position={[t[0], 0, t[2]]}>
          <mesh geometry={block} material={blockMat} position={[0, base + 0.125, 0]} castShadow receiveShadow />
          <mesh geometry={rboxGeo(0.066, t[1] - base, 0.066, 0.02, 1)} material={gold} position={[0, base + (t[1] - base) / 2, 0]} castShadow />
        </group>
      ))}
    </group>
  );
}

function pcbGeometry(w: number, d: number, radius: number, holes: [number, number][]): THREE.BufferGeometry {
  return geo(`pcb:${q(w)}:${q(d)}:${q(radius)}:${holes.map((h) => h.join(",")).join(";")}`, () => {
    const bt = 0.012;
    const shape = roundRect(w - bt * 2, d - bt * 2, Math.max(0.02, radius - bt), holes.map(([x, z]) => ({ x, z, r: 0.11 + bt })));
    const e = new THREE.ExtrudeGeometry(shape, { depth: PCB_TOP - bt * 2, bevelEnabled: true, bevelThickness: bt, bevelSize: bt, bevelSegments: 1, curveSegments: 12 });
    e.rotateX(-Math.PI / 2);
    e.translate(0, bt, 0);
    // the picture on the board: u across x, v down z (the top of the picture is the -z edge)
    const p = e.attributes.position;
    const uv = e.attributes.uv;
    for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) + w / 2) / w, 1 - (p.getZ(i) + d / 2) / d);
    uv.needsUpdate = true;
    return e;
  });
}

/** A circuit board with rounded corners, real holes and a picture of its tracks and silkscreen on top. */
export function Pcb({ size, color = C.pcbBlue, pos = [0, 0, 0], holes = [], radius = 0.13, art }: { size: [number, number]; color?: string; pos?: V3; holes?: [number, number][]; radius?: number; art?: PcbArt }) {
  const [w, d] = size;
  const map = useMemo(() => (art ? pcbTexture({ ...art, w, d, mask: color }) : undefined), [art, w, d, color]);
  const mats = useMemo(() => [material({ color: map ? "#ffffff" : color, map, rough: 0.42, coat: 0.7 }), material({ color: "#a28c58", rough: 0.7 })], [map, color]);
  return (
    <group position={pos}>
      <mesh geometry={pcbGeometry(w, d, radius, holes)} material={mats} castShadow receiveShadow />
      {holes.map(([x, z], i) => (
        <mesh key={i} position={[x, PCB_TOP + 0.003, z]} rotation={[-Math.PI / 2, 0, 0]} geometry={geo("ring:hole", () => new THREE.RingGeometry(0.1, 0.19, 28))} material={material({ ...M.silver, rough: 0.35 })} />
      ))}
    </group>
  );
}

/** A mounting hole that is drawn on its own (use the `holes` of Pcb to cut the board as well). */
export function Hole({ pos }: { pos: V3 }) {
  return <mesh position={pos} rotation={[-Math.PI / 2, 0, 0]} geometry={geo("ring:hole", () => new THREE.RingGeometry(0.1, 0.19, 28))} material={material({ ...M.silver, rough: 0.35 })} />;
}

/** A soft dark patch under a part, to fake the shade where it meets the board. */
export function Ao({ pos, size, strength = 0.55, rot = 0 }: { pos: V3; size: [number, number]; strength?: number; rot?: number }) {
  const g = geo(`ao:${q(size[0])}:${q(size[1])}`, () => new THREE.PlaneGeometry(size[0] + 0.34, size[1] + 0.34));
  return (
    <mesh position={[pos[0], pos[1] + 0.004, pos[2]]} rotation={[-Math.PI / 2, 0, rot]} geometry={g} renderOrder={2}>
      <meshBasicMaterial map={aoPatch()} transparent opacity={strength} depthWrite={false} toneMapped={false} polygonOffset polygonOffsetFactor={-1} polygonOffsetUnits={-1} />
    </mesh>
  );
}

/** A small round glow that always faces the camera: the light of an LED. */
export function Glow({ pos, color, size = 0.7, opacity = 0.7 }: { pos: V3; color: string; size?: number; opacity?: number }) {
  return (
    <sprite position={pos} scale={[size, size, 1]} renderOrder={5}>
      <spriteMaterial map={glowDot()} color={color} transparent opacity={opacity} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
    </sprite>
  );
}

// ───────────────────────── things that sit on a board ─────────────────────────

/** A trimmer potentiometer: a blue block with a brass screw and its slot. */
export function Pot({ pos, color = C.blue, rot = 0 }: { pos: V3; color?: string; rot?: number }) {
  return (
    <group position={pos} rotation={[0, rot, 0]}>
      <Ao pos={[0, 0, 0]} size={[0.75, 0.75]} />
      <Box size={[0.75, 0.5, 0.75]} pos={[0, 0.25, 0]} color={color} rough={0.35} coat={0.5} r={0.05} />
      <Cyl r={0.23} h={0.1} pos={[0, 0.53, 0]} {...M.gold} bevel={0.03} />
      <Box size={[0.34, 0.025, 0.06]} pos={[0, 0.585, 0]} color="#241b0a" rough={0.7} r={0.008} rot={[0, 0.6, 0]} />
      <Box size={[0.07, 0.03, 0.07]} pos={[-0.3, 0.505, 0.3]} color="#f2f2ee" rough={0.6} r={0.01} />
    </group>
  );
}

/** A chip: black plastic with a marking on top, a pin-1 dot, and (when `leads` is set) a row of legs on both long sides. */
export function Chip({ pos, size = [0.9, 0.2, 0.45], text, leads = 0, rot = 0 }: { pos: V3; size?: V3; text?: string[]; leads?: number; rot?: number }) {
  const [w, h, d] = size;
  const map = useMemo(() => (text ? chipTexture(`${text.join("|")}:${q(w)}:${q(d)}`, w, d, text) : null), [text, w, d]);
  const gap = leads > 0 ? w / leads : 0;
  return (
    <group position={pos} rotation={[0, rot, 0]}>
      <Ao pos={[0, 0, 0]} size={[w + 0.1, d + 0.1]} strength={0.45} />
      <Box size={size} pos={[0, h / 2, 0]} {...M.blackPlastic} r={0.022} />
      {map ? <Decal size={[w * 0.98, d * 0.98]} pos={[0, h + 0.002, 0]} map={map} /> : null}
      {Array.from({ length: leads * 2 }, (_, i) => {
        const side = i < leads ? -1 : 1;
        const k = i % leads;
        return <Box key={i} size={[Math.min(0.06, gap * 0.45), 0.022, 0.12]} pos={[-w / 2 + gap * (k + 0.5), 0.032, side * (d / 2 + 0.035)]} {...M.silver} r={0.006} />;
      })}
    </group>
  );
}

/** A surface-mount LED: a pale body with a lit lens. */
export function Led({ pos, color, glow = true }: { pos: V3; color: string; glow?: boolean }) {
  return (
    <group position={pos}>
      <Box size={[0.32, 0.1, 0.18]} pos={[0, 0.05, 0]} color="#e6e3d8" rough={0.4} coat={0.4} r={0.018} />
      <Box size={[0.2, 0.05, 0.12]} pos={[0, 0.115, 0]} color={color} rough={0.2} emissive={color} emissiveIntensity={0.9} r={0.02} />
      {glow ? <Glow pos={[0, 0.2, 0]} color={color} size={0.55} opacity={0.55} /> : null}
    </group>
  );
}

export interface SmdItem {
  x: number;
  z: number;
  rot?: number;
  /** r = resistor, c = capacitor, d = diode or other black part */
  kind?: "r" | "c" | "d";
}

const Y_AXIS = new THREE.Vector3(0, 1, 0);

/** Many tiny surface-mount resistors and capacitors, drawn as two instanced meshes. */
export function Smd({ items, y = PCB_TOP, scale = 1 }: { items: SmdItem[]; y?: number; scale?: number }) {
  const body = useRef<THREE.InstancedMesh>(null);
  const caps = useRef<THREE.InstancedMesh>(null);
  const args = useMemo(() => ({ body: [rboxGeo(0.17 * scale, 0.05 * scale, 0.09 * scale, 0.01, 1), material({ color: "#ffffff", rough: 0.5, coat: 0.15 }), items.length] as const, caps: [rboxGeo(0.03 * scale, 0.054 * scale, 0.093 * scale, 0.008, 1), material({ color: "#d9dce2", metal: 1, rough: 0.32 }), items.length * 2] as const }), [items.length, scale]);
  useLayoutEffect(() => {
    const b = body.current;
    const c = caps.current;
    if (!b || !c) return;
    const m = new THREE.Matrix4();
    const quat = new THREE.Quaternion();
    const one = new THREE.Vector3(1, 1, 1);
    const p = new THREE.Vector3();
    const off = new THREE.Vector3();
    const col = new THREE.Color();
    items.forEach((it, i) => {
      quat.setFromAxisAngle(Y_AXIS, it.rot ?? 0);
      p.set(it.x, y + 0.026 * scale, it.z);
      b.setMatrixAt(i, m.compose(p, quat, one));
      b.setColorAt(i, col.set(it.kind === "c" ? "#a68457" : it.kind === "d" ? "#26282f" : "#1c1d22"));
      [-1, 1].forEach((s, k) => {
        off.set(s * 0.07 * scale, 0, 0).applyQuaternion(quat).add(p);
        c.setMatrixAt(i * 2 + k, m.compose(off, quat, one));
      });
    });
    b.instanceMatrix.needsUpdate = true;
    if (b.instanceColor) b.instanceColor.needsUpdate = true;
    c.instanceMatrix.needsUpdate = true;
  }, [items, y, scale]);
  if (items.length === 0) return null;
  return (
    <group>
      <instancedMesh ref={body} args={args.body as unknown as [THREE.BufferGeometry, THREE.Material, number]} castShadow receiveShadow />
      <instancedMesh ref={caps} args={args.caps as unknown as [THREE.BufferGeometry, THREE.Material, number]} castShadow />
    </group>
  );
}
