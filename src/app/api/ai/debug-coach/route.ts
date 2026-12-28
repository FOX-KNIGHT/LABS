import { aiErrorResponse, aiGuard } from "@/lib/ai/guard";
import { generateJson } from "@/lib/ai/providers";
import { safeUserBlock } from "@/lib/ai/safe";
import { DEBUG_COACH_SYSTEM, DebugCoachReqSchema, DebugCoachResSchema } from "@/lib/ai/prompts/learning";
import { json } from "@/lib/http";

export const runtime = "nodejs";
export const maxDuration = 30;

export async function POST(req: Request) {
  const g = await aiGuard(req, { feature: "debug_coach", audience: "any" });
  if (!g.ok) return g.response;

  const input = DebugCoachReqSchema.safeParse(g.body);
  if (!input.success) {
    await g.release();
    return json({ ok: false, error: "Describe what went wrong first.", kind: "input" }, 400);
  }

  const studentTurns = input.data.history.filter((t) => t.role === "student").length;
  if (studentTurns > 8) {
    await g.release();
    return json({ ok: false, error: "This coaching session has reached 8 turns. Reset to start a new check.", kind: "input" }, 400);
  }
  const mustFinish = studentTurns >= 8;

  try {
    const transcript = input.data.history
      .map((t, i) => `${i + 1}. ${t.role === "student" ? "Student" : "Coach"}: ${safeUserBlock(`turn_${i + 1}`, t.text, 600).block}`)
      .join("\n");
    const result = await generateJson({
      system: DEBUG_COACH_SYSTEM,
      user: `${mustFinish ? "This is turn 8. You MUST set done=true and provide hypothesis and suggestedFix.\n" : `Student turn ${studentTurns} of 8.\n`}${transcript}`,
      schema: {
        type: "object",
        properties: {
          nextQuestion: { type: "string" },
          options: { type: "array", items: { type: "string" }, maxItems: 4 },
          hypothesis: { type: "string" },
          done: { type: "boolean" },
          suggestedFix: { type: "string" },
        },
        required: ["done"],
      },
      toolName: "debug_coach",
      validate: DebugCoachResSchema,
      check: mustFinish ? (v) => (!v.done || !v.suggestedFix ? "Turn 8 must set done=true with suggestedFix." : null) : undefined,
    });
    return json({ ok: true, result: mustFinish ? { ...result, done: true } : result, turn: studentTurns, left: g.claim?.left ?? null });
  } catch (e) {
    return aiErrorResponse(g, e);
  }
}
