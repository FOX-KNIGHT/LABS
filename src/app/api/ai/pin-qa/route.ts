import { GPIO_INFO } from "@/content/esp32";
import { PIN_PLANS } from "@/content/pinplans";
import type { TrackId } from "@/content/part-types";
import { aiErrorResponse, aiGuard } from "@/lib/ai/guard";
import { generateJson } from "@/lib/ai/providers";
import { safeUserBlock } from "@/lib/ai/safe";
import { PIN_QA_SYSTEM, PinQaReqSchema, PinQaResSchema, checkPinQaGpios } from "@/lib/ai/prompts/learning";
import { lookupPinQuestion } from "@/lib/domain/pin-lookup";
import { json } from "@/lib/http";

export const runtime = "nodejs";
export const maxDuration = 30;

export async function POST(req: Request) {
  const g = await aiGuard(req, { feature: "pin_qa", audience: "any" });
  if (!g.ok) return g.response;

  const input = PinQaReqSchema.safeParse(g.body);
  if (!input.success) {
    await g.release();
    return json({ ok: false, error: "Enter a short pin or wiring question.", kind: "input" }, 400);
  }

  const teamTrack = g.identity.kind === "member" ? g.identity.team?.trackId ?? null : null;
  const trackId = (input.data.trackId ?? teamTrack) as TrackId | null;

  // Deterministic lookup first: zero model call and refund claim when answered directly.
  const hit = lookupPinQuestion(input.data.question, trackId);
  if (hit.matched) {
    await g.release();
    return json({
      ok: true,
      source: "rules",
      result: { hint: hit.answer, answer: hit.answer, usedGpios: hit.gpios, answerable: true, rows: hit.rows },
      left: g.claim ? g.claim.left + 1 : null,
    });
  }

  const trackPlan = trackId ? PIN_PLANS.find((p) => p.trackId === trackId) : null;
  const allowedGpios = new Set(Object.keys(GPIO_INFO).map(Number));
  const pinSummary = Object.entries(GPIO_INFO).map(([n, info]) => ({
    gpio: Number(n),
    adc: info.adc ? `ADC${info.adc.unit}` : null,
    inputOnly: !!info.inputOnly,
    strapping: !!info.strapping,
    flash: !!info.flash,
    i2c: info.i2cDefault ?? null,
    vspi: info.vspi ?? null,
  }));

  try {
    const q = safeUserBlock("pin_question", input.data.question, 400);
    const result = await generateJson({
      system: PIN_QA_SYSTEM,
      user: `ESP32 pins JSON:\n${JSON.stringify(pinSummary)}\n${trackPlan ? `Track ${trackId} plan:\n${JSON.stringify(trackPlan.parts)}\n` : ""}\nQuestion:\n${q.block}`,
      schema: {
        type: "object",
        properties: {
          hint: { type: "string" },
          answer: { type: "string" },
          usedGpios: { type: "array", items: { type: "number" } },
          answerable: { type: "boolean" },
        },
        required: ["hint", "answer", "usedGpios", "answerable"],
      },
      toolName: "pin_qa",
      validate: PinQaResSchema,
      check: (v) => checkPinQaGpios(v, allowedGpios),
    });
    const rows = result.usedGpios.map((n) => ({
      label: `GPIO${n}`,
      value: GPIO_INFO[n]?.flash
        ? "SPI Flash — NEVER USE"
        : `${GPIO_INFO[n]?.adc ? `ADC${GPIO_INFO[n].adc.unit}` : "Digital"}${GPIO_INFO[n]?.inputOnly ? ", input-only" : ""}${GPIO_INFO[n]?.strapping ? ", strapping" : ""}`,
    }));
    return json({ ok: true, source: "ai", result: { ...result, rows }, left: g.claim?.left ?? null });
  } catch (e) {
    return aiErrorResponse(g, e);
  }
}
