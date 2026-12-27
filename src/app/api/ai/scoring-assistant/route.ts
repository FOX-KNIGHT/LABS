import { z } from "zod";
import { RUBRIC } from "@/content/rubric";
import { aiErrorResponse, aiGuard } from "@/lib/ai/guard";
import { SCORING_ASSISTANT_SYSTEM, ScoringAssistantResSchema } from "@/lib/ai/prompts/ops";
import { generateJson } from "@/lib/ai/providers";
import { safeUserBlock } from "@/lib/ai/safe";
import { json } from "@/lib/http";
import { C, type Submission, type Team } from "@/lib/types";

export const runtime = "nodejs";
export const maxDuration = 40;

const ReqSchema = z.object({
  teamId: z.string().min(1).max(60),
  hostNotes: z.string().max(2000).optional(),
  submissionText: z.string().max(4000).optional(),
});

const RUBRIC_KEYS = [...RUBRIC.team.map((r) => r.key), "viva"] as const;

/**
 * Qualitative scoring assistant (low / medium / high bands only).
 * Read-only on submissions/teams; NEVER writes to `scores`.
 */
export async function POST(req: Request) {
  const guard = await aiGuard(req, { feature: "scoring_assistant", audience: "host", capability: "scoring.manage" });
  if (!guard.ok) return guard.response;

  const parsed = ReqSchema.safeParse(guard.body);
  if (!parsed.success) {
    await guard.release().catch(() => {});
    return json({ ok: false, error: "Choose a team before asking for band suggestions." }, 400);
  }

  const team = await guard.store.get<Team>(C.teams, parsed.data.teamId);
  if (!team) {
    await guard.release().catch(() => {});
    return json({ ok: false, error: "Team not found." }, 404);
  }

  const subs = await guard.store.list<Submission>(C.submissions, { where: { teamId: team.id } });
  // Only text fields are passed; links are never fetched.
  const subText = [
    ...subs.map((x) => `Milestone ${x.milestoneId} (${x.status}): note=${x.note || "none"}; feedback=${x.feedback || "none"}`),
    parsed.data.submissionText ?? "",
  ]
    .filter(Boolean)
    .join("\n");

  const rubricSpec = [
    ...RUBRIC.team.map((r) => `${r.key}: ${r.label} — ${r.note}`),
    `viva: ${RUBRIC.viva.label} — ${RUBRIC.viva.note}`,
  ].join("\n");

  try {
    const res = await generateJson({
      system: SCORING_ASSISTANT_SYSTEM,
      user: `Track: ${team.trackId ?? "unassigned"}\nRubric items:\n${rubricSpec}\n\n${safeUserBlock("submission_text", subText || "No submission notes yet.", 3500).block}\n\n${safeUserBlock("host_notes", parsed.data.hostNotes ?? "None provided.", 1500).block}`,
      schema: {
        type: "object",
        properties: {
          items: {
            type: "array",
            items: {
              type: "object",
              properties: {
                key: { type: "string" },
                band: { type: "string", enum: ["low", "medium", "high"] },
                rationale: { type: "string" },
                evidenceMissing: { type: "string" },
              },
              required: ["key", "band", "rationale", "evidenceMissing"],
            },
          },
        },
        required: ["items"],
      },
      toolName: "scoring_assistant",
      validate: ScoringAssistantResSchema,
      check: (val) => {
        for (const item of val.items) {
          if (!(RUBRIC_KEYS as readonly string[]).includes(item.key)) {
            return `Unknown rubric key: ${item.key}`;
          }
        }
        return null;
      },
    });
    return json({ ok: true, items: res.items, note: "AI suggestion. Hosts decide.", left: guard.claim?.left ?? null });
  } catch (e) {
    return aiErrorResponse(guard, e);
  }
}
