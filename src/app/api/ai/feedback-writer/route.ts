import { aiErrorResponse, aiGuard } from "@/lib/ai/guard";
import { FEEDBACK_WRITER_SYSTEM, FeedbackWriterReqSchema, FeedbackWriterResSchema } from "@/lib/ai/prompts/ops";
import { generateJson } from "@/lib/ai/providers";
import { safeUserBlock } from "@/lib/ai/safe";
import { json } from "@/lib/http";

export const runtime = "nodejs";
export const maxDuration = 30;

export async function POST(req: Request) {
  const guard = await aiGuard(req, { feature: "feedback_writer", audience: "host", capability: "submissions.review" });
  if (!guard.ok) return guard.response;

  const parsed = FeedbackWriterReqSchema.safeParse(guard.body);
  if (!parsed.success) {
    await guard.release().catch(() => {});
    return json({ ok: false, error: "Add a few short bullet points first." }, 400);
  }

  try {
    const res = await generateJson({
      system: FEEDBACK_WRITER_SYSTEM,
      user: `Decision: ${parsed.data.status ?? "review"}\n${safeUserBlock("bullets", parsed.data.bullets, 1500).block}`,
      schema: {
        type: "object",
        properties: { feedback: { type: "string" } },
        required: ["feedback"],
      },
      toolName: "feedback_writer",
      validate: FeedbackWriterResSchema,
    });
    return json({ ok: true, feedback: res.feedback, left: guard.claim?.left ?? null });
  } catch (e) {
    return aiErrorResponse(guard, e);
  }
}
