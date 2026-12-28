import { ChevronDown } from "lucide-react";
import { addMemberAction, autoAssignAction, createTeamAction, decideSwapAction, deleteMemberAction, deleteTeamAction, removeMemberAction, renameTeamAction, setMemberRoleAction, setSectionAction } from "@/actions/host-ops";
import { ROLES } from "@/content/rubric";
import { ActionForm, AutoSelect, CopyButton, QuickForm, SubmitButton } from "@/components/forms";
import { RosterImport } from "@/components/host/roster-import";
import { FollowupsPanel } from "@/components/host/followups-panel";
import { Avatar, Badge, Empty, Field, Notice, PageTitle, Panel, SectionTitle, Tabs, TrackChip, fmtDateTime, timeAgo } from "@/components/ui";
import { requireHost } from "@/lib/auth/session";
import { readAiStatus } from "@/lib/domain/ai-usage";
import { eventDay } from "@/lib/domain/day";
import { detectFollowups } from "@/lib/domain/followups";
import { aiProvider } from "@/lib/env";
import { can } from "@/lib/permissions";
import { db, getSettings } from "@/lib/store";
import { C, type AttendanceRecord, type Member, type PathProgress, type Submission, type SwapRequest, type Team } from "@/lib/types";

export const metadata = { title: "Teams" };
export const dynamic = "force-dynamic";

const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, "en", { numeric: true });
const MAX_ROWS = 100;

export default async function TeamsPage({ searchParams }: { searchParams: Promise<{ tab?: string; team?: string; q?: string; show?: string }> }) {
  const { host } = await requireHost("teams.view");
  const canManage = can(host.level, "teams.manage");
  const canDraft = canManage || can(host.level, "doubts.manage");
  const q = await searchParams;
  const s = await db();
  const [teamsRaw, members, swaps, settings, progress, attendance, submissions, aiStatus] = await Promise.all([
    s.list<Team>(C.teams),
    s.list<Member>(C.members),
    canManage ? s.list<SwapRequest>(C.swaps) : Promise.resolve([] as SwapRequest[]),
    getSettings(s),
    s.list<PathProgress>(C.pathProgress),
    s.list<AttendanceRecord>(C.attendance),
    s.list<Submission>(C.submissions),
    readAiStatus(s),
  ]);
  const followups = detectFollowups({ teams: teamsRaw, members, progress, attendance, submissions, settings, todayIso: eventDay() });
  const envProvider = (() => {
    try {
      return aiProvider();
    } catch {
      return "off";
    }
  })();
  const aiAvailable = envProvider !== "off" && aiStatus.aiOn;
  const teams = [...teamsRaw].sort(byName);
  const pending = swaps.filter((x) => x.status === "pending");
  const unplaced = members.filter((m) => !m.teamId).length;

  const tabs = [
    { id: "teams", label: "Teams" },
    { id: "people", label: "People" },
    ...(canManage ? [{ id: "requests", label: "Requests", count: pending.length }, { id: "add", label: "Add people" }] : []),
  ];
  const tab = tabs.some((t) => t.id === q.tab) ? (q.tab as string) : "teams";

  return (
    <>
      <PageTitle eyebrow="Roster & Formation" title="Teams">
        {teams.length} teams and {members.length} people. {unplaced > 0 ? `${unplaced} not in a team yet.` : "Everyone is in a team."} {canManage ? "" : "You can look but not change anything."}
      </PageTitle>
      <Tabs tabs={tabs} current={tab} base="/host/teams" />

      {tab === "teams" ? (
        <FollowupsPanel
          stuckTeams={followups.stuckTeams}
          absentMembers={followups.absentMembers}
          missedMilestones={followups.missedMilestones}
          canDraft={canDraft}
          aiAvailable={aiAvailable}
        />
      ) : null}

      {tab === "teams" ? <TeamsTab teams={teams} members={members} canManage={canManage} max={settings.maxTeamSize} open={q.team} /> : null}
      {tab === "people" ? <PeopleTab teams={teams} members={members} canManage={canManage} max={settings.maxTeamSize} q={q.q ?? ""} show={q.show ?? "all"} /> : null}
      {tab === "requests" && canManage ? <RequestsTab swaps={swaps} open={settings.swapRequests} /> : null}
      {tab === "add" && canManage ? <AddTab teams={teams} unplaced={unplaced} max={settings.maxTeamSize} /> : null}
    </>
  );
}

