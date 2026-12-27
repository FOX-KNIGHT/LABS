// Calls the AI provider with plain fetch (no SDK). Gemini is the default, Anthropic is optional.
// Every structured reply is parsed as JSON and validated by the caller before anything reaches a user.

import { aiProvider, type AiProviderName } from "@/lib/env";
import { nextQuotaReset, resetLabel } from "@/lib/quota-time";

export type AiErrorKind = "off" | "config" | "model" | "quota" | "blocked" | "unavailable" | "output";

export class AiError extends Error {
  constructor(
    public kind: AiErrorKind,
    /** safe to show to a user */
    message: string,
    /** internal diagnostic detail for host checks/logs only */
    public detail?: string,
    /** for "quota": retry delay and whether the daily allowance is exhausted */
    public info?: { retryAfterSec?: number; daily?: boolean },
  ) {
    super(message);
    this.name = "AiError";
  }
}

export interface JsonRequest {
  system: string;
  user: string;
  schema: Record<string, unknown>;
  toolName: string;
  maxOutputTokens?: number;
}

const TIMEOUT_MS = 25_000;

export function providerName(): AiProviderName {
  return aiProvider();
}

export const DEFAULT_GEMINI_MODELS = ["gemini-3.1-flash-lite", "gemini-3.5-flash"];
export function geminiModels(env: Record<string, string | undefined> = process.env): string[] {
  const listed = (env.GEMINI_MODELS ?? "").split(",").map((m) => m.trim()).filter(Boolean);
  const first = env.GEMINI_MODEL?.trim();
  return [...new Set([...(first ? [first] : []), ...(listed.length ? listed : DEFAULT_GEMINI_MODELS)])];
}
const geminiBase = (): string => (process.env.GEMINI_API_BASE?.trim() || "https://generativelanguage.googleapis.com").replace(/\/+$/, "");
export const anthropicModel = (): string => process.env.ANTHROPIC_MODEL?.trim() || "claude-sonnet-5-5";

let workingGemini: string | null = null;
const cooling = new Map<string, number>();
const missing = new Set<string>();

/** For tests. */
export function resetGeminiState(): void {
  workingGemini = null;
  cooling.clear();
  missing.clear();
}

export function quotaDetails(text: string): { daily: boolean; retryAfterSec: number | null } {
  let daily = /PerDay/i.test(text);
  let retry: number | null = null;
  try {
    const body = JSON.parse(text) as { error?: { details?: { violations?: { quotaId?: string }[]; retryDelay?: string }[] } };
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

function quotaError(daily: boolean, until: number, detail?: string, now = Date.now()): AiError {
  const retryAfterSec = Math.max(Math.ceil((until - now) / 1000), 1);
  if (daily) {
    return new AiError("quota", `AI help has reached its limit for today. It starts again at ${resetLabel(new Date(now)).text}.`, detail, { daily: true, retryAfterSec });
  }
  return new AiError("quota", "AI help is busy right now. Try again in a minute.", detail, { daily: false, retryAfterSec });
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
    throw new AiError("unavailable", timedOut ? "AI help took too long to answer. Try again." : "AI help could not be reached. Try again in a moment.", e instanceof Error ? e.message : String(e));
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
  if (status === 429) return new AiError("quota", "AI help is busy right now. Wait a minute and try again.", detail);
  if (status === 401 || status === 403) return new AiError("config", "AI help is not set up correctly. Tell an organiser.", detail);
  if (status === 404) return new AiError("model", "The AI model is not available. Tell an organiser.", detail);
  if (status === 400 && /api key|api_key|permission|credential/i.test(text)) return new AiError("config", "The AI key is not valid. Tell an organiser.", detail);
  if (status >= 500) return new AiError("unavailable", "AI help is down at the moment. Try again later.", detail);
  return new AiError("unavailable", "AI help could not process that request. Try again.", detail);
}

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
  throw new AiError("output", "AI help gave an answer that could not be read. Try again.", text.slice(0, 300));
}

async function geminiJson(req: JsonRequest): Promise<unknown> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new AiError("config", "AI help is not set up yet.");
  const body = {
    system_instruction: { parts: [{ text: req.system }] },
    contents: [{ role: "user", parts: [{ text: `${req.user}\n\nAnswer with JSON only. It must match this JSON Schema:\n${JSON.stringify(req.schema)}` }] }],
    generationConfig: { temperature: 0, responseMimeType: "application/json", maxOutputTokens: req.maxOutputTokens ?? 2048 },
  };
  let last: AiError | null = null;
  let quota: AiError | null = null;
  for (const model of geminiModels()) {
    if (missing.has(model)) continue;
    const now = Date.now();
    const waiting = cooling.get(model);
    if (waiting && waiting > now) {
      const daily = waiting - now > 15 * 60_000;
      if (!quota || (quota.info?.retryAfterSec ?? 0) > (waiting - now) / 1000) quota = quotaError(daily, waiting, undefined, now);
      continue;
    }
    const r = await post(`${geminiBase()}/v1beta/models/${encodeURIComponent(model)}:generateContent`, { "x-goog-api-key": key }, body);
    if (r.status === 404) {
      missing.add(model);
      last = httpError(r.status, r.text);
      continue;
    }
    if (r.status === 429) {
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
    if (j?.promptFeedback?.blockReason) throw new AiError("blocked", "AI help could not process that text. Rephrase it and try again.", j.promptFeedback.blockReason);
    const text = (j?.candidates?.[0]?.content?.parts ?? []).filter((p) => !p.thought).map((p) => p.text ?? "").join("");
    if (!text.trim()) throw new AiError("output", "AI help did not answer. Try again.", JSON.stringify(j?.candidates?.[0]?.finishReason ?? ""));
    return extractJson(text);
  }
  throw quota ?? last ?? new AiError("model", "The AI model is not available. Tell an organiser.");
}

async function anthropicJson(req: JsonRequest): Promise<unknown> {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) throw new AiError("config", "AI help is not set up yet.");
  const body = {
    model: anthropicModel(),
    max_tokens: req.maxOutputTokens ?? 1200,
    system: req.system,
    tools: [{ name: req.toolName, description: "Report your answer.", input_schema: req.schema }],
    tool_choice: { type: "tool", name: req.toolName },
    messages: [{ role: "user", content: [{ type: "text", text: req.user }] }],
  };
  const r = await post("https://api.anthropic.com/v1/messages", { "x-api-key": key, "anthropic-version": "2023-06-01" }, body);
  if (r.status !== 200) throw httpError(r.status, r.text);
  const blocks = ((r.json as { content?: { type: string; input?: unknown }[] } | null)?.content ?? []);
  const tool = blocks.find((b) => b.type === "tool_use");
  if (!tool || typeof tool.input !== "object" || tool.input === null) throw new AiError("output", "AI help did not answer. Try again.", r.text.slice(0, 300));
  return tool.input;
}

export async function providerJson(req: JsonRequest): Promise<unknown> {
  const p = aiProvider();
  if (p === "gemini") return geminiJson(req);
  if (p === "anthropic") return anthropicJson(req);
  throw new AiError("off", "AI help is switched off right now.");
}
