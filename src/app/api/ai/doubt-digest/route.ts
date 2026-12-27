import { z } from "zod";
import { aiCacheKeys, hashInput, readAiCache, writeAiCache } from "@/lib/ai/cache";
import { aiErrorResponse, aiGuard } from "@/lib/ai/guard";
import { DOUBT_DIGEST_SYSTEM, DoubtDigestResSchema } from "@/lib/ai/prompts/ops";
import { generateJson } from "@/lib/ai/providers";
import { safeUserBlock, scrub } from "@/lib/ai/safe";
import { eventDay } from "@/lib/domain/day";
import { json } from "@/lib/http";
import { can } from "@/lib/permissions";
import { C, type Doubt } from "@/lib/types";

export const runtime = "nodejs";
export const maxDuration = 40;

const ReqSchema = z.object({
  force: z.boolean().optional(),
});

export interface DoubtDigestCache {
  confusions: z.infer<typeof DoubtDigestResSchema>["confusions"];
  fallbackCounts: { topics: Record<string, number>; parts: Record<string, number> };
}

function buildCounts(doubts: Doubt[]) {
  const topics: Record<string, number> = {};
  const parts: Record<string, number> = {};
  for (const d of doubts) {
    const tList = d.aiTags?.topics?.length ? d.aiTags.topics : [d.category];
    for (const t of tList) topics[t] = (topics[t] ?? 0) + 1;
    const pList = d.aiTags?.partIds?.length ? d.aiTags.partIds : d.partId ? [d.partId] : [];
    for (const p of pList) parts[p] = (parts[p] ?? 0) + 1;
  }
  return { topics, parts };
}

export async function POST(req: Request) {
  const guard = await aiGuard(req, { feature: "doubt_digest", audience: "host", capability: "doubts.manage" });
  if (!guard.ok) return guard.response;

  const parsed = ReqSchema.safeParse(guard.body);
  const force = Boolean(parsed.success && parsed.data.force);
  const isLead = guard.identity.kind === "host" && can(guard.identity.host.level, "hosts.manage");
  if (force && !isLead) {
    await guard.release().catch(() => {});
    return json({ ok: false, error: "Only the lead can regenerate today's digest.", kind: "forbidden" }, 403);
  }

  const day = eventDay();
  const key = aiCacheKeys.digest(day);
  const cached = await readAiCache<DoubtDigestCache>(guard.store, key);
  if (cached && !force) {
    await guard.release().catch(() => {});
    return json({ ok: true, digest: cached.data, generatedAt: cached.generatedAt, cached: true });
  }

  const cutoff = Date.now() - 24 * 3_600_000;
  const allDoubts = await guard.store.list<Doubt>(C.doubts);
  const recent = allDoubts.filter((d) => Date.parse(d.createdAt) >= cutoff || d.status === "open").slice(0, 40);
  const fallbackCounts = buildCounts(recent);

  if (recent.length === 0) {
    await guard.release().catch(() => {});
    const empty: DoubtDigestCache = { confusions: [], fallbackCounts };
    return json({ ok: true, digest: empty, generatedAt: new Date().toISOString(), cached: false });
  }

  const summaryInput = recent
    .map((d) => `- ${scrub(d.title).text} [topics:${(d.aiTags?.topics ?? [d.category]).join(",")}; part:${d.partId ?? "none"}]`)
    .join("\n");

  try {
    const res = await generateJson({
      system: DOUBT_DIGEST_SYSTEM,
      user: safeUserBlock("recent_doubts", summaryInput, 4000).block,
      schema: {
        type: "object",
        properties: {
          confusions: {
            type: "array",
            items: {
              type: "object",
              properties: {
                topic: { type: "string" },
                summary: { type: "string" },
                miniLecture: { type: "array", items: { type: "string" } },
              },
              required: ["topic", "summary", "miniLecture"],
            },
          },
        },
        required: ["confusions"],
      },
      toolName: "doubt_digest",
      validate: DoubtDigestResSchema,
    });
    const entry = await writeAiCache<DoubtDigestCache>(
      guard.store,
      key,
      { confusions: res.confusions, fallbackCounts },
      hashInput(summaryInput),
    );
    return json({ ok: true, digest: entry.data, generatedAt: entry.generatedAt, cached: false });
  } catch (e) {
    return aiErrorResponse(guard, e);
  }
}
