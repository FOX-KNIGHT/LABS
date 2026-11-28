import { ActionForm, AutoSelect, CopyButton, SubmitButton } from "@/components/forms";
import { Badge, Check, Field, Notice, PageTitle, Panel, SectionTitle, TrackChip } from "@/components/ui";
import { assignTrackAction, drawPickOrderAction, makeEventCodeAction, saveSettingsAction, setJoinModeAction, setPickModeAction, testAiAction } from "@/actions/host-ops";
import { MILESTONES, defaultDue, fmtDate } from "@/content/schedule";
import { TRACKS } from "@/content/tracks";
import { requireHost } from "@/lib/auth/session";
import { trackBoard } from "@/lib/domain/tracks";
import { allowedEmailDomains } from "@/lib/env";
import { formatEventCode } from "@/lib/ids";
import { db } from "@/lib/store";

export const metadata = { title: "Tracks and event" };
export const dynamic = "force-dynamic";

const MODES = [
  { id: "closed", label: "Closed", text: "Nobody can pick yet. Use this before kickoff." },
  { id: "turns", label: "In turns", text: "Teams pick one after another, in the drawn order." },
  { id: "open", label: "Open to all", text: "Any team without a track can pick while seats last." },
] as const;

const JOIN_OPTIONS = [
  { id: "code", label: "Anyone with the event code", text: "Anyone can sign in with Google, then types the event code. Best for most events." },
  { id: "domain", label: "College email accounts", text: "Anyone signing in with an allowed college email can join without a code." },
  { id: "roster", label: "Only people you add", text: "Nobody joins by themselves. Import a roster or add people to teams yourself." },
] as const;

