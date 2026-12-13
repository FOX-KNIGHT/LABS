"use client";
// Interactive multi-component ESP32 3D bench viewer.
// Mounts Esp32Model + optional BreadboardModel + any set of kit sensors/actuators,
// draws semantic color-coded 3D jumper wires, enables direct 3D pin-to-pin wiring,
// shows Wi-Fi / USB 5 V overload telemetry rings in 3D, and smoothly flies the camera to findings.

import type {} from "@react-three/fiber";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Environment, Lightformer, OrbitControls } from "@react-three/drei";
import { Activity, Camera, Cpu, Focus, Grid3x3, Layers, Maximize2, Minimize2, Pause, Play, RotateCcw, Tag, Unplug, Wifi, Zap, ZoomIn, ZoomOut } from "lucide-react";
import { Component, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ComponentRef, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import * as THREE from "three";
import type { Esp32Ref } from "@/content/part-types";
import { cn } from "../styles";
import { Esp32Model } from "./esp32";
import { BreadboardModel } from "./modules";
import { Tube, type V3 } from "./primitives";
import { MODELS } from "./registry";
import {
  ESP_ANTENNA_WORLD,
  ESP_USB_WORLD,
  WIRE_HEX,
  type PlacedPart3D,
  type SystemLayoutPlan,
  type SystemPin3D,
  type SystemResistor3D,
  type SystemWire3D,
} from "./system-layout";
import { gridFloor, softShadow } from "./textures";

export interface ArmedPin {
  instanceId: string;
  pinId: string;
  partLabel: string;
  pinLabel: string;
}

export interface SystemFocusRequest {
  n: number;
  point: V3;
  zoom?: number;
  instanceId?: string;
  pinId?: string;
  espRef?: string;
}

export interface SystemViewer3DProps {
  plan: SystemLayoutPlan;
  armedPin: ArmedPin | null;
  selectedInstanceId: string | null;
  focusRequest: SystemFocusRequest | null;
  showBreadboard: boolean;
  onToggleBreadboard: () => void;
  onSelectPart: (instanceId: string | null) => void;
  onPickPartPin: (pin: { instanceId: string; pinId: string; partLabel: string; pinLabel: string }) => void;
  onPickEspPin: (espRef: Esp32Ref) => void;
  onDisconnectArmed?: () => void;
  onClearArm?: () => void;
  fallbackDiagram?: ReactNode;
  className?: string;
}

const FOV = 34;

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

class CanvasBoundary extends Component<{ children: ReactNode; fallback: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

function BlobShadow({ pos, r }: { pos: V3; r: number }) {
  return (
    <mesh position={[pos[0], -0.02, pos[2]]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={-1}>
      <planeGeometry args={[r * 2.35, r * 2.35]} />
      <meshBasicMaterial map={softShadow()} transparent depthWrite={false} toneMapped={false} />
    </mesh>
  );
}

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

function StudioLights({ center, radius, floor, lightTheme }: { center: V3; radius: number; floor: number; lightTheme: boolean }) {
  const light = useRef<THREE.DirectionalLight>(null);
  useLayoutEffect(() => {
    const l = light.current;
    if (!l) return;
    l.target.position.set(center[0], 0, center[2]);
    l.target.updateMatrixWorld();
    l.position.set(center[0] - radius * 0.9 - 3, radius * 2.2 + 8, center[2] + radius * 0.8 + 4);
    const s = radius * 1.85;
    const cam = l.shadow.camera;
    cam.left = -s;
    cam.right = s;
    cam.top = s;
    cam.bottom = -s;
    cam.near = 0.5;
    cam.far = radius * 8 + 36;
    cam.updateProjectionMatrix();
  }, [center, radius]);

  return (
    <>
      <Environment resolution={256}>
        <color attach="background" args={[lightTheme ? "#d4dff0" : "#1c2338"]} />
        <Lightformer form="rect" intensity={lightTheme ? 2.5 : 2.2} color="#ffffff" position={[0, 8, 2]} rotation-x={Math.PI / 2} scale={[18, 12, 1]} />
        <Lightformer form="rect" intensity={1.5} color="#cfe0ff" position={[-10, 4, 2]} rotation-y={Math.PI / 2} scale={[12, 5, 1]} />
        <Lightformer form="rect" intensity={1.3} color="#ffe8d0" position={[10, 4, -3]} rotation-y={-Math.PI / 2} scale={[12, 4, 1]} />
        <Lightformer form="rect" intensity={0.9} color="#ffffff" position={[0, 3, 12]} scale={[14, 3.5, 1]} />
        <Lightformer form="ring" intensity={1.0} color="#9fc0ff" position={[0, 1.5, -12]} scale={8} />
        <Lightformer form="rect" intensity={lightTheme ? 1.5 : 1.15} color="#dfe6f5" position={[0, -3, 0]} rotation-x={-Math.PI / 2} scale={[42, 42, 1]} />
      </Environment>
      <ambientLight intensity={lightTheme ? 0.36 : 0.22} />
      <directionalLight ref={light} castShadow intensity={1.45} color="#fff5ea" shadow-mapSize={[2048, 2048]} shadow-bias={-0.0004} shadow-normalBias={0.03} shadow-radius={5} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[center[0], 0.004, center[2]]} receiveShadow renderOrder={-2}>
        <planeGeometry args={[floor, floor]} />
        <shadowMaterial transparent opacity={lightTheme ? 0.26 : 0.42} />
      </mesh>
    </>
  );
}

function GridFloor({ size, center, lightTheme }: { size: number; center: V3; lightTheme: boolean }) {
  const map = useMemo(() => gridFloor(size, lightTheme), [size, lightTheme]);
  return (
    <mesh position={[center[0], -0.04, center[2]]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={-3}>
      <planeGeometry args={[size, size]} />
      <meshBasicMaterial map={map} transparent depthWrite={false} toneMapped={false} />
    </mesh>
  );
}

function AxialResistor3D({ item }: { item: SystemResistor3D }) {
  return (
    <group position={item.pos} rotation={[0, item.rotY, Math.PI / 2]}>
      <mesh>
        <cylinderGeometry args={[0.025, 0.025, 0.72, 10]} />
        <meshStandardMaterial color="#c8cfd9" metalness={0.85} roughness={0.22} />
      </mesh>
      <mesh>
        <cylinderGeometry args={[0.095, 0.095, 0.34, 16]} />
        <meshStandardMaterial color="#d9c29c" roughness={0.55} />
      </mesh>
      {item.bands.map((col, idx) => (
        <mesh key={idx} position={[0, -0.08 + idx * 0.08, 0]}>
          <cylinderGeometry args={[0.099, 0.099, 0.036, 16]} />
          <meshStandardMaterial color={col} roughness={0.4} />
        </mesh>
      ))}
    </group>
  );
}

function PinMarker({
  pin,
  armed,
  focused,
  dimmed,
  reduced,
}: {
  pin: SystemPin3D;
  armed: boolean;
  focused: boolean;
  dimmed: boolean;
  reduced: boolean;
}) {
  const ref = useRef<THREE.Mesh>(null);
  const showDot = pin.on === "part" || pin.status !== "unset" || armed || focused;
  useFrame(({ clock }) => {
    const m = ref.current;
    if (!m) return;
    const base = armed || focused ? 1.55 : pin.on === "esp" && pin.status === "unset" ? 0.65 : 1;
    const pulse = pin.status === "error" && !reduced ? 1 + 0.28 * Math.sin(clock.elapsedTime * 6) : 1;
    m.scale.setScalar(base * pulse);
  });

  if (!showDot && dimmed) return null;
  const radius = pin.on === "esp" ? 0.085 : 0.105;

  return (
    <group position={pin.world}>
      {showDot ? (
        <mesh ref={ref}>
          <sphereGeometry args={[radius, 16, 12]} />
          <meshStandardMaterial
            color={armed ? "#6094ff" : WIRE_HEX[pin.status]}
            emissive={armed ? "#6094ff" : WIRE_HEX[pin.status]}
            emissiveIntensity={armed || focused ? 0.9 : dimmed ? 0.18 : 0.55}
            roughness={0.32}
            transparent={dimmed}
            opacity={dimmed ? 0.45 : 1}
          />
        </mesh>
      ) : (
        <mesh ref={ref}>
          <sphereGeometry args={[0.07, 12, 10]} />
          <meshBasicMaterial color="#9aa6bf" transparent opacity={0.38} />
        </mesh>
      )}
      {armed || focused ? (
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.24, 0.026, 10, 32]} />
          <meshBasicMaterial color={focused && !armed ? "#fbbc04" : "#ffffff"} toneMapped={false} />
        </mesh>
      ) : null}
    </group>
  );
}

function JumperWire3D({ wire, highlighted, dimmed, animatePulse }: { wire: SystemWire3D; highlighted: boolean; dimmed: boolean; animatePulse: boolean }) {
  const a = wire.points[0];
  const b = wire.points[wire.points.length - 1];
  const r = highlighted ? 0.072 : 0.052;
  const dotRef = useRef<THREE.Mesh>(null);
  const curve = useMemo(
    () => new THREE.CatmullRomCurve3(wire.points.map((p) => new THREE.Vector3(...p)), false, "catmullrom", 0.5),
    [wire.points],
  );
  const phase = useMemo(() => (wire.key.split("").reduce((acc, ch) => acc + ch.charCodeAt(0), 0) % 10) / 10, [wire.key]);

  useFrame(({ clock }) => {
    const m = dotRef.current;
    if (!m || !animatePulse || wire.points.length < 3 || dimmed) return;
    const t = (clock.elapsedTime * (wire.status === "error" ? 0.85 : 0.45) + phase) % 1;
    const pt = curve.getPointAt(t);
    m.position.copy(pt);
  });

  return (
    <group>
      <Tube points={wire.points} r={r} color={dimmed && wire.status !== "error" ? "#4e5669" : wire.color} seg={56} rough={0.42} coat={0.35} />
      {animatePulse && wire.points.length >= 3 && !dimmed ? (
        <mesh ref={dotRef}>
          <sphereGeometry args={[highlighted ? 0.11 : 0.085, 10, 8]} />
          <meshBasicMaterial color={wire.status === "error" ? "#ff7a70" : "#ffffff"} toneMapped={false} />
        </mesh>
      ) : null}
      {[a, b].map((p, i) => (
        <mesh key={i} position={[p[0], p[1] + 0.12, p[2]]}>
          <boxGeometry args={[0.19, 0.27, 0.19]} />
          <meshStandardMaterial color={wire.color} roughness={0.48} />
        </mesh>
      ))}
    </group>
  );
}

function RadioAndPowerGizmos({ plan, reduced }: { plan: SystemLayoutPlan; reduced: boolean }) {
  const wifiRing = useRef<THREE.Mesh>(null);
  const usbRing = useRef<THREE.Mesh>(null);

  useFrame(({ clock }) => {
    if (reduced) return;
    if (wifiRing.current && plan.wifiOn) {
      const s = 1 + 0.14 * Math.sin(clock.elapsedTime * 3.5);
      wifiRing.current.scale.set(s, s, 1);
    }
    if (usbRing.current && plan.usbOverloaded) {
      const s = 1 + 0.18 * Math.sin(clock.elapsedTime * 5.5);
      usbRing.current.scale.set(s, s, 1);
    }
  });

  return (
    <group>
      {/* Wi-Fi antenna indicator at -Z tip of ESP32 */}
      <group position={ESP_ANTENNA_WORLD}>
        <mesh>
          <sphereGeometry args={[0.095, 16, 12]} />
          <meshStandardMaterial color={plan.wifiOn ? "#4285f4" : "#5e6678"} emissive={plan.wifiOn ? "#4285f4" : "#000000"} emissiveIntensity={plan.wifiOn ? 0.9 : 0} />
        </mesh>
        {plan.wifiOn ? (
          <mesh ref={wifiRing} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.34, 0.022, 8, 32]} />
            <meshBasicMaterial color="#6ca3ff" transparent opacity={0.7} toneMapped={false} />
          </mesh>
        ) : null}
      </group>

      {/* USB 5 V overload ring on Micro-USB port */}
      {plan.usbOverloaded ? (
        <group position={ESP_USB_WORLD}>
          <mesh ref={usbRing} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.52, 0.038, 10, 36]} />
            <meshBasicMaterial color="#fbbc04" toneMapped={false} />
          </mesh>
        </group>
      ) : null}
    </group>
  );
}

