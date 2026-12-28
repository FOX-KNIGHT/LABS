import { aiCacheKeys, hashInput, readAiCache, writeAiCache } from "@/lib/ai/cache";
import { aiErrorResponse, aiGuard } from "@/lib/ai/guard";
import { FEEDBACK_THEMES_SYSTEM, FeedbackThemesResSchema, checkFeedbackThemes } from "@/lib/ai/prompts/ops";
import { generateJson } from "@/lib/ai/providers";
import { safeUserBlock, scrub } from "@/lib/ai/safe";
import { json } from "@/lib/http";
import { C, type StudentFeedback } from "@/lib/types";

export const runtime = "nodejs";
export const maxDuration = 35;

export interface FeedbackThemesCache {
  responseCount: number;
  themes: { theme: string; count: number; sampleQuotes: string[] }[];
}

export async function POST(req: Request) {
  // Lead-only (`hosts.manage`).
  const guard = await aiGuard(req, { feature: "feedback_themes", audience: "host", capability: "hosts.manage" });
  if (!guard.ok) return guard.response;

  const force = Boolean(guard.body.force);
  const cacheKey = aiCacheKeys.feedbackThemes();
  const cached = await readAiCache<FeedbackThemesCache>(guard.store, cacheKey);
  if (cached && !force) {
    await guard.release().catch(() => {});
    return json({ ok: true, ...cached.data, generatedAt: cached.generatedAt, cached: true });
  }

  const all = await guard.store.list<StudentFeedback>(C.feedback);
  const comments = all
    .map((f) => scrub(f.comment ?? "").text.trim())
    .filter((c) => c.length >= 4);

  if (comments.length === 0) {
    await guard.release().catch(() => {});
    return json({ ok: true, responseCount: all.length, themes: [], cached: false });
  }

  const joined = comments.map((c, i) => `[${i + 1}] ${c}`).join("\n");
  try {
    const res = await generateJson({
      system: FEEDBACK_THEMES_SYSTEM,
      user: `Total responses: ${comments.length}\n${safeUserBlock("student_feedback", joined, 5000).block}`,
      schema: {
        type: "object",
        properties: {
          themes: {
            type: "array",
            items: {
              type: "object",
              properties: {
                theme: { type: "string" },
                count: { type: "number" },
                sampleQuotes: { type: "array", items: { type: "string" } },
              },
              required: ["theme", "count", "sampleQuotes"],
            },
          },
        },
        required: ["themes"],
      },
      toolName: "feedback_themes",
      validate: FeedbackThemesResSchema,
      check: (val) => checkFeedbackThemes(val, comments),
    });
    const entry = await writeAiCache<FeedbackThemesCache>(
      guard.store,
      cacheKey,
      { responseCount: all.length, themes: res.themes },
      hashInput(comments),
    );
    return json({ ok: true, ...entry.data, generatedAt: entry.generatedAt, cached: false });
  } catch (e) {
    return aiErrorResponse(guard, e);
  }
}
