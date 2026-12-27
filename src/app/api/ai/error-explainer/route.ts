import { aiErrorResponse, aiGuard } from "@/lib/ai/guard";
import { generateJson } from "@/lib/ai/providers";
import { safeUserBlock } from "@/lib/ai/safe";
import {
  ERROR_EXPLAINER_SYSTEM,
  ErrorExplainerReqSchema,
  ErrorExplainerResSchema,
  checkErrorExplainerGrounding,
} from "@/lib/ai/prompts/learning";
import { matchErrorPattern } from "@/lib/domain/error-match";
import { json } from "@/lib/http";

export const runtime = "nodejs";
export const maxDuration = 30;

export async function POST(req: Request) {
  const g = await aiGuard(req, { feature: "error_explainer", audience: "any" });
  if (!g.ok) return g.response;

  const input = ErrorExplainerReqSchema.safeParse(g.body);
  if (!input.success) {
    await g.release();
    return json({ ok: false, error: "Paste a short compile, upload, or serial error message first.", kind: "input" }, 400);
  }

  // Rules-first check: refund claim if a deterministic pattern answers without calling the model.
  if (!input.data.simpler) {
    const matched = matchErrorPattern(input.data.errorText);
    if (matched) {
      await g.release();
      return json({
        ok: true,
        source: "rules",
        result: {
          likelyCause: matched.cause,
          whatToTry: [...matched.fixes],
          relatedPartIds: [...matched.partIds],
          confidence: "high",
          title: matched.title,
        },
        left: g.claim ? g.claim.left + 1 : null,
      });
    }
  }

  try {
    const safe = safeUserBlock("error_log", input.data.errorText, 4000);
    const result = await generateJson({
      system: ERROR_EXPLAINER_SYSTEM,
      user: input.data.simpler ? `Explain this in even simpler words:\n${safe.block}` : safe.block,
      schema: {
        type: "object",
        properties: {
          likelyCause: { type: "string" },
          whatToTry: { type: "array", items: { type: "string" }, maxItems: 4 },
          relatedPartIds: { type: "array", items: { type: "string" } },
          confidence: { type: "string", enum: ["low", "medium", "high"] },
        },
        required: ["likelyCause", "whatToTry", "relatedPartIds", "confidence"],
      },
      toolName: "error_explainer",
      validate: ErrorExplainerResSchema,
      check: checkErrorExplainerGrounding,
    });
    return json({ ok: true, source: "ai", result, left: g.claim?.left ?? null });
  } catch (e) {
    return aiErrorResponse(g, e);
  }
}
