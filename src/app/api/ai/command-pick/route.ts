import { aiErrorResponse, aiGuard } from "@/lib/ai/guard";
import { COMMAND_PICK_SYSTEM, CommandPickReqSchema, CommandPickResSchema } from "@/lib/ai/prompts/ops";
import { generateJson } from "@/lib/ai/providers";
import { safeUserBlock } from "@/lib/ai/safe";
import { buildCommandEntries, searchCommandItems } from "@/lib/command-index";
import { searchByMeaning } from "@/lib/ai/search-meaning";
import { json } from "@/lib/http";

export const runtime = "nodejs";
export const maxDuration = 25;

export async function POST(req: Request) {
  const guard = await aiGuard(req, { feature: "command_pick", audience: "any" });
  if (!guard.ok) return guard.response;

  const scope = guard.identity.kind === "host" ? "host" : "member";
  const parsed = CommandPickReqSchema.partial().safeParse(guard.body);
  const query = typeof guard.body.query === "string" ? guard.body.query.trim().slice(0, 200) : "";
  if (query.length < 2) {
    await guard.release().catch(() => {});
    return json({ ok: false, error: "Type at least 2 characters." }, 400);
  }

  // Strictly role-filtered index on the server so host routes are never offered to students.
  const allEntries = buildCommandEntries(scope);
  const entryMap = new Map(allEntries.map((e) => [e.id, e]));
  const clientCands = parsed.success && parsed.data.candidates?.length
    ? parsed.data.candidates.map((c) => entryMap.get(c.id)).filter((e): e is NonNullable<typeof e> => Boolean(e)).slice(0, 8)
    : [];

  const candidates =
    clientCands.length > 0
      ? clientCands
      : (await searchByMeaning(query, allEntries, 8).catch(() => ({ items: searchCommandItems(query, allEntries, 8) }))).items;

  if (candidates.length === 0) {
    await guard.release().catch(() => {});
    return json({ ok: true, ids: [] });
  }

  const allowedIds = new Set(candidates.map((c) => c.id));
  const candList = candidates.map((c) => ({ id: c.id, title: c.title, subtitle: c.subtitle }));

  try {
    const res = await generateJson({
      system: COMMAND_PICK_SYSTEM,
      user: `Candidates:\n${JSON.stringify(candList)}\n\n${safeUserBlock("goal", query, 200).block}`,
      schema: {
        type: "object",
        properties: { ids: { type: "array", items: { type: "string" } } },
        required: ["ids"],
      },
      toolName: "command_pick",
      validate: CommandPickResSchema,
      check: (val) => {
        for (const id of val.ids) {
          if (!allowedIds.has(id)) return `Candidate ID not allowed: ${id}`;
        }
        return null;
      },
    });
    return json({
      ok: true,
      ids: res.ids.filter((id) => allowedIds.has(id)).slice(0, 3),
      left: guard.claim?.left ?? null,
    });
  } catch (e) {
    return aiErrorResponse(guard, e);
  }
}
