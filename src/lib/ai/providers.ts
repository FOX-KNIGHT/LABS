// Calls the AI provider with plain fetch (no SDK). Gemini is the default, Anthropic is optional.
// Every provider returns parsed JSON. The caller validates it before anything reaches a student.

import { aiProvider, type AiProviderName } from "@/lib/env";
import { nextQuotaReset, resetLabel } from "@/lib/quota-time";
import type { ParsedImage } from "./image";

export type AiErrorKind = "off" | "config" | "model" | "quota" | "blocked" | "unavailable" | "output";

export class AiError extends Error {
  constructor(
    public kind: AiErrorKind,
    /** safe to show to a student */
    message: string,
    /** for the host's connection test only */
    public detail?: string,
    /** for "quota": how long until it is worth trying again, and whether it is the daily allowance that is used up */
    public info?: { retryAfterSec?: number; daily?: boolean },
  ) {
    super(message);
    this.name = "AiError";
  }
}

export interface VisionRequest {
  system: string;
  user: string;
  image?: ParsedImage;
  /** JSON Schema of the answer */
  schema: Record<string, unknown>;
  toolName: string;
}

const TIMEOUT_MS = 25_000;

export function providerName(): AiProviderName {
  return aiProvider();
}

// Models are tried in this order. Each model has its own allowance, so when one is used up (or does not exist for the key)
// the next one answers. These two are the ones Google's pricing page lists as free of charge (checked November 2026).
// GEMINI_MODELS (a comma-separated list) replaces them; GEMINI_MODEL, if set, goes first.
export const DEFAULT_GEMINI_MODELS = ["gemini-3.1-flash-lite", "gemini-3.5-flash"];
export function geminiModels(env: Record<string, string | undefined> = process.env): string[] {
  const listed = (env.GEMINI_MODELS ?? "").split(",").map((m) => m.trim()).filter(Boolean);
  const first = env.GEMINI_MODEL?.trim();
  return [...new Set([...(first ? [first] : []), ...(listed.length ? listed : DEFAULT_GEMINI_MODELS)])];
}
const geminiBase = (): string => (process.env.GEMINI_API_BASE?.trim() || "https://generativelanguage.googleapis.com").replace(/\/+$/, "");
export const anthropicModel = (): string => process.env.ANTHROPIC_MODEL?.trim() || "claude-sonnet-5-5";

let workingGemini: string | null = null;
/** Models that said "quota used up", until when. Kept per server instance, so a used-up model is not asked again and again. */
const cooling = new Map<string, number>();
/** Models the API said do not exist for this key. */
const missing = new Set<string>();

/** For tests. */
export function resetGeminiState(): void {
  workingGemini = null;
  cooling.clear();
  missing.clear();
}

/** What a 429 from Gemini says: is it the daily allowance, and how long to wait. Reads the structured details and falls back to the text. */
export function quotaDetails(text: string): { daily: boolean; retryAfterSec: number | null } {
  let daily = /PerDay/i.test(text);
  let retry: number | null = null;
  try {
    const body = JSON.parse(text) as { error?: { details?: { ["@type"]?: string; violations?: { quotaId?: string }[]; retryDelay?: string }[] } };
    for (const d of body.error?.details ?? []) {
      if (d.violations?.some((v) => /PerDay/i.test(v.quotaId ?? ""))) daily = true;
      if (typeof d.retryDelay === "string") {
        const m = /^(\d+(?:\.\d+)?)s$/.exec(d.retryDelay.trim());
        if (m) retry = Math.ceil(Number(m[1]));
      }
    }
  } catch {
    const m = /"retryDelay"\s*:\s*"(\d+(?:\.\d+)?)s"/.exec(text);
    if (m) retry = Math.ceil(Number(m[1]));
  }
  return { daily, retryAfterSec: retry };
}

/** The error to show when a model's quota is used up. `until` is when it comes back (epoch ms). */
function quotaError(daily: boolean, until: number, detail?: string, now = Date.now()): AiError {
  const retryAfterSec = Math.max(Math.ceil((until - now) / 1000), 1);
  if (daily) {
    return new AiError("quota", `The scanner has reached its limit for today. It starts again at ${resetLabel(new Date(now)).text}. Pick the part from the library: it opens the same guide.`, detail, { daily: true, retryAfterSec });
  }
  return new AiError("quota", "The scanner is busy right now. Try again in a minute, or pick the part from the library.", detail, { daily: false, retryAfterSec });
}

export function activeModel(): string | null {
  const p = aiProvider();
  if (p === "gemini") return workingGemini ?? geminiModels()[0];
  if (p === "anthropic") return anthropicModel();
  return null;
}

async function post(url: string, headers: Record<string, string>, body: unknown): Promise<{ status: number; json: unknown; text: string }> {
  let res: Response;
  try {
    res = await fetch(url, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body), signal: AbortSignal.timeout(TIMEOUT_MS), cache: "no-store" });
  } catch (e) {
    const timedOut = e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError");
    throw new AiError("unavailable", timedOut ? "The scanner took too long to answer. Try again." : "The scanner could not be reached. Try again in a moment.", e instanceof Error ? e.message : String(e));
  }
  const text = await res.text();
  let json: unknown = null;
  try {
    json = JSON.parse(text);
  } catch {
    // not JSON
  }
  return { status: res.status, json, text };
}

