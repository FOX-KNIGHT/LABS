import { aiCacheKeys, hashInput, readAiCache, writeAiCache } from "@/lib/ai/cache";
import { aiErrorResponse, aiGuard } from "@/lib/ai/guard";
import { generateJson } from "@/lib/ai/providers";
import { safeUserBlock } from "@/lib/ai/safe";
import { NEXT_STEP_WORDING_SYSTEM, NextStepWordingReqSchema, NextStepWordingResSchema } from "@/lib/ai/prompts/learning";
import { eventDay } from "@/lib/domain/day";
import { json } from "@/lib/http";

export const runtime = "nodejs";
export const maxDuration = 25;

export async function POST(req: Request) {
  const g = await aiGuard(req, { feature: "next_step_wording", audience: "member" });
  if (!g.ok) return g.response;

  const input = NextStepWordingReqSchema.safeParse(g.body);
  if (!input.success) {
    await g.release();
    return json({ ok: false, error: "No steps supplied.", kind: "input" }, 400);
  }

  const teamId = g.identity.kind === "member" ? g.identity.team?.id ?? g.email : g.email;
  const cacheKey = aiCacheKeys.nextSteps(teamId, eventDay());
  const inHash = hashInput(input.data.steps);
  const cached = await readAiCache<{ messages: string[] }>(g.store, cacheKey);
  if (cached && cached.inputHash === inHash) {
    await g.release();
    return json({ ok: true, messages: cached.data.messages, cached: true, left: g.claim ? g.claim.left + 1 : null });
  }

  try {
    const safe = safeUserBlock("steps", JSON.stringify(input.data.steps), 1200);
    const result = await generateJson({
      system: NEXT_STEP_WORDING_SYSTEM,
      user: safe.block,
      schema: {
        type: "object",
        properties: { messages: { type: "array", items: { type: "string" }, maxItems: 3 } },
        required: ["messages"],
      },
      toolName: "next_step_wording",
      validate: NextStepWordingResSchema,
      check: (v) => (v.messages.length === input.data.steps.length ? null : "Keep the exact same count of messages as input steps."),
    });
    await writeAiCache(g.store, cacheKey, result, inHash);
    return json({ ok: true, messages: result.messages, cached: false, left: g.claim?.left ?? null });
  } catch (e) {
    return aiErrorResponse(g, e);
  }
}