// ───────────── teams ─────────────
function TeamsTab({ teams, members, canManage, max, open }: { teams: Team[]; members: Member[]; canManage: boolean; max: number; open: string | undefined }) {
  if (teams.length === 0) {
    return (
      <Empty title="No teams yet" action={canManage ? <a className="font-bold text-blue-t underline" href="/host/teams?tab=add">Add people and teams</a> : undefined}>
        Import the roster or create a team to get started.
      </Empty>
    );
  }
  const byEmail = new Map(members.map((m) => [m.email, m]));
  return (
    <ul className="space-y-3">
      {teams.map((t) => {
        const people = t.memberEmails.map((e) => byEmail.get(e)).filter((m): m is Member => !!m);
        return (
          <li key={t.id}>
            <details open={t.id === open} className="bento-bay group">
              <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-4 gap-y-2 p-4 [&::-webkit-details-marker]:hidden">
                <span className="min-w-0 flex-1">
                  <span className="block text-lg font-bold leading-tight">{t.name}</span>
                  <span className="mt-1 flex flex-wrap items-center gap-2">
                    <Badge tone={people.length >= max ? "green" : "neutral"}>
                      {people.length} of {max} members
                    </Badge>
                    {t.section ? <Badge tone="purple">Section {t.section}</Badge> : null}
                    <TrackChip trackId={t.trackId} />
                  </span>
                </span>
                <ChevronDown aria-hidden className="h-5 w-5 shrink-0 text-muted transition group-open:rotate-180" />
              </summary>

              <div className="border-t border-line p-4">
                {people.length === 0 ? (
                  <p className="text-sm text-muted">Nobody is in this team yet.</p>
                ) : (
                  <ul className="divide-y divide-line">
                    {people.map((m) => (
                      <li key={m.email} className="grid gap-2 py-3 first:pt-0 sm:grid-cols-[1fr_auto_auto] sm:items-center sm:gap-4">
                        <div className="flex min-w-0 items-center gap-3">
                          <Avatar name={m.name} size={36} />
                          <div className="min-w-0">
                            <p className="truncate font-bold leading-tight">{m.name}</p>
                            <p className="truncate text-sm text-muted">{m.email}</p>
                          </div>
                          {m.status === "invited" ? <Badge tone="yellow">Not signed in yet</Badge> : null}
                        </div>
                        {canManage ? (
                          <ActionForm action={setMemberRoleAction} quiet>
                            <input type="hidden" name="teamId" value={t.id} />
                            <input type="hidden" name="email" value={m.email} />
                            <AutoSelect name="role" label={`Role of ${m.name}`} defaultValue={t.roles[m.email] ?? ""}>
                              <option value="">No role set</option>
                              {ROLES.map((r) => (
                                <option key={r.name} value={r.name}>
                                  {r.name}
                                </option>
                              ))}
                            </AutoSelect>
                          </ActionForm>
                        ) : (
                          <span className="text-sm text-soft">{t.roles[m.email] ?? "No role set"}</span>
                        )}
                        {canManage ? (
                          <QuickForm action={removeMemberAction} fields={{ email: m.email }} confirm={`Take ${m.name} out of ${t.name}? They stay on the roster without a team.`}>
                            Remove
                          </QuickForm>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                )}

                <div className="mt-4 flex flex-wrap items-center gap-2 rounded-xl bg-bg2 px-3 py-2.5 text-sm">
                  <span className="text-muted">Join code</span>
                  <code className="font-mono text-base font-bold tracking-widest">{t.code}</code>
                  <CopyButton text={t.code} label="Copy" />
                </div>

                {canManage ? (
                  <div className="mt-5 grid gap-5 border-t border-line pt-5 lg:grid-cols-2">
                    <ActionForm action={renameTeamAction}>
                      <input type="hidden" name="teamId" value={t.id} />
                      <Field label="Team name">
                        <div className="flex gap-2">
                          <input name="name" defaultValue={t.name} maxLength={40} required className="field" />
                          <SubmitButton variant="soft" size="md">
                            Rename
                          </SubmitButton>
                        </div>
                      </Field>
                    </ActionForm>
                    <ActionForm action={setSectionAction} quiet>
                      <input type="hidden" name="teamId" value={t.id} />
                      <Field label="Section">
                        <AutoSelect name="section" label={`Section of ${t.name}`} defaultValue={t.section ?? ""} className="h-11 w-full">
                          <option value="">No section</option>
                          <option value="A">Section A</option>
                          <option value="B">Section B</option>
                        </AutoSelect>
                      </Field>
                    </ActionForm>
                    <ActionForm action={addMemberAction} resetOnSuccess className="lg:col-span-2">
                      <input type="hidden" name="teamId" value={t.id} />
                      <p className="mb-1.5 text-sm font-bold text-soft">Add a person to this team</p>
                      <div className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
                        <input name="email" type="email" required placeholder="Email" aria-label="Email" className="field" />
                        <input name="name" placeholder="Name (if new)" aria-label="Name" className="field" />
                        <SubmitButton variant="soft" size="md" pendingText="Adding">
                          Add
                        </SubmitButton>
                      </div>
                    </ActionForm>
                    <div className="lg:col-span-2">
                      <QuickForm action={deleteTeamAction} fields={{ teamId: t.id }} variant="danger" confirm={`Delete ${t.name}? Its ${people.length} members stay on the roster without a team, and its track seat is freed.`}>
                        Delete this team
                      </QuickForm>
                    </div>
                  </div>
                ) : null}
              </div>
            </details>
          </li>
        );
      })}
    </ul>
  );
}

// ───────────── people ─────────────
function PeopleTab({ teams, members, canManage, max, q, show }: { teams: Team[]; members: Member[]; canManage: boolean; max: number; q: string; show: string }) {
  const teamOf = new Map(teams.map((t) => [t.id, t]));
  const term = q.trim().toLowerCase();
  const filtered = members
    .filter((m) => (show === "unplaced" ? !m.teamId : show === "invited" ? m.status === "invited" : true))
    .filter((m) => !term || `${m.name} ${m.email} ${m.regNo} ${m.branch} ${teamOf.get(m.teamId ?? "")?.name ?? ""}`.toLowerCase().includes(term))
    .sort(byName);
  const rows = filtered.slice(0, MAX_ROWS);
  return (
    <>
      <form method="get" action="/host/teams" className="mb-4 grid gap-3 sm:grid-cols-[1fr_auto_auto] sm:items-end">
        <input type="hidden" name="tab" value="people" />
        <Field label="Search">
          <input name="q" defaultValue={q} placeholder="Name, email, registration number or team" className="field" />
        </Field>
        <Field label="Show">
          <select name="show" defaultValue={show} className="field">
            <option value="all">Everyone</option>
            <option value="unplaced">Not in a team</option>
            <option value="invited">Not signed in yet</option>
          </select>
        </Field>
        <button type="submit" className="inline-flex h-11 items-center justify-center rounded-lg border border-line px-5 text-[15px] font-bold text-soft transition hover:bg-fg/5">
          Search
        </button>
      </form>

      {rows.length === 0 ? (
        <Empty title="Nobody matches">Try a shorter search or show everyone.</Empty>
      ) : (
        <Panel className="p-0 sm:p-0">
          <div className="overflow-x-auto">
            <table className="tbl min-w-[44rem]">
              <thead>
                <tr>
                  <th>Person</th>
                  <th>Reg no and branch</th>
                  <th>Team</th>
                  <th>Signed in</th>
                  {canManage ? <th /> : null}
                </tr>
              </thead>
              <tbody>
                {rows.map((m) => {
                  const t = m.teamId ? teamOf.get(m.teamId) : undefined;
                  return (
                    <tr key={m.email}>
                      <td>
                        <p className="font-bold leading-tight">{m.name}</p>
                        <p className="text-xs text-muted">{m.email}</p>
                      </td>
                      <td className="text-soft">
                        {m.regNo || "No reg no"}
                        <span className="block text-xs text-muted">{m.branch || "No branch"}</span>
                      </td>
                      <td>
                        {canManage ? (
                          <ActionForm action={addMemberAction} quiet>
                            <input type="hidden" name="email" value={m.email} />
                            <input type="hidden" name="name" value={m.name} />
                            <AutoSelect name="teamId" label={`Team of ${m.name}`} defaultValue={m.teamId ?? ""} className="min-w-40">
                              {!m.teamId ? (
                                <option value="" disabled>
                                  Choose a team
                                </option>
                              ) : null}
                              {teams.map((x) => (
                                <option key={x.id} value={x.id} disabled={x.id !== m.teamId && x.memberEmails.length >= max}>
                                  {x.name} ({x.memberEmails.length}/{max})
                                </option>
                              ))}
                            </AutoSelect>
                          </ActionForm>
                        ) : (
                          (t?.name ?? <span className="text-muted">No team</span>)
                        )}
                      </td>
                      <td className="whitespace-nowrap text-sm text-muted">{m.status === "invited" ? <Badge tone="yellow">Not yet</Badge> : timeAgo(m.lastSeenAt)}</td>
                      {canManage ? (
                        <td className="whitespace-nowrap text-right">
                          <div className="flex justify-end gap-2">
                            {m.teamId ? (
                              <QuickForm action={removeMemberAction} fields={{ email: m.email }} confirm={`Take ${m.name} out of their team?`}>
                                Unplace
                              </QuickForm>
                            ) : null}
                            <QuickForm action={deleteMemberAction} fields={{ email: m.email }} variant="danger" confirm={`Delete ${m.name} from the roster? They would have to join again.`}>
                              Delete
                            </QuickForm>
                          </div>
                        </td>
                      ) : null}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Panel>
      )}
      <p className="mt-3 text-sm text-muted">{filtered.length > MAX_ROWS ? `Showing ${MAX_ROWS} of ${filtered.length}. Search to narrow it down.` : `${filtered.length} ${filtered.length === 1 ? "person" : "people"}.`}</p>
    </>
  );
}

// ───────────── requests ─────────────
function RequestsTab({ swaps, open }: { swaps: SwapRequest[]; open: boolean }) {
  const pending = swaps.filter((x) => x.status === "pending").sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const done = swaps.filter((x) => x.status !== "pending").sort((a, b) => (b.decidedAt ?? b.createdAt).localeCompare(a.decidedAt ?? a.createdAt)).slice(0, 10);
  const what = (r: SwapRequest) => (r.kind === "swap" ? `swap places with ${r.withName ?? r.withEmail ?? "someone"}` : `move to ${r.toTeamName ?? "another team"}`);
  return (
    <>
      {!open ? (
        <Notice tone="yellow" title="Members cannot send new requests" className="mb-5">
          Requests are switched off under Tracks and event. The ones below were sent earlier.
        </Notice>
      ) : null}
      {pending.length === 0 ? (
        <Empty title="No requests waiting">When a member asks to swap or move teams, it shows up here.</Empty>
      ) : (
        <ul className="space-y-3">
          {pending.map((r) => (
            <li key={r.id}>
              <Panel accent="yellow">
                <p className="font-bold leading-snug">
                  {r.requesterName} <span className="font-normal text-soft">from {r.teamName} asks to</span> {what(r)}
                </p>
                <p className="mt-1 text-xs text-muted">Sent {timeAgo(r.createdAt)}</p>
                {r.reason ? <p className="mt-2 rounded-lg bg-bg2 px-3 py-2 text-sm leading-relaxed text-soft">{r.reason}</p> : null}
                <ActionForm action={decideSwapAction} className="mt-3">
                  <input type="hidden" name="id" value={r.id} />
                  <div className="grid gap-2 sm:grid-cols-[1fr_auto_auto]">
                    <input name="note" maxLength={200} placeholder="Note for the member (optional)" aria-label="Note for the member" className="field" />
                    <SubmitButton name="decision" value="approve" pendingText="Approving">
                      Approve
                    </SubmitButton>
                    <SubmitButton name="decision" value="reject" variant="ghost" pendingText="Rejecting">
                      Reject
                    </SubmitButton>
                  </div>
                </ActionForm>
              </Panel>
            </li>
          ))}
        </ul>
      )}

      {done.length > 0 ? (
        <>
          <SectionTitle title="Recently decided" />
          <ul className="bento-bay divide-y divide-line">
            {done.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 p-4">
                <p className="min-w-0 text-sm">
                  <strong>{r.requesterName}</strong> <span className="text-soft">asked to {what(r)}</span>
                  {r.decisionNote ? <span className="block text-muted">{r.decisionNote}</span> : null}
                </p>
                <div className="flex items-center gap-2">
                  <Badge tone={r.status === "approved" ? "green" : r.status === "rejected" ? "red" : "neutral"}>{r.status === "approved" ? "Approved" : r.status === "rejected" ? "Rejected" : "Cancelled"}</Badge>
                  <span className="text-xs text-muted">{fmtDateTime(r.decidedAt ?? r.createdAt)}</span>
                </div>
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </>
  );
}

// ───────────── add people ─────────────
function AddTab({ teams, unplaced, max }: { teams: Team[]; unplaced: number; max: number }) {
  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <Panel className="lg:col-span-2">
        <h3 className="font-sans text-lg font-bold">Import a roster</h3>
        <p className="mb-4 mt-1 text-sm leading-relaxed text-muted">Add or update many people at once. Put a team name on a row and the person is placed in that team, which is created if it does not exist.</p>
        <RosterImport />
      </Panel>

      <Panel>
        <h3 className="font-sans text-lg font-bold">Create a team</h3>
        <ActionForm action={createTeamAction} resetOnSuccess className="mt-3 space-y-3">
          <Field label="Team name">
            <input name="name" required minLength={2} maxLength={40} placeholder="Team Nova" className="field" />
          </Field>
          <Field label="Section">
            <select name="section" defaultValue="" className="field">
              <option value="">No section</option>
              <option value="A">Section A</option>
              <option value="B">Section B</option>
            </select>
          </Field>
          <SubmitButton pendingText="Creating">Create team</SubmitButton>
        </ActionForm>
      </Panel>

      <Panel>
        <h3 className="font-sans text-lg font-bold">Add one person</h3>
        <ActionForm action={addMemberAction} resetOnSuccess className="mt-3 space-y-3">
          <Field label="College email">
            <input name="email" type="email" required placeholder="name@soa.ac.in" className="field" />
          </Field>
          <Field label="Name (if they are new)">
            <input name="name" maxLength={60} className="field" />
          </Field>
          <Field label="Team">
            <select name="teamId" required defaultValue="" className="field">
              <option value="" disabled>
                Choose a team
              </option>
              {teams.map((t) => (
                <option key={t.id} value={t.id} disabled={t.memberEmails.length >= max}>
                  {t.name} ({t.memberEmails.length}/{max})
                </option>
              ))}
            </select>
          </Field>
          <SubmitButton pendingText="Adding">Add person</SubmitButton>
        </ActionForm>
      </Panel>

      <Panel className="lg:col-span-2" tone={unplaced > 0 ? "blue" : undefined}>
        <h3 className="font-sans text-lg font-bold">Place everyone who has no team</h3>
        <p className="mt-1 text-sm leading-relaxed text-muted">
          {unplaced > 0 ? `${unplaced} people are not in a team. This fills the teams that have room, then makes new teams of up to ${max}. It picks at random and cannot be undone in one step.` : "Everyone is already in a team."}
        </p>
        <ActionForm action={autoAssignAction} className="mt-3">
          <SubmitButton variant="soft" disabled={unplaced === 0} pendingText="Placing" confirm={`Place ${unplaced} people at random? You can still move anyone afterwards.`}>
            Place them now
          </SubmitButton>
        </ActionForm>
      </Panel>
    </div>
  );
}

