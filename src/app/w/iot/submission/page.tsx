import Link from "@/components/link";
import { ChevronDown, ExternalLink, Lock } from "lucide-react";
import { Live, liveStart } from "@/components/live";
import { requireMember } from "@/lib/auth/session";
import { db, getSettings } from "@/lib/store";
import { C, type Submission } from "@/lib/types";
import { MILESTONES, currentWeek, defaultDue, fmtDate } from "@/content/schedule";
import { linkKind } from "@/lib/domain/work";
import { submitMilestoneAction } from "@/actions/member";
import { ActionForm, SubmitButton } from "@/components/forms";
import { Badge, ButtonLink, Empty, Field, Notice, PageTitle, Panel, cn, fmtDateTime, type Tone } from "@/components/ui";

export const metadata = { title: "Submit" };
export const dynamic = "force-dynamic";

const STATUS: Record<string, { label: string; tone: Tone }> = {
  none: { label: "Not submitted", tone: "neutral" },
  submitted: { label: "Waiting for review", tone: "blue" },
  approved: { label: "Approved", tone: "green" },
  changes: { label: "Changes needed", tone: "yellow" },
};

function shortLink(url: string): string {
  try {
    const u = new URL(url);
    const path = u.pathname === "/" ? "" : u.pathname;
    const s = `${u.hostname.replace(/^www\./, "")}${path}`;
    return s.length > 58 ? `${s.slice(0, 55)}...` : s;
  } catch {
    return url;
  }
}

