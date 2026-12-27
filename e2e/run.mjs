import { spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import { chromium } from "playwright";

const PORT = Number(process.env.PLAYWRIGHT_PORT ?? 3100);
const BASE = `http://127.0.0.1:${PORT}`;
const SHOT_DIR = process.env.E2E_SHOT_DIR || path.join(process.cwd(), ".e2e-shots");
const ONLY = process.env.E2E_ONLY || "";

function wait(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function waitForServer(url, timeoutMs = 45_000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // retry
    }
    await wait(500);
  }
  throw new Error(`Server did not start at ${url} within ${timeoutMs}ms`);
}

async function demoSignIn(page, email) {
  const res = await page.request.post(`${BASE}/api/demo/signin`, {
    data: { email },
    headers: { origin: BASE, "content-type": "application/json" },
  });
  assert.equal(res.ok(), true, `demo sign-in failed for ${email}: ${res.status()}`);
}

async function runLightThemeGate(browser) {
  mkdirSync(SHOT_DIR, { recursive: true });
  const views = [
    { name: "mobile-390", width: 390, height: 844 },
    { name: "desktop-1280", width: 1280, height: 800 },
  ];
  const pages = [
    { path: "/", email: null, label: "landing" },
    { path: "/sih-27", email: null, label: "sih27" },
    { path: "/w/iot", email: "aarav@demo.aurix.test", label: "member" },
    { path: "/host", email: "lead@demo.aurix.test", label: "host" },
  ];

  for (const vp of views) {
    const ctx = await browser.newContext({
      viewport: { width: vp.width, height: vp.height },
      colorScheme: "dark",
      reducedMotion: "reduce",
    });
    await ctx.addInitScript(() => {
      try {
        localStorage.setItem("aurix-theme", "dark");
      } catch {
        // ignore
      }
    });
    const page = await ctx.newPage();
    let signedInAs = null;
    for (const target of pages) {
      if (target.email && target.email !== signedInAs) {
        await demoSignIn(page, target.email);
        signedInAs = target.email;
      }
      await page.goto(`${BASE}${target.path}`, { waitUntil: "domcontentloaded" });
      await wait(400);
      const probe = await page.evaluate(() => {
        const bg = getComputedStyle(document.body).backgroundColor;
        const dt = document.documentElement.getAttribute("data-theme");
        const cs = getComputedStyle(document.documentElement).colorScheme;
        return { bg, dt, cs };
      });
      console.log(`[light] ${vp.name} ${target.path}: bg=${probe.bg} data-theme=${probe.dt} color-scheme=${probe.cs}`);
      assert.equal(probe.dt, null, `data-theme must not exist on ${target.path}`);
      assert.equal(probe.cs, "light", `color-scheme must be light on ${target.path}`);
      // Parse rgb(...) or color(srgb ...) or oklab — check luminance is bright (>0.8)
      const rgbMatch = probe.bg.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
      if (rgbMatch) {
        const [r, g, b] = rgbMatch.slice(1).map(Number);
        assert.ok(r > 220 && g > 220 && b > 220, `expected light body bg on ${target.path}, got ${probe.bg}`);
      } else {
        const okMatch = probe.bg.match(/oklab\(\s*([0-9.]+)/);
        if (okMatch) {
          assert.ok(Number(okMatch[1]) > 0.9, `expected light body bg on ${target.path}, got ${probe.bg}`);
        }
      }
      const file = path.join(SHOT_DIR, `${vp.name}-${target.label}.png`);
      await page.screenshot({ path: file, fullPage: false });
    }
    await ctx.close();
  }
}

async function main() {
  const aiProvider = process.env.AI_PROVIDER ?? "mock";
  const server = spawn(
    process.execPath,
    ["node_modules/.bin/next", "start", "-p", String(PORT), "-H", "127.0.0.1"],
    {
      stdio: ["ignore", "pipe", "pipe"],
      env: {
        ...process.env,
        AURIX_MODE: "demo",
        AURIX_ALLOW_PUBLIC_DEMO: "1",
        AI_PROVIDER: aiProvider,
        AURIX_DATA_FILE: process.env.AURIX_DATA_FILE || `/tmp/aurix-e2e-${process.pid}.json`,
      },
    },
  );
  server.stderr.on("data", (d) => process.stderr.write(`[next] ${d}`));

  try {
    await waitForServer(`${BASE}/privacy`);
    const browser = await chromium.launch();
    try {
      if (!ONLY || ONLY === "light") {
        await runLightThemeGate(browser);
      }
      console.log("PASS: e2e suite completed");
    } finally {
      await browser.close();
    }
  } finally {
    server.kill("SIGTERM");
    await wait(300);
    try { server.kill("SIGKILL"); } catch { /* exited */ }
  }
}

main().catch((err) => {
  console.error("FAIL:", err);
  process.exit(1);
});
