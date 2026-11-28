// Starter code uses the pins of the guide's first wiring. These helpers find those pin numbers in the code,
// so the page can show which wire each one is for, and copy the code with the pins the student really used.

import type { Connections } from "../../content/part-types";

export interface CodePin {
  /** the pin of the part this number belongs to */
  pinId: string;
  gpio: number;
  /** the name in the code, for example TRIG_PIN or rowPins[2] */
  name: string;
  /** 0-based line */
  line: number;
}

const GPIO = /^GPIO(\d+)$/;

/** GPIO number -> pin of the part, from a wiring. */
function byNumber(example: Connections): Map<number, string> {
  const m = new Map<number, string>();
  for (const [pinId, ref] of Object.entries(example)) {
    const g = ref ? GPIO.exec(ref) : null;
    if (g) m.set(Number(g[1]), pinId);
  }
  return m;
}

// const int TRIG_PIN = 25;   #define SS_PIN 5   constexpr int X = 4;
const SCALAR = /^(\s*(?:const\s+(?:int|byte|uint8_t|gpio_num_t)|constexpr\s+int|#define)\s+)([A-Za-z_][A-Za-z0-9_]*)(\s*=?\s*)(\d+)(\s*;?.*)$/;
// byte rowPins[ROWS] = {16, 17, 21, 25};
const LIST = /^(\s*(?:const\s+)?(?:byte|int|uint8_t)\s+([A-Za-z_][A-Za-z0-9_]*)\s*\[[^\]]*\]\s*=\s*\{)([^}]*)(\}.*)$/;

interface Hit extends CodePin {
  start: number;
  end: number;
}

function scan(code: string, example: Connections): Hit[] {
  const numbers = byNumber(example);
  const hits: Hit[] = [];
  code.split("\n").forEach((text, line) => {
    const s = SCALAR.exec(text);
    if (s && /pin/i.test(s[2])) {
      const n = Number(s[4]);
      const pinId = numbers.get(n);
      if (pinId) {
        const start = s[1].length + s[2].length + s[3].length;
        hits.push({ pinId, gpio: n, name: s[2], line, start, end: start + s[4].length });
      }
      return;
    }
    const l = LIST.exec(text);
    if (l && /pin/i.test(l[2])) {
      let offset = l[1].length;
      l[3].split(",").forEach((part, i) => {
        const m = /\d+/.exec(part);
        if (m) {
          const n = Number(m[0]);
          const pinId = numbers.get(n);
          if (pinId) hits.push({ pinId, gpio: n, name: `${l[2]}[${i}]`, line, start: offset + (m.index ?? 0), end: offset + (m.index ?? 0) + m[0].length });
        }
        offset += part.length + 1;
      });
    }
  });
  return hits;
}

/** The pin numbers in the code that belong to a wire of the part. */
export function codePins(code: string, example: Connections): CodePin[] {
  return scan(code, example).map(({ pinId, gpio, name, line }) => ({ pinId, gpio, name, line }));
}

export interface CodeForWiring {
  code: string;
  /** numbers that were replaced */
  changed: { name: string; from: number; to: number }[];
  /** wires that are in the code but not on a GPIO in the student's wiring yet */
  unwired: string[];
}

/** The code with the student's own GPIO numbers. A wire that is not on a GPIO keeps the guide's number. */
export function codeForWiring(code: string, example: Connections, mine: Connections): CodeForWiring {
  const lines = code.split("\n");
  const changed: CodeForWiring["changed"] = [];
  const unwired: string[] = [];
  // later columns first, so earlier offsets stay valid on a line with a list
  const hits = scan(code, example).sort((a, b) => (a.line === b.line ? b.start - a.start : a.line - b.line));
  for (const h of hits) {
    const ref = mine[h.pinId];
    const g = ref ? GPIO.exec(ref) : null;
    if (!g) {
      if (!unwired.includes(h.pinId)) unwired.push(h.pinId);
      continue;
    }
    const to = Number(g[1]);
    if (to === h.gpio) continue;
    const text = lines[h.line];
    lines[h.line] = text.slice(0, h.start) + String(to) + text.slice(h.end);
    changed.push({ name: h.name, from: h.gpio, to });
  }
  return { code: lines.join("\n"), changed: changed.reverse(), unwired };
}
