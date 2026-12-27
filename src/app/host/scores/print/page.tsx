import Link from "@/components/link";
import { JudgingQuestionsBlock, PrintButton } from "@/components/host/judging-sheet-actions";
import { RUBRIC, TEAM_MAX, VIVA_MAX } from "@/content/rubric";
import { getTrack } from "@/content/tracks";
import { aiCacheKeys, readAiCache } from "@/lib/ai/cache";
import { requireHost } from "@/lib/auth/session";
import { readAiStatus } from "@/lib/domain/ai-usage";
import { aiProvider } from "@/lib/env";
import { db } from "@/lib/store";
import { C, type Submission, type Team } from "@/lib/types";
import type { JudgingQuestionsCache } from "@/app/api/ai/judging-questions/route";

export const metadata = { title: "Printable judging sheets" };
export const dynamic = "force-dynamic";

export default async function JudgingPrintPage({ searchParams }: { searchParams: Promise<{ team?: string }> }) {
  await requireHost("scoring.manage");
  const sp = await searchParams;
  const s = await db();
  const [teamsRaw, subs, aiStatus] = await Promise.all([
    s.list<Team>(C.teams),
    s.list<Submission>(C.submissions),
    readAiStatus(s),
  ]);
  const sorted = [...teamsRaw].sort((a, b) => a.name.localeCompare(b.name, "en", { numeric: true }));
  const selected = sp.team ? sorted.filter((t) => t.id === sp.team) : sorted;
  const envProvider = (() => {
    try {
      return aiProvider();
    } catch {
      return "off";
    }
  })();
  const aiAvailable = envProvider !== "off" && aiStatus.aiOn;

  const cachedMap = new Map<string, string[]>();
  await Promise.all(
    selected.map(async (t) => {
      const entry = await readAiCache<JudgingQuestionsCache>(s, aiCacheKeys.judging(t.id));
      if (entry?.data?.questions?.length) cachedMap.set(t.id, entry.data.questions);
    }),
  );

  return (
    <div className="space-y-6">
      <div className="no-print flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4">
        <div>
          <h1 className="text-xl font-bold text-fg">Judging sheets ({selected.length})</h1>
          <p className="text-xs text-muted">No member names are printed on these sheets. Blank boxes are ready for pen marking.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/host/scores" className="rounded-lg border border-line bg-paper px-3 py-1.5 text-sm font-bold text-fg">
            Back to scoring
          </Link>
          <PrintButton />
        </div>
      </div>

      {selected.map((t) => {
        const track = t.trackId ? getTrack(t.trackId) : null;
        const tSubs = subs.filter((x) => x.teamId === t.id);
        return (
          <article key={t.id} className="break-after-page rounded-xl border border-line bg-paper p-6 text-fg print:rounded-none print:border-0 print:p-2">
            <div className="flex items-start justify-between gap-4 border-b border-line pb-3">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-muted">Demo Day Judging Sheet</p>
                <h2 className="mt-1 text-2xl font-bold">{t.name}</h2>
                <p className="text-sm text-soft">{track ? `Track ${track.id}: ${track.name} — ${track.tagline}` : "Track not assigned"}</p>
              </div>
              <div className="text-right text-xs text-muted">
                <p>Team marks: ___ / {TEAM_MAX}</p>
                <p className="mt-1">Viva: ___ / {VIVA_MAX}</p>
                <p className="mt-1 font-bold text-fg">Total: ___ / 100</p>
              </div>
            </div>

            <div className="mt-4 text-xs">
              <p className="font-bold text-fg">Project summary (from submission notes)</p>
              {tSubs.length === 0 ? (
                <p className="mt-1 text-muted">No submission notes recorded yet.</p>
              ) : (
                <ul className="mt-1 space-y-1 text-soft">
                  {tSubs.map((sub) => (
                    <li key={sub.id}>
                      <strong>{sub.milestoneId.toUpperCase()} ({sub.status}):</strong> {sub.note || "No note"}
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <table className="mt-4 w-full border-collapse border border-line text-xs">
              <thead>
                <tr className="bg-bg2 text-left">
                  <th className="border border-line px-3 py-2">Criterion</th>
                  <th className="border border-line px-3 py-2">Notes</th>
                  <th className="w-24 border border-line px-3 py-2 text-center">Max</th>
                  <th className="w-24 border border-line px-3 py-2 text-center">Score</th>
                </tr>
              </thead>
              <tbody>
                {RUBRIC.team.map((r) => (
                  <tr key={r.key}>
                    <td className="border border-line px-3 py-2.5 font-bold">{r.label}</td>
                    <td className="border border-line px-3 py-2.5 text-muted">{r.note}</td>
                    <td className="border border-line px-3 py-2.5 text-center tabular-nums">{r.max}</td>
                    <td className="border border-line px-3 py-2.5" />
                  </tr>
                ))}
                <tr>
                  <td className="border border-line px-3 py-2.5 font-bold">{RUBRIC.viva.label}</td>
                  <td className="border border-line px-3 py-2.5 text-muted">{RUBRIC.viva.note}</td>
                  <td className="border border-line px-3 py-2.5 text-center tabular-nums">{RUBRIC.viva.max}</td>
                  <td className="border border-line px-3 py-2.5" />
                </tr>
              </tbody>
            </table>

            <JudgingQuestionsBlock teamId={t.id} initialQuestions={cachedMap.get(t.id) ?? null} aiAvailable={aiAvailable} />

            <div className="mt-4 border-t border-line pt-3 text-xs text-muted">
              <p>Judge notes: _______________________________________________________________________________</p>
            </div>
          </article>
        );
      })}
    </div>
  );
}
