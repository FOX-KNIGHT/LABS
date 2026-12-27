// Shared request guard for AI routes: same-origin, signed-in session, rate limits, and body-size limit.
// Phase 3 expands this with aiOn, role/capability checks, and daily usage counters.
import type { NextResponse } from "next/server";
import { loadIdentity } from "@/lib/auth/session";
import { quotaMessage } from "@/lib/quota-time";
import { isQuotaError } from "@/lib/store/quota";
import { rateLimit } from "@/lib/rate-limit";
import { json, readJson, sameOrigin } from "@/lib/http";
import { AiError } from "./providers";

export interface AiGranted {
  ok: true;
  email: string;
  body: Record<string, unknown>;
}
type Guarded = AiGranted | { ok: false; response: NextResponse };

export function aiPerMinute(env: Record<string, string | undefined> = process.env): number {
  const n = Number(env.AI_RPM);
  return Number.isFinite(n) && n >= 1 ? Math.min(Math.floor(n), 600) : 10;
}

export async function aiGuard(req: Request): Promise<Guarded> {
  try {
    return await check(req);
  } catch (e) {
    if (isQuotaError(e)) return { ok: false, response: json({ ok: false, error: `${quotaMessage()} Try again later.`, kind: "paused" }, 503) };
    throw e;
  }
}

async function check(req: Request): Promise<Guarded> {
  if (!sameOrigin(req)) return { ok: false, response: json({ ok: false, error: "That request did not come from this site." }, 403) };
  const id = await loadIdentity();
  if (id.kind !== "member" && id.kind !== "host") return { ok: false, response: json({ ok: false, error: "Please sign in first." }, 401) };
  const email = id.kind === "member" ? id.member.email : id.host.email;
  if (!rateLimit(`ai:${email}`, 12, 60_000)) return { ok: false, response: json({ ok: false, error: "That is a lot of requests. Wait a minute and try again.", kind: "slow" }, 429) };
  if (!rateLimit("ai:all", aiPerMinute(), 60_000)) {
    const retryAfter = 5 + Math.floor(Math.random() * 6);
    return { ok: false, response: json({ ok: false, error: "AI help is busy. Try again in a few seconds.", kind: "busy", retryAfter }, 429) };
  }
  const body = await readJson(req, 64_000);
  if (!body) return { ok: false, response: json({ ok: false, error: "The request body is too large or invalid." }, 413) };
  return { ok: true, email, body };
}

export function shouldRefund(e: unknown): boolean {
  return !(e instanceof AiError && e.kind === "blocked");
}