export default async function TracksPage() {
  await requireHost("tracks.manage");
  const s = await db();
  const { rows, settings, teams, nextTeamId } = await trackBoard(s);
  const sorted = [...teams].sort((a, b) => a.name.localeCompare(b.name, "en", { numeric: true }));
  const nameOf = new Map(teams.map((t) => [t.id, t.name]));
  const noTrack = teams.filter((t) => t.trackId == null).length;

  return (
    <>
      <PageTitle eyebrow="Event Controls" title="Tracks and event">Set how teams pick a track, then the event dates and switches. Changes apply to everyone straight away.</PageTitle>

      <SectionTitle title="Joining" id="joining">How people get into this event. People on your roster are always let in.</SectionTitle>
      <Panel>
        <ActionForm action={setJoinModeAction} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            {JOIN_OPTIONS.map((m) => {
              const off = m.id === "domain" && allowedEmailDomains.length === 0;
              return (
                <label key={m.id} className={`flex gap-3 rounded-xl border border-line bg-well/60 p-3.5 transition has-[:checked]:border-blue/60 has-[:checked]:bg-blue/12 has-[:checked]:shadow-sm ${off ? "cursor-not-allowed opacity-60" : "cursor-pointer hover:border-fg/20"}`}>
                  <input type="radio" name="joinMode" value={m.id} disabled={off} defaultChecked={settings.joinMode === m.id} className="mt-1 h-4 w-4 accent-[var(--blue)]" />
                  <span>
                    <span className="block font-bold">{m.label}</span>
                    <span className="block text-sm text-muted">{off ? "Not available: no college email domain is set for this site." : m.id === "domain" ? `${m.text} Allowed: ${allowedEmailDomains.map((d) => `@${d}`).join(", ")}.` : m.text}</span>
                  </span>
                </label>
              );
            })}
          </div>
          <SubmitButton>Save how people join</SubmitButton>
        </ActionForm>

        {settings.joinMode === "code" ? (
          <div className="mt-5 border-t border-line pt-4">
            <p className="font-bold">Event code</p>
            {settings.joinCode ? (
              <div className="mt-2 flex flex-wrap items-center gap-3">
                <p className="rounded-lg border border-line bg-paper-3 px-4 py-2 font-mono text-2xl font-bold tracking-[0.14em] sm:text-3xl" id="event-code">{formatEventCode(settings.joinCode)}</p>
                <CopyButton text={formatEventCode(settings.joinCode)} label="Copy code" />
              </div>
            ) : (
              <p className="mt-1 text-sm text-muted">There is no event code yet. Make one so people can join.</p>
            )}
            <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted">Share it with everyone who is taking part, on the projector or in your group chat. Only hosts can see it here.</p>
            <ActionForm action={makeEventCodeAction} className="mt-3">
              <SubmitButton variant="soft" confirm={settings.joinCode ? "Make a new code? People already in the event stay in, but anyone who has not joined yet will need the new code." : undefined}>
                {settings.joinCode ? "Make a new code" : "Make an event code"}
              </SubmitButton>
            </ActionForm>
          </div>
        ) : null}
      </Panel>

      <SectionTitle title="Track picking" id="picking">{noTrack} {noTrack === 1 ? "team has" : "teams have"} no track yet.</SectionTitle>
      <Panel>
        <ActionForm action={setPickModeAction} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            {MODES.map((m) => (
              <label key={m.id} className="flex cursor-pointer gap-3 rounded-xl border border-line bg-well/60 p-3.5 transition hover:border-fg/20 has-[:checked]:border-blue/60 has-[:checked]:bg-blue/12 has-[:checked]:shadow-sm">
                <input type="radio" name="mode" value={m.id} defaultChecked={settings.trackPickMode === m.id} className="mt-1 h-4 w-4 accent-[var(--blue)]" />
                <span>
                  <span className="block font-bold">{m.label}</span>
                  <span className="block text-sm text-muted">{m.text}</span>
                </span>
              </label>
            ))}
          </div>
          <SubmitButton>Save pick mode</SubmitButton>
        </ActionForm>

        <div className="mt-5 border-t border-line pt-4">
          <p className="font-bold">Pick order</p>
          {settings.pickOrder.length ? (
            <ol className="mt-2 flex flex-wrap gap-2">
              {settings.pickOrder.map((id, i) => (
                <li key={id}>
                  <Badge tone={id === nextTeamId ? "yellow" : "neutral"}>{i + 1}. {nameOf.get(id) ?? id}{id === nextTeamId ? " (next)" : ""}</Badge>
                </li>
              ))}
            </ol>
          ) : (
            <p className="mt-1 text-sm text-muted">Not drawn yet. Draw it at kickoff when you use “In turns”.</p>
          )}
          <ActionForm action={drawPickOrderAction} className="mt-3">
            <SubmitButton variant="soft" confirm={settings.pickOrder.length ? "Draw a new order? The current order will be replaced." : undefined}>{settings.pickOrder.length ? "Draw a new order" : "Draw the pick order"}</SubmitButton>
          </ActionForm>
        </div>
      </Panel>

      <SectionTitle title="Seats" id="seats">Each track has {settings.seatsPerTrack} seats.</SectionTitle>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {rows.map((r) => (
          <Panel key={r.trackId}>
            <div className="flex items-center justify-between gap-2">
              <TrackChip trackId={r.trackId} />
              <Badge tone={r.taken >= r.seats ? "red" : "green"}>{r.taken} of {r.seats} taken</Badge>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {r.teams.length ? r.teams.map((t) => <Badge key={t.id} tone="blue">{t.name}</Badge>) : <span className="text-sm text-muted">No team yet</span>}
            </div>
          </Panel>
        ))}
      </div>

      <SectionTitle title="Set a team's track" id="assign">Use this to place a team yourself or to take it off a track.</SectionTitle>
      <Panel className="divide-y divide-line !p-0">
        {sorted.map((t) => (
          <div key={t.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
            <div>
              <p className="font-bold">{t.name}</p>
              <p className="text-sm text-muted">{t.memberEmails.length} members</p>
            </div>
            <ActionForm action={assignTrackAction} quiet>
              <input type="hidden" name="teamId" value={t.id} />
              <AutoSelect name="trackId" defaultValue={t.trackId ? String(t.trackId) : "none"} label={`Track for ${t.name}`}>
                <option value="none">No track yet</option>
                {TRACKS.map((tr) => (
                  <option key={tr.id} value={tr.id}>Track {tr.id}: {tr.name}</option>
                ))}
              </AutoSelect>
            </ActionForm>
          </div>
        ))}
      </Panel>

      <SectionTitle title="Event settings" id="settings">The dates, limits and switches for this run of the lab.</SectionTitle>
      <ActionForm action={saveSettingsAction} className="space-y-4">
        <Panel>
          <h3 className="mb-3 text-lg">Event</h3>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Event name"><input name="editionName" defaultValue={settings.editionName} maxLength={60} required className="field" /></Field>
            <Field label="Week 1 starts on" hint="The Monday of Week 1. Weeks and default due dates are counted from it."><input type="date" name="startDate" defaultValue={settings.startDate ?? ""} className="field" /></Field>
            <Field label="Teams per track"><input type="number" name="seatsPerTrack" min={1} max={6} defaultValue={settings.seatsPerTrack} required className="field" /></Field>
            <Field label="Largest team size"><input type="number" name="maxTeamSize" min={2} max={8} defaultValue={settings.maxTeamSize} required className="field" /></Field>
            <Field label="Scans per person per day" hint="The part scanner and the wiring photo check share this. 0 means no limit. Hosts are never limited."><input type="number" name="scanLimit" min={0} max={50} defaultValue={settings.scanLimit} className="field" /></Field>
          </div>
        </Panel>
        <Panel>
          <h3 className="mb-3 text-lg">Switches</h3>
          <div className="grid gap-4 sm:grid-cols-2">
            <Check name="selfFormation" label="Members can form teams" help="They create a team and share its invite code." defaultChecked={settings.selfFormation} />
            <Check name="swapRequests" label="Members can ask to swap or move" help="You decide each request on the Teams page." defaultChecked={settings.swapRequests} />
            <Check name="scannerOn" label="Part scanner is on" help="Members point a phone camera at a part to open its guide." defaultChecked={settings.scannerOn} />
            <Check name="scannerLaptop" label="Also allow scanning with a laptop webcam" help="Off by default. Scanning is meant for phones and tablets." defaultChecked={settings.scannerLaptop} />
            <Check name="showLeaderboard" label="Show the leaderboard to members" help="Members see team rankings on their Progress page." defaultChecked={settings.showLeaderboard} />
            <Check name="liveRefresh" label="Update pages by themselves" help="Doubts, announcements and attendance refresh every minute or two while a page is open. Turn it off if the site feels slow." defaultChecked={settings.liveRefresh} />
          </div>
        </Panel>
        <Panel>
          <h3 className="mb-3 text-lg">Checkpoints</h3>
          <div className="divide-y divide-line">
            {MILESTONES.map((m) => {
              const cur = settings.milestones[m.id];
              const def = defaultDue(settings.startDate, m);
              return (
                <div key={m.id} className="grid items-center gap-3 py-3 sm:grid-cols-[1fr_auto_11rem]">
                  <div>
                    <p className="font-bold">{m.code}: {m.title}</p>
                    <p className="text-sm text-muted">Week {m.week}{def ? `. Default due ${fmtDate(def)}.` : "."}</p>
                  </div>
                  <Check name={`open:${m.id}`} label="Open for submissions" defaultChecked={cur.open} />
                  <input type="date" name={`due:${m.id}`} defaultValue={cur.due ?? ""} aria-label={`${m.code} due date`} className="field" />
                </div>
              );
            })}
          </div>
        </Panel>
        <div className="sticky bottom-3 z-10 flex justify-end rounded-2xl border border-line bg-panel/95 p-3 backdrop-blur">
          <SubmitButton size="lg">Save settings</SubmitButton>
        </div>
      </ActionForm>

      <SectionTitle title="Scanner check" id="scanner">Make sure the part scanner can reach its AI service before the first session.</SectionTitle>
      <Panel>
        <ActionForm action={testAiAction} className="flex flex-wrap items-center gap-3">
          <SubmitButton variant="ghost" pendingText="Testing">Test the scanner</SubmitButton>
        </ActionForm>
        <Notice tone="blue" className="mt-4">In demo mode a built-in demo scanner answers, so no key is needed. For a real event, set the AI key in your hosting settings.</Notice>
      </Panel>
    </>
  );
}
