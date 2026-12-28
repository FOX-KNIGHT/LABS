import Link from "@/components/link";
import { Lock } from "lucide-react";
import { requireMember } from "@/lib/auth/session";
import { db, getSettings } from "@/lib/store";
import { C, type KitDoc, type Member, type SwapRequest, type Team } from "@/lib/types";
import { FAMILIES, TRACKS, familyOfTrack, getTrack } from "@/content/tracks";
import { SHARED_ITEMS } from "@/content/kits";
import { PART_NAMES } from "@/content/part-types";
import { ROLES } from "@/content/rubric";
import { boardUsage, planForTrack, planRows } from "@/content/pinplans";
import { describeRef } from "@/content/esp32";
import { kitLines, ledgerFor } from "@/lib/domain/kits";
import { trackBoard } from "@/lib/domain/tracks";
import { cancelSwapAction, leaveTeamAction, pickTrackAction, renameMyTeamAction, requestSwapAction, setMyRoleAction } from "@/actions/member";
import { ReadmeGeneratorPanel, PitchCoachPanel } from "@/components/team/tier-d-team-tools";
import { readAiStatus } from "@/lib/domain/ai-usage";
import { aiProvider } from "@/lib/env";
import { PART_ORDER } from "@/content/kits";
import { ActionForm, CopyButton, QuickForm, SubmitButton } from "@/components/forms";
import { Avatar, Badge, Empty, Field, Notice, PageTitle, Panel, Pips, SectionTitle, Tabs, TONE, TrackChip, cn, fmtDateTime } from "@/components/ui";

export const metadata = { title: "Team" };
export const dynamic = "force-dynamic";

const SWAP_STATUS: Record<SwapRequest["status"], { label: string; tone: "yellow" | "green" | "red" | "neutral" }> = {
  pending: { label: "Waiting for the organisers", tone: "yellow" },
  approved: { label: "Approved", tone: "green" },
  rejected: { label: "Not approved", tone: "red" },
  cancelled: { label: "Cancelled", tone: "neutral" },
};

export default async function TeamPage({ searchParams }: { searchParams: Promise<{ tab?: string; swap?: string }> }) {
  const id = await requireMember();
  const { tab: rawTab, swap } = await searchParams;
  const tab = rawTab === "track" ? "track" : "team";
  const { team, member } = id;

  if (!team) {
    return (
      <>
        <PageTitle title="Team" />
        <Empty title="You are not in a team yet" action={<Link href="/join" className="font-bold text-blue-t hover:underline">Find a team</Link>}>
          Join with a code from a teammate, start your own team, or wait for the organisers to place you.
        </Empty>
      </>
    );
  }

  return (
    <>
      <PageTitle eyebrow="Team & Kit" title={team.name}>
        {tab === "team" ? "Who is on your team, and what each person does." : "Your track, the parts it needs, and what the lab desk has issued to you."}
      </PageTitle>
      <Tabs
        base="/w/iot/team"
        current={tab}
        tabs={[
          { id: "team", label: "Team" },
          { id: "track", label: "Track and kit" },
        ]}
      />
      {tab === "team" ? <TeamTab team={team} meEmail={member.email} openSwap={swap === "1"} /> : <TrackTab team={team} />}
    </>
  );
}

