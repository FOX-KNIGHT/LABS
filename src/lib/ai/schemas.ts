// Shared AI UI constants and lightweight response helpers.
import { z } from "zod";

/** Exact label shown beside every AI-generated result across Web, Android, and iPhone. */
export const AI_NOTE_TEXT = "AI-generated. Check it before you rely on it.";

/** Exact label shown for the host scoring assistant. */
export const AI_SCORING_NOTE_TEXT = "AI suggestion. Hosts decide.";

export const ConfidenceSchema = z.enum(["low", "medium", "high"]);
export type AiConfidence = z.infer<typeof ConfidenceSchema>;

export const RubricBandSchema = z.enum(["low", "medium", "high"]);
export type RubricBand = z.infer<typeof RubricBandSchema>;

export const ScopeStatusSchema = z.enum(["ok", "tight", "too-big"]);
export type ScopeStatus = z.infer<typeof ScopeStatusSchema>;

/** Deterministic 256-dim normalized vector for demo/test embedding calls only. */
export function mockEmbed(text: string, dims = 256): number[] {
  const vec = new Float32Array(dims);
  const tokens = text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 2);
  if (tokens.length === 0) {
    vec[0] = 1;
    return Array.from(vec);
  }
  for (const tok of tokens) {
    let h = 2166136261;
    for (let i = 0; i < tok.length; i++) {
      h ^= tok.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    const idx = Math.abs(h) % dims;
    const sign = (h & 1) === 0 ? 1 : -1;
    vec[idx] += sign;
    // Also hash character bigrams so related words share cosine similarity.
    for (let i = 0; i < tok.length - 1; i++) {
      const bg = tok.charCodeAt(i) * 31 + tok.charCodeAt(i + 1);
      vec[bg % dims] += 0.35;
    }
  }
  return normalizeVec(Array.from(vec));
}

export function normalizeVec(vec: number[]): number[] {
  let sumSq = 0;
  for (const v of vec) sumSq += v * v;
  if (sumSq === 0) return vec.map((_, i) => (i === 0 ? 1 : 0));
  const norm = Math.sqrt(sumSq);
  return vec.map((v) => v / norm);
}

export function quantizeInt8(vec: number[]): number[] {
  const normed = normalizeVec(vec);
  return normed.map((v) => Math.max(-127, Math.min(127, Math.round(v * 127))));
}

export function cosineInt8(a: number[], b: number[]): number {
  const n = Math.min(a.length, b.length);
  if (n === 0) return 0;
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < n; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  const denom = Math.sqrt(na) * Math.sqrt(nb);
  return denom === 0 ? 0 : dot / denom;
}
