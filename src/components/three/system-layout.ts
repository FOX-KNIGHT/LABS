// Pure non-overlapping 3D spatial bench solver for the multi-component ESP32 usability view.
// Arranges arbitrary sets of mounted modules cleanly around Esp32Model, computes anti-tangle jumper splines,
// resolves per-pin usability diagnostics (collisions, Wi-Fi ADC2, power rail overload), and provides focus points.

import { describeRef } from "@/content/esp32";
import { ESP32_BOARD, PART_SHORT, type Esp32Ref, type PartId, type PinRole, type PinStatus } from "@/content/part-types";
import { getPart } from "@/content/parts";
import type { SystemEnvironment, SystemFinding, SystemPartInstance, SystemResult } from "@/lib/wiring/system";
import { ESP32_PIN_TIPS, PART_GEOMETRY, WIRING_TURN, type V3 } from "./anchors";

export const ESP_HALF_X = 1.4;
export const ESP_HALF_Z = 2.55;
export const MODULE_CLEARANCE_CM = 0.85;
export const BREADBOARD_CENTER_Z = -6.8;
export const BREADBOARD_HALF_X = 8.35;
export const BREADBOARD_HALF_Z = 2.85;
export const ESP_ANTENNA_WORLD: V3 = [0, 0.42, -2.25];
export const ESP_USB_WORLD: V3 = [0, 0.34, 2.42];

const LEFT_ESP_REFS = new Set<string>(ESP32_BOARD.left.map((p) => p.ref));
const RIGHT_ESP_REFS = new Set<string>(ESP32_BOARD.right.map((p) => p.ref));

export const WIRE_HEX: Record<PinStatus, string> = {
  ok: "#34a853",
  warn: "#fbbc04",
  error: "#ea4335",
  unset: "#8b93a7",
};

const SIGNAL_HEX: Record<"power5" | "power33" | "ground" | "i2c" | "spi" | "signal", string> = {
  power5: "#e5483b",
  power33: "#f08a24",
  ground: "#64748b",
  i2c: "#34a853",
  spi: "#8e5ad7",
  signal: "#4285f4",
};

const STATUS_RANK: Record<PinStatus, number> = { unset: 0, ok: 1, warn: 2, error: 3 };
const worstStatus = (a: PinStatus, b: PinStatus): PinStatus => (STATUS_RANK[a] >= STATUS_RANK[b] ? a : b);

export interface PlacedPart3D {
  instanceId: string;
  partId: PartId;
  label: string;
  partPos: V3;
  turn: number;
  centerWorld: [number, number];
  radius: number;
  flank: -1 | 1;
  verdict: "ok" | "warnings" | "errors" | "incomplete";
  usbWarn: boolean;
}

export interface SystemPin3D {
  key: string;
  world: V3;
  on: "part" | "esp";
  instanceId?: string;
  pinId?: string;
  partLabel?: string;
  pinLabel: string;
  role?: PinRole;
  espRef?: string;
  status: PinStatus;
  pickable: boolean;
  tip: { title: string; text?: string };
}

export interface SystemWire3D {
  key: string;
  instanceId: string;
  pinId: string;
  espRef: string;
  espAnchorId: string | null;
  points: V3[];
  color: string;
  status: PinStatus;
}

export interface SystemResistor3D {
  key: string;
  pos: V3;
  rotY: number;
  bands: [string, string, string];
  label: string;
}

export interface SystemLayoutPlan {
  placed: PlacedPart3D[];
  breadboardPos: V3 | null;
  partPins: SystemPin3D[];
  espPins: SystemPin3D[];
  wires: SystemWire3D[];
  resistors: SystemResistor3D[];
  blobs: { pos: V3; r: number }[];
  usbOverloaded: boolean;
  wifiOn: boolean;
  hasError: boolean;
  boundsRadius: number;
  focusCenter: V3;
}

export function toWorldPoint(local: V3, turn: number, pos: V3): V3 {
  const c = Math.cos(turn);
  const s = Math.sin(turn);
  return [local[0] * c + local[2] * s + pos[0], local[1] + pos[1], -local[0] * s + local[2] * c + pos[2]];
}

function boardLabelOf(id: string): string {
  return [...ESP32_BOARD.left, ...ESP32_BOARD.right].find((p) => p.id === id)?.label ?? id;
}

