"use client";
// The 3D viewer. It shows one part, or the part wired to the ESP32 with a coloured wire for every connection.
// Everything a person reads (pin names, feature dots, the feature card, hover tips) is drawn in the page, not inside the 3D scene,
// so the text stays sharp and never overlaps. The scene only draws the models, the wires and the pin markers.

import type {} from "@react-three/fiber"; // brings in the JSX types for <mesh>, <group> and friends
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Environment, Lightformer, OrbitControls } from "@react-three/drei";
import { Camera, ChevronLeft, ChevronRight, Grid3x3, Maximize2, Minimize2, Pause, Play, Plus, RotateCcw, ScanSearch, Tag, X } from "lucide-react";
import { Component, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ComponentRef, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import * as THREE from "three";
import { describeRef } from "@/content/esp32";
import { ESP32_BOARD, PART_NAMES, type Connections, type PartId, type PinStatus } from "@/content/part-types";
import { getPart } from "@/content/parts";
import { cn } from "../styles";
import { Esp32Model, ESP32_ANCHORS } from "./esp32";
import type { Hotspot } from "./hotspots";
import { Tube, type V3 } from "./primitives";
import { MODELS, WIRING_TURN } from "./registry";
import { gridFloor, softShadow } from "./textures";

export interface ViewerWiring {
  connections: Connections;
  pinStatus: Record<string, PinStatus>;
}

/** A pin that was clicked in the picture: a pin of the part, or a pin of the ESP32 (`id` is then the pin ref, for example "GPIO21" or "3V3"). */
export interface PickedPin {
  on: "part" | "esp";
  id: string;
}

export interface PartViewerProps {
  partId: PartId;
  /** When given, the ESP32 is shown next to the part with one wire per connection. */
  wiring?: ViewerWiring | null;
  /** A pin of the part to point out, for example the one under the mouse in the pin table. */
  focusPin?: string | null;
  /** Turn slowly until the person touches it. Off by default in the wiring view. */
  autoRotate?: boolean;
  className?: string;
  /** Features to point out on the model (see hotspots.ts). They are drawn as dots in the part view only. */
  hotspots?: readonly Hotspot[];
  /** The feature that is open. Leave it out (undefined) to let the viewer keep track by itself. */
  activeHotspot?: string | null;
  onHotspot?: (id: string | null) => void;
  /** The part pin that is picked: a ring is drawn round it. */
  selectedPin?: string | null;
  /** Called when a pin is clicked in the picture. Part pins always count; ESP32 pins only when `pickBoard` is on. */
  onPinClick?: (pin: PickedPin) => void;
  /** In the wiring view, lets every pin of the ESP32 be hovered (to read what it is) and clicked. */
  pickBoard?: boolean;
  /** Play the scan-in effect when the model first appears. */
  reveal?: boolean;
  /** Fill the height of the parent instead of the usual height. */
  fill?: boolean;
  /** Tailwind height classes that replace the usual ones, for example "h-[300px] lg:h-[560px]". */
  heightClass?: string;
  /** Show or hide the pin names. The person can still toggle them with the button; a change of this value sets them again. */
  pinNames?: boolean;
  /** The showcase look: no frame, toolbar, pin names, floor grid or caption. The model still turns and can be dragged, and feature dots show when `hotspots` are given. */
  bare?: boolean;
  /** Called once, a few frames after the first picture is drawn. A page can use it to fade a still image out from under the model. */
  onReady?: () => void;
}

// ───────────────────────── colours and small helpers ─────────────────────────

const HEX: Record<PinStatus, string> = { ok: "#34a853", warn: "#fbbc04", error: "#ea4335", unset: "#8b93a7" };
const VAR: Record<PinStatus, string> = { ok: "var(--green)", warn: "var(--yellow)", error: "var(--red)", unset: "var(--muted)" };
const DOT: Record<PinStatus, string> = { ok: "bg-green", warn: "bg-yellow", error: "bg-red", unset: "bg-muted" };
const RANK: Record<PinStatus, number> = { unset: 0, ok: 1, warn: 2, error: 3 };
const worst = (a: PinStatus, b: PinStatus): PinStatus => (RANK[a] >= RANK[b] ? a : b);

const FOV = 32;
const ESP_HALF = 1.4;
const GAP = 2.8;
const Y_AXIS = new THREE.Vector3(0, 1, 0);

function canWebGL(): boolean {
  try {
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
}

function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const q = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduced(q.matches);
    const on = () => setReduced(q.matches);
    q.addEventListener("change", on);
    return () => q.removeEventListener("change", on);
  }, []);
  return reduced;
}

