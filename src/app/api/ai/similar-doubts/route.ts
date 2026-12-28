import { z } from "zod";
import { loadIdentity } from "@/lib/auth/session";
import { findSimilarDoubts } from "@/lib/ai/doubts-ai";
import { claimAiUsage, releaseAiUsage } from "@/lib/domain/ai-usage";
import { aiProvider } from "@/lib/env";
import { json, readJson, sameOrigin } from "@/lib/http";
import { rateLimit } from "@/lib/rate-limit";
import { db } from "@/lib/store";

export const runtime = "nodejs";
export const maxDuration = 20;

const ReqSchema = z.object({
  title: z.string().min(12).max(160),
});

export async function POST(req: Request) {
  if (!sameOrigin(req)) return json({ ok: false, error: "That request did not come from this site." }, 403);
  const id = await loadIdentity();
  if (id.kind !== "member" && id.kind !== "host") {
    return json({ ok: false, error: "Please sign in first.", kind: "auth" }, 401);
  }
  const email = id.kind === "member" ? id.member.email : id.host.email;
  if (!rateLimit(`sim:${email}`, 25, 60_000)) {
    return json({ ok: false, error: "Too many lookups. Wait a moment.", kind: "slow" }, 429);
  }
  const body = await readJson(req, 4_000);
  const parsed = ReqSchema.safeParse(body);
  if (!parsed.success) {
    return json({ ok: false, error: "Type at least 12 characters of your doubt title." }, 400);
  }

  const store = await db();
  const provider = (() => {
    try {
      return aiProvider();
    } catch {
      return "off";
    }
  })();

  // Claim a lightweight call only when live embeddings might run; otherwise lexical search works free of AI.
  const role = id.kind === "member" ? "member" : id.host.level;
  const claim = provider === "off" ? null : await claimAiUsage(store, { email, role, feature: "similar_doubts" });
  try {
    const res = await findSimilarDoubts(store, parsed.data.title, 3);
    // If we ended up using pure lexical matching (no vector shard or off), release the claim so students are not billed.
    if (claim?.ok && res.source === "lexical") {
      await releaseAiUsage(store, claim.claim).catch(() => {});
    }
    return json({ ok: true, hits: res.hits, source: res.source });
  } catch {
    if (claim?.ok) await releaseAiUsage(store, claim.claim).catch(() => {});
    return json({ ok: true, hits: [], source: "lexical" });
  }
}
