import { aiErrorResponse, aiGuard } from "@/lib/ai/guard";
import {
  PITCH_COACH_SYSTEM,
  PITCH_PRACTICE_SYSTEM,
  PitchCoachReqSchema,
  PitchCoachResSchema,
  PitchPracticeResSchema,
} from "@/lib/ai/prompts/ops";
import { generateJson } from "@/lib/ai/providers";
import { safeUserBlock, scrub } from "@/lib/ai/safe";
import { json } from "@/lib/http";

export const runtime = "nodejs";
export const maxDuration = 35;

export async function POST(req: Request) {
  const guard = await aiGuard(req, { feature: "pitch_coach", audience: "any" });
  if (!guard.ok) return guard.response;

  const parsed = PitchCoachReqSchema.safeParse(guard.body);
  if (!parsed.success) {
    await guard.release().catch(() => {});
    return json({ ok: false, error: "Provide your pitch notes or practice answer." }, 400);
  }

  const d = parsed.data;
  if (d.mode === "practice") {
    const history = d.history ?? [];
    const teamTurns = history.filter((h) => h.role === "team").length;
    const isFinalTurn = teamTurns >= 5;
    const transcript = history
      .map((h) => `${h.role === "judge" ? "Judge" : "Team"}: ${scrub(h.text).text}`)
      .join("\n");
    try {
      const res = await generateJson({
        system: PITCH_PRACTICE_SYSTEM,
        user: `Turn ${teamTurns}/5.${isFinalTurn ? " This is turn 5 — set done=true and give concise closing feedback." : ""}\n${safeUserBlock("pitch_notes", d.notes ?? "", 2500).block}\n${safeUserBlock("practice_history", transcript || "Opening question.", 3000).block}`,
        schema: {
          type: "object",
          properties: {
            nextQuestion: { type: "string" },
            feedback: { type: "string" },
            done: { type: "boolean" },
          },
          required: ["done"],
        },
        toolName: "pitch_practice",
        validate: PitchPracticeResSchema,
      });
      return json({
        ok: true,
        mode: "practice",
        ...res,
        done: isFinalTurn ? true : res.done,
        left: guard.claim?.left ?? null,
      });
    } catch (e) {
      return aiErrorResponse(guard, e);
    }
  }

  if (!d.notes || d.notes.trim().length < 10) {
    await guard.release().catch(() => {});
    return json({ ok: false, error: "Add a short draft of your pitch notes (at least 10 characters)." }, 400);
  }

  const slot = d.minutes ?? 3;
  try {
    const res = await generateJson({
      system: PITCH_COACH_SYSTEM,
      user: `Slot length: ${slot} minutes.\n${safeUserBlock("pitch_notes", d.notes, 3000).block}`,
      schema: {
        type: "object",
        properties: {
          structure: {
            type: "array",
            items: {
              type: "object",
              properties: {
                section: { type: "string", enum: ["problem", "solution", "demo", "impact", "ask"] },
                status: { type: "string", enum: ["present", "weak", "missing"] },
                tip: { type: "string" },
              },
              required: ["section", "status", "tip"],
            },
          },
          estimatedMinutes: { type: "number" },
          whatToCut: { type: "string" },
          likelyQuestions: { type: "array", items: { type: "string" } },
        },
        required: ["structure", "estimatedMinutes", "whatToCut", "likelyQuestions"],
      },
      toolName: "pitch_coach",
      validate: PitchCoachResSchema,
    });
    return json({ ok: true, mode: "review", ...res, left: guard.claim?.left ?? null });
  } catch (e) {
    return aiErrorResponse(guard, e);
  }
}
