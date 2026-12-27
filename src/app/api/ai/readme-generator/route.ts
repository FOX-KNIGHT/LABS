import { aiErrorResponse, aiGuard } from "@/lib/ai/guard";
import { README_SYSTEM, ReadmeReqSchema, ReadmeResSchema } from "@/lib/ai/prompts/ops";
import { generateJson } from "@/lib/ai/providers";
import { safeUserBlock, scrub } from "@/lib/ai/safe";
import { PART_NAMES, isPartId, type TrackId } from "@/content/part-types";
import { planForTrack, planRows } from "@/content/pinplans";
import { json } from "@/lib/http";

export const runtime = "nodejs";
export const maxDuration = 35;

export async function POST(req: Request) {
  const guard = await aiGuard(req, { feature: "readme_generator", audience: "any" });
  if (!guard.ok) return guard.response;

  const parsed = ReadmeReqSchema.safeParse(guard.body);
  if (!parsed.success) {
    await guard.release().catch(() => {});
    return json({ ok: false, error: "Fill in project name and what it does first." }, 400);
  }

  const d = parsed.data;
  const parts = [...new Set(d.partIds.filter(isPartId))];
  const plan = d.trackId ? planForTrack(d.trackId as TrackId) : null;
  const wiringRows = plan
    ? planRows(plan)
        .filter((r) => parts.length === 0 || parts.includes(r.partId))
        .map((r) => `| ${r.partLabel} | ${r.pinLabel} | ${r.board} |`)
        .join("\n")
    : "";
  const wiringTable = wiringRows
    ? `| Part | Part pin | ESP32 pin |\n| --- | --- | --- |\n${wiringRows}`
    : "| Part | Part pin | ESP32 pin |\n| --- | --- | --- |\n| (Fill from your kit wiring plan) | - | - |";

  const context = [
    `Project: ${scrub(d.projectName).text}`,
    `Parts: ${parts.map((p) => PART_NAMES[p]).join(", ") || "Workshop ESP32 kit"}`,
    `What it does: ${scrub(d.whatItDoes).text}`,
    d.howToRun ? `How to run: ${scrub(d.howToRun).text}` : "",
    d.whatWentWrong ? `What went wrong: ${scrub(d.whatWentWrong).text}` : "",
    d.whatsNext ? `What is next: ${scrub(d.whatsNext).text}` : "",
    `Pre-built wiring table (include verbatim under ## Wiring):\n${wiringTable}`,
  ]
    .filter(Boolean)
    .join("\n\n");

  try {
    const res = await generateJson({
      system: README_SYSTEM,
      user: safeUserBlock("readme_inputs", context, 4500).block,
      schema: {
        type: "object",
        properties: { markdown: { type: "string" } },
        required: ["markdown"],
      },
      toolName: "readme_generator",
      validate: ReadmeResSchema,
      check: (val) => (!val.markdown.includes("[TEAM MEMBERS]") ? "Include the [TEAM MEMBERS] placeholder." : null),
    });
    // Append deterministic wiring table if model omitted the exact rows.
    const markdown = res.markdown.includes("| ESP32 pin |")
      ? res.markdown
      : `${res.markdown.trim()}\n\n## Wiring\n\n${wiringTable}\n`;
    return json({ ok: true, markdown, left: guard.claim?.left ?? null });
  } catch (e) {
    return aiErrorResponse(guard, e);
  }
}
