import { z } from "zod";
import { aiCacheKeys, hashInput, readAiCache, writeAiCache } from "@/lib/ai/cache";
import { aiErrorResponse, aiGuard } from "@/lib/ai/guard";
import { DAILY_BRIEFING_SYSTEM, DailyBriefingResSchema } from "@/lib/ai/prompts/ops";
import { generateJson } from "@/lib/ai/providers";
import { computeBriefingFacts, type BriefingFacts } from "@/lib/domain/briefing";
import { eventDay } from "@/lib/domain/day";
import { json } from "@/lib/http";
import { can } from "@/lib/permissions";
import type { HostLevel } from "@/lib/types";

export const runtime = "nodejs";
export const maxDuration = 40;

const MAX_LEAD_REGENERATES = 3;

const ReqSchema = z.object({
  regenerate: z.boolean().optional(),
});

export interface DailyBriefingCache {
  byLevel: Partial<Record<HostLevel, { lines: string[]; generatedAt: string }>>;
  regeneratesUsed: number;
}

export async function POST(req: Request) {
  const guard = await aiGuard(req, { feature: "daily_briefing", audience: "host" });
  if (!guard.ok) return guard.response;
  if (guard.identity.kind !== "host") {
    await guard.release().catch(() => {});
    return json({ ok: false, error: "Organiser access is required.", kind: "forbidden" }, 403);
  }

  const level = guard.identity.host.level;
  const isLead = can(level, "hosts.manage");
  const parsed = ReqSchema.safeParse(guard.body);
  const regenerate = Boolean(parsed.success && parsed.data.regenerate);
  if (regenerate && !isLead) {
    await guard.release().catch(() => {});
    return json({ ok: false, error: "Only the lead can regenerate the briefing.", kind: "forbidden" }, 403);
  }

  const day = eventDay();
  const key = aiCacheKeys.briefing(day);
  const cachedEntry = await readAiCache<DailyBriefingCache>(guard.store, key);
  const state: DailyBriefingCache = cachedEntry?.data ?? { byLevel: {}, regeneratesUsed: 0 };

  const facts: BriefingFacts = await computeBriefingFacts(guard.store, level);

  if (!regenerate && state.byLevel[level]) {
    await guard.release().catch(() => {});
    return json({
      ok: true,
      lines: state.byLevel[level]!.lines,
      generatedAt: state.byLevel[level]!.generatedAt,
      facts,
      cached: true,
      regeneratesLeft: Math.max(0, MAX_LEAD_REGENERATES - state.regeneratesUsed),
    });
  }

  if (regenerate && state.regeneratesUsed >= MAX_LEAD_REGENERATES) {
    await guard.release().catch(() => {});
    return json(
      {
        ok: false,
        error: `Daily briefing regeneration limit (${MAX_LEAD_REGENERATES}/day) reached.`,
        kind: "feature-limit",
        facts,
        regeneratesLeft: 0,
      },
      429,
    );
  }

  try {
    const res = await generateJson({
      system: DAILY_BRIEFING_SYSTEM,
      user: `Role level: ${level}\nFacts JSON:\n${JSON.stringify(facts)}`,
      schema: {
        type: "object",
        properties: { lines: { type: "array", items: { type: "string" } } },
        required: ["lines"],
      },
      toolName: "daily_briefing",
      validate: DailyBriefingResSchema,
    });
    const nowIso = new Date().toISOString();
    const next: DailyBriefingCache = {
      byLevel: { ...state.byLevel, [level]: { lines: res.lines, generatedAt: nowIso } },
      regeneratesUsed: state.regeneratesUsed + (regenerate ? 1 : 0),
    };
    await writeAiCache(guard.store, key, next, hashInput(facts), nowIso);
    return json({
      ok: true,
      lines: res.lines,
      generatedAt: nowIso,
      facts,
      cached: false,
      regeneratesLeft: Math.max(0, MAX_LEAD_REGENERATES - next.regeneratesUsed),
    });
  } catch (e) {
    return aiErrorResponse(guard, e);
  }
}
