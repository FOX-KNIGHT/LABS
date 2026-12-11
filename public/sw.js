// AURIX service worker.
//  1. It makes the app installable and keeps the built files on the phone, so the app opens fast on a slow network.
//  2. It opens the part guides a student saved with "Save for offline" when there is no connection.
// It never stores member pages or API answers: those belong to a signed-in person, and a shared lab phone must not show the last person's team.
// The saved guides (/saved) hold nothing personal: the same pages, 3D models and simulations for everyone. They are written by the page
// (src/lib/client/offline.ts) into a cache named aurix-saved-<time>; the newest one that has the marker entry is the copy that is used.

const VERSION = "aurix-v3";
const STATIC = `${VERSION}-static`;
const SAVED_PREFIX = "aurix-saved-";
const MARKER = "/__aurix_saved__";
const OFFLINE_URL = "/offline.html";
const SAVED_HOME = "/saved";
const PRECACHE = [OFFLINE_URL, "/icons/icon-192.png", "/brand/gdg-dark.png", "/brand/soa-dark.png"];
// a guide that has not answered after this long is taken from the saved copy, when there is one (a weak connection is worse than none)
const GUIDE_WAIT_MS = 8000;

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(STATIC)
      .then((cache) => cache.addAll(PRECACHE))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      // old copies of the built files go; the saved guides stay until the student removes or replaces them
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("aurix-") && !k.startsWith(VERSION) && !k.startsWith(SAVED_PREFIX)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

// ── the saved copy ──
let memo = { at: 0, cache: null };
async function savedCache() {
  if (memo.cache && Date.now() - memo.at < 1500) return memo.cache;
  const names = (await caches.keys()).filter((k) => k.startsWith(SAVED_PREFIX)).sort().reverse();
  let found = null;
  for (const name of names) {
    const c = await caches.open(name);
    if (await c.match(MARKER)) {
      found = c;
      break;
    }
  }
  memo = { at: Date.now(), cache: found };
  return found;
}

async function fromSaved(request) {
  const c = await savedCache();
  return c ? c.match(request, { ignoreSearch: true }) : undefined;
}

/** The live guide of a part or roadmap page has a saved twin. */
function savedTwin(pathname) {
  if (pathname === "/sih-27") return "/saved/sih-27";
  const m = pathname.match(/^\/w\/iot\/workzone\/([a-z0-9-]+)$/);
  return m ? `/saved/${m[1]}` : null;
}

const go = (path) => Response.redirect(new URL(path, self.location.origin).href, 302);
const slow = (ms) => new Promise((_, reject) => setTimeout(() => reject(new Error("slow")), ms));

async function offlineAnswer(path, search) {
  const own = await fromSaved(path);
  if (own) return own;
  const twin = savedTwin(path);
  if (twin && (await fromSaved(twin))) return go(twin + search);
  if (path !== SAVED_HOME && (await fromSaved(SAVED_HOME))) return go(SAVED_HOME);
  return (await caches.match(OFFLINE_URL)) || Response.error();
}

async function openPage(request, url) {
  const path = url.pathname.replace(/\/+$/, "") || "/";
  const guide = path.startsWith("/saved") || savedTwin(path) !== null;
  try {
    return guide ? await Promise.race([fetch(request), slow(GUIDE_WAIT_MS)]) : await fetch(request);
  } catch {
    return offlineAnswer(path, url.search);
  }
}

// built files have a fingerprint in their name, so a stored copy is never out of date
const IMMUTABLE = /^\/_next\/static\//;
const FILES = /^\/(?:parts|brand|icons)\//;

async function builtFile(request) {
  const saved = await fromSaved(request);
  if (saved) return saved;
  const cache = await caches.open(STATIC);
  const hit = await cache.match(request, { ignoreSearch: true });
  if (hit) return hit;
  const res = await fetch(request);
  if (res.ok) cache.put(request, res.clone());
  return res;
}

// pictures and logos can change between versions: the network first, the stored copy when there is no connection
async function picture(request) {
  try {
    return await fetch(request);
  } catch {
    const hit = (await fromSaved(request)) || (await (await caches.open(STATIC)).match(request, { ignoreSearch: true }));
    if (hit) return hit;
    throw new Error("offline");
  }
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  // the scanner, sign-in and every other call to the server always go to the network
  if (url.pathname.startsWith("/api/")) return;

  if (req.mode === "navigate") {
    event.respondWith(openPage(req, url));
  } else if (IMMUTABLE.test(url.pathname)) {
    event.respondWith(builtFile(req));
  } else if (FILES.test(url.pathname) || url.pathname === OFFLINE_URL) {
    event.respondWith(picture(req));
  }
});
