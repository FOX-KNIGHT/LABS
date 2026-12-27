// Semantic search over pre-computed 256-dim int8 embeddings (`src/content/embeddings.json`).
// Gracefully falls back to pure lexical search when the file or API key is absent.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { searchCommandItems, type CommandEntry } from "@/lib/command-index";
import { aiProvider } from "@/lib/env";
import { embedTexts } from "./providers";
import { cosineInt8, quantizeInt8 } from "./schemas";

interface EmbeddingsFile {
  model: string;
  dim: number;
  vectors: Record<string, number[]>;
}

const QUERY_CACHE_TTL_MS = 10 * 60_000;
const queryVecCache = new Map<string, { at: number; vec: number[] }>();
let loadedFile: EmbeddingsFile | null | undefined;

function getEmbeddingsFile(): EmbeddingsFile | null {
  if (loadedFile !== undefined) return loadedFile;
  try {
    const filePath = join(process.cwd(), "src/content/embeddings.json");
    if (!existsSync(filePath)) {
      loadedFile = null;
      return null;
    }
    const parsed = JSON.parse(readFileSync(filePath, "utf8")) as EmbeddingsFile;
    loadedFile = parsed && parsed.vectors ? parsed : null;
  } catch {
    loadedFile = null;
  }
  return loadedFile;
}

export function resetSearchMeaningCache(): void {
  queryVecCache.clear();
  loadedFile = undefined;
}

export async function searchByMeaning(
  query: string,
  entries: CommandEntry[],
  limit = 8,
): Promise<{ items: CommandEntry[]; source: "meaning+lexical" | "lexical" }> {
  const lexical = searchCommandItems(query, entries, Math.max(limit * 2, 12));
  const file = getEmbeddingsFile();
  const provider = (() => {
    try {
      return aiProvider();
    } catch {
      return "off";
    }
  })();

  if (!file || provider === "off" || !query.trim()) {
    return { items: lexical.slice(0, limit), source: "lexical" };
  }

  const key = query.trim().toLowerCase();
  let qVec: number[] | undefined;
  const hit = queryVecCache.get(key);
  if (hit && Date.now() - hit.at < QUERY_CACHE_TTL_MS) {
    qVec = hit.vec;
  } else {
    try {
      const [raw] = await embedTexts([query.trim()], 256);
      qVec = quantizeInt8(raw);
      queryVecCache.set(key, { at: Date.now(), vec: qVec });
      if (queryVecCache.size > 200) {
        const oldest = queryVecCache.keys().next().value;
        if (oldest) queryVecCache.delete(oldest);
      }
    } catch {
      return { items: lexical.slice(0, limit), source: "lexical" };
    }
  }

  const lexRank = new Map(lexical.map((e, i) => [e.id, Math.max(0, 1 - i / Math.max(1, lexical.length))]));
  const scored = entries.map((e) => {
    const stored = file.vectors[e.id];
    const sem = stored ? cosineInt8(qVec!, stored) : 0;
    const lex = lexRank.get(e.id) ?? 0;
    return { e, score: sem * 0.6 + lex * 0.4 };
  });

  scored.sort((a, b) => b.score - a.score);
  return { items: scored.slice(0, limit).map((s) => s.e), source: "meaning+lexical" };
}
