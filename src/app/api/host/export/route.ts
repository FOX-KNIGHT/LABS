import { loadIdentity } from "@/lib/auth/session";
import { quotaMessage } from "@/lib/quota-time";
import { isQuotaError } from "@/lib/store/quota";
import { can } from "@/lib/permissions";
import { db } from "@/lib/store";
import { EXPORT_KINDS, buildCsv, type ExportKind } from "@/lib/domain/reports";
import { logNow } from "@/lib/domain/common";
import { actorOf } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

// GET /api/host/export?kind=roster  Downloads a CSV. Only hosts with the reports permission get anything.
// Everyone else sees a plain 404, so the route is invisible to participants.
export async function GET(req: Request) {
  try {
    return await download(req);
  } catch (e) {
    if (isQuotaError(e)) return new Response(quotaMessage(), { status: 503, headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store", "retry-after": "3600" } });
    throw e;
  }
}

async function download(req: Request) {
  const id = await loadIdentity();
  if (id.kind !== "host" || !can(id.host.level, "reports.view")) return new Response("Not found", { status: 404 });
  const kind = new URL(req.url).searchParams.get("kind") as ExportKind | null;
  if (!kind || !(EXPORT_KINDS as readonly string[]).includes(kind)) return new Response("Unknown export.", { status: 400 });
  const s = await db();
  const payload = await buildCsv(s, kind);
  await logNow(s, actorOf(id), "export.download", `Downloaded ${kind} export`, kind);
  const stamp = new Date().toISOString().slice(0, 10);
  if (kind === "json") {
    return new Response(payload, {
      headers: {
        "content-type": "application/json; charset=utf-8",
        "content-disposition": `attachment; filename="aurix-workshop-${stamp}.json"`,
        "cache-control": "no-store",
      },
    });
  }
  return new Response("\uFEFF" + payload, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="aurix-${kind}-${stamp}.csv"`,
      "cache-control": "no-store",
    },
  });
}