class Boundary extends Component<{ children: ReactNode; fallback: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

// ───────────────────────── what goes into the scene ─────────────────────────

interface Pin3D {
  key: string;
  world: V3;
  text: string;
  sub?: string;
  status: PinStatus;
  /** which model it is on: sets the side of the picture its callout goes to */
  on: "part" | "esp";
  /** the id of the part pin, so the pin under the mouse can be pointed out */
  pinId?: string;
  /** what a click on it reports. Pins without it cannot be clicked. */
  pick?: PickedPin;
  /** what the hover tip says */
  tip?: { title: string; text?: string };
}

interface Wire3D {
  key: string;
  points: V3[];
  color: string;
}

interface Frame {
  target: V3;
  radius: number;
  azimuth: number;
  elevation: number;
  /** the azimuth that looks straight at the side of the model where its pins are */
  face: number;
}

interface Plan {
  turn: number;
  partPos: V3;
  frame: Frame;
  showEsp: boolean;
  pins: Pin3D[];
  /** ESP32 pins that no wire uses: they have no marker, but they can be hovered and clicked */
  boardPins: Pin3D[];
  wires: Wire3D[];
  blobs: { pos: V3; r: number }[];
  hasError: boolean;
}

function toWorld(a: V3, turn: number, pos: V3): V3 {
  const v = new THREE.Vector3(...a).applyAxisAngle(Y_AXIS, turn).add(new THREE.Vector3(...pos));
  return [v.x, v.y, v.z];
}

const dist2 = (a: V3, b: V3) => Math.hypot(a[0] - b[0], a[2] - b[2]);

const boardLabel = (id: string): string => [...ESP32_BOARD.left, ...ESP32_BOARD.right].find((p) => p.id === id)?.label ?? id;

function targetText(ref: string): { text: string; sub?: string } {
  const m = /^GPIO(\d+)$/.exec(ref);
  if (!m) return { text: ref };
  const label = boardLabel(ref);
  return { text: `GPIO ${m[1]}`, sub: label !== `D${m[1]}` ? label : undefined };
}

/** The hover tip of an ESP32 pin: its name on the board, and what it can and cannot do. */
function espTip(ref: string, label: string): { title: string; text: string } {
  const m = /^GPIO(\d+)$/.exec(ref);
  const title = m ? `GPIO ${m[1]}${label !== `D${m[1]}` ? ` (${label})` : ""}` : label;
  const text = describeRef(ref as Parameters<typeof describeRef>[0]).replace(/^[^:]+:\s*/, "");
  return { title, text: text.charAt(0).toUpperCase() + text.slice(1) };
}

function buildPlan(partId: PartId, wiring: ViewerWiring | null | undefined, focusPin: string | null | undefined): Plan {
  const def = MODELS[partId];
  const guide = getPart(partId);
  const pinInfo = new Map(guide.pins.map((p) => [p.id, p]));

  // part alone ─────────────────────────────────────────
  if (!wiring) {
    const pins: Pin3D[] = [];
    if (partId !== "esp32") {
      for (const [id, a] of Object.entries(def.anchors)) {
        const info = pinInfo.get(id);
        pins.push({ key: `p:${id}`, world: a, text: info?.label ?? id, status: "unset", on: "part", pinId: id, pick: { on: "part", id }, tip: { title: info?.label ?? id, text: info?.does } });
      }
    } else if (focusPin && ESP32_ANCHORS[focusPin]) {
      pins.push({ key: `p:${focusPin}`, world: ESP32_ANCHORS[focusPin], text: boardLabel(focusPin), status: "unset", on: "part", pinId: focusPin });
    }
    const face = { "+z": 0, "-z": Math.PI, "+x": Math.PI / 2, "-x": -Math.PI / 2 }[def.pinSide];
    return { turn: 0, partPos: [0, 0, 0], frame: { target: def.center, radius: def.radius, azimuth: face + 0.42, elevation: 0.74, face }, showEsp: false, pins, boardPins: [], wires: [], blobs: [{ pos: [def.center[0], 0, def.center[2]], r: def.radius * 1.15 }], hasError: false };
  }

  // part wired to the ESP32 ────────────────────────────
  const turn = WIRING_TURN[def.pinSide];
  const c = new THREE.Vector3(...def.center).applyAxisAngle(Y_AXIS, turn);
  const xc = ESP_HALF + GAP + def.radius;
  const partPos: V3 = [xc - c.x, 0, -c.z];
  const centreWorld: V3 = [xc, def.center[1], 0];
  const minX = -ESP_HALF - 1.3;
  const maxX = xc + def.radius;
  const radius = Math.max((maxX - minX) / 2, def.radius, 3.4);

  const pins: Pin3D[] = [];
  const wires: Wire3D[] = [];
  const espUse = new Map<string, Pin3D>();
  let hasError = false;
  let idx = 0;
  const placed = Object.entries(def.anchors).map(([id, a]) => ({ id, world: toWorld(a, turn, partPos) }));
  const nWires = placed.filter((p) => wiring.connections[p.id]).length;

  for (const { id, world } of placed) {
    const status = wiring.pinStatus[id] ?? "unset";
    const ref = wiring.connections[id] || "";
    const info = pinInfo.get(id);
    const label = info?.label ?? id;
    let sub = info?.role === "contact" ? "load side" : "no wire";
    if (ref) {
      const t = targetText(ref);
      sub = `to ${t.text}`;
      // the ESP32 pin this wire goes to (GND has two pins: take the nearer one)
      const anchorId = ref === "GND" ? (dist2(ESP32_ANCHORS.GND_R, world) <= dist2(ESP32_ANCHORS.GND_L, world) ? "GND_R" : "GND_L") : ref;
      const end = ESP32_ANCHORS[anchorId];
      const color = HEX[status === "unset" ? "ok" : status];
      const k = idx++;
      const lift = 1.25 + 0.3 * k;
      if (end) {
        const dx = Math.abs(world[0] - end[0]);
        const mid: V3 = [(world[0] + end[0]) / 2, Math.max(world[1], end[1]) + lift + dx * 0.05, (world[2] + end[2]) / 2 + (k - (nWires - 1) / 2) * 0.1];
        wires.push({ key: `w:${id}`, points: [world, [world[0], world[1] + 0.5, world[2]], mid, [end[0], end[1] + 0.5, end[2]], end], color });
        const prev = espUse.get(anchorId);
        const t2 = targetText(ref === "GND" ? "GND" : ref);
        espUse.set(anchorId, { key: `e:${anchorId}`, world: end, text: t2.text, sub: t2.sub, status: prev ? worst(prev.status, status) : status, on: "esp", pick: { on: "esp", id: ref }, tip: espTip(ref, boardLabel(anchorId)) });
      } else {
        // a pin that is not on the board: the wire stops in mid air
        const tip: V3 = [world[0] - 1.6, world[1] + 1.5 + 0.3 * k, world[2]];
        wires.push({ key: `w:${id}`, points: [world, [world[0] - 0.3, world[1] + 0.8, world[2]], tip], color: HEX.error });
        sub = `to ${t.text} (not on the board)`;
      }
    }
    if (status === "error") hasError = true;
    pins.push({ key: `p:${id}`, world, text: label, sub, status, on: "part", pinId: id, pick: { on: "part", id }, tip: { title: label, text: info?.does } });
  }
  pins.push(...espUse.values());

  const boardPins: Pin3D[] = [...ESP32_BOARD.left, ...ESP32_BOARD.right]
    .filter((b) => !espUse.has(b.id))
    .map((b) => ({ key: `b:${b.id}`, world: ESP32_ANCHORS[b.id], text: b.label, status: "unset" as const, on: "esp" as const, pick: { on: "esp" as const, id: b.ref }, tip: espTip(b.ref, b.label) }));

  return {
    turn,
    partPos,
    frame: { target: [(minX + maxX) / 2, Math.min(def.center[1], 0.6), 0], radius, azimuth: 0.18, elevation: 0.86, face: 0 },
    showEsp: true,
    pins,
    boardPins,
    wires,
    blobs: [{ pos: [0, 0, 0.2], r: 3.4 }, { pos: [centreWorld[0], 0, 0], r: def.radius * 1.15 }],
    hasError,
  };
}

// ───────────────────────── scene parts ─────────────────────────

function Blob({ pos, r }: { pos: V3; r: number }) {
  return (
    <mesh position={[pos[0], -0.02, pos[2]]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={-1}>
      <planeGeometry args={[r * 2.4, r * 2.4]} />
      <meshBasicMaterial map={softShadow()} transparent depthWrite={false} toneMapped={false} />
    </mesh>
  );
}

/** The lighting of a product photograph: soft boxes for reflections, one key light that throws a soft shadow, and a catcher for it on the floor. */
function useLightTheme(): boolean {
  const [light, setLight] = useState(false);
  useEffect(() => {
    const check = () => setLight(document.documentElement.dataset.theme === "light");
    check();
    const mo = new MutationObserver(check);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    return () => mo.disconnect();
  }, []);
  return light;
}

function Studio({ center, radius, floor, lightTheme }: { center: V3; radius: number; floor: number; lightTheme: boolean }) {
  const light = useRef<THREE.DirectionalLight>(null);
  useLayoutEffect(() => {
    const l = light.current;
    if (!l) return;
    l.target.position.set(center[0], 0, center[2]);
    l.target.updateMatrixWorld();
    l.position.set(center[0] - radius * 0.9 - 2, radius * 2 + 5, center[2] + radius * 0.8 + 2);
    const s = radius * 1.7;
    const cam = l.shadow.camera;
    cam.left = -s;
    cam.right = s;
    cam.top = s;
    cam.bottom = -s;
    cam.near = 0.5;
    cam.far = radius * 8 + 30;
    cam.updateProjectionMatrix();
  }, [center, radius]);
  return (
    <>
      <Environment resolution={256}>
        <color attach="background" args={[lightTheme ? "#d4dff0" : "#232b45"]} />
        <Lightformer form="rect" intensity={lightTheme ? 2.4 : 2.1} color="#ffffff" position={[0, 7, 1]} rotation-x={Math.PI / 2} scale={[14, 9, 1]} />
        <Lightformer form="rect" intensity={1.6} color="#cfe0ff" position={[-8, 3, 2]} rotation-y={Math.PI / 2} scale={[9, 4, 1]} />
        <Lightformer form="rect" intensity={1.3} color="#ffe6cc" position={[8, 3, -3]} rotation-y={-Math.PI / 2} scale={[9, 3, 1]} />
        <Lightformer form="rect" intensity={0.8} color="#ffffff" position={[0, 2.5, 9]} scale={[12, 3, 1]} />
        <Lightformer form="ring" intensity={0.9} color="#9fc0ff" position={[0, 1, -9]} scale={6} />
        {/* a pale floor, so the sides of metal cans and glossy plastic pick up a clean light instead of the dark background */}
        <Lightformer form="rect" intensity={lightTheme ? 1.45 : 1.1} color="#dfe6f5" position={[0, -2.5, 0]} rotation-x={-Math.PI / 2} scale={[34, 34, 1]} />
      </Environment>
      <ambientLight intensity={lightTheme ? 0.34 : 0.18} />
      <directionalLight ref={light} castShadow intensity={1.5} color="#fff4e6" shadow-mapSize={[2048, 2048]} shadow-bias={-0.0004} shadow-normalBias={0.03} shadow-radius={5} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[center[0], 0.004, center[2]]} receiveShadow renderOrder={-2}>
        <planeGeometry args={[floor, floor]} />
        <shadowMaterial transparent opacity={lightTheme ? 0.26 : 0.42} />
      </mesh>
    </>
  );
}

function Floor({ size, lightTheme }: { size: number; lightTheme: boolean }) {
  const map = useMemo(() => gridFloor(size, lightTheme), [size, lightTheme]);
  return (
    <mesh position={[0, -0.04, 0]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={-3}>
      <planeGeometry args={[size, size]} />
      <meshBasicMaterial map={map} transparent depthWrite={false} toneMapped={false} />
    </mesh>
  );
}

function Marker({ pin, focus, selected, reduced }: { pin: Pin3D; focus: boolean; selected: boolean; reduced: boolean }) {
  const ref = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    const m = ref.current;
    if (!m) return;
    const base = focus || selected ? 1.7 : 1;
    m.scale.setScalar(pin.status === "error" && !reduced ? base * (1 + 0.28 * Math.sin(clock.elapsedTime * 6)) : base);
  });
  return (
    <group position={pin.world}>
      <mesh ref={ref}>
        <sphereGeometry args={[0.11, 20, 14]} />
        <meshStandardMaterial color={HEX[pin.status]} emissive={HEX[pin.status]} emissiveIntensity={0.55} roughness={0.35} />
      </mesh>
      {selected ? (
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.27, 0.028, 10, 36]} />
          <meshBasicMaterial color="#ffffff" toneMapped={false} />
        </mesh>
      ) : null}
    </group>
  );
}

