import { aiErrorResponse, aiGuard } from "@/lib/ai/guard";
import { ANNOUNCEMENT_DRAFTER_SYSTEM, AnnouncementDrafterReqSchema, AnnouncementDrafterResSchema } from "@/lib/ai/prompts/ops";
import { generateJson } from "@/lib/ai/providers";
import { safeUserBlock } from "@/lib/ai/safe";
import { json } from "@/lib/http";

export const runtime = "nodejs";
export const maxDuration = 30;

export async function POST(req: Request) {
  const guard = await aiGuard(req, { feature: "announcement_drafter", audience: "host", capability: "announcements.manage" });
  if (!guard.ok) return guard.response;

  const parsed = AnnouncementDrafterReqSchema.safeParse(guard.body);
  if (!parsed.success) {
    await guard.release().catch(() => {});
    return json({ ok: false, error: "Add a few bullet points for the announcement." }, 400);
  }

  try {
    const res = await generateJson({
      system: ANNOUNCEMENT_DRAFTER_SYSTEM,
      user: safeUserBlock("bullets", parsed.data.bullets, 1500).block,
      schema: {
        type: "object",
        properties: {
          title: { type: "string" },
          body: { type: "string" },
          notification: { type: "string" },
        },
        required: ["title", "body", "notification"],
      },
      toolName: "announcement_drafter",
      validate: AnnouncementDrafterResSchema,
    });
    const combined = `${res.title} ${res.body} ${res.notification}`;
    const unresolved = (["[DATE]", "[TIME]", "[PLACE]"] as const).filter((tok) => combined.includes(tok));
    return json({ ok: true, ...res, unresolved, left: guard.claim?.left ?? null });
  } catch (e) {
    return aiErrorResponse(guard, e);
  }
}