function ModuleFootprintRing({ mod, selected }: { mod: PlacedPart3D; selected: boolean }) {
  if (!selected && !mod.usbWarn && mod.verdict !== "errors") return null;
  const color = selected ? "#5e92ff" : mod.verdict === "errors" ? "#ea4335" : "#fbbc04";
  const r = Math.min(mod.radius * 0.92, 3.6);
  return (
    <mesh position={[mod.centerWorld[0], 0.03, mod.centerWorld[1]]} rotation={[-Math.PI / 2, 0, 0]}>
      <ringGeometry args={[r - 0.07, r, 48]} />
      <meshBasicMaterial color={color} transparent opacity={selected ? 0.85 : 0.45} toneMapped={false} />
    </mesh>
  );
}

// ───────────────────────── camera rig ─────────────────────────

type CamView = "fit" | "top" | "front" | "esp" | "focus" | "zoomIn" | "zoomOut";
interface CamCommand {
  n: number;
  kind: CamView;
  point?: V3;
  zoom?: number;
}
interface CamGoal {
  az: number;
  el: number;
  d: number;
  target: THREE.Vector3;
}

function fitDistance(sz: THREE.Vector3, az: number, el: number, aspect: number, min = 7): number {
  const [hw, hd, h] = [sz.x / 2, sz.z / 2, sz.y];
  const halfW = hw * Math.abs(Math.cos(az)) + hd * Math.abs(Math.sin(az));
  const halfH = (hw * Math.abs(Math.sin(az)) + hd * Math.abs(Math.cos(az))) * Math.sin(el) + (h / 2) * Math.cos(el);
  const tanV = Math.tan((FOV * Math.PI) / 360);
  return Math.max(halfH / tanV, halfW / (tanV * Math.max(aspect, 0.65)), min) * 1.24;
}

