// Saving the part guides on this device, so they open with no connection (the lab Wi-Fi can be weak).
//
// What is saved is the same for every member: the part guides, the 3D models and the Try it simulations.
// No name, team, scan or submission is ever stored. Scanning, doubts and submissions need a connection.
//
// A save is a whole snapshot: the pages and every file they need go into one new cache. The service worker (public/sw.js)
// uses the newest cache that carries the marker entry, so a save that stops half way never replaces a good copy.

import { PART_IDS } from "@/content/part-types";

export const SAVED_PREFIX = "aurix-saved-";
export const MARKER = "/__aurix_saved__";
export const SAVED_HOME = "/saved";

export interface SavedInfo {
  savedAt: string;
  guides: number;
  files: number;
  bytes: number;
  /** the student's track at the time of saving, so the wiring check can load its plan offline. A number from 1 to 6 or null. */
  trackId: number | null;
  build: string;
}

export const savedPath = (partId?: string): string => (partId ? `${SAVED_HOME}/${partId}` : SAVED_HOME);

/** The files a page needs, found in its HTML. Next writes them as /_next/static/... in tags and as static/... in its data. */
export function assetUrlsIn(html: string): string[] {
  const found = new Set<string>();
  for (const m of html.matchAll(/(?:\/_next\/)?static\/(?:chunks|css|media)\/[A-Za-z0-9_\-./%~@+=]+?\.(?:js|css|woff2?|webp|png|svg)/g)) {
    found.add("/_next/" + m[0].replace(/^\/?(?:_next\/)?/, ""));
  }
  return [...found];
}

/** Files that were loaded in this tab, so the parts that load late (the 3D viewer) are saved too. */
function loadedFiles(origin: string): string[] {
  const out = new Set<string>();
  for (const e of performance.getEntriesByType("resource")) {
    try {
      const u = new URL(e.name);
      if (u.origin === origin && /^\/(?:_next\/static|parts|brand|icons)\//.test(u.pathname)) out.add(u.pathname);
    } catch {
      /* not a web address */
    }
  }
  return [...out];
}

export function offlineSupported(): boolean {
  return typeof window !== "undefined" && process.env.NODE_ENV === "production" && "caches" in window && "serviceWorker" in navigator && window.isSecureContext;
}

async function newest(): Promise<{ name: string; info: SavedInfo } | null> {
  const names = (await caches.keys()).filter((k) => k.startsWith(SAVED_PREFIX)).sort().reverse();
  for (const name of names) {
    const hit = await (await caches.open(name)).match(MARKER);
    if (hit) {
      try {
        return { name, info: (await hit.json()) as SavedInfo };
      } catch {
        /* a damaged marker: look at the next copy */
      }
    }
  }
  return null;
}

export type SavedStatus = { kind: "unsupported" } | { kind: "none" } | { kind: "saved"; info: SavedInfo };

export async function savedStatus(): Promise<SavedStatus> {
  if (!offlineSupported()) return { kind: "unsupported" };
  try {
    const n = await newest();
    return n ? { kind: "saved", info: n.info } : { kind: "none" };
  } catch {
    return { kind: "none" };
  }
}

export async function removeSaved(): Promise<void> {
  for (const k of await caches.keys()) if (k.startsWith(SAVED_PREFIX)) await caches.delete(k);
}

async function pool<T>(items: T[], size: number, work: (x: T) => Promise<void>): Promise<void> {
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(size, items.length) }, async () => {
      while (next < items.length) await work(items[next++]);
    }),
  );
}

/**
 * Saves every part guide. `trackId` is kept for the wiring check; when it is undefined the one from the earlier copy is kept.
 * Throws a message a student can read. The older copy stays in place until the new one is complete.
 */
export async function saveGuides(trackId: number | null | undefined, onProgress: (done: number, total: number) => void): Promise<SavedInfo> {
  if (!offlineSupported()) throw new Error("Saving for offline works on the live site, in a browser that allows it.");
  const previous = await newest().catch(() => null);
  const keepTrack = trackId === undefined ? (previous?.info.trackId ?? null) : trackId;
  const origin = location.origin;

  performance.setResourceTimingBufferSize?.(2000);
  const name = `${SAVED_PREFIX}${Date.now()}`;
  const cache = await caches.open(name);
  let done = 0;
  let total = 1 + PART_IDS.length + 40;
  const tick = () => onProgress(Math.min(++done, total), total);
  let bytes = 0;
  try {
    // 1. The pages, and the list of every built file (made when the app was built).
    const pages = [savedPath(), savedPath("bench"), savedPath("sih-27"), ...PART_IDS.map((id) => savedPath(id))];
    const files = new Set<string>(["/offline.html", "/icons/icon-192.png", "/brand/gdg-dark.png", "/brand/gdg-light.png", "/brand/soa-dark.png", "/brand/soa-light.png", ...PART_IDS.map((id) => `/parts/${id}.webp`), ...loadedFiles(origin)]);
    const listed = await fetch("/offline-files.json", { credentials: "same-origin", cache: "reload" })
      .then((r) => (r.ok ? (r.json() as Promise<{ files?: string[] }>) : { files: [] }))
      .catch(() => ({ files: [] as string[] }));
    for (const f of listed.files ?? []) files.add(f);
    await pool(pages, 4, async (url) => {
      const res = await fetch(url, { credentials: "same-origin", redirect: "manual", cache: "reload" });
      if (!res.ok) throw new Error(res.type === "opaqueredirect" ? "Sign in again, then save the guides." : "The guides could not be loaded. Check your connection and try again.");
      const html = await res.clone().text();
      bytes += html.length;
      await cache.put(url, res);
      for (const f of assetUrlsIn(html)) files.add(f);
      tick();
    });

    // 2. Every file those pages need.
    const list = [...files];
    total = pages.length + list.length;
    await pool(list, 6, async (path) => {
      const res = await fetch(path, { credentials: "same-origin" });
      if (res.ok) {
        const blob = await res.blob();
        bytes += blob.size;
        await cache.put(path, new Response(blob, { headers: { "content-type": res.headers.get("content-type") ?? "application/octet-stream" } }));
      } else if (res.status !== 404) {
        throw new Error("The connection dropped while saving. Try again.");
      }
      tick();
    });

    // 3. The marker comes last: only a complete copy is ever used.
    const info: SavedInfo = { savedAt: new Date().toISOString(), guides: PART_IDS.length, files: list.length + pages.length, bytes, trackId: keepTrack, build: process.env.NEXT_PUBLIC_BUILD_ID ?? "" };
    await cache.put(MARKER, new Response(JSON.stringify(info), { headers: { "content-type": "application/json" } }));
    for (const k of await caches.keys()) if (k.startsWith(SAVED_PREFIX) && k !== name) await caches.delete(k);
    try {
      await navigator.storage?.persist?.();
    } catch {
      /* the browser decides; the copy still works */
    }
    return info;
  } catch (e) {
    await caches.delete(name);
    throw e instanceof TypeError ? new Error("The connection dropped while saving. Try again.") : e;
  }
}

export function megabytes(bytes: number): string {
  return `${Math.max(1, Math.round(bytes / 1048576))} MB`;
}
