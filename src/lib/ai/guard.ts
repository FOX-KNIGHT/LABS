// Shared request guard for AI routes:
// same-origin check, session check, role & capability check (`can()`),
// hard env switch (`AI_PROVIDER=off`), per-minute rate limits, body-size limit,
// and atomic daily usage claim + `aiOn` check (<=2 reads, <=2 writes total).
import type { NextResponse } from "next/server";
import { loadBearerIdentity, loadIdentity, type Identity } from "@/lib/auth/session";
import { aiProvider } from "@/lib/env";
import { can } from "@/lib/permissions";
import { quotaMessage } from "@/lib/quota-time";
import { db, type Store } from "@/lib/store";
import { isQuotaError } from "@/lib/store/quota";
import { rateLimit } from "@/lib/rate-limit";
import { json, readJson, sameOrigin } from "@/lib/http";
import type { Capability } from "@/lib/types";
import { claimAiUsage, releaseAiUsage, type AiClaim } from "@/lib/domain/ai-usage";
import { AiError } from "./providers";

export interface AiGuardOptions {
  feature: string;
  audience: "any" | "member" | "host";
  capability?: Capability;
  maxBodyBytes?: number;
  /** Skip daily cap claim for zero-model lookups (rare). Default false. */
  skipClaim?: boolean;
  /** Optional store override for tests. */
  store?: Store;
  /** Optional identity override for tests. */
  identity?: Identity;
}

export interface AiGranted {
  ok: true;
  email: string;
  identity: Extract<Identity, { kind: "member" | "host" }>;
  body: Record<string, unknown>;
  claim: AiClaim | null;
  store: Store;
  release: () => Promise<void>;
}

type Guarded = AiGranted | { ok: false; response: NextResponse };

export function aiPerMinute(env: Record<string, string | undefined> = process.env): number {
  const n = Number(env.AI_RPM);
  return Number.isFinite(n) && n >= 1 ? Math.min(Math.floor(n), 600) : 10;
}

export function shouldRefund(e: unknown): boolean {
  return !(e instanceof AiError && e.kind === "blocked");
}

/** Standard error response helper for AI routes; releases claimed call when appropriate. */
export async function aiErrorResponse(granted: AiGranted, err: unknown): Promise<NextResponse> {
  if (shouldRefund(err)) await granted.release().catch(() => {});
  if (isQuotaError(err)) {
    return json({ ok: false, error: `${quotaMessage()} Try again later.`, kind: "paused" }, 503);
  }
  if (err instanceof AiError) {
    const status =
      err.kind === "off"
        ? 503
        : err.kind === "quota"
          ? 429
          : err.kind === "blocked"
            ? 422
            : err.kind === "output"
              ? 502
              : 503;
    return json(
      {
        ok: false,
        error: err.message,
        kind: err.kind,
        retryAfter: err.info?.retryAfterSec ?? null,
        daily: err.info?.daily ?? false,
      },
      status,
    );
  }
  return json({ ok: false, error: "AI help is unavailable right now. Try again in a moment.", kind: "unavailable" }, 500);
}

export async function aiGuard(req: Request, opts: AiGuardOptions): Promise<Guarded> {
  try {
    return await check(req, opts);
  } catch (e) {
    if (isQuotaError(e)) return { ok: false, response: json({ ok: false, error: `${quotaMessage()} Try again later.`, kind: "paused" }, 503) };
    if (e instanceof Error && /AI_PROVIDER=mock/.test(e.message)) {
      return { ok: false, response: json({ ok: false, error: "AI help is not configured safely.", kind: "config" }, 503) };
    }
    throw e;
  }
}

async function check(req: Request, opts: AiGuardOptions): Promise<Guarded> {
  // Native apps may send Authorization: Bearer <Firebase ID token>.
  // Skip sameOrigin check ONLY when a valid verified Bearer identity is present.
  let bearerId: Identity | null = null;
  if (!opts.identity && /^Bearer\s+.+/i.test(req.headers.get("authorization") ?? "")) {
    bearerId = await loadBearerIdentity(req);
  }
  if (!bearerId && !sameOrigin(req)) {
    return { ok: false, response: json({ ok: false, error: "That request did not come from this site." }, 403) };
  }

  const id = opts.identity ?? bearerId ?? (await loadIdentity());
  if (id.kind !== "member" && id.kind !== "host") {
    return { ok: false, response: json({ ok: false, error: "Please sign in first.", kind: "auth" }, 401) };
  }
  if (opts.audience === "member" && id.kind !== "member") {
    return { ok: false, response: json({ ok: false, error: "This helper is for participants.", kind: "forbidden" }, 403) };
  }
  if (opts.audience === "host" && id.kind !== "host") {
    return { ok: false, response: json({ ok: false, error: "Organiser access is required.", kind: "forbidden" }, 403) };
  }
  if (opts.capability) {
    if (id.kind !== "host" || !can(id.host.level, opts.capability)) {
      return { ok: false, response: json({ ok: false, error: "Your role does not have access to this helper.", kind: "forbidden" }, 403) };
    }
  }

  // Hard env kill switch costs zero DB reads.
  const provider = aiProvider();
  if (provider === "off") {
    return { ok: false, response: json({ ok: false, error: "AI help is switched off right now.", kind: "off" }, 503) };
  }

  const email = id.kind === "member" ? id.member.email : id.host.email;
  const role = id.kind === "member" ? "member" : id.host.level;

  if (!rateLimit(`ai:${email}`, 12, 60_000)) {
    return { ok: false, response: json({ ok: false, error: "That is a lot of requests. Wait a minute and try again.", kind: "slow" }, 429) };
  }
  if (!rateLimit("ai:all", aiPerMinute(), 60_000)) {
    const retryAfter = 5 + Math.floor(Math.random() * 6);
    return { ok: false, response: json({ ok: false, error: "AI help is busy. Try again in a few seconds.", kind: "busy", retryAfter }, 429) };
  }

  const body = await readJson(req, opts.maxBodyBytes ?? 64_000);
  if (!body) {
    return { ok: false, response: json({ ok: false, error: "The request body is too large or invalid.", kind: "input" }, 413) };
  }

  const store = opts.store ?? (await db());
  if (opts.skipClaim) {
    return { ok: true, email, identity: id, body, claim: null, store, release: async () => {} };
  }

  const claimed = await claimAiUsage(store, { email, role, feature: opts.feature });
  if (!claimed.ok) {
    const status = claimed.kind === "off" ? 503 : 429;
    return { ok: false, response: json({ ok: false, error: claimed.message, kind: claimed.kind, left: claimed.left }, status) };
  }

  let released = false;
  return {
    ok: true,
    email,
    identity: id,
    body,
    claim: claimed.claim,
    store,
    release: async () => {
      if (released) return;
      released = true;
      await releaseAiUsage(store, claimed.claim);
    },
  };
}