function Wire({ wire }: { wire: Wire3D }) {
  const a = wire.points[0];
  const b = wire.points[wire.points.length - 1];
  return (
    <group>
      <Tube points={wire.points} r={0.055} color={wire.color} seg={64} rough={0.45} />
      {[a, b].map((p, i) => (
        <mesh key={i} position={[p[0], p[1] + 0.12, p[2]]}>
          <boxGeometry args={[0.2, 0.28, 0.2]} />
          <meshStandardMaterial color={wire.color} roughness={0.5} />
        </mesh>
      ))}
    </group>
  );
}

// ───────────────────────── the camera ─────────────────────────

type ViewKind = "fit" | "top" | "side" | "pins" | "focus";

/** A request to move the camera. A new `n` is a new request. */
interface Command {
  n: number;
  kind: ViewKind;
  /** focus: the point to look at, the share of the usual distance to come to, and the way the feature faces */
  point?: V3;
  zoom?: number;
  facing?: V3;
}

/** How far back the camera must be to see a box of this size at this angle, given the room left by the callouts. */
function distanceFor(sz: THREE.Vector3, az: number, el: number, aspect: number, usable: number, min = 4): number {
  const [hw, hd, h] = [sz.x / 2, sz.z / 2, sz.y];
  // how far the model reaches on screen, from its centre, at this viewing angle
  const halfW = hw * Math.abs(Math.cos(az)) + hd * Math.abs(Math.sin(az));
  const halfH = (hw * Math.abs(Math.sin(az)) + hd * Math.abs(Math.cos(az))) * Math.sin(el) + (h / 2) * Math.cos(el);
  const tanV = Math.tan((FOV * Math.PI) / 360);
  return Math.max(halfH / tanV, halfW / (tanV * aspect * usable), min) * 1.3;
}

const placeAt = (c: THREE.Vector3, d: number, az: number, el: number) => new THREE.Vector3(c.x + Math.sin(az) * Math.cos(el) * d, c.y + Math.sin(el) * d, c.z + Math.cos(az) * Math.cos(el) * d);
const wrapAngle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

interface Goal {
  az: number;
  el: number;
  d: number;
  target: THREE.Vector3;
}

