// Transactional daily AI usage limiter and switch state.
// Plumbing per live AI call: at most 2 reads (aiUsage/<email>__<day> + meta/ai-control)
// and 2 writes inside a single transaction, compatible with Firestore, Local, Memo, Strict, and Quota stores.
import { aiFeatureCaps, aiHostDailyCap, aiSiteDailyCap, aiUserDailyCap } from "@/lib/env";
import { eventDay, midnightNote } from "./day";
import { C, type Actor, type ActorRole, type AiControlDoc, type AiUsageDoc } from "@/lib/types";
import { now } from "@/lib/ids";
import { ok, type ActionResult } from "@/lib/result";
import type { Store } from "@/lib/store";
import { logTx, settingsTx } from "./common";

export const AI_CONTROL_ID = "ai-control";

export const aiUsageDocId = (email: string, day: string): string => `${email.trim().toLowerCase()}__${day}`;

export function capForRole(role: ActorRole, env: Record<string, string | undefined> = process.env): number {
  return role === "lead" || role === "mentor" || role === "volunteer" ? aiHostDailyCap(env) : aiUserDailyCap(env);
}

export interface AiClaim {
  email: string;
  day: string;
  feature: string;
  role: ActorRole;
  userTotal: number;
  userCap: number;
  left: number;
  siteTotal: number;
  siteCap: number;
}

export type ClaimResult =
  | { ok: true; claim: AiClaim }
  | { ok: false; kind: "off" | "limit" | "site-limit" | "feature-limit"; message: string; left: number };

/**
 * Claims one AI call atomically in a single transaction (2 reads, 2 writes max).
 * Checks the lead-only `aiOn` flag (stored on meta/ai-control), user daily cap,
 * optional per-feature cap, and site-wide daily cap.
 */
export async function claimAiUsage(
  s: Store,
  opts: { email: string; role: ActorRole; feature: string; at?: Date; env?: Record<string, string | undefined> },
): Promise<ClaimResult> {
  const email = opts.email.trim().toLowerCase();
  const at = opts.at ?? new Date();
  const env = opts.env ?? process.env;
  const day = eventDay(at);
  const uid = aiUsageDocId(email, day);
  const userCap = capForRole(opts.role, env);
  const siteCap = aiSiteDailyCap(env);
  const featCaps = aiFeatureCaps(env);
  const featCap = featCaps[opts.feature];

  return s.transaction<ClaimResult>(async (tx) => {
    const [usageDoc, ctrlDoc] = await Promise.all([
      tx.get<AiUsageDoc>(C.aiUsage, uid),
      tx.get<AiControlDoc>(C.meta, AI_CONTROL_ID),
    ]);

    const aiOn = ctrlDoc ? ctrlDoc.aiOn !== false : true;
    if (!aiOn) {
      return { ok: false, kind: "off", message: "AI help is switched off right now.", left: 0 };
    }

    const userTotal = usageDoc?.total ?? 0;
    const features = { ...(usageDoc?.features ?? {}) };
    const featUsed = features[opts.feature] ?? 0;
    const siteTotal = ctrlDoc && ctrlDoc.day === day ? ctrlDoc.siteTotal ?? 0 : 0;

    if (siteCap > 0 && siteTotal >= siteCap) {
      return {
        ok: false,
        kind: "site-limit",
        message: `Today's AI help limit for the event has been reached. ${midnightNote()}`,
        left: 0,
      };
    }
    if (userCap > 0 && userTotal >= userCap) {
      return {
        ok: false,
        kind: "limit",
        message: `You have used all ${userCap} AI help calls for today. ${midnightNote()}`,
        left: 0,
      };
    }
    if (featCap !== undefined && featCap > 0 && featUsed >= featCap) {
      return {
        ok: false,
        kind: "feature-limit",
        message: `You have reached today's limit for this helper. ${midnightNote()}`,
        left: Math.max(userCap - userTotal, 0),
      };
    }

    const ts = at.toISOString();
    const nextUserTotal = userTotal + 1;
    features[opts.feature] = featUsed + 1;
    const nextSiteTotal = siteTotal + 1;

    tx.set(C.aiUsage, uid, {
      id: uid,
      email,
      day,
      total: nextUserTotal,
      features,
      updatedAt: ts,
    } satisfies AiUsageDoc);

    tx.set(C.meta, AI_CONTROL_ID, {
      id: AI_CONTROL_ID,
      aiOn: true,
      day,
      siteTotal: nextSiteTotal,
      updatedAt: ts,
    } satisfies AiControlDoc);

    return {
      ok: true,
      claim: {
        email,
        day,
        feature: opts.feature,
        role: opts.role,
        userTotal: nextUserTotal,
        userCap,
        left: userCap > 0 ? Math.max(userCap - nextUserTotal, 0) : 999,
        siteTotal: nextSiteTotal,
        siteCap,
      },
    };
  });
}