function espPinTip(ref: string, label: string, claims: { label: string; pinLabel: string }[], hasConflict: boolean, hasWarn: boolean): { title: string; text: string } {
  const m = /^GPIO(\d+)$/.exec(ref);
  const baseTitle = m ? `GPIO ${m[1]}${label !== `D${m[1]}` ? ` (${label})` : ""}` : label;
  const spec = describeRef(ref as Esp32Ref).replace(/^[^:]+:\s*/, "");
  const cleanSpec = spec ? spec.charAt(0).toUpperCase() + spec.slice(1) : "";
  if (hasConflict) {
    return {
      title: `${baseTitle}: Collision`,
      text: `Shared conflict: ${claims.map((c) => `${c.label} (${c.pinLabel})`).join(", ")}`,
    };
  }
  if (claims.length > 0) {
    const usedBy = claims.map((c) => `${c.label} ${c.pinLabel}`).join(", ");
    return {
      title: hasWarn ? `${baseTitle}: Check` : `${baseTitle}: Wired`,
      text: `${usedBy}${cleanSpec ? `. ${cleanSpec}` : ""}`,
    };
  }
  return { title: baseTitle, text: cleanSpec };
}

function distToBoxXZ(px: number, pz: number, cx: number, cz: number, hx: number, hz: number): number {
  const dx = Math.max(0, Math.abs(px - cx) - hx);
  const dz = Math.max(0, Math.abs(pz - cz) - hz);
  return Math.hypot(dx, dz);
}

interface OccupiedCircle {
  cx: number;
  cz: number;
  r: number;
}

function findNonOverlappingSlot(flank: -1 | 1, r: number, occupied: OccupiedCircle[], showBreadboard: boolean): { cx: number; cz: number } {
  const zOrder = [0, 2.2, -2.2, 4.3, -4.1, 6.4, -6.1, 8.6, -8.0, 10.8];
  const minEspGap = r + 1.55;
  const maxRing = 18;

  for (let ring = 0; ring < maxRing; ring++) {
    const baseDist = minEspGap + ESP_HALF_X + ring * 2.15;
    for (let zi = 0; zi < zOrder.length; zi++) {
      const cz = zOrder[zi];
      const curvePull = Math.min(1.5, Math.abs(cz) * 0.08);
      const cx = flank * Math.max(ESP_HALF_X + r + 1.35, baseDist - curvePull);

      // Clearance from ESP32 PCB rectangle
      if (distToBoxXZ(cx, cz, 0, 0, ESP_HALF_X, ESP_HALF_Z) < r + 1.35) continue;

      // Clearance from optional Breadboard rectangle behind the ESP32
      if (showBreadboard && distToBoxXZ(cx, cz, 0, BREADBOARD_CENTER_Z, BREADBOARD_HALF_X, BREADBOARD_HALF_Z) < r + 0.85) continue;

      // Clearance from already placed neighbor modules
      let overlaps = false;
      for (const o of occupied) {
        if (Math.hypot(cx - o.cx, cz - o.cz) < r + o.r + MODULE_CLEARANCE_CM) {
          overlaps = true;
          break;
        }
      }
      if (!overlaps) return { cx, cz };
    }
  }

  // Deterministic outer fallback guaranteed outside all occupied radii
  const farthest = occupied.reduce((m, o) => Math.max(m, Math.hypot(o.cx, o.cz) + o.r), ESP_HALF_X + 6);
  return { cx: flank * (farthest + r + 1.5), cz: 0 };
}

function pickFlank(inst: SystemPartInstance, leftCount: number, rightCount: number): -1 | 1 {
  let lScore = 0;
  let rScore = 0;
  for (const ref of Object.values(inst.connections)) {
    if (!ref || ref === "GND") continue;
    if (LEFT_ESP_REFS.has(ref)) lScore += 1;
    else if (RIGHT_ESP_REFS.has(ref)) rScore += 1;
  }
  if (lScore > rScore && leftCount <= rightCount + 2) return -1;
  if (rScore > lScore && rightCount <= leftCount + 2) return 1;
  return rightCount <= leftCount ? 1 : -1;
}

function wireColor(role: PinRole, ref: string, status: PinStatus): string {
  if (status === "error") return WIRE_HEX.error;
  if (status === "warn") return WIRE_HEX.warn;
  if (ref === "VIN" || role === "power-5v") return SIGNAL_HEX.power5;
  if (ref === "3V3" || role === "power-3v3" || role === "power-3v3-or-5v") return SIGNAL_HEX.power33;
  if (ref === "GND" || role === "ground") return SIGNAL_HEX.ground;
  if (role === "i2c-sda" || role === "i2c-scl") return SIGNAL_HEX.i2c;
  if (role.startsWith("spi-")) return SIGNAL_HEX.spi;
  return SIGNAL_HEX.signal;
}