/** Puts the camera where the whole model fits, holds the orbit controls, and glides to a new view when asked. */
function Rig({ modelsRef, frame, frameKey, sidePx, spin, onTouch, resetKey, command, pinPoints, reduced }: { modelsRef: { current: THREE.Group | null }; frame: Frame; frameKey: string; sidePx: number; spin: boolean; onTouch: () => void; resetKey: number; command: Command | null; pinPoints: V3[]; reduced: boolean }) {
  const { camera, size, invalidate } = useThree();
  const controls = useRef<ComponentRef<typeof OrbitControls>>(null);
  const fit = useRef({ c: new THREE.Vector3(...frame.target), sz: new THREE.Vector3(frame.radius * 2, 1, frame.radius * 2), d: frame.radius * 3.4 });
  const goal = useRef<Goal | null>(null);
  const [view, setView] = useState(() => ({ target: new THREE.Vector3(...frame.target), d: frame.radius * 3.4 }));
  const room = () => ({ aspect: size.width / Math.max(1, size.height), usable: Math.max(0.4, 1 - (2 * sidePx) / Math.max(1, size.width)) });

  useEffect(() => {
    const cam = camera as THREE.PerspectiveCamera;
    const box = new THREE.Box3();
    const g = modelsRef.current;
    if (g) {
      g.updateMatrixWorld(true);
      box.setFromObject(g);
    }
    const c = box.isEmpty() ? new THREE.Vector3(...frame.target) : box.getCenter(new THREE.Vector3());
    const sz = box.isEmpty() ? new THREE.Vector3(frame.radius * 2, 1, frame.radius * 2) : box.getSize(new THREE.Vector3());
    const { aspect, usable } = room();
    const d = distanceFor(sz, frame.azimuth, frame.elevation, aspect, usable);
    fit.current = { c, sz, d };
    cam.position.copy(placeAt(c, d, frame.azimuth, frame.elevation));
    cam.lookAt(c);
    cam.updateProjectionMatrix();
    goal.current = null;
    setView({ target: c, d });
    invalidate();
    // Only a new part, a new view mode or the reset button re-frames. Turning a phone or editing the wiring must not undo the way the person turned the model.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [frameKey, resetKey, camera]);

  useEffect(() => {
    if (!command) return;
    const ctl = controls.current;
    if (!ctl) return;
    const { c, sz, d: dFit } = fit.current;
    const { aspect, usable } = room();
    const lo = view.d * 0.25 * 1.03;
    const hi = view.d * 3 * 0.97;
    let target = c.clone();
    let az = frame.azimuth;
    let el = frame.elevation;
    let d = dFit;
    if (command.kind === "top") {
      az = frame.face;
      el = 1.42;
      d = distanceFor(sz, az, el, aspect, usable);
    } else if (command.kind === "side") {
      az = frame.face;
      el = 0.1;
      d = distanceFor(sz, az, el, aspect, usable);
    } else if (command.kind === "pins" && pinPoints.length) {
      const box = new THREE.Box3().setFromPoints(pinPoints.map((p) => new THREE.Vector3(...p)));
      target = box.getCenter(new THREE.Vector3());
      box.expandByScalar(0.5);
      az = frame.face;
      el = 0.55;
      d = distanceFor(box.getSize(new THREE.Vector3()), az, el, aspect, usable, 2.2);
    } else if (command.kind === "focus" && command.point) {
      target = new THREE.Vector3(...command.point);
      // keep the way the person is looking, unless the feature faces away from them
      const cur = camera.position.clone().sub(ctl.target);
      az = Math.atan2(cur.x, cur.z);
      el = Math.max(0.5, Math.asin(THREE.MathUtils.clamp(cur.y / Math.max(cur.length(), 1e-6), -1, 1)));
      const n = command.facing;
      if (n && (Math.abs(n[0]) > 0.3 || Math.abs(n[2]) > 0.3)) {
        const dir = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
        if (dir.dot(new THREE.Vector3(...n).normalize()) < 0.45) {
          az = Math.atan2(n[0], n[2]);
          el = 0.62;
        }
      }
      d = dFit * (command.zoom ?? 0.7);
    }
    d = THREE.MathUtils.clamp(d, lo, hi);
    const next: Goal = { az, el, d, target };
    if (reduced) {
      camera.position.copy(placeAt(target, d, az, el));
      ctl.target.copy(target);
      ctl.update();
      goal.current = null;
    } else {
      goal.current = next;
    }
    invalidate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [command]);

  useFrame((_, dt) => {
    const g = goal.current;
    const ctl = controls.current;
    if (!g || !ctl) return;
    const f = 1 - Math.pow(0.0008, Math.min(dt, 0.05));
    const off = camera.position.clone().sub(ctl.target);
    const len = Math.max(off.length(), 1e-6);
    const az0 = Math.atan2(off.x, off.z);
    const el0 = Math.asin(THREE.MathUtils.clamp(off.y / len, -1, 1));
    const daz = wrapAngle(g.az - az0);
    const del = g.el - el0;
    const dd = g.d - len;
    const dt3 = g.target.distanceTo(ctl.target);
    if (Math.abs(daz) < 0.002 && Math.abs(del) < 0.002 && Math.abs(dd) < 0.01 && dt3 < 0.01) {
      ctl.target.copy(g.target);
      camera.position.copy(placeAt(g.target, g.d, g.az, g.el));
      goal.current = null;
    } else {
      ctl.target.lerp(g.target, f);
      camera.position.copy(placeAt(ctl.target, len + dd * f, az0 + daz * f, el0 + del * f));
    }
    ctl.update();
    invalidate();
  });

  return (
    <OrbitControls
      ref={controls}
      makeDefault
      enablePan={false}
      enableDamping
      dampingFactor={0.1}
      autoRotate={spin}
      autoRotateSpeed={1.2}
      target={view.target}
      minDistance={view.d * 0.25}
      maxDistance={view.d * 3}
      maxPolarAngle={Math.PI / 2 - 0.04}
      onStart={() => {
        goal.current = null;
        onTouch();
      }}
    />
  );
}

/** The scan-in effect: a bright blue line sweeps across the model, from left to right as the camera sees it, and the model appears behind it. */
function Reveal({ modelsRef, az, onDone }: { modelsRef: { current: THREE.Group | null }; az: number; onDone: () => void }) {
  const gl = useThree((s) => s.gl);
  const invalidate = useThree((s) => s.invalidate);
  // "right" is the sweep direction on the floor, "fwd" runs along the camera's line of sight
  const right = useMemo(() => new THREE.Vector3(Math.cos(az), 0, -Math.sin(az)), [az]);
  const fwd = useMemo(() => new THREE.Vector3(-Math.sin(az), 0, -Math.cos(az)), [az]);
  const plane = useMemo(() => new THREE.Plane(right.clone().negate(), -1e5), [right]);
  const bar = useRef<THREE.Mesh>(null);
  const span = useRef({ a: -4, b: 4, depth: 6, height: 3, cy: 0, u: 0 });
  const t = useRef(0);
  const done = useRef(false);
  const map = useMemo(() => {
    // a vertical glow: bright in the middle, gone at both ends
    const c = document.createElement("canvas");
    c.width = 8;
    c.height = 128;
    const x = c.getContext("2d");
    if (x) {
      const g = x.createLinearGradient(0, 0, 0, 128);
      g.addColorStop(0, "rgba(138,180,255,0)");
      g.addColorStop(0.5, "rgba(190,214,255,1)");
      g.addColorStop(1, "rgba(138,180,255,0)");
      x.fillStyle = g;
      x.fillRect(0, 0, 8, 128);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }, []);

  useLayoutEffect(() => {
    const g = modelsRef.current;
    const box = new THREE.Box3();
    if (g) {
      g.updateMatrixWorld(true);
      box.setFromObject(g);
    }
    if (!box.isEmpty()) {
      let sMin = Infinity;
      let sMax = -Infinity;
      let uMin = Infinity;
      let uMax = -Infinity;
      for (const x of [box.min.x, box.max.x]) {
        for (const z of [box.min.z, box.max.z]) {
          const s = right.x * x + right.z * z;
          const u = fwd.x * x + fwd.z * z;
          sMin = Math.min(sMin, s);
          sMax = Math.max(sMax, s);
          uMin = Math.min(uMin, u);
          uMax = Math.max(uMax, u);
        }
      }
      span.current = { a: sMin - 0.2, b: sMax + 0.2, depth: uMax - uMin + 2, height: box.max.y - box.min.y + 1.2, cy: (box.max.y + box.min.y) / 2, u: (uMin + uMax) / 2 };
    }
    // the plane stays in the renderer after the effect ends (moved far away), so no shader has to be rebuilt when it finishes
    plane.constant = span.current.a;
    gl.clippingPlanes = [plane];
    invalidate();
    return () => {
      gl.clippingPlanes = [];
    };
  }, [gl, plane, right, fwd, modelsRef, invalidate]);

  useFrame((_, dt) => {
    if (done.current) return;
    t.current += Math.min(dt, 0.05);
    const k = Math.min(1, t.current / 1.6);
    const e = 1 - Math.pow(1 - k, 3);
    const sp = span.current;
    const s = sp.a + (sp.b - sp.a) * e;
    plane.constant = s;
    const m = bar.current;
    if (m) {
      const at = s - 0.03;
      m.position.set(right.x * at + fwd.x * sp.u, sp.cy, right.z * at + fwd.z * sp.u);
      m.scale.set(sp.depth, sp.height, 1);
      (m.material as THREE.MeshBasicMaterial).opacity = k < 0.85 ? 0.9 : 0.9 * (1 - (k - 0.85) / 0.15);
    }
    if (k >= 1) {
      done.current = true;
      plane.constant = 1e5;
      if (m) m.visible = false;
      onDone();
    }
    invalidate();
  });

  return (
    <mesh ref={bar} rotation={[0, Math.atan2(right.x, right.z), 0]} renderOrder={10}>
      <planeGeometry args={[1, 1]} />
      <meshBasicMaterial map={map} transparent blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} side={THREE.DoubleSide} />
    </mesh>
  );
}

/** Lets the page ask for a new frame, for example after the callouts have been laid out. */
function InvalidateBridge({ bridge }: { bridge: { current: (() => void) | null } }) {
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => {
    bridge.current = invalidate;
    return () => {
      bridge.current = null;
    };
  }, [invalidate, bridge]);
  return null;
}

interface Pt {
  x: number;
  y: number;
  behind: boolean;
  /** 1 when the point faces the camera, down to 0 when it faces away (only for points that have a direction) */
  fade: number;
}

interface Probe {
  key: string;
  world: V3;
  /** the way the point faces */
  n?: V3;
}

/** Tells the page where every pin and feature is on screen, once per frame. */
function Projector({ items, onProject }: { items: Probe[]; onProject: (pts: Map<string, Pt>, w: number, h: number) => void }) {
  const { camera, size } = useThree();
  const out = useRef(new Map<string, Pt>());
  const v = useMemo(() => new THREE.Vector3(), []);
  const w = useMemo(() => new THREE.Vector3(), []);
  useFrame(() => {
    camera.updateMatrixWorld();
    for (const p of items) {
      let fade = 1;
      if (p.n) {
        w.set(camera.position.x - p.world[0], camera.position.y - p.world[1], camera.position.z - p.world[2]).normalize();
        fade = THREE.MathUtils.clamp((w.x * p.n[0] + w.y * p.n[1] + w.z * p.n[2] + 0.12) / 0.45, 0, 1);
      }
      v.set(...p.world).project(camera);
      out.current.set(p.key, { x: (v.x * 0.5 + 0.5) * size.width, y: (-v.y * 0.5 + 0.5) * size.height, behind: v.z > 1 || v.z < -1, fade });
    }
    onProject(out.current, size.width, size.height);
  });
  return null;
}

/** Tells the page when the model has really been drawn. */
function Ready({ onReady }: { onReady?: () => void }) {
  const frames = useRef(0);
  useFrame(() => {
    if (onReady && ++frames.current === 12) onReady();
  });
  return null;
}

function Scene({ bare, gridOn, lightTheme, partId, plan, frameKey, focusPin, selectedPin, spin, reduced, sidePx, resetKey, command, reveal, probes, pinPoints, onTouch, onProject, onRevealed, bridge }: { bare: boolean; gridOn: boolean; lightTheme: boolean; partId: PartId; plan: Plan; frameKey: string; focusPin: string | null; selectedPin: string | null; spin: boolean; reduced: boolean; sidePx: number; resetKey: number; command: Command | null; reveal: boolean; probes: Probe[]; pinPoints: V3[]; onTouch: () => void; onProject: (pts: Map<string, Pt>, w: number, h: number) => void; onRevealed: () => void; bridge: { current: (() => void) | null } }) {
  const { Model } = MODELS[partId];
  const modelsRef = useRef<THREE.Group>(null);
  const floor = Math.ceil((plan.frame.radius * 4.4) / 10) * 10;
  return (
    <>
      <Studio center={plan.frame.target} radius={plan.frame.radius} floor={floor} lightTheme={lightTheme} />
      {bare || !gridOn ? null : <Floor size={floor} lightTheme={lightTheme} />}
      {plan.blobs.map((b, i) => (
        <Blob key={i} pos={b.pos} r={b.r} />
      ))}
      <group ref={modelsRef}>
        {plan.showEsp ? <Esp32Model /> : null}
        <group position={plan.partPos} rotation={[0, plan.turn, 0]}>
          <Model />
        </group>
      </group>
      {plan.wires.map((w) => (
        <Wire key={w.key} wire={w} />
      ))}
      {plan.pins.map((p) => (
        <Marker key={p.key} pin={p} focus={!!focusPin && p.pinId === focusPin} selected={!!selectedPin && p.on === "part" && p.pinId === selectedPin} reduced={reduced} />
      ))}
      <Rig modelsRef={modelsRef} frame={plan.frame} frameKey={frameKey} sidePx={sidePx} spin={spin} onTouch={onTouch} resetKey={resetKey} command={command} pinPoints={pinPoints} reduced={reduced} />
      {reveal ? <Reveal modelsRef={modelsRef} az={plan.frame.azimuth} onDone={onRevealed} /> : null}
      <Projector items={probes} onProject={onProject} />
      <InvalidateBridge bridge={bridge} />
    </>
  );
}

// ───────────────────────── callouts ─────────────────────────

const MARGIN = 8;
const TOP = 50; // room for the buttons along the top edge
const BOTTOM = 38; // room for the hint and the legend
const GAP_Y = 6;

type Side = "L" | "R";
type Applier = (pts: Map<string, Pt>, w: number, h: number) => void;

/** Decides which side each callout goes to, then spreads each side out so no two overlap. */
function layout(pins: Pin3D[], pts: Map<string, Pt>, size: Map<string, [number, number]>, W: number): Map<string, { side: Side; y: number }> {
  const items = pins.map((p) => ({ p, pt: pts.get(p.key) as Pt | undefined })).filter((i): i is { p: Pin3D; pt: Pt } => !!i.pt);
  const sideOf = new Map<string, Side>();
  const hasEsp = items.some((i) => i.p.on === "esp");
  if (hasEsp) {
    // the ESP32 callouts go on the side where the ESP32 is on screen, the part's on the other side
    const avg = (on: "part" | "esp") => {
      const xs = items.filter((i) => i.p.on === on).map((i) => i.pt.x);
      return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : W / 2;
    };
    const espLeft = avg("esp") <= avg("part");
    for (const i of items) sideOf.set(i.p.key, (i.p.on === "esp") === espLeft ? "L" : "R");
  } else {
    const mid: typeof items = [];
    let l = 0;
    let r = 0;
    for (const i of items) {
      if (i.pt.x < W * 0.4) (sideOf.set(i.p.key, "L"), l++);
      else if (i.pt.x > W * 0.6) (sideOf.set(i.p.key, "R"), r++);
      else mid.push(i);
    }
    for (const i of mid.sort((a, b) => a.pt.x - b.pt.x)) {
      const s: Side = l < r || (l === r && i.pt.x < W / 2) ? "L" : "R";
      sideOf.set(i.p.key, s);
      s === "L" ? l++ : r++;
    }
  }
  return placeColumns(items, sideOf, size);
}

function placeColumns(items: { p: Pin3D; pt: Pt }[], sideOf: Map<string, Side>, size: Map<string, [number, number]>) {
  const res = new Map<string, { side: Side; y: number }>();
  const H = Math.max(...Array.from(size.values()).map((s) => s[1]), 26);
  for (const side of ["L", "R"] as Side[]) {
    const col = items.filter((i) => sideOf.get(i.p.key) === side).sort((a, b) => a.pt.y - b.pt.y);
    const ys = col.map((i) => i.pt.y - H / 2);
    for (let k = 1; k < ys.length; k++) ys[k] = Math.max(ys[k], ys[k - 1] + H + GAP_Y);
    col.forEach((i, k) => res.set(i.p.key, { side, y: Math.max(TOP, ys[k]) }));
  }
  return res;
}

function Callouts({ pins, focusPin, selectedPin, compact, onPick, register, bridge }: { pins: Pin3D[]; focusPin: string | null; selectedPin: string | null; compact: boolean; onPick?: (pin: PickedPin) => void; register: (a: Applier) => () => void; bridge: { current: (() => void) | null } }) {
  const chips = useRef(new Map<string, HTMLElement>());
  const lines = useRef(new Map<string, SVGGElement>());
  const sizes = useRef(new Map<string, [number, number]>());

  useEffect(() => {
    sizes.current.clear();
  }, [pins, compact]);

  useEffect(() => {
    const unregister = register((pts, W, H) => {
      // read every size first, then write: one layout pass per frame
      for (const p of pins) {
        if (sizes.current.has(p.key)) continue;
        const el = chips.current.get(p.key);
        if (el) sizes.current.set(p.key, [el.offsetWidth, el.offsetHeight]);
      }
      const place = layout(pins, pts, sizes.current, W);
      const yMax = H - (compact ? BOTTOM + 14 : BOTTOM);
      // keep the last callouts on screen, working back up
      for (const side of ["L", "R"] as Side[]) {
        const col = pins.filter((p) => place.get(p.key)?.side === side).sort((a, b) => (place.get(a.key)?.y ?? 0) - (place.get(b.key)?.y ?? 0));
        for (let k = col.length - 1; k >= 0; k--) {
          const me = place.get(col[k].key);
          const next = col[k + 1] ? place.get(col[k + 1].key) : null;
          const h = sizes.current.get(col[k].key)?.[1] ?? 26;
          if (me) me.y = Math.min(me.y, next ? next.y - h - GAP_Y : yMax - h);
        }
      }
      for (const p of pins) {
        const el = chips.current.get(p.key);
        const ln = lines.current.get(p.key);
        const pt = pts.get(p.key);
        const pl = place.get(p.key);
        const sz = sizes.current.get(p.key);
        if (!el || !ln || !pt || !pl || !sz) continue;
        const [w, h] = sz;
        const left = pl.side === "L" ? MARGIN : W - MARGIN - w;
        el.style.transform = `translate(${left}px, ${pl.y}px)`;
        el.style.opacity = pt.behind ? "0" : "1";
        const ex = pl.side === "L" ? left + w : left;
        const ey = pl.y + h / 2;
        for (const path of Array.from(ln.children) as SVGPathElement[]) path.setAttribute("d", `M${pt.x.toFixed(1)} ${pt.y.toFixed(1)}L${ex.toFixed(1)} ${ey.toFixed(1)}`);
        ln.style.opacity = pt.behind ? "0" : "1";
      }
    });
    bridge.current?.(); // draw one frame so the callouts appear even when nothing else is moving
    return unregister;
  }, [pins, compact, register, bridge]);

  const isSelected = (p: Pin3D) => !!selectedPin && p.on === "part" && p.pinId === selectedPin;
  const isFocus = (p: Pin3D) => !!focusPin && p.pinId === focusPin;

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      <svg className="absolute inset-0 h-full w-full" aria-hidden>
        {pins.map((p) => (
          <g
            key={p.key}
            ref={(el) => {
              if (el) lines.current.set(p.key, el);
              else lines.current.delete(p.key);
            }}
            style={{ opacity: 0 }}
          >
            <path fill="none" stroke="var(--bg)" strokeOpacity={0.75} strokeWidth={4} strokeLinecap="round" />
            <path fill="none" stroke={VAR[p.status]} strokeWidth={isFocus(p) || isSelected(p) ? 2.5 : 1.5} strokeLinecap="round" />
          </g>
        ))}
      </svg>
      {pins.map((p) => {
        const cls = cn("absolute left-0 top-0 flex items-center gap-1.5 whitespace-nowrap rounded-full border bg-bg/90 px-2 py-0.5 text-[11px] font-bold shadow-lg backdrop-blur sm:px-2.5 sm:py-1 sm:text-xs", isFocus(p) || isSelected(p) ? "border-fg" : "border-line");
        const inner = (
          <>
            <span aria-hidden className={cn("h-2.5 w-2.5 shrink-0 rounded-full", DOT[p.status])} />
            <span>{p.text}</span>
            {p.sub && !compact ? <span className="font-normal text-muted">{p.sub}</span> : null}
          </>
        );
        const setRef = (el: HTMLElement | null) => {
          if (el) chips.current.set(p.key, el);
          else chips.current.delete(p.key);
        };
        return onPick && p.pick ? (
          <button key={p.key} ref={setRef} type="button" data-ui onClick={() => onPick(p.pick as PickedPin)} aria-label={`${p.text}${p.sub ? ", " + p.sub : ""}`} aria-pressed={isSelected(p)} className={cn(cls, "pointer-events-auto cursor-pointer hover:border-fg")} style={{ opacity: 0 }}>
            {inner}
          </button>
        ) : (
          <div key={p.key} ref={setRef} className={cls} style={{ opacity: 0 }}>
            {inner}
          </div>
        );
      })}
    </div>
  );
}

// ───────────────────────── features (hotspots) ─────────────────────────

function HotspotDots({ items, activeId, engaged, onPick, register, bridge }: { items: readonly Hotspot[]; activeId: string | null; engaged: boolean; onPick: (id: string) => void; register: (a: Applier) => () => void; bridge: { current: (() => void) | null } }) {
  const els = useRef(new Map<string, HTMLButtonElement>());
  useEffect(() => {
    const unregister = register((pts, W) => {
      for (const h of items) {
        const el = els.current.get(h.id);
        const pt = pts.get(`h:${h.id}`);
        if (!el || !pt) continue;
        const a = pt.behind ? 0 : pt.fade;
        el.style.transform = `translate(${pt.x.toFixed(1)}px, ${pt.y.toFixed(1)}px)`;
        el.style.opacity = a.toFixed(2);
        el.style.pointerEvents = a > 0.3 ? "auto" : "none";
        el.dataset.flip = pt.x > W * 0.6 ? "1" : "0";
      }
    });
    bridge.current?.();
    return unregister;
  }, [items, register, bridge]);

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      {items.map((h) => {
        const on = activeId === h.id;
        const warn = h.tone === "warn";
        return (
          <button
            key={h.id}
            ref={(el) => {
              if (el) els.current.set(h.id, el);
              else els.current.delete(h.id);
            }}
            type="button"
            data-ui
            data-hotspot={h.id}
            aria-label={h.label}
            aria-pressed={on}
            onClick={() => onPick(h.id)}
            className="group pointer-events-auto absolute left-0 top-0 -ml-3.5 -mt-3.5 flex h-7 w-7 items-center justify-center rounded-full outline-none before:absolute before:-inset-2 before:content-['']"
            style={{ opacity: 0 }}
          >
            {!engaged && !on ? <span aria-hidden className={cn("absolute inset-0 rounded-full opacity-60 motion-safe:animate-ping", warn ? "bg-yellow" : "bg-blue")} /> : null}
            <span aria-hidden className={cn("relative flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold ring-2 transition-transform group-hover:scale-110 group-focus-visible:ring-fg motion-reduce:transition-none", on ? "scale-110 bg-ink text-paper ring-blue" : warn ? "bg-yellow text-dark-ink ring-paper/80" : "bg-blue text-accent-ink ring-paper/80")}>
              {warn ? "!" : <Plus className="h-4 w-4" strokeWidth={3} />}
            </span>
            <span aria-hidden className="pointer-events-none absolute left-full top-1/2 ml-2 -translate-y-1/2 whitespace-nowrap rounded-full border border-line bg-bg/95 px-2 py-0.5 text-[11px] font-bold opacity-0 shadow-lg transition group-hover:opacity-100 group-focus-visible:opacity-100 group-data-[flip=1]:left-auto group-data-[flip=1]:right-full group-data-[flip=1]:ml-0 group-data-[flip=1]:mr-2">
              {h.label}
            </span>
          </button>
        );
      })}
    </div>
  );
}