/** Releases a claimed AI call when the provider fails (never drops below zero). */
export async function releaseAiUsage(s: Store, claim: AiClaim, at: Date = new Date()): Promise<void> {
  const uid = aiUsageDocId(claim.email, claim.day);
  await s.transaction(async (tx) => {
    const [usageDoc, ctrlDoc] = await Promise.all([
      tx.get<AiUsageDoc>(C.aiUsage, uid),
      tx.get<AiControlDoc>(C.meta, AI_CONTROL_ID),
    ]);
    const ts = at.toISOString();
    if (usageDoc) {
      const features = { ...(usageDoc.features ?? {}) };
      const curFeat = features[claim.feature] ?? 0;
      if (curFeat > 0) features[claim.feature] = curFeat - 1;
      tx.set(C.aiUsage, uid, {
        ...usageDoc,
        total: Math.max((usageDoc.total ?? 0) - 1, 0),
        features,
        updatedAt: ts,
      } satisfies AiUsageDoc);
    }
    if (ctrlDoc && ctrlDoc.day === claim.day) {
      tx.set(C.meta, AI_CONTROL_ID, {
        ...ctrlDoc,
        siteTotal: Math.max((ctrlDoc.siteTotal ?? 0) - 1, 0),
        updatedAt: ts,
      } satisfies AiControlDoc);
    }
  });
}

/** Reads the AI control doc (1 read) for the host overview switch and today's site-wide count. */
export async function readAiStatus(s: Store, at: Date = new Date()): Promise<{ aiOn: boolean; siteTotal: number; siteCap: number; day: string }> {
  const day = eventDay(at);
  const doc = await s.get<AiControlDoc>(C.meta, AI_CONTROL_ID);
  return {
    aiOn: doc ? doc.aiOn !== false : true,
    siteTotal: doc && doc.day === day ? doc.siteTotal ?? 0 : 0,
    siteCap: aiSiteDailyCap(),
    day,
  };
}

/** Lead-only toggle for the event-wide AI switch (updates both settings.main and meta/ai-control). */
export async function setAiOn(s: Store, actor: Actor, aiOn: boolean, at: Date = new Date()): Promise<ActionResult> {
  const day = eventDay(at);
  return s.transaction(async (tx) => {
    const [settings, ctrlDoc] = await Promise.all([settingsTx(tx), tx.get<AiControlDoc>(C.meta, AI_CONTROL_ID)]);
    const ts = now();
    tx.set(C.settings, "main", { ...settings, aiOn, updatedAt: ts, updatedBy: actor.email });
    tx.set(C.meta, AI_CONTROL_ID, {
      id: AI_CONTROL_ID,
      aiOn,
      day,
      siteTotal: ctrlDoc && ctrlDoc.day === day ? ctrlDoc.siteTotal ?? 0 : 0,
      updatedAt: ts,
    } satisfies AiControlDoc);
    logTx(tx, actor, "ai.switch", aiOn ? "Switched live AI help on" : "Switched live AI help off");
    return ok(aiOn ? "Live AI help is now on." : "Live AI help is now off.");
  });
}
