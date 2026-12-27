import { z } from "zod";
import { getTrack } from "@/content/tracks";
import { aiCacheKeys, hashInput, readAiCache, writeAiCache } from "@/lib/ai/cache";
import { aiErrorResponse, aiGuard } from "@/lib/ai/guard";
import { JUDGING_QUESTIONS_SYSTEM, JudgingQuestionsResSchema } from "@/lib/ai/prompts/ops";
import { generateJson } from "@/lib/ai/providers";
import { safeUserBlock } from "@/lib/ai/safe";
import { json } from "@/lib/http";
import { C, type Submission, type Team } from "@/lib/types";

export const runtime = "nodejs";
export const maxDuration = 35;

const ReqSchema = z.object({
  teamId: z.string().min(1).max(60),
});

export interface JudgingQuestionsCache {
  questions: string[];
}

export async function POST(req: Request) {
  const guard = await aiGuard(req, { feature: "judging_questions", audience: "host", capability: "scoring.manage" });
  if (!guard.ok) return guard.response;

  const parsed = ReqSchema.safeParse(guard.body);
  if (!parsed.success) {
    await guard.release().catch(() => {});
    return json({ ok: false, error: "Choose a valid team ID." }, 400);
  }

  const team = await guard.store.get<Team>(C.teams, parsed.data.teamId);
  if (!team) {
    await guard.release().catch(() => {});
    return json({ ok: false, error: "Team not found." }, 404);
  }

  const cacheKey = aiCacheKeys.judging(team.id);
  const cached = await readAiCache<JudgingQuestionsCache>(guard.store, cacheKey);
  if (cached) {
    await guard.release().catch(() => {});
    return json({ ok: true, questions: cached.data.questions, cached: true, generatedAt: cached.generatedAt });
  }

  const subs = await guard.store.list<Submission>(C.submissions, { where: { teamId: team.id } });
  const track = team.trackId ? getTrack(team.trackId) : null;
  // Strictly no member names.
  const summaryText = [
    track ? `Track ${track.id}: ${track.name} — ${track.tagline}` : "Track: unassigned",
    ...subs.map((x) => `${x.milestoneId} (${x.status}): ${x.note || "No note"}`),
  ].join("\n");

  try {
    const res = await generateJson({
      system: JUDGING_QUESTIONS_SYSTEM,
      user: safeUserBlock("team_summary", summaryText, 3000).block,
      schema: {
        type: "object",
        properties: { questions: { type: "array", items: { type: "string" } } },
        required: ["questions"],
      },
      toolName: "judging_questions",
      validate: JudgingQuestionsResSchema,
    });
    const entry = await writeAiCache<JudgingQuestionsCache>(
      guard.store,
      cacheKey,
      { questions: res.questions },
      hashInput(summaryText),
    );
    return json({ ok: true, questions: entry.data.questions, cached: false, generatedAt: entry.generatedAt });
  } catch (e) {
    return aiErrorResponse(guard, e);
  }
}