const orbitPoint = (c: THREE.Vector3, d: number, az: number, el: number) =>
  new THREE.Vector3(c.x + Math.sin(az) * Math.cos(el) * d, c.y + Math.sin(el) * d, c.z + Math.cos(az) * Math.cos(el) * d);

const wrapAngle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

function Rig({
  modelsRef,
  plan,
  partCountKey,
  resetKey,
  spin,
  command,
  reduced,
  onTouch,
}: {
  modelsRef: { current: THREE.Group | null };
  plan: SystemLayoutPlan;
  partCountKey: string;
  resetKey: number;
  spin: boolean;
  command: CamCommand | null;
  reduced: boolean;
  onTouch: () => void;
}) {
  const { camera, size, invalidate } = useThree();
  const controls = useRef<ComponentRef<typeof OrbitControls>>(null);
  const fit = useRef({ c: new THREE.Vector3(...plan.focusCenter), sz: new THREE.Vector3(plan.boundsRadius * 2, 2, plan.boundsRadius * 2), d: plan.boundsRadius * 3 });
  const goal = useRef<CamGoal | null>(null);
  const [ctlRange, setCtlRange] = useState({ min: 2.5, max: 52, target: new THREE.Vector3(...plan.focusCenter) });

  // Fit scene on mount, explicit reset, or when part count changes
  useEffect(() => {
    const cam = camera as THREE.PerspectiveCamera;
    const box = new THREE.Box3();
    if (modelsRef.current) {
      modelsRef.current.updateMatrixWorld(true);
      box.setFromObject(modelsRef.current);
    }
    const c = box.isEmpty() ? new THREE.Vector3(...plan.focusCenter) : box.getCenter(new THREE.Vector3());
    const sz = box.isEmpty() ? new THREE.Vector3(plan.boundsRadius * 2, 2, plan.boundsRadius * 2) : box.getSize(new THREE.Vector3());
    const aspect = size.width / Math.max(1, size.height);
    const az = 0.16;
    const el = 0.84;
    const d = fitDistance(sz, az, el, aspect, 8.5);
    fit.current = { c, sz, d };
    cam.position.copy(orbitPoint(c, d, az, el));
    cam.lookAt(c);
    cam.updateProjectionMatrix();
    goal.current = null;
    setCtlRange({ min: 2.6, max: Math.max(36, d * 2.6), target: c.clone() });
    invalidate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [partCountKey, resetKey, camera]);

  useEffect(() => {
    if (!command) return;
    const ctl = controls.current;
    if (!ctl) return;
    const { c, sz, d: dFit } = fit.current;
    const aspect = size.width / Math.max(1, size.height);
    let target = c.clone();
    let az = 0.16;
    let el = 0.84;
    let d = dFit;

    if (command.kind === "top") {
      az = 0;
      el = 1.46;
      d = fitDistance(sz, az, el, aspect, 8);
    } else if (command.kind === "front") {
      az = 0.08;
      el = 0.42;
      d = fitDistance(sz, az, el, aspect, 8);
    } else if (command.kind === "esp") {
      target = new THREE.Vector3(0, 0.45, 0.25);
      az = 0.18;
      el = 0.92;
      d = 9.2;
    } else if (command.kind === "zoomIn" || command.kind === "zoomOut") {
      const cur = camera.position.clone().sub(ctl.target);
      const curLen = Math.max(cur.length(), 1e-6);
      target = ctl.target.clone();
      az = Math.atan2(cur.x, cur.z);
      el = Math.asin(THREE.MathUtils.clamp(cur.y / curLen, -1, 1));
      d = THREE.MathUtils.clamp(curLen * (command.kind === "zoomIn" ? 0.78 : 1.28), 2.8, Math.max(36, dFit * 2.5));
    } else if (command.kind === "focus" && command.point) {
      target = new THREE.Vector3(...command.point);
      const cur = camera.position.clone().sub(ctl.target);
      az = Math.atan2(cur.x, cur.z);
      el = Math.max(0.55, Math.min(1.25, Math.asin(THREE.MathUtils.clamp(cur.y / Math.max(cur.length(), 1e-6), -1, 1))));
      d = Math.max(5.5, dFit * (command.zoom ?? 0.45));
    }

    const next: CamGoal = { az, el, d, target };
    if (reduced) {
      camera.position.copy(orbitPoint(target, d, az, el));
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
      camera.position.copy(orbitPoint(g.target, g.d, g.az, g.el));
      goal.current = null;
    } else {
      ctl.target.lerp(g.target, f);
      camera.position.copy(orbitPoint(ctl.target, len + dd * f, az0 + daz * f, el0 + del * f));
    }
    ctl.update();
    invalidate();
  });

  return (
    <OrbitControls
      ref={controls}
      makeDefault
      enablePan
      screenSpacePanning
      enableDamping
      dampingFactor={0.1}
      autoRotate={spin}
      autoRotateSpeed={0.65}
      target={ctlRange.target}
      minDistance={ctlRange.min}
      maxDistance={ctlRange.max}
      maxPolarAngle={Math.PI / 2 - 0.05}
      onStart={() => {
        goal.current = null;
        onTouch();
      }}
    />
  );
}

// ───────────────────────── 3D-to-screen projection & overlays ─────────────────────────

interface ScreenPt {
  x: number;
  y: number;
  behind: boolean;
}

interface ProbeTarget {
  key: string;
  world: V3;
}

type ProjectionListener = (pts: Map<string, ScreenPt>, w: number, h: number) => void;

function SceneProjector({ probes, onProject }: { probes: ProbeTarget[]; onProject: ProjectionListener }) {
  const { camera, size } = useThree();
  const out = useRef(new Map<string, ScreenPt>());
  const vec = useMemo(() => new THREE.Vector3(), []);

  useFrame(() => {
    camera.updateMatrixWorld();
    out.current.clear();
    for (const p of probes) {
      vec.set(...p.world).project(camera);
      out.current.set(p.key, {
        x: (vec.x * 0.5 + 0.5) * size.width,
        y: (-vec.y * 0.5 + 0.5) * size.height,
        behind: vec.z > 1 || vec.z < -1,
      });
    }
    onProject(out.current, size.width, size.height);
  });

  return null;
}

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
        el.style.transform = `translate(${Math.max(6, x + 16 + w > boxW ? x - 12 - w : x + 16)}px, ${Math.max(6, y + 12)}px)`;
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
    <div ref={box} role="tooltip" className="plate pointer-events-none absolute left-0 top-0 z-30 hidden w-max max-w-[16.5rem] rounded-lg border border-line-strong bg-paper-2 px-3 py-2 text-xs shadow-pop">
      <p ref={title} className="font-medium text-fg" />
      <p ref={body} className="mt-0.5 leading-snug text-muted" />
    </div>
  );
}

