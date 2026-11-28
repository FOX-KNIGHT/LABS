// Pictures that give the part models their fine detail: circuit-board tracks and silkscreen, chip markings,
// printed labels and metal mesh. They are drawn in the browser, so the 3D view needs no image files and no network.
// Coordinates are in centimetres from the centre of the thing being drawn. The top of the picture is the -Z side.

import * as THREE from "three";
import { make } from "./textures";

export interface Silk {
  /** text, drawn centred on (x, z) */
  text?: string;
  x: number;
  z: number;
  /** height of the text in cm */
  size?: number;
  /** degrees, clockwise as seen from above */
  rot?: number;
  bold?: boolean;
  align?: CanvasTextAlign;
  color?: string;
  /** an outline [width, depth] centred on (x, z) */
  box?: [number, number];
  /** corner radius of the box, in cm */
  r?: number;
  /** a line from (x, z) to this point */
  to?: [number, number];
  /** a circle of this radius */
  ring?: number;
  /** fill the box or ring instead of drawing its outline */
  fill?: boolean;
  /** line width in cm */
  lw?: number;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** Lighten (f > 0) or darken (f < 0) a #rrggbb colour. */
export function shade(color: string, f: number): string {
  const n = parseInt(color.slice(1), 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.round(f >= 0 ? v + (255 - v) * f : v * (1 + f)));
  return `#${ch.map((v) => Math.max(0, Math.min(255, v)).toString(16).padStart(2, "0")).join("")}`;
}

function drawSilk(g: CanvasRenderingContext2D, items: Silk[], ppc: number, cx: number, cy: number, color: string) {
  for (const s of items) {
    g.save();
    g.translate(cx + s.x * ppc, cy + s.z * ppc);
    if (s.rot) g.rotate((s.rot * Math.PI) / 180);
    const c = s.color ?? color;
    g.strokeStyle = c;
    g.fillStyle = c;
    g.lineWidth = Math.max(1, (s.lw ?? 0.02) * ppc);
    g.lineCap = "round";
    g.lineJoin = "round";
    if (s.text) {
      g.font = `${s.bold ? "bold " : ""}${Math.max(6, (s.size ?? 0.14) * ppc)}px Arial, Helvetica, sans-serif`;
      g.textAlign = s.align ?? "center";
      g.textBaseline = "middle";
      g.fillText(s.text, 0, 0);
    }
    if (s.box) {
      const [bw, bd] = s.box;
      g.beginPath();
      if (s.r) g.roundRect((-bw / 2) * ppc, (-bd / 2) * ppc, bw * ppc, bd * ppc, s.r * ppc);
      else g.rect((-bw / 2) * ppc, (-bd / 2) * ppc, bw * ppc, bd * ppc);
      if (s.fill) g.fill();
      else g.stroke();
    }
    if (s.to) {
      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo((s.to[0] - s.x) * ppc, (s.to[1] - s.z) * ppc);
      g.stroke();
    }
    if (s.ring) {
      g.beginPath();
      g.arc(0, 0, s.ring * ppc, 0, Math.PI * 2);
      if (s.fill) g.fill();
      else g.stroke();
    }
    g.restore();
  }
}

// ───────────────────────── circuit boards ─────────────────────────

export interface PcbArt {
  /** unique name: the picture is drawn once per key */
  key: string;
  silk?: Silk[];
  /** how many routed traces to draw. The default grows with the board area. */
  traces?: number;
  seed?: number;
  /** boxes [x, z, width, depth] where parts sit: no traces or vias are drawn there */
  clear?: [number, number, number, number][];
  silkColor?: string;
}

/**
 * The top of a circuit board: solder mask with a fine grain, routed copper traces and vias showing through it,
 * and the white silkscreen. The traces are made up (they are not the real routing), but they look the part.
 */
export function pcbTexture(a: PcbArt & { w: number; d: number; mask: string }): THREE.CanvasTexture {
  const ppc = Math.min(220, Math.floor(2048 / Math.max(a.w, a.d)));
  const W = Math.round(a.w * ppc);
  const H = Math.round(a.d * ppc);
  return make(`pcb:${a.key}`, W, H, (g) => {
    const rnd = mulberry32(a.seed ?? hash(a.key));
    const cx = W / 2;
    const cy = H / 2;
    g.fillStyle = a.mask;
    g.fillRect(0, 0, W, H);

    // soft variation in the mask, and a fine grain
    const glow = g.createRadialGradient(cx, cy, 0, cx, cy, Math.max(W, H) * 0.7);
    glow.addColorStop(0, "rgba(255,255,255,0.07)");
    glow.addColorStop(1, "rgba(0,0,0,0.10)");
    g.fillStyle = glow;
    g.fillRect(0, 0, W, H);
    for (let i = 0; i < Math.round(W * H * 0.012); i++) {
      g.fillStyle = rnd() < 0.5 ? "rgba(255,255,255,0.035)" : "rgba(0,0,0,0.05)";
      g.fillRect(rnd() * W, rnd() * H, 1.2, 1.2);
    }

    // a ground fill, drawn as a faint hatch, along the long edges
    g.save();
    g.beginPath();
    g.rect(0.12 * ppc, 0.12 * ppc, W - 0.24 * ppc, H - 0.24 * ppc);
    g.clip();
    g.strokeStyle = "rgba(255,255,255,0.045)";
    g.lineWidth = 0.025 * ppc;
    for (let k = -H; k < W; k += 0.09 * ppc) {
      g.beginPath();
      g.moveTo(k, 0);
      g.lineTo(k + H, H);
      g.stroke();
    }
    g.restore();

    // copper traces under the mask: a darker edge, then a lighter core
    const clear = a.clear ?? [];
    const blocked = (x: number, z: number) => clear.some(([bx, bz, bw, bd]) => Math.abs(x - bx) < bw / 2 + 0.08 && Math.abs(z - bz) < bd / 2 + 0.08);
    const inside = (x: number, z: number) => Math.abs(x) < a.w / 2 - 0.2 && Math.abs(z) < a.d / 2 - 0.2;
    const n = a.traces ?? Math.round(a.w * a.d * 6);
    const edge = shade(a.mask, -0.4);
    const core = shade(a.mask, 0.2);
    const vias: [number, number][] = [];
    for (let i = 0; i < n; i++) {
      let x = (rnd() - 0.5) * (a.w - 0.4);
      let z = (rnd() - 0.5) * (a.d - 0.4);
      const pts: [number, number][] = [[x, z]];
      let dir = Math.floor(rnd() * 8) * (Math.PI / 4);
      const segs = 2 + Math.floor(rnd() * 3);
      let ok = !blocked(x, z);
      for (let s = 0; s < segs && ok; s++) {
        const len = 0.25 + rnd() * 0.9;
        x += Math.cos(dir) * len;
        z += Math.sin(dir) * len;
        if (!inside(x, z) || blocked(x, z)) ok = false;
        pts.push([x, z]);
        dir += (rnd() < 0.5 ? 1 : -1) * (rnd() < 0.65 ? Math.PI / 4 : Math.PI / 2);
      }
      if (!ok || pts.length < 3) continue;
      const lw = (0.02 + rnd() * 0.022) * ppc;
      for (const [stroke, extra] of [[edge, 0.014 * ppc], [core, 0]] as [string, number][]) {
        g.strokeStyle = stroke;
        g.lineWidth = lw + extra;
        g.lineJoin = "round";
        g.lineCap = "round";
        g.beginPath();
        pts.forEach(([px, pz], k) => (k === 0 ? g.moveTo(cx + px * ppc, cy + pz * ppc) : g.lineTo(cx + px * ppc, cy + pz * ppc)));
        g.stroke();
      }
      if (rnd() < 0.55) vias.push(pts[pts.length - 1]);
    }
    for (const [vx, vz] of vias) {
      g.fillStyle = edge;
      g.beginPath();
      g.arc(cx + vx * ppc, cy + vz * ppc, 0.045 * ppc, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = core;
      g.beginPath();
      g.arc(cx + vx * ppc, cy + vz * ppc, 0.033 * ppc, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = "#0b0d12";
      g.beginPath();
      g.arc(cx + vx * ppc, cy + vz * ppc, 0.014 * ppc, 0, Math.PI * 2);
      g.fill();
    }

    drawSilk(g, a.silk ?? [], ppc, cx, cy, a.silkColor ?? "#f3f3ee");
  });
}

// ───────────────────────── chips, labels, meshes ─────────────────────────

/** The top of a chip: black plastic with its marking and a pin-1 dot at the top-left corner. */
export function chipTexture(key: string, w: number, d: number, lines: string[], opts: { bg?: string; fg?: string; dot?: boolean } = {}): THREE.CanvasTexture {
  const ppc = 300;
  return make(`chip:${key}`, Math.max(32, Math.round(w * ppc)), Math.max(32, Math.round(d * ppc)), (g, W, H) => {
    g.fillStyle = opts.bg ?? "#17191f";
    g.fillRect(0, 0, W, H);
    for (let i = 0; i < W * H * 0.004; i++) {
      g.fillStyle = Math.random() < 0.5 ? "rgba(255,255,255,0.05)" : "rgba(0,0,0,0.25)";
      g.fillRect(Math.random() * W, Math.random() * H, 1.4, 1.4);
    }
    g.strokeStyle = "rgba(255,255,255,0.07)";
    g.lineWidth = 3;
    g.strokeRect(3, 3, W - 6, H - 6);
    if (opts.dot !== false) {
      const r = Math.min(W, H) * 0.075;
      g.fillStyle = "rgba(0,0,0,0.6)";
      g.beginPath();
      g.arc(r * 2.1, r * 2.1, r, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = "rgba(255,255,255,0.12)";
      g.lineWidth = 1.5;
      g.stroke();
    }
    const n = Math.max(1, lines.length);
    lines.forEach((t, i) => {
      let size = Math.min((H / (n + 1)) * 0.7, H * 0.34);
      g.font = `bold ${size}px Arial, Helvetica, sans-serif`;
      while (g.measureText(t).width > W * 0.78 && size > 8) {
        size -= 2;
        g.font = `bold ${size}px Arial, Helvetica, sans-serif`;
      }
      g.fillStyle = opts.fg ?? "#979ca8";
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText(t, W / 2, (H * (i + 1)) / (n + 1) + (opts.dot !== false ? H * 0.02 : 0));
    });
  });
}

/** A printed label or a coloured surface with printing on it (relay case, servo sticker, buzzer top). */
export function labelTexture(key: string, w: number, d: number, bg: string, items: Silk[], opts: { ppc?: number; ink?: string } = {}): THREE.CanvasTexture {
  const ppc = opts.ppc ?? Math.min(260, Math.floor(1536 / Math.max(w, d)));
  return make(`label:${key}`, Math.round(w * ppc), Math.round(d * ppc), (g, W, H) => {
    g.fillStyle = bg;
    g.fillRect(0, 0, W, H);
    for (let i = 0; i < W * H * 0.01; i++) {
      g.fillStyle = Math.random() < 0.5 ? "rgba(255,255,255,0.04)" : "rgba(0,0,0,0.05)";
      g.fillRect(Math.random() * W, Math.random() * H, 1.3, 1.3);
    }
    drawSilk(g, items, ppc, W / 2, H / 2, opts.ink ?? "#f4f4ef");
  });
}

/** A round plate of metal mesh with a hexagonal pattern of holes, for the face of an ultrasonic transducer. */
export function perfDisc(): THREE.CanvasTexture {
  return make("perf-disc", 512, 512, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.save();
    g.beginPath();
    g.arc(w / 2, h / 2, w / 2, 0, Math.PI * 2);
    g.clip();
    g.fillStyle = "#c3c8d0";
    g.fillRect(0, 0, w, h);
    const grad = g.createRadialGradient(w * 0.38, h * 0.34, 10, w / 2, h / 2, w * 0.55);
    grad.addColorStop(0, "rgba(255,255,255,0.35)");
    grad.addColorStop(1, "rgba(0,0,0,0.25)");
    g.fillStyle = grad;
    g.fillRect(0, 0, w, h);
    const pitch = 21;
    for (let row = 0, y = 8; y < h; row++, y += pitch * 0.866) {
      for (let x = row % 2 ? pitch / 2 : 0; x < w + pitch; x += pitch) {
        g.fillStyle = "#0b0d11";
        g.beginPath();
        g.arc(x, y, pitch * 0.33, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = "rgba(255,255,255,0.18)";
        g.beginPath();
        g.arc(x - 1.5, y - 1.5, pitch * 0.12, 0, Math.PI * 2);
        g.fill();
      }
    }
    g.restore();
  });
}

/** Woven stainless-steel gauze seen from above, for the cap of the gas sensor. */
export function netDisc(): THREE.CanvasTexture {
  return make("net-disc", 512, 512, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.save();
    g.beginPath();
    g.arc(w / 2, h / 2, w / 2, 0, Math.PI * 2);
    g.clip();
    g.fillStyle = "#12151a";
    g.fillRect(0, 0, w, h);
    const step = 11;
    for (let i = 0; i < w; i += step) {
      const bar = g.createLinearGradient(i, 0, i + step, 0);
      bar.addColorStop(0, "#5c626c");
      bar.addColorStop(0.5, "#d4d8df");
      bar.addColorStop(1, "#5c626c");
      g.fillStyle = bar;
      g.fillRect(i + 1, 0, step - 3, h);
    }
    for (let j = 0; j < h; j += step) {
      const bar = g.createLinearGradient(0, j, 0, j + step);
      bar.addColorStop(0, "#4b515a");
      bar.addColorStop(0.5, "#b8bdc6");
      bar.addColorStop(1, "#4b515a");
      g.fillStyle = bar;
      for (let i = 0; i < w; i += step * 2) g.fillRect(i + step, j + 1, step, step - 3);
    }
    g.restore();
  });
}

/** A soft dark patch with rounded corners, laid under a part on a board to fake the shade where they meet. */
export function aoPatch(): THREE.CanvasTexture {
  return make("ao-patch", 128, 128, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.shadowColor = "rgba(0,0,0,1)";
    g.shadowBlur = 20;
    g.shadowOffsetX = w * 2; // draw the shape off the picture and keep only its shadow
    g.fillStyle = "#000";
    g.beginPath();
    g.roundRect(34 - w * 2, 34, w - 68, h - 68, 12);
    g.fill();
  });
}

/** A small round glow, for LEDs. */
export function glowDot(): THREE.CanvasTexture {
  return make("glow-dot", 64, 64, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    const grad = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    grad.addColorStop(0, "rgba(255,255,255,0.95)");
    grad.addColorStop(0.25, "rgba(255,255,255,0.45)");
    grad.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = grad;
    g.fillRect(0, 0, w, h);
  });
}

/** Printing on a clear background (markings on a metal can, a plus sign on a buzzer, labels over keys). Only the ink is drawn. */
export function printTexture(key: string, w: number, d: number, items: Silk[], ink = "#f4f4ef", ppc = Math.min(300, Math.floor(1536 / Math.max(w, d)))): THREE.CanvasTexture {
  return make(`print:${key}`, Math.max(16, Math.round(w * ppc)), Math.max(16, Math.round(d * ppc)), (g, W, H) => {
    g.clearRect(0, 0, W, H);
    drawSilk(g, items, ppc, W / 2, H / 2, ink);
  });
}
