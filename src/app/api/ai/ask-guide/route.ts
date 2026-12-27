import { isPartId } from "@/content/part-types";
import { aiErrorResponse, aiGuard } from "@/lib/ai/guard";
import { generateJson } from "@/lib/ai/providers";
import { safeUserBlock } from "@/lib/ai/safe";
import {
  ASK_GUIDE_SYSTEM,
  AskGuideReqSchema,
  AskGuideResSchema,
  buildGuideContext,
  checkAskGuideGrounding,
} from "@/lib/ai/prompts/learning";
import { json } from "@/lib/http";

export const runtime = "nodejs";
export const maxDuration = 30;

export async function POST(req: Request) {
  const g = await aiGuard(req, { feature: "ask_guide", audience: "any" });
  if (!g.ok) return g.response;

  const input = AskGuideReqSchema.safeParse(g.body);
  if (!input.success || !isPartId(input.data.partId)) {
    await g.release();
    return json({ ok: false, error: "Choose a valid part and enter a short question.", kind: "input" }, 400);
  }

  try {
    const context = buildGuideContext(input.data.partId);
    const q = safeUserBlock("question", input.data.question, 500);
    const result = await generateJson({
      system: ASK_GUIDE_SYSTEM,
      user: `Part guide JSON:\n${context}\n\nStudent question:\n${q.block}`,
      schema: {
        type: "object",
        properties: {
          hint: { type: "string" },
          answer: { type: "string" },
          usedSections: { type: "array", items: { type: "string" } },
          answerable: { type: "boolean" },
        },
        required: ["hint", "answer", "usedSections", "answerable"],
      },
      toolName: "ask_guide",
      validate: AskGuideResSchema,
      check: checkAskGuideGrounding,
    });
    return json({ ok: true, result, left: g.claim?.left ?? null });
  } catch (e) {
    return aiErrorResponse(g, e);
  }
}