function HotspotCard({ items, activeId, onSelect, onClose }: { items: readonly Hotspot[]; activeId: string; onSelect: (id: string) => void; onClose: () => void }) {
  const i = items.findIndex((h) => h.id === activeId);
  const h = items[i];
  if (!h) return null;
  const go = (step: number) => onSelect(items[(i + step + items.length) % items.length].id);
  const warn = h.tone === "warn";
  return (
    <div data-ui role="region" aria-live="polite" aria-label={`About: ${h.label}`} className={cn("plate absolute inset-x-2 bottom-2 z-10 rounded-[10px] border bg-paper-2 p-3 sm:inset-x-auto sm:bottom-3 sm:left-3 sm:w-[23rem]", warn ? "border-yellow/70" : "border-line")}>
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <p className={cn("text-sm font-bold", warn && "text-yellow-t")}>{h.label}</p>
          <p className="mt-1 text-[13px] leading-relaxed text-soft">{h.text}</p>
        </div>
        <button type="button" onClick={onClose} aria-label="Close" className="-mr-1 -mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-fg/10 hover:text-fg">
          <X aria-hidden className="h-4 w-4" />
        </button>
      </div>
      {items.length > 1 ? (
        <div className="mt-2 flex items-center justify-between text-xs text-muted">
          <span>
            {i + 1} of {items.length}
          </span>
          <span className="flex gap-1">
            <button type="button" onClick={() => go(-1)} aria-label="Previous feature" className="flex h-8 w-8 items-center justify-center rounded-lg border border-line hover:bg-fg/10">
              <ChevronLeft aria-hidden className="h-4 w-4" />
            </button>
            <button type="button" onClick={() => go(1)} aria-label="Next feature" className="flex h-8 w-8 items-center justify-center rounded-lg border border-line hover:bg-fg/10">
              <ChevronRight aria-hidden className="h-4 w-4" />
            </button>
          </span>
        </div>
      ) : null}
    </div>
  );
}

