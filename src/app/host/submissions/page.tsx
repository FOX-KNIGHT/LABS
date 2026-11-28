import { ChevronDown } from "lucide-react";
import Link from "@/components/link";
import { ActionForm, QuickForm, SubmitButton } from "@/components/forms";
import { Badge, Empty, PageTitle, Panel, SectionTitle, TrackChip, cn, fmtDateTime, type Tone } from "@/components/ui";
import { reopenSubmissionAction, reviewSubmissionAction } from "@/actions/host-work";
import { MILESTONES, MILESTONE_BY_ID } from "@/content/schedule";
import { Live, liveStart } from "@/components/live";
import { requireHost } from "@/lib/auth/session";
import { linkKind } from "@/lib/domain/work";
import { db } from "@/lib/store";
import { C, type Submission, type Team } from "@/lib/types";

export const metadata = { title: "Submissions" };
export const dynamic = "force-dynamic";

const STATUS: Record<Submission["status"], { label: string; tone: Tone }> = {
  submitted: { label: "Needs review", tone: "yellow" },
  changes: { label: "Changes asked", tone: "red" },
  approved: { label: "Approved", tone: "green" },
};
const FILTERS = [
  { id: "submitted", label: "Needs review" },
  { id: "changes", label: "Changes asked" },
  { id: "approved", label: "Approved" },
  { id: "all", label: "All" },
];

export default async function SubmissionsPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  await requireHost("submissions.review");
  const live = await liveStart(["subs"]);
  const q = await searchParams;
  const status = FILTERS.some((f) => f.id === q.status) ? (q.status as string) : "submitted";
  const s = await db();
  // The filter buttons show how many submissions are in each state, so those are counted (one read for every 1,000). Only the
  // submissions in the list on screen are read.
  const [nSubmitted, nChanges, nApproved, shown, teams] = await Promise.all([
    s.count(C.submissions, { status: "submitted" }),
    s.count(C.submissions, { status: "changes" }),
    s.count(C.submissions, { status: "approved" }),
    s.list<Submission>(C.submissions, status === "all" ? undefined : { where: { status } }),
    s.list<Team>(C.teams),
  ]);
  const teamOf = new Map(teams.map((t) => [t.id, t]));
  const counts: Record<string, number> = { submitted: nSubmitted, changes: nChanges, approved: nApproved, all: nSubmitted + nChanges + nApproved };
  const count = (st: string) => counts[st] ?? 0;

  return (
    <>
      <Live live={live} />
      <PageTitle eyebrow="Checkpoint Review" title="Submissions">Each team hands in links for every checkpoint. Open one, check the links against the list, then approve it or ask for changes.</PageTitle>
      <div className="mb-6 flex flex-wrap gap-2">
        {FILTERS.map((f) => (
          <Link key={f.id} href={f.id === "submitted" ? "/host/submissions" : `/host/submissions?status=${f.id}`} aria-current={f.id === status ? "page" : undefined} className={cn("rounded-full border px-3.5 py-1.5 text-sm font-bold transition", f.id === status ? "border-blue/50 bg-blue/14 text-blue-t shadow-sm" : "border-line bg-panel text-muted hover:border-fg/20 hover:text-fg")}>
            {f.label} <span className="tabular-nums opacity-70">{count(f.id)}</span>
          </Link>
        ))}
      </div>

      {shown.length === 0 ? <Empty title="Nothing to show">No submissions match this filter. They appear here as teams hand in their links.</Empty> : null}
      {MILESTONES.map((m) => {
        const list = shown.filter((x) => x.milestoneId === m.id).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
        if (!list.length) return null;
        return (
          <section key={m.id}>
            <SectionTitle title={`${m.code}: ${m.title}`}>Week {m.week}. {list.length} {list.length === 1 ? "team" : "teams"}.</SectionTitle>
            <div className="space-y-3">
              {list.map((x) => {
                const ms = MILESTONE_BY_ID[x.milestoneId];
                const team = teamOf.get(x.teamId);
                return (
                  <details key={x.id} open={x.status === "submitted" && list.length <= 3} className="group rounded-2xl border border-line bg-panel shadow-card">
                    <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-3 px-4 py-3.5 [&::-webkit-details-marker]:hidden">
                      <span className="flex flex-wrap items-center gap-2">
                        <span className="font-bold">{x.teamName}</span>
                        {team?.trackId ? <TrackChip trackId={team.trackId} full={false} /> : null}
                        <span className="text-sm text-muted">version {x.version}, {fmtDateTime(x.updatedAt)}</span>
                      </span>
                      <span className="flex items-center gap-2">
                        <Badge tone={STATUS[x.status].tone}>{STATUS[x.status].label}</Badge>
                        <ChevronDown aria-hidden className="h-4 w-4 text-muted transition-transform group-open:rotate-180" />
                      </span>
                    </summary>
                    <div className="space-y-4 border-t border-line px-4 py-4">
                      <div>
                        <p className="mb-2 text-sm font-bold text-soft">Links</p>
                        <ul className="space-y-2">
                          {Object.entries(x.links).map(([key, url]) => {
                            const f = ms.fields.find((fd) => fd.key === key);
                            return (
                              <li key={key} className="flex flex-wrap items-baseline justify-between gap-2 rounded-xl border border-line/70 bg-well px-3 py-2">
                                <span className="text-sm font-bold">{f?.label ?? key}</span>
                                <a href={url} target="_blank" rel="noopener noreferrer" className="min-w-0 max-w-full truncate text-sm font-bold text-blue-t underline-offset-2 hover:underline">Open {linkKind(url)}</a>
                              </li>
                            );
                          })}
                        </ul>
                      </div>
                      {x.note ? <p className="rounded-xl bg-bg2 px-3 py-2 text-sm"><span className="font-bold">Team note: </span>{x.note}</p> : null}
                      <div>
                        <p className="mb-1 text-sm font-bold text-soft">What this checkpoint looks for</p>
                        <ul className="list-disc space-y-1 pl-5 text-sm text-muted">{ms.checks.map((c) => <li key={c}>{c}</li>)}</ul>
                      </div>
                      {x.status !== "submitted" && x.feedback ? <p className="rounded-xl border border-line px-3 py-2 text-sm"><span className="font-bold">Your feedback: </span>{x.feedback}{x.reviewedBy ? <span className="text-muted"> ({x.reviewedBy.split("@")[0]}, {fmtDateTime(x.reviewedAt)})</span> : null}</p> : null}
                      <ActionForm action={reviewSubmissionAction} className="space-y-3">
                        <input type="hidden" name="id" value={x.id} />
                        <label className="block">
                          <span className="mb-1.5 block text-sm font-bold text-soft">Feedback for the team</span>
                          <textarea name="feedback" rows={3} maxLength={600} className="field" placeholder="Required when you ask for changes. Optional when you approve." defaultValue={x.status === "submitted" ? "" : x.feedback} />
                        </label>
                        <div className="flex flex-wrap gap-2">
                          <SubmitButton name="decision" value="approved" pendingText="Approving">Approve</SubmitButton>
                          <SubmitButton name="decision" value="changes" variant="danger" pendingText="Sending">Ask for changes</SubmitButton>
                        </div>
                      </ActionForm>
                      {x.status === "approved" ? <QuickForm action={reopenSubmissionAction} fields={{ id: x.id }} confirm="Send this back to the team so they can edit it?">Send back to the team</QuickForm> : null}
                    </div>
                  </details>
                );
              })}
            </div>
          </section>
        );
      })}
    </>
  );
}