export default async function SubmissionPage() {
  const { team } = await requireMember();
  const live = team ? await liveStart([`t:${team.id}`]) : null;
  if (!team) {
    return (
      <>
        <PageTitle title="Submit" />
        <Empty title="Join a team first" action={<ButtonLink href="/join">Find a team</ButtonLink>}>
          Each team hands in its work together, so you need a team before you can submit.
        </Empty>
      </>
    );
  }

  const s = await db();
  const settings = await getSettings(s);
  const subs = await s.list<Submission>(C.submissions, { where: { teamId: team.id } });
  const week = currentWeek(settings.startDate);
  const hasTrack = team.trackId != null;

  return (
    <>
      <Live live={live} />
      <p className="mb-3 text-sm"><Link href="/w/iot/path" className="font-bold text-blue-t hover:underline">See your build path</Link> for the steps that lead to each checkpoint.</p>
      <PageTitle eyebrow="4-Week Checkpoints" title="Submit your work">
        Hand in links, not files: GitHub, Google Drive, YouTube or Loom. Set each link so that anyone with the link can open it, or the mentors will not be able to review it. Any teammate can submit, and the latest version counts.
      </PageTitle>

      {!hasTrack ? (
        <Notice tone="yellow" title="Pick your track before you submit" className="mb-6">
          Your checkpoints are judged against your track. <Link href="/w/iot/team?tab=track" className="font-bold text-blue-t hover:underline">Choose a track</Link> first.
        </Notice>
      ) : null}

      <ol className="space-y-5">
        {MILESTONES.map((m) => {
          const sub = subs.find((x) => x.milestoneId === m.id);
          const open = !!settings.milestones[m.id]?.open;
          const due = settings.milestones[m.id]?.due ?? defaultDue(settings.startDate, m);
          const st = STATUS[sub?.status ?? "none"];
          const locked = sub?.status === "approved";
          const needsAction = open && hasTrack && !locked && (!sub || sub.status === "changes");
          return (
            <li key={m.id}>
              <Panel className="p-0 sm:p-0" accent={locked ? "green" : sub?.status === "changes" ? "yellow" : undefined}>
                <div className="flex flex-wrap items-start gap-x-4 gap-y-2 p-4 sm:p-5">
                  <span className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-sm font-black", week === m.week ? "bg-blue text-white" : "bg-fg/8 text-soft")}>{m.code}</span>
                  <div className="min-w-0 flex-1">
                    <h2 className="font-sans text-lg font-bold leading-snug">{m.title}</h2>
                    <p className="text-sm text-muted">
                      Week {m.week}
                      {due ? `, due ${fmtDate(due)}` : ""}
                    </p>
                  </div>
                  {open ? <Badge tone={st.tone}>{st.label}</Badge> : <Badge>Not open yet</Badge>}
                </div>

                <div className="border-t border-line px-4 py-4 sm:px-5">
                  <p className="leading-relaxed text-soft">{m.goal}</p>
                  <p className="mt-3 text-sm font-bold text-soft">The mentors check that</p>
                  <ul className="mt-1 list-disc space-y-1 pl-5 text-sm leading-relaxed text-muted">
                    {m.checks.map((c) => (
                      <li key={c}>{c}</li>
                    ))}
                  </ul>
                </div>

                {sub ? (
                  <div className="border-t border-line px-4 py-4 sm:px-5">
                    <p className="text-sm font-bold text-soft">
                      What you sent <span className="font-normal text-muted">(version {sub.version}, {fmtDateTime(sub.updatedAt)}, by {sub.submittedBy.split("@")[0]})</span>
                    </p>
                    <ul className="mt-2 space-y-1.5">
                      {Object.entries(sub.links).map(([key, url]) => (
                        <li key={key} className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-sm">
                          <span className="min-w-0 font-bold">{m.fields.find((f) => f.key === key)?.label ?? key}</span>
                          <a href={url} target="_blank" rel="noopener noreferrer" className="inline-flex min-w-0 items-center gap-1.5 break-all text-blue-t hover:underline">
                            <Badge>{linkKind(url)}</Badge>
                            {shortLink(url)}
                            <ExternalLink aria-hidden className="h-3.5 w-3.5 shrink-0" />
                          </a>
                        </li>
                      ))}
                    </ul>
                    {sub.note ? <p className="mt-3 text-sm leading-relaxed text-muted">Your note: {sub.note}</p> : null}
                    {sub.feedback ? (
                      <Notice className="mt-4" tone={sub.status === "approved" ? "green" : "yellow"} title={sub.status === "approved" ? "Approved" : "What to change"}>
                        <p className="whitespace-pre-line">{sub.feedback}</p>
                        {sub.reviewedBy ? <p className="mt-1 text-xs text-muted">{sub.reviewedBy.split("@")[0]}, {fmtDateTime(sub.reviewedAt)}</p> : null}
                      </Notice>
                    ) : null}
                  </div>
                ) : null}

                {locked ? (
                  <p className="flex items-center gap-2 border-t border-line px-4 py-3 text-sm text-muted sm:px-5">
                    <Lock aria-hidden className="h-4 w-4" />
                    Approved and locked. Ask a mentor if something has to change.
                  </p>
                ) : open && hasTrack ? (
                  <details open={needsAction} className="group border-t border-line">
                    <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-4 py-3 text-sm font-bold text-blue-t hover:underline sm:px-5 [&::-webkit-details-marker]:hidden">
                      <span>{sub ? "Edit and send again" : `Submit ${m.code}`}</span>
                      <ChevronDown aria-hidden className="h-4 w-4 shrink-0 transition-transform group-open:rotate-180" />
                    </summary>
                    <div className="px-4 pb-5 sm:px-5">
                      <ActionForm action={submitMilestoneAction} className="space-y-4">
                        <input type="hidden" name="milestone" value={m.id} />
                        {m.fields.map((f) => (
                          <Field key={f.key} label={`${f.label}${f.required ? "" : " (optional)"}`} hint={f.hint}>
                            <input type="url" name={`link:${f.key}`} className="field" placeholder="https://" defaultValue={sub?.links[f.key] ?? ""} required={f.required} inputMode="url" autoComplete="off" />
                          </Field>
                        ))}
                        <Field label="Note for the mentor (optional)" hint="Anything the mentor should know before opening the links.">
                          <textarea name="note" rows={2} maxLength={500} className="field" defaultValue={sub?.note ?? ""} />
                        </Field>
                        <SubmitButton pendingText="Sending">{sub ? "Send again" : `Submit ${m.code}`}</SubmitButton>
                      </ActionForm>
                    </div>
                  </details>
                ) : !open ? (
                  <p className="border-t border-line px-4 py-3 text-sm text-muted sm:px-5">The organisers open each checkpoint in its week. You will be able to submit here then.</p>
                ) : null}
              </Panel>
            </li>
          );
        })}
      </ol>
    </>
  );
}
