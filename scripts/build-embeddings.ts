// Builds `src/content/embeddings.json` (256-dim int8) for Search by meaning.
// Owner runs `npm run embed:build` once with GEMINI_API_KEY set and commits the output file.
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { buildCommandEntries } from "../src/lib/command-index";
import { embedTexts } from "../src/lib/ai/providers";
import { quantizeInt8 } from "../src/lib/ai/schemas";
import { geminiEmbedModel, aiProvider } from "../src/lib/env";

async function main() {
  const provider = aiProvider();
  if (provider === "off") {
    console.error("AI_PROVIDER is off. Set GEMINI_API_KEY (and AI_PROVIDER=gemini) before running npm run embed:build.");
    process.exit(1);
  }
  const entries = [...buildCommandEntries("member"), ...buildCommandEntries("host")];
  const unique = new Map(entries.map((e) => [e.id, e]));
  const list = [...unique.values()];
  const vectors: Record<string, number[]> = {};
  const batchSize = 20;

  for (let i = 0; i < list.length; i += batchSize) {
    const chunk = list.slice(i, i + batchSize);
    const texts = chunk.map((e) => {
      const kw = Array.isArray(e.keywords) ? e.keywords.join(" ") : (e.keywords ?? "");
      // Filter out null, undefined, or empty components to avoid embedding strings like "Title. null. Keywords".
      return [e.title, e.subtitle, kw]
        .filter((val) => val !== undefined && val !== null && String(val).trim() !== "")
        .join(". ");
    });
    const vecs = await embedTexts(texts, 256);
    for (let j = 0; j < chunk.length; j++) {
      vectors[chunk[j].id] = quantizeInt8(vecs[j]);
    }
    console.log(`Embedded ${Math.min(i + batchSize, list.length)} / ${list.length}`);
  }

  const outPath = join(process.cwd(), "src/content/embeddings.json");
  const payload = {
    model: provider === "mock" ? "mock" : geminiEmbedModel(),
    dim: 256,
    generatedAt: new Date().toISOString(),
    vectors,
  };
  writeFileSync(outPath, `${JSON.stringify(payload)}\n`, "utf8");
  console.log(`Wrote ${outPath} (${Object.keys(vectors).length} vectors).`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
