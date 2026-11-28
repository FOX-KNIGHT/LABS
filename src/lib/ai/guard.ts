// Shared checks for the two AI routes: same site, signed in, scanner on, not too many calls, sensible body,
// and the participant still has scans left today.
import type { NextResponse } from "next/server";
import { loadIdentity } from "@/lib/auth/session";
import { aiProvider } from "@/lib/env";
import { quotaMessage } from "@/lib/quota-time";
import { isQuotaError } from "@/lib/store/quota";
import { db, getSettings } from "@/lib/store";
import { refundScan, reserveScan } from "@/lib/domain/scans";
import { rateLimit } from "@/lib/rate-limit";
import { json, readJson, sameOrigin } from "@/lib/http";
import { AiError } from "./providers";

export interface AiGranted {
  ok: true;
  email: string;
  body: Record<string, unknown>;
  /** scans this person has left today after this one, or null when there is no limit */
  left: number | null;
  /** give the scan back: the AI service failed, and that is not the participant's doing */
  refund: () => Promise<void>;
}
type Guarded = AiGranted | { ok: false; response: NextResponse };

/** Requests per minute this server instance sends to the AI service. Set AI_RPM to the per-minute limit AI Studio shows for your model. */
export function aiPerMinute(env: Record<string, string | undefined> = process.env): number {
  const n = Number(env.AI_RPM);
  return Number.isFinite(n) && n >= 1 ? Math.min(Math.floor(n), 600) : 10;
}

export async function aiGuard(req: Request): Promise<Guarded> {
  try {
    return await check(req);
  } catch (e) {
    // the database's daily allowance is used up: say so plainly, and point to the library
    if (isQuotaError(e)) return { ok: false, response: json({ ok: false, error: `${quotaMessage()} Pick the part from the library meanwhile.`, kind: "paused" }, 503) };
    throw e;
  }
}

async function check(req: Request): Promise<Guarded> {
  if (!sameOrigin(req)) return { ok: false, response: json({ ok: false, error: "That request did not come from this site." }, 403) };
  const id = await loadIdentity();
  if (id.kind !== "member" && id.kind !== "host") return { ok: false, response: json({ ok: false, error: "Please sign in to use the scanner." }, 401) };
  const email = id.kind === "member" ? id.member.email : id.host.email;
  let limit = 0;
  if (id.kind === "member") {
    const settings = await getSettings(await db());
    if (!settings.scannerOn) return { ok: false, response: json({ ok: false, error: "The scanner is switched off for now. Pick the part from the library." }, 403) };
    limit = settings.scanLimit;
  }
  // per person, and a ceiling for the whole site so one busy minute cannot use up the AI service's per-minute limit
  if (!rateLimit(`ai:${email}`, 12, 60_000)) return { ok: false, response: json({ ok: false, error: "That is a lot of scans. Wait a minute and try again.", kind: "slow" }, 429) };
  if (!rateLimit("ai:all", aiPerMinute(), 60_000)) {
    const retryAfter = 5 + Math.floor(Math.random() * 6);
    return { ok: false, response: json({ ok: false, error: "The scanner is busy. Trying again in a few seconds.", kind: "busy", retryAfter }, 429) };
  }
  const body = await readJson(req, 3_800_000);
  if (!body) return { ok: false, response: json({ ok: false, error: "The photo is too large or could not be read. Try a smaller one." }, 413) };

  // The daily allowance is taken last, so a refused or unreadable request never costs a scan. The demo scanner has no AI behind it, so it is free.
  if (limit > 0 && aiProvider() !== "mock") {
    const taken = await reserveScan(await db(), email, limit);
    if (!taken.ok) {
      return { ok: false, response: json({ ok: false, error: `You have used your ${limit} scans for today. Pick the part from the library: it opens the same guide. Your scans come back at midnight.`, kind: "limit", left: 0 }, 429) };
    }
    return { ok: true, email, body, left: taken.left, refund: async () => refundScan(await db(), email, taken.day) };
  }
  return { ok: true, email, body, left: null, refund: async () => {} };
}

/** What a failed AI call means for the participant's allowance: only a photo the service refused to look at still counts. */
export function shouldRefund(e: unknown): boolean {
  return !(e instanceof AiError && e.kind === "blocked");
}
