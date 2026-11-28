import { aiGuard, shouldRefund } from "@/lib/ai/guard";
import { parseImage } from "@/lib/ai/image";
import { recognizePart } from "@/lib/ai/recognize";
import { AiError } from "@/lib/ai/providers";
import { json } from "@/lib/http";

export const dynamic = "force-dynamic";
export const maxDuration = 40;

// POST { image: "data:image/jpeg;base64,...", mockPartId?: string }
// The photo is sent to the AI provider and then dropped. It is never saved.
export async function POST(req: Request) {
  const g = await aiGuard(req);
  if (!g.ok) return g.response;
  const image = parseImage(g.body.image, g.body.mimeType);
  try {
    const result = await recognizePart(image, g.body.mockPartId);
    return json({ ok: true, result, left: g.left });
  } catch (e) {
    const refunded = shouldRefund(e);
    if (refunded) await g.refund();
    const left = g.left === null ? null : refunded ? g.left + 1 : g.left;
    if (e instanceof AiError) {
      const status = e.kind === "quota" ? 429 : e.kind === "off" ? 503 : e.kind === "output" && !image ? 400 : 502;
      return json({ ok: false, error: e.message, kind: e.kind, retryAfter: e.info?.retryAfterSec ?? null, daily: e.info?.daily ?? false, left }, status);
    }
    console.error(e);
    return json({ ok: false, error: "Something went wrong with the scanner. Pick the part from the library.", left }, 500);
  }
}