// ───────────────────────── hover tip ─────────────────────────

interface TipApi {
  show: (title: string, text: string | undefined, x: number, y: number, boxW: number) => void;
  hide: () => void;
}

function HoverTip({ api }: { api: { current: TipApi | null } }) {
  const box = useRef<HTMLDivElement>(null);
  const title = useRef<HTMLParagraphElement>(null);
  const body = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    api.current = {
      show: (t, text, x, y, boxW) => {
        const el = box.current;
        if (!el || !title.current || !body.current) return;
        title.current.textContent = t;
        body.current.textContent = text ?? "";
        body.current.style.display = text ? "block" : "none";
        el.style.display = "block";
        const w = el.offsetWidth;
        el.style.transform = `translate(${Math.max(4, x + 16 + w > boxW ? x - 12 - w : x + 16)}px, ${Math.max(4, y + 14)}px)`;
      },
      hide: () => {
        if (box.current) box.current.style.display = "none";
      },
    };
    return () => {
      api.current = null;
    };
  }, [api]);
  return (
    <div ref={box} role="tooltip" className="pointer-events-none absolute left-0 top-0 z-20 hidden w-max max-w-[15rem] rounded-lg border border-line bg-bg/95 px-2.5 py-1.5 text-xs shadow-lg backdrop-blur">
      <p ref={title} className="font-bold" />
      <p ref={body} className="mt-0.5 leading-snug text-soft" />
    </div>
  );
}

