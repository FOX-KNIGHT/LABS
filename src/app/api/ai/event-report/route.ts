import { aiCacheKeys, hashInput, readAiCache, writeAiCache } from "@/lib/ai/cache";
import { aiErrorResponse, aiGuard } from "@/lib/ai/guard";
import { EVENT_REPORT_SYSTEM, EventReportResSchema, checkReportNumbers } from "@/lib/ai/prompts/ops";
import { AiError, generateJson } from "@/lib/ai/providers";
import { buildJsonReport } from "@/lib/domain/reports";
import { json } from "@/lib/http";

export const runtime = "nodejs";
export const maxDuration = 40;

export interface EventReportCache {
  markdown: string;
  aggregates: Record<string, unknown>;
}

/** Builds strictly anonymous counts, rates, and distributions from buildJsonReport (zero names/emails). */
function buildAggregates(rawJson: string): Record<string, unknown> {
  const data = JSON.parse(rawJson) as {
    teams?: { trackId: number | null; memberEmails: string[] }[];
    members?: { status: string }[];
    submissions?: { status: string; milestoneId: string }[];
    doubts?: { status: string; isPublic: boolean }[];
    attendance?: { status: string }[];
    ledger?: { type: string; qty: number }[];
    announcements?: unknown[];
    leaderboard?: { scored: boolean; total: number }[];
  };
  const teams = data.teams ?? [];
  const members = data.members ?? [];
  const subs = data.submissions ?? [];
  const doubts = data.doubts ?? [];
  const att = data.attendance ?? [];
  const ledger = data.ledger ?? [];
  const lb = (data.leaderboard ?? []).filter((r) => r.scored);

  const trackDist: Record<string, number> = {};
  for (const t of teams) {
    const k = t.trackId ? `track${t.trackId}` : "unassigned";
    trackDist[k] = (trackDist[k] ?? 0) + 1;
  }

  return {
    teamsTotal: teams.length,
    membersTotal: members.length,
    membersActive: members.filter((m) => m.status === "active").length,
    teamsByTrack: trackDist,
    submissionsTotal: subs.length,
    submissionsApproved: subs.filter((s) => s.status === "approved").length,
    submissionsChanges: subs.filter((s) => s.status === "changes").length,
    submissionsPending: subs.filter((s) => s.status === "submitted").length,
    doubtsTotal: doubts.length,
    doubtsResolved: doubts.filter((d) => d.status === "resolved").length,
    doubtsShared: doubts.filter((d) => d.isPublic).length,
    attendanceMarks: att.length,
    attendancePresentOrLate: att.filter((a) => a.status === "present" || a.status === "late").length,
    attendancePresentPct: att.length ? Math.round((att.filter((a) => a.status === "present" || a.status === "late").length / att.length) * 100) : 0,
    partsIssuedQty: ledger.filter((e) => e.type === "issue").reduce((n, e) => n + e.qty, 0),
    partsReturnedQty: ledger.filter((e) => e.type === "return").reduce((n, e) => n + e.qty, 0),
    announcementsCount: (data.announcements ?? []).length,
    teamsScored: lb.length,
    averageScore: lb.length ? Math.round((lb.reduce((n, r) => n + r.total, 0) / lb.length) * 10) / 10 : 0,
  };
}

export async function POST(req: Request) {
  const guard = await aiGuard(req, { feature: "event_report", audience: "host", capability: "reports.view" });
  if (!guard.ok) return guard.response;

  const force = Boolean(guard.body.force);
  const cacheKey = aiCacheKeys.report();
  const cached = await readAiCache<EventReportCache>(guard.store, cacheKey);
  if (cached && !force) {
    await guard.release().catch(() => {});
    return json({ ok: true, report: cached.data, generatedAt: cached.generatedAt, cached: true, fallback: false });
  }

  const aggregates = buildAggregates(await buildJsonReport(guard.store));

  try {
    const res = await generateJson({
      system: EVENT_REPORT_SYSTEM,
      user: `Workshop aggregates JSON (use ONLY these numbers; zero personal data):\n${JSON.stringify(aggregates, null, 2)}`,
      schema: {
        type: "object",
        properties: { markdown: { type: "string" } },
        required: ["markdown"],
      },
      toolName: "event_report",
      validate: EventReportResSchema,
      check: (val) => checkReportNumbers(val.markdown, aggregates),
    });
    const entry = await writeAiCache<EventReportCache>(
      guard.store,
      cacheKey,
      { markdown: res.markdown, aggregates },
      hashInput(aggregates),
    );
    return json({ ok: true, report: entry.data, generatedAt: entry.generatedAt, cached: false, fallback: false });
  } catch (e) {
    // Prompt spec: if number validation fails after retry, return aggregates alone instead of breaking.
    if (e instanceof AiError && e.kind === "output") {
      await guard.release().catch(() => {});
      return json({
        ok: true,
        report: { markdown: "", aggregates },
        fallback: true,
        note: "Draft contained unverified numbers, so showing recorded aggregates only.",
      });
    }
    return aiErrorResponse(guard, e);
  }
}
