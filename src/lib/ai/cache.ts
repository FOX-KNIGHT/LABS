// Cached AI summaries stored in the existing `meta` collection (1 read per lookup).
import { createHash } from "node:crypto";
import { C } from "@/lib/types";
import type { Store } from "@/lib/store";

export interface AiCacheEntry<T> {
  id: string;
  data: T;
  generatedAt: string;
  inputHash: string;
}

export function hashInput(value: unknown): string {
  const raw = typeof value === "string" ? value : JSON.stringify(value ?? "");
  return createHash("sha256").update(raw).digest("hex").slice(0, 12);
}

export async function readAiCache<T>(s: Store, key: string): Promise<AiCacheEntry<T> | null> {
  const doc = await s.get<AiCacheEntry<T>>(C.meta, key);
  if (!doc || !doc.generatedAt || typeof doc.inputHash !== "string") return null;
  return doc;
}

export async function writeAiCache<T>(s: Store, key: string, data: T, inputHash: string, nowIso = new Date().toISOString()): Promise<AiCacheEntry<T>> {
  const entry: AiCacheEntry<T> = { id: key, data, generatedAt: nowIso, inputHash };
  await s.set(C.meta, key, entry);
  return entry;
}

export const aiCacheKeys = {
  briefing: (day: string) => `ai-briefing-${day}`,
  digest: (day: string) => `ai-digest-${day}`,
  judging: (teamId: string) => `ai-judging-${teamId}`,
  report: () => "ai-report",
  feedbackThemes: () => "ai-feedback-themes",
  nextSteps: (teamId: string, day: string) => `ai-nextsteps-${teamId}-${day}`,
} as const;
