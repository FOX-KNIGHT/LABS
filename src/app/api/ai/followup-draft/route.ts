import { aiErrorResponse, aiGuard } from "@/lib/ai/guard";
import { FOLLOWUP_DRAFT_SYSTEM, FollowupDraftReqSchema, FollowupDraftResSchema } from "@/lib/ai/prompts/ops";
import { generateJson } from "@/lib/ai/providers";
import { json } from "@/lib/http";
import { can } from "@/lib/permissions";

export const runtime = "nodejs";
export const maxDuration = 30;

export async function POST(req: Request) {
  const guard = await aiGuard(req, { feature: "followup_draft", audience: "host" });
  if (!guard.ok) return guard.response;
  if (
    guard.identity.kind !== "host" ||
    (!can(guard.identity.host.level, "teams.manage") && !can(guard.identity.host.level, "doubts.manage"))
  ) {
    await guard.release().catch(() => {});
    return json({ ok: false, error: "Your role cannot draft follow-up messages.", kind: "forbidden" }, 403);
  }

  const parsed = FollowupDraftReqSchema.safeParse(guard.body);
  if (!parsed.success) {
    await guard.release().catch(() => {});
    return json({ ok: false, error: "Choose a follow-up type first." }, 400);
  }

  // Strictly placeholder-only context: zero names, zero emails, zero team titles ever reach the model.
  const contextText =
    parsed.data.kind === "stuck-team"
      ? `Draft a check-in for [TEAM] which has had no path progress for [DAYS] days (example days: ${parsed.data.days ?? 3}).`
      : parsed.data.kind === "absent-member"
        ? "Draft a warm check-in for [MEMBER] in [TEAM] after missing two sessions in a row."
        : "Draft a reminder for [TEAM] about a missed checkpoint milestone.";

  try {
    const res = await generateJson({
      system: FOLLOWUP_DRAFT_SYSTEM,
      user: contextText,
      schema: {
        type: "object",
        properties: { message: { type: "string" } },
        required: ["message"],
      },
      toolName: "followup_draft",
      validate: FollowupDraftResSchema,
      check: (val) => {
        if (parsed.data.kind === "absent-member" && !val.message.includes("[MEMBER]")) {
          return "Include the [MEMBER] placeholder.";
        }
        if (!val.message.includes("[TEAM]") && !val.message.includes("[MEMBER]")) {
          return "Keep placeholder tokens ([TEAM], [MEMBER], [DAYS]) instead of real names.";
        }
        return null;
      },
    });
    return json({ ok: true, message: res.message, left: guard.claim?.left ?? null });
  } catch (e) {
    return aiErrorResponse(guard, e);
  }
}
