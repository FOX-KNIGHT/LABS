import Link from "@/components/link";
import { ChevronDown } from "lucide-react";
import { ActionForm, SubmitButton } from "@/components/forms";
import { ScoringAssistantPanel } from "@/components/host/tier-c-widgets";
import { Avatar, Badge, ButtonLink, Field, PageTitle, Panel, SectionTitle, TrackChip } from "@/components/ui";
import { saveScoreAction } from "@/actions/host-work";
import { RUBRIC, TEAM_MAX, VIVA_MAX } from "@/content/rubric";
import { requireHost } from "@/lib/auth/session";
import { readAiStatus } from "@/lib/domain/ai-usage";
import { leaderboard } from "@/lib/domain/work";
import { aiProvider } from "@/lib/env";
import { db } from "@/lib/store";
import { C, type Member, type Team, type TeamScore } from "@/lib/types";

export const metadata = { title: "Scoring" };
export const dynamic = "force-dynamic";

export default async function ScoresPage() {
  await requireHost("scoring.manage");
  const s = await db();
  const [teams, scores, members, aiStatus] = await Promise.all([
    s.list<Team>(C.teams),
    s.list<TeamScore>(C.scores),
    s.list<Member>(C.members),
    readAiStatus(s),
  ]);
  const envProvider = (() => {
    try {
      return aiProvider();
    } catch {
      return "off";
    }
  })();
  const aiAvailable = envProvider !== "off" && aiStatus.aiOn;
  const rows = leaderboard(teams, scores);
  const teamOf = new Map(teams.map((t) => [t.id, t]));
  const scoreOf = new Map(scores.map((x) => [x.teamId, x]));
  const nameOf = new Map(members.map((m) => [m.email, m.name]));
  const byName = [...teams].sort((a, b) => a.name.localeCompare(b.name, "en", { numeric: true }));

  return (
    <>
      <PageTitle
        title="Scoring"
        actions={<ButtonLink href="/host/scores/print" variant="soft" size="sm">Print all judging sheets</ButtonLink>}
      >
        Marks out of 100: {TEAM_MAX} for the team and {VIVA_MAX} for each person’s viva. Leave a box empty until that part is marked.
      </PageTitle>
      <SectionTitle title="Leaderboard">Highest total first. Members see this only when you switch it on in Tracks and event.</SectionTitle>
      <Panel className="!p-0 overflow-x-auto">
        <table className="tbl w-full min-w-[34rem] text-left">
          <thead>
            <tr><th className="px-4 py-3">Rank</th><th>Team</th><th>Track</th><th className="text-right">Team /{TEAM_MAX}</th><th className="text-right">Viva /{VIVA_MAX}</th><th className="px-4 text-right">Total /100</th></tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={r.teamId} className="border-t border-line">
                <td className="px-4 py-3 font-bold tabular-nums">{r.scored ? i + 1 : "-"}</td>
                <td className="font-bold">{r.teamName}</td>
                <td>{r.trackId ? <TrackChip trackId={r.trackId} full={false} /> : <span className="text-muted">No track</span>}</td>
                <td className="text-right tabular-nums">{r.scored ? r.teamMark : "-"}</td>
                <td className="text-right tabular-nums">{r.vivaAvg != null ? r.vivaAvg.toFixed(1) : "-"}</td>
                <td className="px-4 text-right font-bold tabular-nums">{r.scored ? r.total : "-"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Panel>

      <SectionTitle title="Enter marks">Open a team, fill in what you have marked, then save.</SectionTitle>
      <ScoringAssistantPanel teams={byName.map((t) => ({ id: t.id, name: t.name }))} aiAvailable={aiAvailable} />
      <div className="space-y-3">
        {byName.map((t) => {
          const sc = scoreOf.get(t.id);
          const row = rows.find((r) => r.teamId === t.id);
          return (
            <details key={t.id} className="bento-bay plate group">
              <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-3 px-4 py-3.5 [&::-webkit-details-marker]:hidden">
                <span className="flex flex-wrap items-center gap-2"><span className="font-bold">{t.name}</span>{t.trackId ? <TrackChip trackId={t.trackId} full={false} /> : null}</span>
                <span className="flex items-center gap-2">
                  <Badge tone={row?.scored ? "green" : "neutral"}>{row?.scored ? `${row.total} of 100` : "Not marked"}</Badge>
                  <ChevronDown aria-hidden className="h-4 w-4 text-muted transition-transform group-open:rotate-180" />
                </span>
              </summary>
              <ActionForm action={saveScoreAction} className="space-y-5 border-t border-line px-4 py-4">
                <input type="hidden" name="teamId" value={t.id} />
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {RUBRIC.team.map((r) => (
                    <Field key={r.key} label={`${r.label} (out of ${r.max})`} hint={r.note}>
                      <input type="number" inputMode="decimal" name={r.key} min={0} max={r.max} step="0.5" defaultValue={sc?.[r.key as keyof TeamScore] as number | null ?? ""} className="field" />
                    </Field>
                  ))}
                </div>
                <div>
                  <p className="mb-2 text-sm font-bold text-soft">{RUBRIC.viva.label} (out of {RUBRIC.viva.max} each)</p>
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {teamOf.get(t.id)?.memberEmails.map((email) => (
                      <label key={email} className="flex items-center gap-3 rounded-xl border border-line px-3 py-2">
                        <Avatar name={nameOf.get(email) ?? email} size={32} />
                        <span className="min-w-0 flex-1 truncate text-sm font-bold">{nameOf.get(email) ?? email}</span>
                        <input type="number" inputMode="decimal" name={`viva:${email}`} min={0} max={RUBRIC.viva.max} step="0.5" defaultValue={sc?.viva[email] ?? ""} aria-label={`Viva mark for ${nameOf.get(email) ?? email}`} className="field !h-10 !w-20 text-center" />
                      </label>
                    ))}
                  </div>
                </div>
                <Field label="Notes (only hosts see these)"><textarea name="notes" rows={2} maxLength={600} defaultValue={sc?.notes ?? ""} className="field" /></Field>
                <div className="flex flex-wrap items-center gap-3">
                  <SubmitButton pendingText="Saving">Save marks</SubmitButton>
                  <Link href={`/host/scores/print?team=${t.id}`} className="text-xs font-bold text-blue-t hover:underline">
                    Print judging sheet
                  </Link>
                </div>
              </ActionForm>
            </details>
          );
        })}
      </div>
    </>
  );
}
