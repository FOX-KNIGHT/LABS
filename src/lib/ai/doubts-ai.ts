// Doubt enrichment (auto-tags, embedding vector shard, host-only draft reply)
// and similar-doubt finder with 60 s in-memory vector cache + lexical fallback.
import { isPartId } from "@/content/part-types";
import { getPart } from "@/content/parts";
import { getTrack } from "@/content/tracks";
import { aiProvider } from "@/lib/env";
import { claimAiUsage, releaseAiUsage } from "@/lib/domain/ai-usage";
import { C, type Doubt, type DoubtAiDraft, type DoubtAiTags } from "@/lib/types";
import type { Store } from "@/lib/store";
import { embedTexts, generateJson } from "./providers";
import { safeUserBlock, scrub } from "./safe";
import { cosineInt8, quantizeInt8 } from "./schemas";
import {
  DOUBT_DRAFT_SYSTEM,
  DOUBT_TAGS_SYSTEM,
  DoubtDraftResSchema,
  DoubtTagsResSchema,
  sanitizeDoubtTags,
} from "./prompts/ops";

export const DOUBT_VECTORS_KEY = "ai-doubt-vectors";
const MAX_SHARD_BYTES = 450_000;
const VECTOR_CACHE_TTL_MS = 60_000;

export interface DoubtVectorShard {
  id: string;
  /** doubtId -> int8[256] */
  vectors: Record<string, number[]>;
  updatedAt: string;
}

let vectorCache: { at: number; shard: DoubtVectorShard | null } = { at: 0, shard: null };

export function resetDoubtVectorCache(): void {
  vectorCache = { at: 0, shard: null };
}

/** Background enrichment invoked inside Next.js 16 `after()` when a doubt is created. */
export async function runDoubtEnrichment(s: Store, doubt: Doubt): Promise<void> {
  let provider: string;
  try {
    provider = aiProvider();
  } catch {
    return;
  }
  if (provider === "off") return;

  // Claim quietly under the site/student daily cap; skip if capped or switched off.
  const claim = await claimAiUsage(s, { email: doubt.askedBy, role: "member", feature: "doubt_auto" });
  if (!claim.ok) return;

  try {
    const cleanText = `${scrub(doubt.title).text}\n${scrub(doubt.body).text}`;
    const safeBlock = safeUserBlock("doubt", cleanText, 2200).block;

    // 1. Auto-tags (closed lists only; never overwrites student's partId/trackId).
    const tagsRaw = await generateJson({
      system: DOUBT_TAGS_SYSTEM,
      user: safeBlock,
      schema: {
        type: "object",
        properties: {
          trackId: { type: ["number", "null"] },
          partIds: { type: "array", items: { type: "string" } },
          topics: { type: "array", items: { type: "string" } },
        },
        required: ["trackId", "partIds", "topics"],
      },
      toolName: "doubt_tags",
      validate: DoubtTagsResSchema,
    });
    const cleanTags = sanitizeDoubtTags(tagsRaw);
    const aiTags: DoubtAiTags = {
      ...cleanTags,
      taggedAt: new Date().toISOString(),
    };

    // 2. Host-only first-reply draft grounded in matching part guide / track text.
    const guidePartId = doubt.partId ?? cleanTags.partIds[0] ?? null;
    const guideSnippet = guidePartId && isPartId(guidePartId)
      ? (() => {
          const g = getPart(guidePartId);
          return JSON.stringify({ name: g.name, how: g.how, pins: g.pins.map((p) => `${p.label}: ${p.connectTo}`), safety: g.safety, mistakes: g.mistakes });
        })()
      : "";
    const trackInfo = doubt.trackId ? getTrack(doubt.trackId) : null;
    const draftRaw = await generateJson({
      system: DOUBT_DRAFT_SYSTEM,
      user: `${guideSnippet ? `Part guide:\n${guideSnippet}\n` : ""}${trackInfo ? `Track: ${trackInfo.name} — ${trackInfo.tagline}\n` : ""}\nStudent doubt:\n${safeBlock}`,
      schema: {
        type: "object",
        properties: {
          draft: { type: "string" },
          usedSections: { type: "array", items: { type: "string" } },
          answerable: { type: "boolean" },
        },
        required: ["draft", "usedSections", "answerable"],
      },
      toolName: "doubt_draft",
      validate: DoubtDraftResSchema,
    });
    const aiDraft: DoubtAiDraft = {
      text: draftRaw.draft,
      usedSections: draftRaw.usedSections,
      answerable: draftRaw.answerable,
      generatedAt: new Date().toISOString(),
    };

    await s.update(C.doubts, doubt.id, { aiTags, aiDraft });

    // 3. Embedding vector added to single shard under 450 KB.
    const [vec] = await embedTexts([`${scrub(doubt.title).text} ${cleanTags.topics.join(" ")} ${cleanTags.partIds.join(" ")}`], 256);
    const qVec = quantizeInt8(vec);
    await s.transaction(async (tx) => {
      const existing = (await tx.get<DoubtVectorShard>(C.meta, DOUBT_VECTORS_KEY)) ?? {
        id: DOUBT_VECTORS_KEY,
        vectors: {},
        updatedAt: new Date().toISOString(),
      };
      const nextVectors = { ...existing.vectors, [doubt.id]: qVec };
      // Trim oldest entries if shard approaches Firestore document safety threshold.
      let serialized = JSON.stringify(nextVectors);
      const keys = Object.keys(nextVectors);
      while (serialized.length > MAX_SHARD_BYTES && keys.length > 1) {
        const drop = keys.shift()!;
        delete nextVectors[drop];
        serialized = JSON.stringify(nextVectors);
      }
      tx.set(C.meta, DOUBT_VECTORS_KEY, {
        id: DOUBT_VECTORS_KEY,
        vectors: nextVectors,
        updatedAt: new Date().toISOString(),
      } satisfies DoubtVectorShard);
    });
    resetDoubtVectorCache();
  } catch {
    await releaseAiUsage(s, claim.claim).catch(() => {});
  }
}

