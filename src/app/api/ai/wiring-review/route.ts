import { aiGuard, shouldRefund } from "@/lib/ai/guard";
import { parseImage } from "@/lib/ai/image";
import { reviewWiringPhoto } from "@/lib/ai/recognize";
import { AiError } from "@/lib/ai/providers";
import { isPartId } from "@/content/part-types";
import { json } from "@/lib/http";

export const dynamic = "force-dynamic";
export const maxDuration = 40;

// POST { image, partId }  An advisory second opinion on a photo of the wiring. The pin table is the reliable check.
export async function POST(req: Request) {
  const g = await aiGuard(req);
  if (!g.ok) return g.response;
  const partId = g.body.partId;
  if (typeof partId !== "string" || !isPartId(partId)) {
    await g.refund(); // nothing was sent to the AI service
    return json({ ok: false, error: "Unknown part." }, 400);
  }
  const image = parseImage(g.body.image, g.body.mimeType);
  try {
    const review = await reviewWiringPhoto(image, partId);
    return json({ ok: true, review, left: g.left });
  } catch (e) {
    const refunded = shouldRefund(e);
    if (refunded) await g.refund();
    const left = g.left === null ? null : refunded ? g.left + 1 : g.left;
    if (e instanceof AiError) {
      const status = e.kind === "quota" ? 429 : e.kind === "off" ? 503 : e.kind === "output" && !image ? 400 : 502;
      return json({ ok: false, error: e.message, kind: e.kind, retryAfter: e.info?.retryAfterSec ?? null, daily: e.info?.daily ?? false, left }, status);
    }
    console.error(e);
    return json({ ok: false, error: "Something went wrong with the photo check. Use the pin table instead.", left }, 500);
  }
}