const VERDICT_DOT: Record<PlacedPart3D["verdict"], string> = {
  ok: "bg-green",
  warnings: "bg-yellow",
  errors: "bg-red",
  incomplete: "bg-blue",
};

function ModuleOverlayChips({
  placed,
  selectedInstanceId,
  onSelectPart,
  register,
}: {
  placed: PlacedPart3D[];
  selectedInstanceId: string | null;
  onSelectPart: (instanceId: string) => void;
  register: (fn: ProjectionListener) => () => void;
}) {
  const nodes = useRef(new Map<string, HTMLButtonElement>());
  const placedRef = useRef(placed);
  placedRef.current = placed;

  useEffect(() => {
    return register((pts, w, h) => {
      for (const mod of placedRef.current) {
        const el = nodes.current.get(mod.instanceId);
        const pt = pts.get(`mod:${mod.instanceId}`);
        if (!el) continue;
        if (!pt || pt.behind || pt.x < -30 || pt.x > w + 30 || pt.y < -20 || pt.y > h + 20) {
          el.style.opacity = "0";
          el.style.pointerEvents = "none";
          continue;
        }
        el.style.opacity = "1";
        el.style.pointerEvents = "auto";
        el.style.transform = `translate3d(${Math.round(pt.x)}px, ${Math.round(pt.y)}px, 0) translate(-50%, -100%)`;
      }
    });
  }, [register]);

  return (
    <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden">
      {placed.map((mod) => {
        const active = selectedInstanceId === mod.instanceId;
        return (
          <button
            key={mod.instanceId}
            ref={(el) => {
              if (el) nodes.current.set(mod.instanceId, el);
              else nodes.current.delete(mod.instanceId);
            }}
            data-ui
            type="button"
            onClick={() => onSelectPart(mod.instanceId)}
            style={{ opacity: 0 }}
            className={cn(
              "plate absolute left-0 top-0 inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-md border px-2 py-0.5 text-[11px] font-medium transition-[background-color,border-color,color] duration-[var(--dur-micro)]",
              active ? "border-accent bg-accent text-accent-ink" : "border-line-strong bg-paper-2/95 text-fg hover:border-fg/40",
            )}
          >
            <span aria-hidden className={cn("h-1.5 w-1.5 rounded-full", active ? "bg-accent-ink" : VERDICT_DOT[mod.verdict])} />
            {mod.label}
          </button>
        );
      })}
    </div>
  );
}