export interface SimilarDoubtHit {
  id: string;
  title: string;
  status: Doubt["status"];
  reply: string;
  score: number;
  source: "embedding" | "lexical";
}

function lexicalOverlap(query: string, doubt: Doubt): number {
  const qTerms = new Set(
    query
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, " ")
      .split(/\s+/)
      .filter((w) => w.length >= 2),
  );
  if (qTerms.size === 0) return 0;
  const hay = `${doubt.title} ${doubt.partId ?? ""} ${(doubt.aiTags?.topics ?? []).join(" ")} ${(doubt.aiTags?.partIds ?? []).join(" ")}`.toLowerCase();
  let hits = 0;
  for (const t of qTerms) if (hay.includes(t)) hits++;
  return hits / qTerms.size;
}

/**
 * Finds up to 3 answered/resolved public doubts similar to `queryTitle`.
 * Uses 60 s in-memory vector shard + 1 embedding call, falling back cleanly to lexical matching.
 */
export async function findSimilarDoubts(s: Store, queryTitle: string, limit = 3): Promise<{ hits: SimilarDoubtHit[]; source: "embedding" | "lexical" }> {
  const q = scrub(queryTitle.trim()).text;
  const allPublic = (await s.list<Doubt>(C.doubts, { where: { isPublic: true } })).filter(
    (d) => (d.status === "answered" || d.status === "resolved") && d.replies.some((r) => r.side === "host"),
  );
  if (allPublic.length === 0) return { hits: [], source: "lexical" };

  let shard: DoubtVectorShard | null = null;
  if (Date.now() - vectorCache.at < VECTOR_CACHE_TTL_MS && vectorCache.shard) {
    shard = vectorCache.shard;
  } else {
    shard = await s.get<DoubtVectorShard>(C.meta, DOUBT_VECTORS_KEY);
    vectorCache = { at: Date.now(), shard };
  }

  let qVec: number[] | null = null;
  if (shard && Object.keys(shard.vectors).length > 0) {
    try {
      const [raw] = await embedTexts([q], 256);
      qVec = quantizeInt8(raw);
    } catch {
      qVec = null;
    }
  }

  const scored = allPublic.map((d) => {
    const firstHostReply = d.replies.find((r) => r.side === "host")?.text ?? "";
    const stored = shard?.vectors?.[d.id];
    const score = qVec && stored ? cosineInt8(qVec, stored) * 0.75 + lexicalOverlap(q, d) * 0.25 : lexicalOverlap(q, d);
    return {
      id: d.id,
      title: d.title,
      status: d.status,
      reply: firstHostReply.slice(0, 260),
      score,
      source: (qVec && stored ? "embedding" : "lexical") as "embedding" | "lexical",
    };
  });

  const hits = scored
    .filter((h) => h.score >= (qVec ? 0.15 : 0.2))
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);

  return { hits, source: qVec ? "embedding" : "lexical" };
}