// ───────────────────────── the viewer ─────────────────────────

const PRESETS: { kind: "top" | "side" | "pins"; label: string }[] = [
  { kind: "top", label: "Top" },
  { kind: "side", label: "Side" },
  { kind: "pins", label: "Pins" },
];

export default function PartViewer({ partId, wiring = null, focusPin = null, autoRotate, className, hotspots, activeHotspot, onHotspot, selectedPin = null, onPinClick, pickBoard = false, reveal = false, fill = false, heightClass, pinNames, bare = false, onReady }: PartViewerProps) {
  const reduced = useReducedMotion();
  const lightTheme = useLightTheme();
  // Only the ESP32 itself draws a pin that depends on the pointer, so the plan of every other part stays put while the mouse moves over the pin table.
  const espFocus = partId === "esp32" ? focusPin : null;
  const plan = useMemo(() => buildPlan(partId, wiring, espFocus), [partId, wiring, espFocus]);
  const frameKey = `${partId}:${wiring ? "wiring" : "part"}`;
  const [supported, setSupported] = useState<boolean | null>(null);
  const [labelsOn, setLabelsOn] = useState(pinNames ?? true);
  const [dotsOn, setDotsOn] = useState(true);
  const [gridOn, setGridOn] = useState(true);
  const [spinWanted, setSpinWanted] = useState(true);
  const [touched, setTouched] = useState(false);
  const [resetKey, setResetKey] = useState(0);
  const [compact, setCompact] = useState(false);
  const [coarse, setCoarse] = useState(false);
  const [preset, setPreset] = useState<"top" | "side" | "pins" | null>(null);
  const [command, setCommand] = useState<Command | null>(null);
  const [revealing, setRevealing] = useState(reveal);
  const [engaged, setEngaged] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [innerActive, setInnerActive] = useState<string | null>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const canvasDomRef = useRef<HTMLCanvasElement | null>(null);
  const appliers = useRef(new Set<Applier>());
  const lastPts = useRef(new Map<string, Pt>());
  const lastSize = useRef<[number, number]>([0, 0]);
  const bridge = useRef<(() => void) | null>(null);
  const tip = useRef<TipApi | null>(null);
  const downAt = useRef<{ x: number; y: number } | null>(null);
  const cmdN = useRef(0);

  useEffect(() => {
    if (pinNames !== undefined) setLabelsOn(pinNames);
  }, [pinNames]);
  useEffect(() => setSupported(canWebGL()), []);
  useEffect(() => setCoarse(window.matchMedia("(pointer: coarse)").matches), []);
  useEffect(() => setRevealing(reveal && !reduced), [reveal, reduced, partId]);

  // a narrow box (a phone) gets short callouts and a closer camera, so the model stays big enough to see
  useLayoutEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const apply = () => setCompact(el.clientWidth < 500);
    apply();
    const ro = new ResizeObserver(apply);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // a plain mouse wheel scrolls the page. Ctrl or Cmd with the wheel (or a pinch on a trackpad) zooms the model.
  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (!(e.ctrlKey || e.metaKey)) e.stopPropagation();
    };
    el.addEventListener("wheel", onWheel, { capture: true });
    return () => el.removeEventListener("wheel", onWheel, { capture: true });
  }, [supported]);

  // features: dots on the model, a card with the text, and a camera that comes close to the one that is open
  const showDots = !!hotspots?.length && dotsOn && !wiring;
  const active = activeHotspot !== undefined ? activeHotspot : innerActive;
  const activeSpot = showDots && active ? hotspots?.find((h) => h.id === active) ?? null : null;
  const send = useCallback((c: Omit<Command, "n">) => setCommand({ ...c, n: ++cmdN.current }), []);
  useEffect(() => {
    if (activeSpot) send({ kind: "focus", point: activeSpot.pos, zoom: activeSpot.zoom, facing: activeSpot.n });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeSpot?.id]);
  const pickSpot = useCallback(
    (id: string | null) => {
      setInnerActive(id);
      if (id) {
        setEngaged(true);
        setTouched(true);
        setPreset(null);
      }
      onHotspot?.(id);
    },
    [onHotspot],
  );
  useEffect(() => {
    if (!activeSpot && !expanded) return;
    const on = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (activeSpot) pickSpot(null);
        else if (expanded) setExpanded(false);
      }
    };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, [activeSpot, expanded, pickSpot]);

  const wantSpin = (autoRotate ?? !wiring) && spinWanted && !touched && !reduced && !activeSpot;
  const animate = wantSpin || (plan.hasError && !reduced) || revealing;
  const name = PART_NAMES[partId];
  const hasPins = plan.pins.length > 0;
  const sidePx = labelsOn && !bare && hasPins ? (compact ? 62 : 150) : 0;

  // everything that is projected to the screen each frame
  const pickable = useMemo(() => [...plan.pins.filter((p) => p.pick || p.tip), ...(pickBoard ? plan.boardPins : [])], [plan, pickBoard]);
  const probes = useMemo<Probe[]>(() => [...plan.pins, ...(pickBoard ? plan.boardPins : []), ...(showDots ? (hotspots ?? []).map((h) => ({ key: `h:${h.id}`, world: h.pos, n: h.n ?? ([0, 1, 0] as V3) })) : [])], [plan, pickBoard, showDots, hotspots]);
  const pinPoints = useMemo(() => plan.pins.filter((p) => p.on === "part").map((p) => p.world), [plan]);
  const canPins = partId !== "esp32" && !wiring && pinPoints.length > 0;

  const register = useCallback((a: Applier) => {
    appliers.current.add(a);
    return () => {
      appliers.current.delete(a);
    };
  }, []);
  const onProject = useCallback((pts: Map<string, Pt>, w: number, h: number) => {
    lastPts.current = pts;
    lastSize.current = [w, h];
    appliers.current.forEach((a) => a(pts, w, h));
  }, []);

  /** the pin whose marker is nearest to the pointer, within `reach` pixels */
  const nearest = (x: number, y: number, reach: number): Pin3D | null => {
    let best: Pin3D | null = null;
    let bestD = reach;
    for (const p of pickable) {
      const pt = lastPts.current.get(p.key);
      if (!pt || pt.behind) continue;
      const d = Math.hypot(pt.x - x, pt.y - y);
      if (d <= bestD) {
        best = p;
        bestD = d;
      }
    }
    return best;
  };
  const inUi = (e: ReactPointerEvent) => !!(e.target as HTMLElement).closest("button,[data-ui]");
  const onDown = (e: ReactPointerEvent) => {
    downAt.current = inUi(e) ? null : { x: e.clientX, y: e.clientY };
  };
  const onUp = (e: ReactPointerEvent) => {
    const d = downAt.current;
    downAt.current = null;
    const box = boxRef.current;
    if (!d || !box || !onPinClick) return;
    if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > 6) return; // that was a drag
    const r = box.getBoundingClientRect();
    const hit = nearest(e.clientX - r.left, e.clientY - r.top, e.pointerType === "touch" ? 26 : 15);
    if (hit?.pick) onPinClick(hit.pick);
  };
  const onMove = (e: ReactPointerEvent) => {
    const box = boxRef.current;
    if (!box || e.pointerType === "touch" || e.buttons || inUi(e)) {
      tip.current?.hide();
      return;
    }
    const r = box.getBoundingClientRect();
    const x = e.clientX - r.left;
    const y = e.clientY - r.top;
    const hit = nearest(x, y, 12);
    if (hit?.tip) {
      tip.current?.show(hit.tip.title, hit.tip.text, x, y, r.width);
      box.style.cursor = onPinClick && hit.pick ? "pointer" : "";
    } else {
      tip.current?.hide();
      box.style.cursor = "";
    }
  };

  const fallback = (
    <div className="flex h-full min-h-[200px] items-center justify-center px-6 text-center text-sm leading-relaxed text-muted">
      The 3D view needs WebGL, and this browser has it switched off. The pin table on this page has the same information.
    </div>
  );

  const iconBtn = "pointer-events-auto flex h-9 w-9 items-center justify-center rounded-lg border border-line bg-paper-2/90 text-soft backdrop-blur-md transition hover:border-line-strong hover:bg-paper-3 hover:text-fg aria-pressed:border-blue/50 aria-pressed:bg-blue/15 aria-pressed:text-blue-t";

  return (
    <div
      ref={boxRef}
      role="group"
      aria-label={`3D view of the ${name}. Drag to turn it.`}
      onPointerDown={onDown}
      onPointerUp={onUp}
      onPointerMove={onMove}
      onPointerLeave={() => tip.current?.hide()}
      className={cn(
        "touch-pan-y select-none overflow-hidden",
        !bare && "stage plate border border-line",
        expanded
          ? "fixed inset-3 z-50 rounded-xl shadow-2xl sm:inset-5"
          : cn("relative w-full rounded-[10px]", fill ? "h-full min-h-[340px]" : (heightClass ?? "h-[390px] sm:h-[430px]"), className),
      )}
    >
      {supported === false ? (
        fallback
      ) : supported ? (
        <Boundary fallback={fallback}>
          <Canvas shadows frameloop={animate ? "always" : "demand"} dpr={[1, 2]} gl={{ antialias: true, alpha: true, preserveDrawingBuffer: true }} onCreated={({ gl }) => { canvasDomRef.current = gl.domElement; gl.toneMapping = THREE.NeutralToneMapping; gl.toneMappingExposure = 1; }} camera={{ fov: FOV, near: 0.1, far: 400, position: [0, 12, 16] }} style={{ position: "absolute", inset: 0 }}>
            <Ready onReady={onReady} />
            <Scene bare={bare} gridOn={gridOn} lightTheme={lightTheme} partId={partId} plan={plan} frameKey={frameKey} focusPin={focusPin} selectedPin={selectedPin} spin={wantSpin} reduced={reduced} sidePx={sidePx} resetKey={resetKey} command={command} reveal={revealing} probes={probes} pinPoints={pinPoints} onTouch={() => (setTouched(true), setPreset(null))} onProject={onProject} onRevealed={() => setRevealing(false)} bridge={bridge} />
          </Canvas>
          {labelsOn && !bare && hasPins ? <Callouts pins={plan.pins} focusPin={focusPin} selectedPin={selectedPin} compact={compact} onPick={onPinClick} register={register} bridge={bridge} /> : null}
          {showDots && hotspots ? <HotspotDots items={hotspots} activeId={activeSpot?.id ?? null} engaged={engaged} onPick={(id) => pickSpot(id === active ? null : id)} register={register} bridge={bridge} /> : null}
          <HoverTip api={tip} />

          {bare ? null : (
            <>
          <div className="pointer-events-none absolute left-2 top-2 flex gap-1.5">
            {(canPins ? PRESETS : PRESETS.filter((p) => p.kind !== "pins")).map((p) => (
              <button
                key={p.kind}
                type="button"
                data-ui
                aria-pressed={preset === p.kind}
                onClick={() => {
                  setPreset(p.kind);
                  setTouched(true);
                  if (activeSpot) pickSpot(null);
                  send({ kind: p.kind });
                }}
                className={cn(iconBtn, "w-auto px-2.5 text-xs font-bold aria-pressed:border-blue aria-pressed:bg-blue/15")}
              >
                {p.label}
              </button>
            ))}
          </div>
          <div className="pointer-events-none absolute right-2 top-2 flex gap-1.5">
            {[
              { label: "Reset view", icon: <RotateCcw aria-hidden className="h-4 w-4" />, on: () => (setResetKey((k) => k + 1), setTouched(false), setPreset(null)) },
              { label: wantSpin ? "Stop turning" : "Turn slowly", icon: wantSpin ? <Pause aria-hidden className="h-4 w-4" /> : <Play aria-hidden className="h-4 w-4" />, on: () => (setSpinWanted(!wantSpin), setTouched(false)) },
              ...(hasPins ? [{ label: labelsOn ? "Hide pin names" : "Show pin names", icon: <Tag aria-hidden className="h-4 w-4" />, on: () => setLabelsOn(!labelsOn), pressed: labelsOn }] : []),
              ...(hotspots?.length && !wiring ? [{ label: dotsOn ? "Hide feature dots" : "Show feature dots", icon: <ScanSearch aria-hidden className="h-4 w-4" />, on: () => (setDotsOn(!dotsOn), dotsOn && pickSpot(null)), pressed: dotsOn }] : []),
              { label: gridOn ? "Hide CAD grid" : "Show CAD grid", icon: <Grid3x3 aria-hidden className="h-4 w-4" />, on: () => setGridOn((g) => !g), pressed: gridOn },
              {
                label: "Capture 3D snapshot PNG",
                icon: <Camera aria-hidden className="h-4 w-4" />,
                on: () => {
                  const c = canvasDomRef.current;
                  if (!c) return;
                  const a = document.createElement("a");
                  a.href = c.toDataURL("image/png");
                  a.download = `aurix-${partId}-3d.png`;
                  a.click();
                },
              },
              { label: expanded ? "Exit fullscreen" : "Expand 3D view", icon: expanded ? <Minimize2 aria-hidden className="h-4 w-4" /> : <Maximize2 aria-hidden className="h-4 w-4" />, on: () => setExpanded((v) => !v), pressed: expanded },
            ].map((b) => (
              <button key={b.label} type="button" data-ui title={b.label} aria-label={b.label} aria-pressed={"pressed" in b ? b.pressed : undefined} onClick={b.on} className={iconBtn}>
                {b.icon}
              </button>
            ))}
          </div>

            </>
          )}

          {activeSpot && hotspots ? <HotspotCard items={hotspots} activeId={activeSpot.id} onSelect={pickSpot} onClose={() => pickSpot(null)} /> : null}

          {!activeSpot && !bare ? (
            <div className="pointer-events-none absolute inset-x-3 bottom-2 flex flex-wrap items-end justify-between gap-x-4 gap-y-1 text-xs text-muted">
              <p>
                {coarse ? "Drag to turn. Pinch to zoom." : "Drag to turn. Ctrl and scroll to zoom."}
                {showDots ? (compact ? " Tap a dot." : " Click a dot to read about it.") : ""}
                {compact ? "" : " Grid squares are 1 cm."}
              </p>
              {wiring ? (
                <ul className="flex flex-wrap gap-x-3">
                  {([["ok", "Right"], ["warn", "Check"], ["error", "Wrong"], ["unset", "No wire"]] as [PinStatus, string][]).map(([k, t]) => (
                    <li key={k} className="flex items-center gap-1.5">
                      <span aria-hidden className={cn("h-2 w-2 rounded-full", DOT[k])} />
                      {t}
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          ) : null}
        </Boundary>
      ) : (
        <div className="flex h-full items-center justify-center text-sm text-muted">Loading the 3D view</div>
      )}
    </div>
  );
}