function resolveSystemPinStatus(
  inst: SystemPartInstance,
  pinId: string,
  role: PinRole,
  ref: string,
  result: SystemResult,
  env: SystemEnvironment,
): PinStatus {
  if (role === "contact") return "unset";
  if (!ref) return "unset";

  const hasConflict = result.findings.some((f) => f.scope === "conflict" && f.esp32Pin === ref);
  if (hasConflict) return "error";

  const pinFindings = result.findings.filter((f) => f.instanceId === inst.instanceId && f.pinId === pinId);
  if (pinFindings.some((f) => f.severity === "error")) return "error";
  if (pinFindings.some((f) => f.severity === "warning")) return "warn";

  const base = result.partResults[inst.instanceId]?.pinStatus[pinId] ?? "ok";
  // When Wi-Fi is switched off, analyzeSystem downgrades ADC2 radio findings from error to warning.
  if (base === "error" && !env.wifiOn) return "warn";

  if (result.power.usbOverloaded && (ref === "VIN" || role === "power-5v")) return "warn";
  return base === "unset" ? "ok" : base;
}

/** Builds a non-overlapping 3D assembly layout, pin pickers, and anti-tangle jumper splines for all bench modules. */
export function solveSystemLayout(
  parts: SystemPartInstance[],
  result: SystemResult,
  env: SystemEnvironment,
  showBreadboard: boolean,
): SystemLayoutPlan {
  const placed: PlacedPart3D[] = [];
  const occupied: OccupiedCircle[] = [];
  let leftCount = 0;
  let rightCount = 0;

  for (const inst of parts) {
    const geom = PART_GEOMETRY[inst.partId];
    const flank = pickFlank(inst, leftCount, rightCount);
    if (flank === -1) leftCount += 1;
    else rightCount += 1;

    const { cx, cz } = findNonOverlappingSlot(flank, geom.radius, occupied, showBreadboard);
    occupied.push({ cx, cz, r: geom.radius });

    // Point each module's pin side smoothly inward toward the center ESP32
    const len = Math.max(Math.hypot(cx, cz), 1e-6);
    const ux = -cx / len;
    const uz = -cz / len;
    const turn = WIRING_TURN[geom.pinSide] + Math.atan2(uz, -ux);
    const rotatedCenter = toWorldPoint([geom.center[0], 0, geom.center[2]], turn, [0, 0, 0]);
    const partPos: V3 = [cx - rotatedCenter[0], 0, cz - rotatedCenter[2]];

    const partRes = result.partResults[inst.instanceId];
    const partHasConflict = result.findings.some(
      (f) => f.scope === "conflict" && f.esp32Pin && Object.values(inst.connections).includes(f.esp32Pin),
    );
    const partPower = result.power.perPart.find((p) => p.instanceId === inst.instanceId);
    const usbWarn = result.power.usbOverloaded && partPower?.rail === "VIN" && partPower.ma >= 50;

    let verdict: PlacedPart3D["verdict"] = partRes?.verdict ?? "incomplete";
    if (partHasConflict) verdict = "errors";
    else if (verdict === "errors" && !env.wifiOn) {
      const stillHasErr = result.findings.some((f) => f.instanceId === inst.instanceId && f.severity === "error");
      if (!stillHasErr) verdict = "warnings";
    }
    if (verdict === "ok" && usbWarn) verdict = "warnings";

    placed.push({
      instanceId: inst.instanceId,
      partId: inst.partId,
      label: inst.label || PART_SHORT[inst.partId],
      partPos,
      turn,
      centerWorld: [cx, cz],
      radius: geom.radius,
      flank,
      verdict,
      usbWarn,
    });
  }

  const partPins: SystemPin3D[] = [];
  const wires: SystemWire3D[] = [];
  const resistors: SystemResistor3D[] = [];
  const espStatus = new Map<string, PinStatus>();
  const espFanCount = new Map<string, number>();
  let hasError = false;
  let wireIdx = 0;
  let usedVinRail = false;
  let used3v3Rail = false;
  let usedGndRailL = false;
  let usedGndRailR = false;

  for (let mIdx = 0; mIdx < placed.length; mIdx++) {
    const mod = placed[mIdx];
    const inst = parts.find((p) => p.instanceId === mod.instanceId)!;
    const geom = PART_GEOMETRY[inst.partId];
    const guide = getPart(inst.partId);
    const pinDefs = new Map(guide.pins.map((p) => [p.id, p]));
    const railX = Math.max(-6.8, Math.min(6.8, -5.6 + mIdx * 1.45));

    for (const [pinId, localAnchor] of Object.entries(geom.anchors)) {
      const info = pinDefs.get(pinId);
      const role: PinRole = info?.role ?? "gpio-any";
      const ref = inst.connections[pinId]?.trim() || "";
      const world = toWorldPoint(localAnchor, mod.turn, mod.partPos);
      const status = resolveSystemPinStatus(inst, pinId, role, ref, result, env);
      if (status === "error") hasError = true;

      partPins.push({
        key: `pp:${inst.instanceId}:${pinId}`,
        world,
        on: "part",
        instanceId: inst.instanceId,
        pinId,
        partLabel: mod.label,
        pinLabel: info?.label ?? pinId,
        role,
        espRef: ref || undefined,
        status,
        pickable: role !== "contact",
        tip: {
          title: `${mod.label} - ${info?.label ?? pinId}`,
          text: ref ? `Wired to ${ref}${info?.does ? `. ${info.does}` : ""}` : (info?.does ?? "Click to wire to an ESP32 pin"),
        },
      });

      if (!ref || role === "contact") continue;

      if ((inst.partId === "hcsr04" && pinId === "ECHO" && inst.options?.echoDivider !== false) ||
          (inst.partId === "mq2" && (pinId === "AO" || pinId === "DO") && inst.options?.aoDivider !== false)) {
        const isMq = inst.partId === "mq2";
        resistors.push({
          key: `res:${inst.instanceId}:${pinId}`,
          pos: [world[0] + (world[0] < 0 ? 0.55 : -0.55), world[1] + 0.16, world[2]],
          rotY: mod.turn,
          bands: isMq ? ["#8b5a2b", "#181a1f", "#f08a24"] : ["#8b5a2b", "#181a1f", "#ea4335"],
          label: isMq ? "10k+20k divider" : "1k+2k divider",
        });
      }

      const isBusPower = showBreadboard && (ref === "VIN" || ref === "3V3" || ref === "GND");
      if (isBusPower) {
        let railEnd: V3;
        if (ref === "VIN") {
          usedVinRail = true;
          railEnd = [railX, 0.92, BREADBOARD_CENTER_Z - 2.38];
        } else if (ref === "3V3") {
          used3v3Rail = true;
          railEnd = [railX, 0.92, BREADBOARD_CENTER_Z + 2.13];
        } else {
          const closerR = Math.hypot(ESP32_PIN_TIPS.GND_R[0] - world[0], ESP32_PIN_TIPS.GND_R[2] - world[2]) <=
            Math.hypot(ESP32_PIN_TIPS.GND_L[0] - world[0], ESP32_PIN_TIPS.GND_L[2] - world[2]);
          if (closerR) {
            usedGndRailR = true;
            railEnd = [railX, 0.92, BREADBOARD_CENTER_Z + 2.38];
          } else {
            usedGndRailL = true;
            railEnd = [railX, 0.92, BREADBOARD_CENTER_Z - 2.13];
          }
        }
        const wIdx = wireIdx++;
        const dist = Math.hypot(world[0] - railEnd[0], world[2] - railEnd[2]);
        const apex = Math.max(world[1], railEnd[1]) + 0.95 + dist * 0.06 + (wIdx % 4) * 0.18;
        const mid: V3 = [(world[0] + railEnd[0]) / 2, apex, (world[2] + railEnd[2]) / 2];
        wires.push({
          key: `w:${inst.instanceId}:${pinId}`,
          instanceId: inst.instanceId,
          pinId,
          espRef: ref,
          espAnchorId: null,
          points: [world, [world[0], world[1] + 0.44, world[2]], mid, [railEnd[0], railEnd[1] + 0.34, railEnd[2]], railEnd],
          color: wireColor(role, ref, status),
          status,
        });
        const gndAnchor = ref === "GND" ? (usedGndRailR && !usedGndRailL ? "GND_R" : "GND_L") : ref;
        const prev = espStatus.get(gndAnchor);
        espStatus.set(gndAnchor, prev ? worstStatus(prev, status) : status);
        continue;
      }

      const anchorId =
        ref === "GND"
          ? Math.hypot(ESP32_PIN_TIPS.GND_R[0] - world[0], ESP32_PIN_TIPS.GND_R[2] - world[2]) <=
            Math.hypot(ESP32_PIN_TIPS.GND_L[0] - world[0], ESP32_PIN_TIPS.GND_L[2] - world[2])
            ? "GND_R"
            : "GND_L"
          : ref;

      const end = ESP32_PIN_TIPS[anchorId];
      const wIdx = wireIdx++;
      if (end) {
        const fanIdx = espFanCount.get(anchorId) ?? 0;
        espFanCount.set(anchorId, fanIdx + 1);
        const fanShift = fanIdx === 0 ? 0 : ((fanIdx % 2 === 1 ? 1 : -1) * Math.ceil(fanIdx / 2)) * 0.22;
        const dist = Math.hypot(world[0] - end[0], world[2] - end[2]);
        const apex = Math.max(world[1], end[1]) + 1.05 + dist * 0.08 + (wIdx % 6) * 0.22;
        const mid: V3 = [(world[0] + end[0]) / 2, apex, (world[2] + end[2]) / 2 + fanShift];

        wires.push({
          key: `w:${inst.instanceId}:${pinId}`,
          instanceId: inst.instanceId,
          pinId,
          espRef: ref,
          espAnchorId: anchorId,
          points: [world, [world[0], world[1] + 0.52, world[2]], mid, [end[0], end[1] + 0.52, end[2]], end],
          color: wireColor(role, ref, status),
          status,
        });
        const prev = espStatus.get(anchorId);
        espStatus.set(anchorId, prev ? worstStatus(prev, status) : status);
      } else {
        wires.push({
          key: `w:${inst.instanceId}:${pinId}`,
          instanceId: inst.instanceId,
          pinId,
          espRef: ref,
          espAnchorId: null,
          points: [world, [world[0] * 0.85, world[1] + 0.8, world[2] * 0.85], [world[0] * 0.68, world[1] + 1.65, world[2] * 0.68]],
          color: WIRE_HEX.error,
          status: "error",
        });
        hasError = true;
      }
    }
  }

  if (showBreadboard) {
    const feeders: { key: string; anchor: string; rail: V3; col: string }[] = [];
    if (usedVinRail && ESP32_PIN_TIPS.VIN) feeders.push({ key: "bb:vin", anchor: "VIN", rail: [-6.4, 0.92, BREADBOARD_CENTER_Z - 2.38], col: SIGNAL_HEX.power5 });
    if (used3v3Rail && ESP32_PIN_TIPS["3V3"]) feeders.push({ key: "bb:3v3", anchor: "3V3", rail: [6.4, 0.92, BREADBOARD_CENTER_Z + 2.13], col: SIGNAL_HEX.power33 });
    if ((usedGndRailL || usedVinRail) && ESP32_PIN_TIPS.GND_L) feeders.push({ key: "bb:gndl", anchor: "GND_L", rail: [-6.0, 0.92, BREADBOARD_CENTER_Z - 2.13], col: SIGNAL_HEX.ground });
    if ((usedGndRailR || used3v3Rail) && ESP32_PIN_TIPS.GND_R) feeders.push({ key: "bb:gndr", anchor: "GND_R", rail: [6.0, 0.92, BREADBOARD_CENTER_Z + 2.38], col: SIGNAL_HEX.ground });

    for (const f of feeders) {
      const start = ESP32_PIN_TIPS[f.anchor];
      const apex = Math.max(start[1], f.rail[1]) + 1.15;
      wires.push({
        key: f.key,
        instanceId: "esp32",
        pinId: f.anchor,
        espRef: f.anchor.startsWith("GND") ? "GND" : f.anchor,
        espAnchorId: f.anchor,
        points: [start, [start[0], start[1] + 0.45, start[2]], [(start[0] + f.rail[0]) / 2, apex, (start[2] + f.rail[2]) / 2], [f.rail[0], f.rail[1] + 0.35, f.rail[2]], f.rail],
        color: f.col,
        status: "ok",
      });
    }
  }

  const allBoardPins = [...ESP32_BOARD.left, ...ESP32_BOARD.right];
  const espPins: SystemPin3D[] = allBoardPins.map((bp) => {
    const claims = result.pinClaims[bp.ref] ?? [];
    const hasConflict = result.findings.some((f) => f.scope === "conflict" && f.esp32Pin === bp.ref);
    const hasWarnFinding = result.findings.some((f) => f.severity !== "info" && f.esp32Pin === bp.ref && f.scope !== "conflict");
    const rawStatus = espStatus.get(bp.id);
    const status: PinStatus = hasConflict ? "error" : hasWarnFinding ? worstStatus(rawStatus ?? "warn", "warn") : rawStatus ?? "unset";
    if (status === "error") hasError = true;

    return {
      key: `ep:${bp.id}`,
      world: ESP32_PIN_TIPS[bp.id],
      on: "esp",
      pinLabel: bp.label,
      espRef: bp.ref,
      status,
      pickable: true,
      tip: espPinTip(
        bp.ref,
        boardLabelOf(bp.id),
        claims.map((c) => ({ label: c.label, pinLabel: c.pinLabel })),
        hasConflict,
        hasWarnFinding,
      ),
    };
  });

  const breadboardPos: V3 | null = showBreadboard ? [0, 0, BREADBOARD_CENTER_Z] : null;
  const blobs: { pos: V3; r: number }[] = [
    { pos: [0, 0, 0.1], r: 3.4 },
    ...placed.map((p) => ({ pos: [p.centerWorld[0], 0, p.centerWorld[1]] as V3, r: p.radius * 1.12 })),
    ...(breadboardPos ? [{ pos: breadboardPos, r: 9.2 }] : []),
  ];

  // Framing bounds enclosing ESP32, all mounted modules, and optional breadboard
  let minX = -ESP_HALF_X - 1.2;
  let maxX = ESP_HALF_X + 1.2;
  let minZ = showBreadboard ? BREADBOARD_CENTER_Z - BREADBOARD_HALF_Z : -ESP_HALF_Z - 1;
  let maxZ = ESP_HALF_Z + 1;
  if (showBreadboard) {
    minX = Math.min(minX, -BREADBOARD_HALF_X);
    maxX = Math.max(maxX, BREADBOARD_HALF_X);
  }
  for (const p of placed) {
    minX = Math.min(minX, p.centerWorld[0] - p.radius);
    maxX = Math.max(maxX, p.centerWorld[0] + p.radius);
    minZ = Math.min(minZ, p.centerWorld[1] - p.radius);
    maxZ = Math.max(maxZ, p.centerWorld[1] + p.radius);
  }
  const focusCenter: V3 = [(minX + maxX) / 2, 0.65, (minZ + maxZ) / 2];
  const boundsRadius = Math.max((maxX - minX) / 2, (maxZ - minZ) / 2, 4.2);

  return {
    placed,
    breadboardPos,
    partPins,
    espPins,
    wires,
    resistors,
    blobs,
    usbOverloaded: result.power.usbOverloaded,
    wifiOn: env.wifiOn,
    hasError: hasError || result.verdict === "errors",
    boundsRadius,
    focusCenter,
  };
}

