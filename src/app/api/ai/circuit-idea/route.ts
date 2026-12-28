import { aiErrorResponse, aiGuard } from "@/lib/ai/guard";
import { generateJson } from "@/lib/ai/providers";
import { safeUserBlock } from "@/lib/ai/safe";
import {
  CIRCUIT_IDEA_SYSTEM,
  CircuitIdeaReqSchema,
  CircuitIdeaResSchema,
  allowedKitParts,
  attachWiringWarnings,
  checkCircuitIdeaGrounding,
} from "@/lib/ai/prompts/learning";
import { json } from "@/lib/http";

export const runtime = "nodejs";
export const maxDuration = 35;

export async function POST(req: Request) {
  const g = await aiGuard(req, { feature: "circuit_idea", audience: "any" });
  if (!g.ok) return g.response;

  const input = CircuitIdeaReqSchema.safeParse(g.body);
  if (!input.success) {
    await g.release();
    return json({ ok: false, error: "Describe your circuit idea in a short sentence.", kind: "input" }, 400);
  }

  const teamTrack = g.identity.kind === "member" ? g.identity.team?.trackId ?? null : null;
  const trackId = input.data.trackId ?? teamTrack;
  const allowed = allowedKitParts(trackId);

  try {
    const safe = safeUserBlock("idea", input.data.idea, 500);
    const result = await generateJson({
      system: CIRCUIT_IDEA_SYSTEM,
      user: `Allowed single-team kit partIds (strictly use only these): ${allowed.join(", ")}\n\nStudent idea:\n${safe.block}`,
      schema: {
        type: "object",
        properties: {
          ideas: {
            type: "array",
            maxItems: 2,
            items: {
              type: "object",
              properties: {
                title: { type: "string" },
                partIds: { type: "array", items: { type: "string" } },
                steps: { type: "array", items: { type: "string" } },
                pinPlan: {
                  type: "array",
                  items: {
                    type: "object",
                    properties: {
                      partId: { type: "string" },
                      pin: { type: "string" },
                      esp32Pin: { type: "string" },
                    },
                    required: ["partId", "pin", "esp32Pin"],
                  },
                },
              },
              required: ["title", "partIds", "steps", "pinPlan"],
            },
          },
        },
        required: ["ideas"],
      },
      toolName: "circuit_idea",
      validate: CircuitIdeaResSchema,
      check: (val) => checkCircuitIdeaGrounding(val, allowed),
    });
    const ideas = attachWiringWarnings(result);
    return json({ ok: true, ideas, allowedParts: allowed, left: g.claim?.left ?? null });
  } catch (e) {
    return aiErrorResponse(g, e);
  }
}
