import { LAB_STOCK } from "@/content/kits";
import { PART_NAMES } from "@/content/part-types";
import { TRACKS } from "@/content/tracks";
import { aiErrorResponse, aiGuard } from "@/lib/ai/guard";
import { SIH_PLANNER_SYSTEM, SihPlannerReqSchema, SihPlannerResSchema } from "@/lib/ai/prompts/ops";
import { generateJson } from "@/lib/ai/providers";
import { safeUserBlock } from "@/lib/ai/safe";
import { json } from "@/lib/http";

export const runtime = "nodejs";
export const maxDuration = 40;

const FINALE_TARGET_MS = Date.parse("2027-07-31T00:00:00Z");

function ruleScopeCheck(statement: string, weeksLeft: number) {
  const low = statement.toLowerCase();
  const items: { item: string; status: "ok" | "tight" | "too-big"; why: string }[] = [];
  if (/\b(lora|lorawan|sub-ghz|865|868)\b/.test(low)) {
    items.push({ item: "LoRa long-range radio", status: weeksLeft >= 6 ? "tight" : "too-big", why: "Not in base workshop kit; needs Tier 2 Heltec nodes and duty-cycle planning." });
  }
  if (/\b(camera|vision|yolo|pi 5|raspberry|jetson|edge ai|hailo)\b/.test(low)) {
    items.push({ item: "On-device vision / Edge AI", status: weeksLeft >= 8 ? "tight" : "too-big", why: "Needs Tier 3 compute outside the standard ESP32 workshop kit." });
  }
  if (/\b(sensor|temperature|humidity|distance|ultrasonic|gas|smoke|motion|pir|rfid|relay|oled|servo|buzzer|wifi)\b/.test(low)) {
    items.push({ item: "Core sensor / alert prototype", status: "ok", why: "Supported directly by parts in LAB_STOCK." });
  }
  if (/\b(mains|230v|ac power|industrial high voltage)\b/.test(low)) {
    items.push({ item: "High-voltage mains interface", status: "too-big", why: "Lab stays strictly low voltage; demonstrate with a low-voltage load." });
  }
  if (items.length === 0) {
    items.push({ item: "Single-node ESP32 baseline", status: "ok", why: "Start with one sensor, local alert, and test log." });
  }
  return items;
}

export async function POST(req: Request) {
  // /sih-27 page stays public; the copilot API strictly requires a signed-in session.
  const guard = await aiGuard(req, { feature: "sih_planner", audience: "any" });
  if (!guard.ok) return guard.response;

  const parsed = SihPlannerReqSchema.safeParse(guard.body);
  if (!parsed.success) {
    await guard.release().catch(() => {});
    return json({ ok: false, error: "Paste a problem statement (at least 10 characters)." }, 400);
  }

  const computedWeeks = Math.max(1, Math.min(104, Math.ceil((FINALE_TARGET_MS - Date.now()) / (7 * 86_400_000))));
  const weeksLeft = parsed.data.weeksLeft ?? computedWeeks;
  const stockSummary = Object.entries(LAB_STOCK)
    .filter(([, q]) => q > 0)
    .map(([p]) => PART_NAMES[p as keyof typeof PART_NAMES] ?? p)
    .join(", ");
  const trackSummary = TRACKS.map((t) => `${t.id}: ${t.name} (${t.tagline})`).join("\n");
  const ruleScope = ruleScopeCheck(parsed.data.statement, weeksLeft);

  try {
    const res = await generateJson({
      system: SIH_PLANNER_SYSTEM,
      user: `Weeks left until target demo window (verify official dates on the SIH portal): ${weeksLeft}\nWorkshop parts in stock: ${stockSummary}\nTracks:\n${trackSummary}\nRule scope check (ground truth):\n${JSON.stringify(ruleScope)}\n\n${safeUserBlock("problem_statement", parsed.data.statement, 4000).block}`,
      schema: {
        type: "object",
        properties: {
          summary: { type: "string" },
          constraints: { type: "array", items: { type: "string" } },
          trackFit: {
            type: "object",
            properties: { trackId: { type: ["number", "null"] }, reason: { type: "string" } },
            required: ["trackId", "reason"],
          },
          milestones: {
            type: "array",
            items: {
              type: "object",
              properties: { week: { type: "number" }, goal: { type: "string" } },
              required: ["week", "goal"],
            },
          },
          scopeCheck: {
            type: "array",
            items: {
              type: "object",
              properties: {
                item: { type: "string" },
                status: { type: "string", enum: ["ok", "tight", "too-big"] },
                why: { type: "string" },
              },
              required: ["item", "status", "why"],
            },
          },
        },
        required: ["summary", "constraints", "trackFit", "milestones", "scopeCheck"],
      },
      toolName: "sih_planner",
      validate: SihPlannerResSchema,
    });
    // Merge deterministic rule scope checks at the top so rules always lead.
    return json({
      ok: true,
      ...res,
      scopeCheck: ruleScope,
      weeksLeft,
      portalReminder: "Check the official SIH portal for final submission dates and rules.",
      left: guard.claim?.left ?? null,
    });
  } catch (e) {
    return aiErrorResponse(guard, e);
  }
}