/** Resolves a system usability finding to the best 3D camera focus coordinate and wire/pin highlights. */
export function resolveFindingFocus(
  finding: SystemFinding,
  plan: SystemLayoutPlan,
): { point: V3; zoom: number; instanceId?: string; pinId?: string; espRef?: string } {
  if (finding.scope === "power") {
    return { point: ESP_USB_WORLD, zoom: 0.42 };
  }
  if (finding.instanceId && finding.pinId) {
    const pPin = plan.partPins.find((p) => p.instanceId === finding.instanceId && p.pinId === finding.pinId);
    if (pPin) {
      return { point: pPin.world, zoom: 0.45, instanceId: finding.instanceId, pinId: finding.pinId, espRef: finding.esp32Pin };
    }
  }
  if (finding.esp32Pin) {
    const ePin = plan.espPins.find((p) => p.espRef === finding.esp32Pin);
    if (ePin) {
      return { point: ePin.world, zoom: 0.42, espRef: finding.esp32Pin };
    }
  }
  if (finding.instanceId) {
    const mod = plan.placed.find((p) => p.instanceId === finding.instanceId);
    if (mod) {
      return { point: [mod.centerWorld[0], 0.6, mod.centerWorld[1]], zoom: 0.55, instanceId: finding.instanceId };
    }
  }
  if (finding.id === "usability:dual-oled") {
    const oled = plan.placed.find((p) => p.partId === "oled");
    if (oled) return { point: [oled.centerWorld[0], 0.6, oled.centerWorld[1]], zoom: 0.55, instanceId: oled.instanceId };
  }
  if (finding.id === "usability:dual-sonar") {
    const sonar = plan.placed.find((p) => p.partId === "hcsr04");
    if (sonar) return { point: [sonar.centerWorld[0], 0.6, sonar.centerWorld[1]], zoom: 0.55, instanceId: sonar.instanceId };
  }
  return { point: plan.focusCenter, zoom: 0.9 };
}