// ─────────────────────────── tab 1: team ───────────────────────────
async function TeamTab({ team, meEmail, openSwap }: { team: Team; meEmail: string; openSwap: boolean }) {
  const s = await db();
  const settings = await getSettings(s);
  const aiStatus = await readAiStatus(s);
  const envProvider = (() => {
    try {
      return aiProvider();
    } catch {
      return "off";
    }
  })();
  const aiAvailable = envProvider !== "off" && aiStatus.aiOn;
  const [mates, swaps] = await Promise.all([Promise.all(team.memberEmails.map((e) => s.get<Member>(C.members, e))), s.list<SwapRequest>(C.swaps, { where: { requester: meEmail } })]);
  const mine = mates.filter((m): m is Member => !!m);
  const pending = swaps.find((r) => r.status === "pending");
  // The lists for a change request (everyone else, every team) are only read when the student opens the form.
  const showForm = settings.swapRequests && openSwap && !pending;
  const [everyone, teams] = showForm ? await Promise.all([s.list<Member>(C.members), s.list<Team>(C.teams, { orderBy: "name" })]) : [[] as Member[], [] as Team[]];
  const others = everyone.filter((m) => m.teamId && m.teamId !== team.id);
  const recent = swaps.filter((r) => r.status !== "pending").sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
  const canLeave = settings.selfFormation && team.source === "self" && team.trackId == null;
  const room = settings.maxTeamSize - team.memberEmails.length;

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
      <div className="space-y-6">
        <section>
          <SectionTitle title="Members" actions={<Badge>{team.memberEmails.length} of {settings.maxTeamSize}</Badge>} />
          <ul className="bento-bay divide-y divide-line overflow-hidden">
            {mine.map((m) => (
              <li key={m.email} className="flex flex-wrap items-center gap-x-4 gap-y-3 px-4 py-3.5 sm:px-5">
                <Avatar name={m.name} />
                <div className="min-w-[9rem] flex-1">
                  <p className="truncate font-bold">
                    {m.name}
                    {m.email === meEmail ? <span className="ml-2 text-sm font-normal text-muted">you</span> : null}
                  </p>
                  <p className="truncate text-sm text-muted">{[m.regNo, m.branch].filter(Boolean).join(", ") || m.email}</p>
                </div>
                <ActionForm action={setMyRoleAction} className="flex w-full items-center gap-2 sm:w-auto" showStatus={false}>
                  <input type="hidden" name="email" value={m.email} />
                  <label className="sr-only" htmlFor={`role-${m.email}`}>Role of {m.name}</label>
                  <select id={`role-${m.email}`} name="role" defaultValue={team.roles[m.email] ?? ""} className="field h-10 min-w-0 flex-1 text-sm sm:w-48 sm:flex-none">
                    <option value="">No role yet</option>
                    {ROLES.map((r) => (
                      <option key={r.name} value={r.name}>{r.name}</option>
                    ))}
                  </select>
                  <SubmitButton variant="ghost" size="sm" pendingText="Saving">Set</SubmitButton>
                </ActionForm>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-sm leading-relaxed text-muted">Roles can change every week. The mentors ask each person about their own role in the final viva.</p>
        </section>

        <section>
          <SectionTitle title="Roles in a team" />
          <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
            {ROLES.map((r) => (
              <div key={r.name}>
                <dt className="font-bold">{r.name}</dt>
                <dd className="text-sm text-muted">{r.does}</dd>
              </div>
            ))}
          </dl>
        </section>
      </div>

      <div className="space-y-6">
        {settings.selfFormation ? (
          <Panel>
            <h2 className="text-lg">Team code</h2>
            {room > 0 ? (
              <>
                <p className="mt-1 text-sm leading-relaxed text-muted">Share this with a teammate. They type it on the Join screen. {room} more {room === 1 ? "person fits" : "people fit"}.</p>
                <p className="mt-4 rounded-xl border border-line bg-bg2 px-4 py-3 text-center font-mono text-3xl font-bold tracking-[0.3em]">{team.code}</p>
                <div className="mt-3 flex justify-center"><CopyButton text={team.code} label="Copy code" /></div>
              </>
            ) : (
              <p className="mt-1 text-sm text-muted">Your team is full.</p>
            )}
          </Panel>
        ) : null}

        <Panel>
          <h2 className="text-lg">Team name</h2>
          <ActionForm action={renameMyTeamAction} className="mt-3 flex gap-2">
            <label className="sr-only" htmlFor="team-name">Team name</label>
            <input id="team-name" name="name" defaultValue={team.name} required minLength={2} maxLength={40} className="field" />
            <SubmitButton variant="soft" pendingText="Saving">Rename</SubmitButton>
          </ActionForm>
        </Panel>

        {settings.swapRequests ? (
          <Panel>
            <h2 className="text-lg">Ask for a change</h2>
            {pending ? (
              <div className="mt-3 space-y-3">
                <Notice tone="yellow" title={SWAP_STATUS.pending.label}>
                  {pending.kind === "swap" ? `Swap places with ${pending.withName}.` : `Move to ${pending.toTeamName}.`} Reason: {pending.reason}
                </Notice>
                <QuickForm action={cancelSwapAction} fields={{ id: pending.id }} variant="ghost">Cancel my request</QuickForm>
              </div>
            ) : (
              <>
                {recent ? (
                  <Notice tone={SWAP_STATUS[recent.status].tone === "green" ? "green" : SWAP_STATUS[recent.status].tone === "red" ? "red" : "blue"} title={`Last request: ${SWAP_STATUS[recent.status].label.toLowerCase()}`} className="mt-3">
                    {recent.decisionNote || (recent.kind === "swap" ? `Swap with ${recent.withName}.` : `Move to ${recent.toTeamName}.`)}
                  </Notice>
                ) : null}
                <p className="mt-2 text-sm leading-relaxed text-muted">Want to swap with someone, or move to a team with space? The organisers decide.</p>
                {!showForm ? (
                  <Link href="/w/iot/team?tab=team&swap=1" prefetch={false} className="mt-4 inline-flex h-10 items-center rounded-lg bg-blue/15 px-4 text-sm font-bold text-blue-t hover:bg-blue/25">Ask for a change</Link>
                ) : null}
                {showForm ? (
                <ActionForm action={requestSwapAction} className="mt-4 space-y-4" resetOnSuccess>
                  <Field label="What do you want?">
                    <select name="kind" defaultValue="move" className="field">
                      <option value="move">Move to another team</option>
                      <option value="swap">Swap places with someone</option>
                    </select>
                  </Field>
                  <Field label="Team to move to" hint="For a move.">
                    <select name="toTeamId" defaultValue="" className="field">
                      <option value="">Choose a team</option>
                      {teams.filter((t) => t.id !== team.id && t.memberEmails.length < settings.maxTeamSize).map((t) => (
                        <option key={t.id} value={t.id}>{t.name} ({t.memberEmails.length} of {settings.maxTeamSize})</option>
                      ))}
                    </select>
                  </Field>
                  <Field label="Person to swap with" hint="For a swap.">
                    <select name="withEmail" defaultValue="" className="field">
                      <option value="">Choose a person</option>
                      {others.map((m) => (
                        <option key={m.email} value={m.email}>{m.name} ({teams.find((t) => t.id === m.teamId)?.name})</option>
                      ))}
                    </select>
                  </Field>
                  <Field label="Why?">
                    <textarea name="reason" required minLength={3} maxLength={300} rows={3} className="field" placeholder="For example: I want to work with my lab partner." />
                  </Field>
                  <SubmitButton pendingText="Sending">Send request</SubmitButton>
                </ActionForm>
                ) : null}
              </>
            )}
          </Panel>
        ) : null}

        {canLeave ? (
          <Panel>
            <h2 className="text-lg">Leave this team</h2>
            <p className="mt-1 text-sm leading-relaxed text-muted">Only possible before your team picks a track. You can join another team with its code.</p>
            <ActionForm action={leaveTeamAction} className="mt-3">
              <SubmitButton variant="danger" confirm="Leave this team?" pendingText="Leaving">Leave team</SubmitButton>
            </ActionForm>
          </Panel>
        ) : null}
      </div>

      <div className="space-y-6 lg:col-span-2">
        <ReadmeGeneratorPanel trackId={team.trackId} availablePartIds={[...PART_ORDER]} aiAvailable={aiAvailable} />
        <PitchCoachPanel aiAvailable={aiAvailable} />
      </div>
    </div>
  );
}

// ─────────────────────────── tab 2: track and kit ───────────────────────────
async function TrackTab({ team }: { team: Team }) {
  const s = await db();
  const track = getTrack(team.trackId);
  if (!track) return <TrackPicker team={team} />;

  const [kit, ledger] = await Promise.all([s.get<KitDoc>(C.kits, team.id), ledgerFor(s, team.id, 12)]);
  const lines = kitLines(team, kit) ?? [];
  const fam = familyOfTrack(track.id);
  const plan = planForTrack(track.id);
  const rows = plan ? planRows(plan) : [];
  const toCollect = lines.filter((l) => l.status !== "issued").length;

  return (
    <div className="space-y-10">
      <Panel accent={fam.accent}>
        <div className="flex flex-wrap items-center gap-2">
          <TrackChip trackId={track.id} />
          <Badge>{fam.name}</Badge>
        </div>
        <h2 className="mt-3 text-2xl">{track.name}</h2>
        <p className="mt-1 text-muted">{track.tagline}</p>
        <p className="mt-4 max-w-3xl leading-relaxed text-soft">{track.problem}</p>
        <div className="mt-5 grid gap-6 md:grid-cols-2">
          <div>
            <h3 className="font-sans text-base font-bold">What you will build</h3>
            <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-soft marker:text-muted">{track.build.map((b) => <li key={b}>{b}</li>)}</ul>
          </div>
          <div>
            <h3 className="font-sans text-base font-bold">How it is judged</h3>
            <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-soft marker:text-muted">{track.pass.map((b) => <li key={b}>{b}</li>)}</ul>
          </div>
        </div>
        <details className="group mt-5">
          <summary className="cursor-pointer text-sm font-bold text-blue-t">Watch-outs, safety and the world rule</summary>
          <div className="mt-3 grid gap-6 md:grid-cols-2">
            <div>
              <h3 className="font-sans text-base font-bold">Hardware watch-outs</h3>
              <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-soft marker:text-muted">{track.watch.map((b) => <li key={b}>{b}</li>)}</ul>
            </div>
            <div className="space-y-3 text-sm leading-relaxed text-soft">
              <p><span className="font-bold">Works anywhere: </span>{track.global}</p>
              <p><span className="font-bold">Safety: </span>{track.safety}</p>
              {track.note ? <p>{track.note}</p> : null}
            </div>
          </div>
        </details>
      </Panel>

      <section>
        <SectionTitle title="Components required and issued" actions={toCollect > 0 ? <Badge tone="yellow">{toCollect} to collect</Badge> : <Badge tone="green">Kit complete</Badge>}>
          Every team in {fam.name} gets this kit. The lab desk issues it and marks it here.
        </SectionTitle>
        <div className="bento-bay overflow-x-auto">
          <table className="tbl min-w-[34rem]">
            <thead>
              <tr>
                <th>Part</th>
                <th>In your track</th>
                <th>Issued</th>
                <th className="text-right">Status</th>
              </tr>
            </thead>
            <tbody>
              {lines.map((l) => (
                <tr key={l.partId}>
                  <td><Link href={`/w/iot/workzone/${l.partId}`} className="font-bold hover:text-blue-t hover:underline">{PART_NAMES[l.partId]}</Link></td>
                  <td className="text-muted">{l.uses > 0 ? `Used (${l.uses})` : "Optional"}</td>
                  <td><Pips have={l.held} need={l.required} /></td>
                  <td className="text-right">
                    <Badge tone={l.status === "issued" ? "green" : l.status === "partial" ? "yellow" : "neutral"}>{l.status === "issued" ? "Issued" : l.status === "partial" ? "Part issued" : "To collect"}</Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-sm leading-relaxed text-muted">
          Also at the bench, one team at a time:{" "}
          {SHARED_ITEMS.map((p, i) => (
            <span key={p}>
              {i > 0 ? " and " : ""}
              <Link href={`/w/iot/workzone/${p}`} className="font-bold text-soft hover:text-blue-t hover:underline">{PART_NAMES[p]}</Link>
              {(kit?.issued[p] ?? 0) > 0 ? " (with your team now)" : ""}
            </span>
          ))}
          .
        </p>
      </section>

      {plan ? (
        <section>
          <SectionTitle title="Your wiring plan">Each part has its own pins on the ESP32, so nothing in your track clashes. Check each part in the Workzone before you power up.</SectionTitle>
          <div className="grid gap-5 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
            <div className="bento-bay overflow-x-auto">
              <table className="tbl min-w-[26rem]">
                <thead>
                  <tr><th>Part</th><th>Part pin</th><th>ESP32 pin</th></tr>
                </thead>
                <tbody>
                  {rows.map((r, i) => (
                    <tr key={`${r.partId}-${r.pinId}-${i}`}>
                      <td>
                        <Link href={`/w/iot/workzone/${r.partId}`} className="font-bold hover:text-blue-t hover:underline">{r.partLabel}</Link>
                      </td>
                      <td>{r.pinLabel}</td>
                      <td className="font-mono text-[13px] font-bold">{r.board}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="space-y-4">
              <Panel>
                <h3 className="font-sans text-base font-bold">The same plan from the board</h3>
                <ul className="mt-3 space-y-2 text-sm">
                  {boardUsage(plan).map((b) => (
                    <li key={b.board} className="flex gap-3">
                      <span className="w-14 shrink-0 font-mono text-[13px] font-bold">{b.board}</span>
                      <span className="text-muted" title={describeRef(b.board)}>{b.users.map((u) => `${u.partLabel} ${u.pinLabel}`).join(", ")}</span>
                    </li>
                  ))}
                </ul>
              </Panel>
              {plan.notes.map((n) => (
                <Notice key={n} tone="blue">{n}</Notice>
              ))}
            </div>
          </div>
        </section>
      ) : null}

      <section>
        <SectionTitle title="Issue and return log" />
        {ledger.length === 0 ? (
          <Empty title="Nothing issued yet">When the lab desk gives you parts, each one is listed here with the time.</Empty>
        ) : (
          <ul className="bento-bay divide-y divide-line overflow-hidden">
            {ledger.map((e) => (
              <li key={e.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 text-sm sm:px-5">
                <Badge tone={e.type === "issue" ? "blue" : e.type === "return" ? "green" : "red"}>{e.type === "issue" ? "Issued" : e.type === "return" ? "Returned" : e.type === "damaged" ? "Damaged" : "Lost"}</Badge>
                <span className="min-w-0 flex-1 font-bold">{e.qty} x {PART_NAMES[e.partId]}</span>
                <span className="text-muted">{e.byName}, {fmtDateTime(e.at)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

async function TrackPicker({ team }: { team: Team }) {
  const s = await db();
  const board = await trackBoard(s);
  const { settings, nextTeamId, rows } = board;
  const myTurn = settings.trackPickMode === "turns" && nextTeamId === team.id;
  const canPick = settings.trackPickMode === "open" || myTurn;
  const turnName = board.teams.find((t) => t.id === nextTeamId)?.name;

  return (
    <div>
      {settings.trackPickMode === "closed" ? (
        <Notice tone="blue" title="Track picking is not open yet" className="mb-6">The organisers will open it at kickoff. Read the six tracks now, so your team is ready to choose quickly.</Notice>
      ) : settings.trackPickMode === "turns" ? (
        myTurn ? (
          <Notice tone="green" title="It is your team's turn" className="mb-6">Choose one track. Each track has {settings.seatsPerTrack} seats.</Notice>
        ) : (
          <Notice tone="yellow" title="Teams pick in a drawn order" className="mb-6">{turnName ? `It is ${turnName}'s turn now.` : "Your team is not in the order yet."} Your team can pick when it is next.</Notice>
        )
      ) : (
        <Notice tone="green" title="Track picking is open" className="mb-6">Choose one track. Each track has {settings.seatsPerTrack} seats, first come first served.</Notice>
      )}

      {FAMILIES.map((f) => (
        <section key={f.id} className="mb-8">
          <h2 className={cn("text-xl", TONE[f.accent].text)}>{f.name}</h2>
          <p className="mb-3 text-sm text-muted">{f.blurb}</p>
          <div className="grid gap-4 md:grid-cols-2">
            {TRACKS.filter((t) => t.family === f.id).map((t) => {
              const row = rows.find((r) => r.trackId === t.id);
              const taken = row?.taken ?? 0;
              const full = taken >= settings.seatsPerTrack;
              return (
                <Panel key={t.id} accent={f.accent} className="flex flex-col">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-sm font-bold text-muted">Track {t.id}</p>
                      <h3 className="font-sans text-xl font-bold">{t.name}</h3>
                    </div>
                    {full ? <Badge tone="red">Full</Badge> : <Badge tone="green">{settings.seatsPerTrack - taken} of {settings.seatsPerTrack} seats left</Badge>}
                  </div>
                  <p className="mt-2 text-sm leading-relaxed text-soft">{t.tagline}</p>
                  {row && row.teams.length > 0 ? <p className="mt-2 text-sm text-muted">Taken by {row.teams.map((x) => x.name).join(" and ")}.</p> : null}
                  <details className="mt-3">
                    <summary className="cursor-pointer text-sm font-bold text-blue-t">Read the brief</summary>
                    <p className="mt-2 text-sm leading-relaxed text-soft">{t.problem}</p>
                    <h4 className="mt-3 font-sans text-sm font-bold">You will build</h4>
                    <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-soft marker:text-muted">{t.build.map((b) => <li key={b}>{b}</li>)}</ul>
                    <h4 className="mt-3 font-sans text-sm font-bold">It passes when</h4>
                    <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-soft marker:text-muted">{t.pass.map((b) => <li key={b}>{b}</li>)}</ul>
                  </details>
                  <div className="mt-auto pt-4">
                    {canPick && !full ? (
                      <QuickForm action={pickTrackAction} fields={{ trackId: String(t.id) }} variant="primary" size="md" confirm={`Pick Track ${t.id}, ${t.name}, for ${team.name}? Only the organisers can change it later.`} pendingText="Picking" buttonClassName="w-full sm:w-auto">
                        Pick this track
                      </QuickForm>
                    ) : (
                      <p className="flex items-center gap-2 text-sm text-muted"><Lock aria-hidden className="h-4 w-4" />{full ? "No seats left" : "You can pick when picking opens for your team"}</p>
                    )}
                  </div>
                </Panel>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
