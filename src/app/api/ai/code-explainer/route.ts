import { aiErrorResponse, aiGuard } from "@/lib/ai/guard";
import { generateJson } from "@/lib/ai/providers";
import { safeUserBlock } from "@/lib/ai/safe";
import { CODE_EXPLAINER_SYSTEM, CodeExplainerReqSchema, CodeExplainerResSchema } from "@/lib/ai/prompts/learning";
import { json } from "@/lib/http";

export const runtime = "nodejs";
export const maxDuration = 35;

export async function POST(req: Request) {
  const g = await aiGuard(req, { feature: "code_explainer", audience: "any" });
  if (!g.ok) return g.response;

  const input = CodeExplainerReqSchema.safeParse(g.body);
  if (!input.success) {
    await g.release();
    return json({ ok: false, error: "Paste a short Arduino or ESP32 sketch first.", kind: "input" }, 400);
  }

  try {
    const safe = safeUserBlock("sketch_code", input.data.code, 6000);
    const result = await generateJson({
      system: CODE_EXPLAINER_SYSTEM,
      user: safe.block,
      schema: {
        type: "object",
        properties: {
          summary: { type: "string" },
          lines: {
            type: "array",
            items: {
              type: "object",
              properties: { range: { type: "string" }, explanation: { type: "string" } },
              required: ["range", "explanation"],
            },
          },
          watchOut: { type: "array", items: { type: "string" }, maxItems: 3 },
        },
        required: ["summary", "lines", "watchOut"],
      },
      toolName: "code_explainer",
      validate: CodeExplainerResSchema,
    });
    return json({ ok: true, result, left: g.claim?.left ?? null });
  } catch (e) {
    return aiErrorResponse(g, e);
  }
}