function httpError(status: number, text: string): AiError {
  const detail = text.slice(0, 400);
  if (status === 429) return new AiError("quota", "The scanner is busy right now. Wait a minute and try again, or pick the part from the library.", detail);
  if (status === 401 || status === 403) return new AiError("config", "The scanner is not set up correctly. Tell an organiser, and pick the part from the library for now.", detail);
  if (status === 404) return new AiError("model", "The scanner model is not available. Tell an organiser.", detail);
  if (status === 400 && /api key|api_key|permission|credential/i.test(text)) return new AiError("config", "The scanner key is not valid. Tell an organiser.", detail);
  if (status >= 500) return new AiError("unavailable", "The scanner is down at the moment. Try again later.", detail);
  return new AiError("unavailable", "The scanner could not read that photo. Try again with a clearer one.", detail);
}

/** Models sometimes wrap JSON in a code fence or add a sentence. Take the first complete object. */
export function extractJson(text: string): unknown {
  const t = text.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  try {
    return JSON.parse(t);
  } catch {
    const start = t.indexOf("{");
    const end = t.lastIndexOf("}");
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(t.slice(start, end + 1));
      } catch {
        // fall through
      }
    }
  }
  throw new AiError("output", "The scanner gave an answer that could not be read. Try again.", text.slice(0, 300));
}

// ───────────── Gemini ─────────────
async function gemini(req: VisionRequest): Promise<unknown> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new AiError("config", "The scanner is not set up yet. Pick the part from the library.");
  const parts: Record<string, unknown>[] = [{ text: `${req.user}\n\nAnswer with JSON only. It must match this JSON Schema:\n${JSON.stringify(req.schema)}` }];
  if (req.image) parts.push({ inline_data: { mime_type: req.image.mime, data: req.image.base64 } });
  const body = {
    system_instruction: { parts: [{ text: req.system }] },
    contents: [{ role: "user", parts }],
    generationConfig: { temperature: 0, responseMimeType: "application/json", maxOutputTokens: 2048 },
  };
  let last: AiError | null = null;
  let quota: AiError | null = null;
  for (const model of geminiModels()) {
    if (missing.has(model)) continue;
    const now = Date.now();
    const waiting = cooling.get(model);
    if (waiting && waiting > now) {
      // used up a moment ago: do not ask again until it is back. Remember the soonest return for the message.
      const daily = waiting - now > 15 * 60_000;
      if (!quota || (quota.info?.retryAfterSec ?? 0) > (waiting - now) / 1000) quota = quotaError(daily, waiting, undefined, now);
      continue;
    }
    const r = await post(`${geminiBase()}/v1beta/models/${encodeURIComponent(model)}:generateContent`, { "x-goog-api-key": key }, body);
    if (r.status === 404) {
      missing.add(model);
      last = httpError(r.status, r.text);
      continue; // this model name does not exist for the key: try the next one
    }
    if (r.status === 429) {
      // this model's allowance is used up: pause it, and let the next model answer
      const q = quotaDetails(r.text);
      const until = q.daily ? nextQuotaReset(new Date()).getTime() : Date.now() + Math.min(Math.max(q.retryAfterSec ?? 30, 5), 120) * 1000;
      cooling.set(model, until);
      const err = quotaError(q.daily, until, r.text.slice(0, 400));
      if (!quota || (quota.info?.retryAfterSec ?? 0) > (err.info?.retryAfterSec ?? 0)) quota = err;
      continue;
    }
    if (r.status !== 200) throw httpError(r.status, r.text);
    workingGemini = model;
    const j = r.json as {
      promptFeedback?: { blockReason?: string };
      candidates?: { finishReason?: string; content?: { parts?: { text?: string; thought?: boolean }[] } }[];
    } | null;
    if (j?.promptFeedback?.blockReason) throw new AiError("blocked", "The scanner could not use that photo. Try a different one.", j.promptFeedback.blockReason);
    const text = (j?.candidates?.[0]?.content?.parts ?? []).filter((p) => !p.thought).map((p) => p.text ?? "").join("");
    if (!text.trim()) throw new AiError("output", "The scanner did not answer. Try again.", JSON.stringify(j?.candidates?.[0]?.finishReason ?? ""));
    return extractJson(text);
  }
  throw quota ?? last ?? new AiError("model", "The scanner model is not available. Tell an organiser.");
}

// ───────────── Anthropic ─────────────
async function anthropic(req: VisionRequest): Promise<unknown> {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) throw new AiError("config", "The scanner is not set up yet. Pick the part from the library.");
  const content: Record<string, unknown>[] = [];
  if (req.image) content.push({ type: "image", source: { type: "base64", media_type: req.image.mime, data: req.image.base64 } });
  content.push({ type: "text", text: req.user });
  const body = {
    model: anthropicModel(),
    max_tokens: 800,
    system: req.system,
    tools: [{ name: req.toolName, description: "Report your answer.", input_schema: req.schema }],
    tool_choice: { type: "tool", name: req.toolName },
    messages: [{ role: "user", content }],
  };
  const r = await post("https://api.anthropic.com/v1/messages", { "x-api-key": key, "anthropic-version": "2023-06-01" }, body);
  if (r.status !== 200) throw httpError(r.status, r.text);
  const blocks = ((r.json as { content?: { type: string; input?: unknown }[] } | null)?.content ?? []) as { type: string; input?: unknown }[];
  const tool = blocks.find((b) => b.type === "tool_use");
  if (!tool || typeof tool.input !== "object" || tool.input === null) throw new AiError("output", "The scanner did not answer. Try again.", r.text.slice(0, 300));
  return tool.input;
}

/** Ask the configured provider and return its parsed JSON. The mock and off providers are handled by the callers. */
export async function visionJson(req: VisionRequest): Promise<unknown> {
  const p = aiProvider();
  if (p === "gemini") return gemini(req);
  if (p === "anthropic") return anthropic(req);
  throw new AiError("off", "The scanner is not switched on. Pick the part from the library.");
}