// ───────────────────────── main component ─────────────────────────

export default function SystemViewer3D({
  plan,
  armedPin,
  selectedInstanceId,
  focusRequest,
  showBreadboard,
  onToggleBreadboard,
  onSelectPart,
  onPickPartPin,
  onPickEspPin,
  onDisconnectArmed,
  onClearArm,
  fallbackDiagram,
  className,
}: SystemViewer3DProps) {
  const reduced = useReducedMotion();
  const lightTheme = useLightTheme();
  const [supported, setSupported] = useState<boolean | null>(null);
  const [coarse, setCoarse] = useState(false);
  const [labelsOn, setLabelsOn] = useState(true);
  const [gridOn, setGridOn] = useState(true);
  const [pulseOn, setPulseOn] = useState(true);
  const [expanded, setExpanded] = useState(false);
  const [spinWanted, setSpinWanted] = useState(false);
  const [touched, setTouched] = useState(false);
  const [resetKey, setResetKey] = useState(0);
  const [preset, setPreset] = useState<CamView | null>("fit");
  const [command, setCommand] = useState<CamCommand | null>(null);

  const boxRef = useRef<HTMLDivElement>(null);
  const canvasDomRef = useRef<HTMLCanvasElement | null>(null);
  const modelsRef = useRef<THREE.Group>(null);
  const listeners = useRef(new Set<ProjectionListener>());
  const lastPts = useRef(new Map<string, ScreenPt>());
  const tip = useRef<TipApi | null>(null);
  const downAt = useRef<{ x: number; y: number } | null>(null);
  const cmdCounter = useRef(0);

  useEffect(() => setSupported(canWebGL()), []);
  useEffect(() => setCoarse(window.matchMedia("(pointer: coarse)").matches), []);

  // Scroll wheel zooms ONLY when Ctrl/Cmd is held; otherwise page scrolls smoothly.
  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (!(e.ctrlKey || e.metaKey)) e.stopPropagation();
    };
    el.addEventListener("wheel", onWheel, { capture: true });
    return () => el.removeEventListener("wheel", onWheel, { capture: true });
  }, [supported]);

  useEffect(() => {
    if (!expanded) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setExpanded(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [expanded]);

  const sendCommand = useCallback((c: Omit<CamCommand, "n">) => {
    setCommand({ ...c, n: ++cmdCounter.current });
  }, []);

  useEffect(() => {
    if (!focusRequest) return;
    setPreset(null);
    setTouched(true);
    setSpinWanted(false);
    sendCommand({ kind: "focus", point: focusRequest.point, zoom: focusRequest.zoom ?? 0.45 });
  }, [focusRequest, sendCommand]);

  const allPins = useMemo<SystemPin3D[]>(() => [...plan.partPins, ...plan.espPins], [plan.partPins, plan.espPins]);
  const probes = useMemo<ProbeTarget[]>(
    () => [
      ...allPins.map((p) => ({ key: p.key, world: p.world })),
      ...plan.placed.map((m) => ({ key: `mod:${m.instanceId}`, world: [m.centerWorld[0], 1.75, m.centerWorld[1]] as V3 })),
    ],
    [allPins, plan.placed],
  );

  const registerListener = useCallback((fn: ProjectionListener) => {
    listeners.current.add(fn);
    return () => {
      listeners.current.delete(fn);
    };
  }, []);

  const onProject = useCallback((pts: Map<string, ScreenPt>, w: number, h: number) => {
    lastPts.current = pts;
    listeners.current.forEach((fn) => fn(pts, w, h));
  }, []);

  const nearestPin = (x: number, y: number, reach: number): SystemPin3D | null => {
    let best: SystemPin3D | null = null;
    let bestScore = Infinity;
    for (const p of allPins) {
      if (!p.pickable) continue;
      const pt = lastPts.current.get(p.key);
      if (!pt || pt.behind) continue;
      const d = Math.hypot(pt.x - x, pt.y - y);
      if (d > reach) continue;
      const score = !armedPin && p.on === "part" ? d - 5.5 : d;
      if (score < bestScore) {
        best = p;
        bestScore = score;
      }
    }
    return best;
  };

  const captureSnapshot = () => {
    const canvas = canvasDomRef.current;
    if (!canvas) return;
    const url = canvas.toDataURL("image/png");
    const a = document.createElement("a");
    a.href = url;
    a.download = `aurix-3d-bench-${plan.placed.length}parts.png`;
    a.click();
  };

  const inUi = (e: ReactPointerEvent) => !!(e.target as HTMLElement).closest("button,[data-ui]");
  const onPointerDown = (e: ReactPointerEvent) => {
    downAt.current = inUi(e) ? null : { x: e.clientX, y: e.clientY };
  };
  const onPointerUp = (e: ReactPointerEvent) => {
    const start = downAt.current;
    downAt.current = null;
    const box = boxRef.current;
    if (!start || !box) return;
    if (Math.hypot(e.clientX - start.x, e.clientY - start.y) > 6) return;
    const r = box.getBoundingClientRect();
    const hit = nearestPin(e.clientX - r.left, e.clientY - r.top, e.pointerType === "touch" ? 24 : 14);
    if (!hit) {
      if (!armedPin) onSelectPart(null);
      return;
    }
    if (hit.on === "part" && hit.instanceId && hit.pinId) {
      onPickPartPin({
        instanceId: hit.instanceId,
        pinId: hit.pinId,
        partLabel: hit.partLabel ?? "",
        pinLabel: hit.pinLabel,
      });
    } else if (hit.on === "esp" && hit.espRef) {
      onPickEspPin(hit.espRef as Esp32Ref);
    }
  };
  const onPointerMove = (e: ReactPointerEvent) => {
    const box = boxRef.current;
    if (!box || e.pointerType === "touch" || e.buttons || inUi(e)) {
      tip.current?.hide();
      return;
    }
    const r = box.getBoundingClientRect();
    const x = e.clientX - r.left;
    const y = e.clientY - r.top;
    const hit = nearestPin(x, y, 13);
    if (hit) {
      tip.current?.show(hit.tip.title, hit.tip.text, x, y, r.width);
      box.style.cursor = "pointer";
    } else {
      tip.current?.hide();
      box.style.cursor = "";
    }
  };

  const wantSpin = spinWanted && !touched && !reduced && !armedPin;
  const animate = !reduced && (wantSpin || pulseOn || plan.hasError || !!armedPin);
  const floorSize = Math.ceil((plan.boundsRadius * 4.5) / 10) * 10;
  const partCountKey = `${plan.placed.length}:${showBreadboard ? "bb" : "nobb"}`;

  const toolBtn =
    "plate pointer-events-auto inline-flex h-8 items-center gap-1.5 rounded-md border border-line bg-paper-2/95 px-2.5 text-xs font-medium text-soft transition-colors hover:border-line-strong hover:text-fg aria-pressed:border-accent aria-pressed:bg-accent/15 aria-pressed:text-blue-t";

  const fallback = (
    <div className="space-y-4 p-4 sm:p-5">
      <div className="rounded-lg border border-yellow/45 bg-yellow/10 px-4 py-3 text-sm text-fg">
        3D WebGL viewport is switched off on this browser. Showing the interactive schematic netlist instead.
      </div>
      {fallbackDiagram ?? null}
    </div>
  );

  return (
    <div
      ref={boxRef}
      role="group"
      aria-label="Interactive 3D multi-component ESP32 bench. Drag to orbit, click any pin sphere to connect wires."
      onPointerDown={onPointerDown}
      onPointerUp={onPointerUp}
      onPointerMove={onPointerMove}
      onPointerLeave={() => tip.current?.hide()}
      className={cn(
        "stage ticks plate touch-pan-y select-none overflow-hidden border border-line",
        expanded ? "fixed inset-3 z-50 rounded-xl shadow-2xl sm:inset-5" : "relative min-h-[480px] w-full rounded-[10px] lg:min-h-[620px]",
        !expanded && className,
      )}
    >
      {supported === false ? (
        fallback
      ) : supported ? (
        <CanvasBoundary fallback={fallback}>
          <Canvas
            shadows
            frameloop={animate ? "always" : "demand"}
            dpr={[1, 2]}
            gl={{ antialias: true, alpha: true, preserveDrawingBuffer: true }}
            onCreated={({ gl }) => {
              canvasDomRef.current = gl.domElement;
              gl.toneMapping = THREE.NeutralToneMapping;
              gl.toneMappingExposure = 1;
            }}
            camera={{ fov: FOV, near: 0.1, far: 450, position: [0, 14, 20] }}
            style={{ position: "absolute", inset: 0 }}
          >
            <StudioLights center={plan.focusCenter} radius={plan.boundsRadius} floor={floorSize} lightTheme={lightTheme} />
            {gridOn ? <GridFloor size={floorSize} center={plan.focusCenter} lightTheme={lightTheme} /> : null}

            {plan.blobs.map((b, i) => (
              <BlobShadow key={i} pos={b.pos} r={b.r} />
            ))}

            <group ref={modelsRef}>
              <Esp32Model />
              {plan.breadboardPos ? (
                <group position={plan.breadboardPos}>
                  <BreadboardModel />
                </group>
              ) : null}
              {plan.placed.map((mod) => {
                const { Model } = MODELS[mod.partId];
                return (
                  <group
                    key={mod.instanceId}
                    position={mod.partPos}
                    rotation={[0, mod.turn, 0]}
                    onClick={(ev) => {
                      ev.stopPropagation();
                      if (ev.delta <= 6) onSelectPart(mod.instanceId);
                    }}
                  >
                    <Model />
                  </group>
                );
              })}
            </group>

            {plan.placed.map((mod) => (
              <ModuleFootprintRing key={`ring:${mod.instanceId}`} mod={mod} selected={selectedInstanceId === mod.instanceId} />
            ))}

            <RadioAndPowerGizmos plan={plan} reduced={reduced} />

            {plan.resistors.map((res) => (
              <AxialResistor3D key={res.key} item={res} />
            ))}

            {plan.wires.map((w) => (
              <JumperWire3D
                key={w.key}
                wire={w}
                animatePulse={!reduced && pulseOn}
                highlighted={
                  (!!armedPin && w.instanceId === armedPin.instanceId && w.pinId === armedPin.pinId) ||
                  (!!focusRequest && ((focusRequest.instanceId && w.instanceId === focusRequest.instanceId && (!focusRequest.pinId || w.pinId === focusRequest.pinId)) || (focusRequest.espRef && w.espRef === focusRequest.espRef))) ||
                  (!!selectedInstanceId && w.instanceId === selectedInstanceId)
                }
                dimmed={!!armedPin && !(w.instanceId === armedPin.instanceId && w.pinId === armedPin.pinId)}
              />
            ))}

            {allPins.map((pin) => {
              const isArmed = !!armedPin && pin.on === "part" && pin.instanceId === armedPin.instanceId && pin.pinId === armedPin.pinId;
              const isFocus =
                !!focusRequest &&
                ((pin.on === "part" && focusRequest.instanceId === pin.instanceId && (!focusRequest.pinId || focusRequest.pinId === pin.pinId)) ||
                  (pin.on === "esp" && focusRequest.espRef === pin.espRef));
              const isDim = !!armedPin && pin.on === "part" && !isArmed;
              return <PinMarker key={pin.key} pin={pin} armed={isArmed} focused={isFocus} dimmed={isDim} reduced={reduced} />;
            })}

            <Rig
              modelsRef={modelsRef}
              plan={plan}
              partCountKey={partCountKey}
              resetKey={resetKey}
              spin={wantSpin}
              command={command}
              reduced={reduced}
              onTouch={() => (setTouched(true), setPreset(null))}
            />
            <SceneProjector probes={probes} onProject={onProject} />
          </Canvas>

          {labelsOn ? (
            <ModuleOverlayChips
              placed={plan.placed}
              selectedInstanceId={selectedInstanceId}
              onSelectPart={(id) => onSelectPart(selectedInstanceId === id ? null : id)}
              register={registerListener}
            />
          ) : null}

          <HoverTip api={tip} />

          {/* Top-left camera presets and hardware mode badges */}
          <div className="pointer-events-none absolute left-3 top-3 z-20 flex flex-wrap items-center gap-1.5">
            {(
              [
                { kind: "fit", label: "Overview" },
                { kind: "top", label: "Top" },
                { kind: "front", label: "Front" },
                { kind: "esp", label: "ESP32 pins" },
              ] as const
            ).map((v) => (
              <button
                key={v.kind}
                type="button"
                data-ui
                aria-pressed={preset === v.kind}
                onClick={() => {
                  setPreset(v.kind);
                  setTouched(true);
                  if (v.kind === "fit") setResetKey((k) => k + 1);
                  else sendCommand({ kind: v.kind });
                }}
                className={toolBtn}
              >
                {v.kind === "esp" ? <Cpu aria-hidden className="h-3.5 w-3.5" /> : <Focus aria-hidden className="h-3.5 w-3.5" />}
                {v.label}
              </button>
            ))}
            {selectedInstanceId ? (
              <button
                type="button"
                data-ui
                onClick={() => {
                  const mod = plan.placed.find((m) => m.instanceId === selectedInstanceId);
                  if (mod) sendCommand({ kind: "focus", point: mod.partPos, zoom: 0.44 });
                }}
                className={toolBtn}
                title="Focus selected component in 3D"
              >
                <Focus aria-hidden className="h-3.5 w-3.5 text-blue-t" />
                Focus part
              </button>
            ) : null}
          </div>

          {/* Top-right 3D bench toggles */}
          <div className="pointer-events-none absolute right-3 top-3 z-20 flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              data-ui
              aria-pressed={showBreadboard}
              title="Toggle 830-point breadboard rails in 3D"
              onClick={onToggleBreadboard}
              className={toolBtn}
            >
              <Layers aria-hidden className="h-3.5 w-3.5" />
              <span className="max-sm:sr-only">Breadboard</span>
            </button>
            <button
              type="button"
              data-ui
              aria-pressed={pulseOn}
              title={pulseOn ? "Hide live signal pulses" : "Show live signal pulses"}
              onClick={() => setPulseOn((p) => !p)}
              className={toolBtn}
            >
              <Activity aria-hidden className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              data-ui
              aria-pressed={labelsOn}
              title={labelsOn ? "Hide module badges" : "Show module badges"}
              onClick={() => setLabelsOn(!labelsOn)}
              className={toolBtn}
            >
              <Tag aria-hidden className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              data-ui
              aria-pressed={gridOn}
              title={gridOn ? "Hide 1 cm CAD grid" : "Show 1 cm CAD grid"}
              onClick={() => setGridOn((g) => !g)}
              className={toolBtn}
            >
              <Grid3x3 aria-hidden className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              data-ui
              title="Capture 3D snapshot PNG"
              onClick={captureSnapshot}
              className={toolBtn}
            >
              <Camera aria-hidden className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              data-ui
              title="Zoom in"
              onClick={() => sendCommand({ kind: "zoomIn" })}
              className={toolBtn}
            >
              <ZoomIn aria-hidden className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              data-ui
              title="Zoom out"
              onClick={() => sendCommand({ kind: "zoomOut" })}
              className={toolBtn}
            >
              <ZoomOut aria-hidden className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              data-ui
              aria-pressed={wantSpin}
              title={wantSpin ? "Pause orbit" : "Orbit slowly"}
              onClick={() => (setSpinWanted(!wantSpin), setTouched(false))}
              className={toolBtn}
            >
              {wantSpin ? <Pause aria-hidden className="h-3.5 w-3.5" /> : <Play aria-hidden className="h-3.5 w-3.5" />}
            </button>
            <button
              type="button"
              data-ui
              title="Reset 3D camera"
              onClick={() => (setResetKey((k) => k + 1), setPreset("fit"), setTouched(false))}
              className={toolBtn}
            >
              <RotateCcw aria-hidden className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              data-ui
              aria-pressed={expanded}
              title={expanded ? "Exit fullscreen 3D workspace (Esc)" : "Expand 3D workspace fullscreen"}
              onClick={() => setExpanded((v) => !v)}
              className={toolBtn}
            >
              {expanded ? <Minimize2 aria-hidden className="h-3.5 w-3.5" /> : <Maximize2 aria-hidden className="h-3.5 w-3.5" />}
            </button>
          </div>

          {/* Bottom-left live interactive wire prompt OR environmental status */}
          <div className="pointer-events-none absolute inset-x-3 bottom-3 z-20 flex flex-wrap items-end justify-between gap-2">
            {armedPin ? (
              <div data-ui role="status" className="plate pointer-events-auto flex flex-wrap items-center gap-2 rounded-lg border border-accent bg-paper-2 px-3 py-2 text-xs">
                <span className="h-2 w-2 rounded-full bg-accent" aria-hidden />
                <span className="font-medium text-fg">
                  Wiring {armedPin.partLabel} ({armedPin.pinLabel})
                </span>
                <span className="text-muted">Click an ESP32 pin in 3D to connect</span>
                {onDisconnectArmed ? (
                  <button
                    type="button"
                    onClick={onDisconnectArmed}
                    className="inline-flex items-center gap-1 rounded border border-red/40 bg-red/12 px-2 py-0.5 font-medium text-red-t hover:bg-red/20"
                  >
                    <Unplug aria-hidden className="h-3 w-3" />
                    Unplug
                  </button>
                ) : null}
                {onClearArm ? (
                  <button type="button" onClick={onClearArm} className="rounded border border-line px-2 py-0.5 text-muted hover:text-fg">
                    Cancel
                  </button>
                ) : null}
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted">
                <span className="plate rounded-md border border-line bg-paper-2/90 px-2.5 py-1">
                  {coarse ? "Drag to orbit, pinch to zoom, tap pin dots to wire." : "Drag to orbit, Ctrl+scroll to zoom, click any pin to connect."}
                </span>
                {plan.wifiOn ? (
                  <span className="plate inline-flex items-center gap-1 rounded-md border border-blue/40 bg-paper-2/90 px-2 py-1 text-blue-t">
                    <Wifi aria-hidden className="h-3 w-3" />
                    Wi-Fi ADC1 lock
                  </span>
                ) : null}
                {plan.usbOverloaded ? (
                  <span className="plate inline-flex items-center gap-1 rounded-md border border-yellow/50 bg-paper-2/90 px-2 py-1 text-yellow-t">
                    <Zap aria-hidden className="h-3 w-3" />
                    USB overload
                  </span>
                ) : null}
              </div>
            )}

            <ul className="plate pointer-events-none flex flex-wrap gap-x-3 gap-y-1 rounded-md border border-line bg-paper-2/90 px-2.5 py-1 text-[11px] text-muted">
              {(
                [
                  ["bg-green", "Safe"],
                  ["bg-yellow", "Check"],
                  ["bg-red", "Conflict"],
                  ["bg-muted", "Unwired"],
                ] as const
              ).map(([dot, label]) => (
                <li key={label} className="flex items-center gap-1.5">
                  <span aria-hidden className={cn("h-2 w-2 rounded-full", dot)} />
                  {label}
                </li>
              ))}
            </ul>
          </div>
        </CanvasBoundary>
      ) : (
        <div className="flex h-full min-h-[480px] items-center justify-center text-sm text-muted">Initialising 3D hardware bench</div>
      )}
    </div>
  );
}
