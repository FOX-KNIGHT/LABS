import Papa from "papaparse";
import { aiErrorResponse, aiGuard } from "@/lib/ai/guard";
import { ASK_DATA_SYSTEM, AskDataReqSchema, AskDataResSchema, checkAskDataReport } from "@/lib/ai/prompts/ops";
import { generateJson } from "@/lib/ai/providers";
import { safeUserBlock } from "@/lib/ai/safe";
import { EXPORT_HELP, EXPORT_KINDS, EXPORT_LABEL, buildCsv, type ExportKind } from "@/lib/domain/reports";
import { json } from "@/lib/http";

export const runtime = "nodejs";
export const maxDuration = 35;

const CACHE_TTL_MS = 60_000;
const tableCache = new Map<string, { at: number; headers: string[]; rows: string[][]; totalRows: number }>();

const UNSAFE_RE = /\b(drop\s+table|delete\s+from|truncate\s+|alter\s+table|list\s+every\s+email|dump\s+password|api\s*key|secret|insert\s+into|union\s+select)\b/i;

export function resetAskDataCache(): void {
  tableCache.clear();
}

export async function POST(req: Request) {
  const guard = await aiGuard(req, { feature: "ask_data", audience: "host", capability: "reports.view" });
  if (!guard.ok) return guard.response;

  const parsed = AskDataReqSchema.safeParse(guard.body);
  if (!parsed.success) {
    await guard.release().catch(() => {});
    return json({ ok: false, error: "Type a short question about workshop reports." }, 400);
  }

  // Block SQL / credential / mass-email exfiltration attempts deterministically before touching the model.
  if (UNSAFE_RE.test(parsed.data.question)) {
    await guard.release().catch(() => {});
    return json({
      ok: true,
      reportId: "none",
      params: {},
      summary: "That request does not match a permitted workshop report.",
      headers: [],
      rows: [],
      totalRows: 0,
    });
  }

  const catalog = EXPORT_KINDS.filter((k) => k !== "json")
    .map((k) => `- ${k}: ${EXPORT_LABEL[k]} — ${EXPORT_HELP[k]}`)
    .join("\n");

  try {
    const res = await generateJson({
      system: ASK_DATA_SYSTEM,
      user: `Permitted reports:\n${catalog}\n\n${safeUserBlock("question", parsed.data.question, 300).block}`,
      schema: {
        type: "object",
        properties: {
          reportId: { type: "string" },
          params: { type: "object" },
          summary: { type: "string" },
        },
        required: ["reportId", "summary"],
      },
      toolName: "ask_data",
      validate: AskDataResSchema,
      check: checkAskDataReport,
    });

    if (res.reportId === "none" || res.reportId === "json") {
      return json({
        ok: true,
        reportId: "none",
        params: {},
        summary: res.summary || "No pre-built report matched that question.",
        headers: [],
        rows: [],
        totalRows: 0,
        left: guard.claim?.left ?? null,
      });
    }

    const kind = res.reportId as ExportKind;
    const cacheKey = `${kind}:${JSON.stringify(res.params ?? {})}`;
    let table = tableCache.get(cacheKey);
    if (!table || Date.now() - table.at >= CACHE_TTL_MS) {
      const csv = await buildCsv(guard.store, kind);
      const parsedCsv = Papa.parse<string[]>(csv, { skipEmptyLines: true });
      const all = parsedCsv.data ?? [];
      const headers = all[0] ?? [];
      const bodyRows = all.slice(1, 26);
      table = { at: Date.now(), headers, rows: bodyRows, totalRows: Math.max(0, all.length - 1) };
      tableCache.set(cacheKey, table);
    }

    return json({
      ok: true,
      reportId: kind,
      label: EXPORT_LABEL[kind],
      params: res.params ?? {},
      summary: `${EXPORT_LABEL[kind]} has ${table.totalRows} row${table.totalRows === 1 ? "" : "s"}. Download the CSV below for the complete file.`,
      headers: table.headers,
      rows: table.rows,
      totalRows: table.totalRows,
      left: guard.claim?.left ?? null,
    });
  } catch (e) {
    return aiErrorResponse(guard, e);
  }
}
