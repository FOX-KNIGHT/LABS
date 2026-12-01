// URL blueprint serialization and localStorage snapshot store for multi-component 3D setups.
// Runs 100% locally in browser with zero database writes or API calls.

import { isPartId, PART_SHORT, type Connections, type Esp32Ref, type PartId } from "@/content/part-types";
import type { SystemEnvironment, SystemPartInstance } from "./system";

export interface BenchBlueprint {
  parts: SystemPartInstance[];
  env: SystemEnvironment;
}

export interface SavedBenchSnapshot {
  id: string;
  name: string;
  savedAt: string;
  blueprint: BenchBlueprint;
}

const STORAGE_KEY = "aurix-bench-snapshots-v1";
const MAX_SNAPSHOTS = 8;
const MAX_PARTS = 16;

function toBase64Url(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function fromBase64Url(b64: string): string {
  const norm = b64.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((b64.length + 3) % 4);
  const bin = atob(norm);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

/** Compresses a bench assembly + radio/supply state into a compact URL-safe token. */
export function encodeBlueprint(parts: SystemPartInstance[], env: SystemEnvironment): string {
  const compact = {
    v: 1,
    e: [env.wifiOn ? 1 : 0, env.powerSource === "external-5v" ? 1 : 0],
    p: parts.slice(0, MAX_PARTS).map((inst) => ({
      i: inst.partId,
      l: inst.label.slice(0, 32),
      c: inst.connections,
      ...(inst.options ? { o: inst.options } : {}),
    })),
  };
  return toBase64Url(JSON.stringify(compact));
}

/** Validates and restores a shared URL blueprint token, returning null safely if malformed. */
export function decodeBlueprint(token: string | null | undefined): BenchBlueprint | null {
  if (!token || token.length > 8192) return null;
  try {
    const raw = JSON.parse(fromBase64Url(token)) as {
      v?: unknown;
      e?: unknown;
      p?: unknown;
    };
    if (!raw || raw.v !== 1 || !Array.isArray(raw.p)) return null;

    const eArr = Array.isArray(raw.e) ? raw.e : [1, 0];
    const env: SystemEnvironment = {
      wifiOn: Boolean(eArr[0]),
      powerSource: eArr[1] ? "external-5v" : "usb-5v",
    };

    const parts: SystemPartInstance[] = [];
    for (let idx = 0; idx < Math.min(raw.p.length, MAX_PARTS); idx++) {
      const item = raw.p[idx] as { i?: unknown; l?: unknown; c?: unknown; o?: unknown };
      if (!item || !isPartId(item.i)) continue;
      const pid: PartId = item.i;
      const conns: Connections = {};
      if (item.c && typeof item.c === "object" && !Array.isArray(item.c)) {
        for (const [k, v] of Object.entries(item.c)) {
          if (typeof v === "string" && k.length <= 24 && v.length <= 16) {
            conns[k] = v as Esp32Ref | "";
          }
        }
      }
      const opts: Record<string, boolean> = {};
      if (item.o && typeof item.o === "object" && !Array.isArray(item.o)) {
        for (const [k, v] of Object.entries(item.o)) {
          if (typeof v === "boolean" && k.length <= 32) opts[k] = v;
        }
      }
      const rawLabel = typeof item.l === "string" ? item.l.trim().slice(0, 32) : "";
      parts.push({
        instanceId: `${pid}-bp-${idx + 1}`,
        partId: pid,
        label: rawLabel || PART_SHORT[pid],
        connections: conns,
        ...(Object.keys(opts).length ? { options: opts } : {}),
      });
    }
    return { parts, env };
  } catch {
    return null;
  }
}

export function loadSavedBlueprints(): SavedBenchSnapshot[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, MAX_SNAPSHOTS) : [];
  } catch {
    return [];
  }
}

export function saveLocalBlueprint(name: string, blueprint: BenchBlueprint): SavedBenchSnapshot[] {
  const cleanName = name.trim().slice(0, 40) || "Custom build";
  const next: SavedBenchSnapshot = {
    id: `bp-${Date.now().toString(36)}`,
    name: cleanName,
    savedAt: new Date().toISOString(),
    blueprint,
  };
  const merged = [next, ...loadSavedBlueprints()].slice(0, MAX_SNAPSHOTS);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
  } catch {
    /* ignore storage quota failures */
  }
  return merged;
}

export function deleteLocalBlueprint(id: string): SavedBenchSnapshot[] {
  const filtered = loadSavedBlueprints().filter((s) => s.id !== id);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(filtered));
  } catch {
    /* ignore */
  }
  return filtered;
}
