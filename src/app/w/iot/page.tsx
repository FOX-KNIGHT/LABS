import Link from "@/components/link";
import { ArrowRight, Boxes, Cpu, MessageCircleQuestion, ScanLine } from "lucide-react";
import { Live, liveStart } from "@/components/live";
import { requireMember } from "@/lib/auth/session";
import { db, getSettings } from "@/lib/store";
import { C, type Announcement, type KitDoc, type Member, type PathProgress, type Submission, type Team } from "@/lib/types";
import { MILESTONES, WEEKS, currentWeek, defaultDue, fmtDate } from "@/content/schedule";
import { getTrack } from "@/content/tracks";
import { PART_SHORT } from "@/content/part-types";
import { heroPart } from "@/content/hero";
import { kitLines, type KitLine } from "@/lib/domain/kits";
import { nextTurnTeamId } from "@/lib/domain/tracks";
import { getPathProgress, thisWeek } from "@/lib/domain/path";
import { progressSummary } from "@/lib/domain/progress";
import { PartThumb } from "@/components/part-thumb";
import { ProgressCard } from "@/components/progress/progress-card";
import { ThisWeekCard } from "@/components/path/this-week-card";
import { Avatar, Badge, ButtonLink, Eyebrow, Notice, Panel, SectionTitle, TrackChip, cn, fmtDateTime, type Tone } from "@/components/ui";

export const metadata = { title: "Home" };
export const dynamic = "force-dynamic";

const STATUS: Record<string, { label: string; tone: Tone }> = {
  none: { label: "Not started", tone: "neutral" },
  submitted: { label: "Waiting for review", tone: "blue" },
  approved: { label: "Approved", tone: "green" },
  changes: { label: "Changes needed", tone: "yellow" },
};

const DOT: Record<KitLine["status"], string> = { issued: "bg-green", partial: "bg-yellow", pending: "bg-muted/50" };

export default async function WorkshopHome() {
  const id = await requireMember();
  const { member, team } = id;
  const live = await liveStart(team ? ["ann", `t:${team.id}`] : ["ann"]);
  const s = await db();
  const settings = await getSettings(s);
  const week = currentWeek(settings.startDate);

  // Every team is only needed to say whose turn it is to pick a track.
  const needsTurnOrder = !!team && team.trackId == null && settings.trackPickMode === "turns";
  // Only five announcements are shown: the pinned ones first, then the newest. So the newest few and the pinned ones are read,
  // not every announcement ever posted.
  const [recent, pinned, subs, kit, teams, mates, pathProgress, summary] = await Promise.all([
    s.list<Announcement>(C.announcements, { orderBy: "createdAt", dir: "desc", limit: 10 }),
    s.list<Announcement>(C.announcements, { where: { pinned: true } }),
    team ? s.list<Submission>(C.submissions, { where: { teamId: team.id } }) : Promise.resolve([] as Submission[]),
    team ? s.get<KitDoc>(C.kits, team.id) : Promise.resolve(null),
    needsTurnOrder ? s.list<Team>(C.teams) : Promise.resolve([] as Team[]),
    team ? Promise.all(team.memberEmails.map((e) => s.get<Member>(C.members, e))) : Promise.resolve([] as (Member | null)[]),
    team ? getPathProgress(s, team.id) : Promise.resolve(null as PathProgress | null),
    progressSummary(s, member, team),
  ]);
  const nameOf = (email: string) => mates.find((m) => m?.email === email)?.name ?? email.split("@")[0];
  const announcements = [...recent, ...pinned.filter((p) => !recent.some((r) => r.id === p.id))];
  const visible = announcements
    .filter((a) => a.trackId == null || a.trackId === team?.trackId)
    .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.createdAt.localeCompare(a.createdAt))
    .slice(0, 5);
  const subOf = (m: string) => subs.find((x) => x.milestoneId === m);
  const lines = team ? kitLines(team, kit) : null;
  const missing = lines ? lines.filter((l) => l.status !== "issued").length : 0;
  const track = getTrack(team?.trackId);
  const hero = heroPart(team?.trackId);
  const weekCard = team?.trackId != null ? thisWeek(team.trackId, pathProgress, week) : null;
  const first = member.name.split(" ")[0];

  // the one thing to do next
  let next: { title: string; text: string; href: string; cta: string; tone: Tone };
  if (!team) {
    next = { title: "Find your team", text: "You are not in a team yet. Join with a code, start a team, or wait for the organisers to place you.", href: "/join", cta: "Find a team", tone: "yellow" };
  } else if (!track) {
    const turn = settings.trackPickMode === "turns" ? nextTurnTeamId(settings, teams) : null;
    if (settings.trackPickMode === "closed") next = { title: "Track picking opens soon", text: "The organisers will open it at kickoff. Meanwhile, look through the six tracks and the parts in the Workzone.", href: "/w/iot/team?tab=track", cta: "See the tracks", tone: "blue" };
    else if (settings.trackPickMode === "turns" && turn !== team.id) next = { title: "Waiting for your turn", text: `Teams pick in a drawn order. It is ${teams.find((t) => t.id === turn)?.name ?? "another team"}'s turn now.`, href: "/w/iot/team?tab=track", cta: "See the tracks", tone: "blue" };
    else next = { title: "Pick your track", text: "It is your team's turn. Each track has two seats, and they go first come, first served.", href: "/w/iot/team?tab=track", cta: "Choose a track", tone: "green" };
  } else if (missing > 0) {
    next = { title: "Collect your kit at the lab desk", text: `${missing} of ${lines?.length} kit items still to collect. Show your team name at the desk.`, href: "/w/iot/team?tab=track", cta: "See what to collect", tone: "yellow" };
  } else {
    const open = MILESTONES.find((m) => settings.milestones[m.id]?.open && subOf(m.id)?.status !== "approved" && subOf(m.id)?.status !== "submitted");
    next = open
      ? { title: `Submit ${open.code}: ${open.title}`, text: subOf(open.id)?.status === "changes" ? "A mentor asked for changes. Read the feedback and send it again." : open.goal, href: "/w/iot/submission", cta: "Go to submissions", tone: "blue" }
      : { title: "You are all caught up", text: "Everything open is submitted. Use the time to test, document and prepare for Demo Day.", href: "/w/iot/workzone", cta: "Open the Workzone", tone: "green" };
  }

  const tile = "plate group flex items-center gap-3.5 rounded-[10px] border border-line bg-paper-2 p-4 transition-colors hover:border-line-strong hover:bg-paper-3";

  return (
    <>
      <Live live={live} />
      <section className="mb-10 grid items-center gap-8 border-b border-line pb-10 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:gap-12">
        <div>
          <p className="mb-2 text-sm font-medium text-blue-t">
            {team ? team.name : "Participant workspace"}
            {week && week >= 1 && week <= 4 ? `, Week ${week} of 4` : ""}
          </p>
          <h1 className="text-[2.4rem] leading-[1.05] sm:text-5xl">Hi {first}</h1>
          <p className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 text-base text-muted">
            <span>
              {team ? team.name : "No team yet"}
              {week && week >= 1 && week <= 4 ? `, week ${week} of 4: ${WEEKS[week - 1].name}.` : settings.startDate ? `. The workshop starts on ${fmtDate(settings.startDate)}.` : "."}
            </span>
            {team?.trackId != null ? <TrackChip trackId={team.trackId} /> : null}
          </p>
          <Panel tone={next.tone} accent={next.tone} className="mt-6 sm:p-6">
            <h2 className="text-xl">{next.title}</h2>
            <p className="mt-2 max-w-xl leading-relaxed text-soft">{next.text}</p>
            <div className="mt-5">
              <ButtonLink href={next.href} size="md">
                {next.cta}
                <ArrowRight aria-hidden className="h-4 w-4" />
              </ButtonLink>
            </div>
          </Panel>
        </div>

        <figure className="hidden sm:block">
          <Link href={`/w/iot/workzone/${hero}`} className="stage ticks plate group relative block aspect-[5/4] overflow-hidden rounded-[10px] border border-line" aria-label={`Open the 3D guide for the ${PART_SHORT[hero]}`}>
            <PartThumb partId={hero} priority className="absolute inset-0 p-8" />
          </Link>
          <figcaption className="mt-2.5 flex items-center justify-between gap-3 text-sm">
            <span className="font-medium text-fg">{PART_SHORT[hero]}</span>
            <Link href={`/w/iot/workzone/${hero}`} className="text-blue-t hover:underline">
              Open 3D guide and pinout
            </Link>
          </figcaption>
        </figure>
      </section>

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-8">
          <div className="grid gap-3 sm:grid-cols-3">
            <Link href="/w/iot/workzone" className={tile}>
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-line bg-paper-3 text-blue-t">
                <ScanLine aria-hidden className="touch-only h-5 w-5" />
                <Boxes aria-hidden className="fine-only h-5 w-5" />
              </span>
              <span className="min-w-0">
                <span className="block truncate font-medium text-fg">
                  <span className="touch-only">Scan a part</span>
                  <span className="fine-only">3D parts library</span>
                </span>
                <span className="block truncate text-xs text-muted">
                  <span className="touch-only">Identify and check wiring</span>
                  <span className="fine-only">Pinouts and starter code</span>
                </span>
              </span>
            </Link>
            <Link href={team?.trackId ? `/w/iot/workzone/bench?track=${team.trackId}` : "/w/iot/workzone/bench"} className={tile}>
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-line bg-paper-3 text-green-t">
                <Cpu aria-hidden className="h-5 w-5" />
              </span>
              <span className="min-w-0">
                <span className="block truncate font-medium text-fg">3D system bench</span>
                <span className="block truncate text-xs text-muted">Connect full kit in 3D</span>
              </span>
            </Link>
            <Link href="/w/iot/doubts" className={tile}>
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-line bg-paper-3 text-yellow-t">
                <MessageCircleQuestion aria-hidden className="h-5 w-5" />
              </span>
              <span className="min-w-0">
                <span className="block truncate font-medium text-fg">Ask a doubt</span>
                <span className="block truncate text-xs text-muted">Mentor support desk</span>
              </span>
            </Link>
          </div>

          <Link href="/sih-27" className="bento-bay plate flex flex-wrap items-center justify-between gap-3 border-t-2 border-t-blue p-4 transition-colors hover:border-line-strong hover:bg-paper-3">
            <div className="min-w-0">
              <p className="text-xs font-medium text-blue-t">SIH&apos;27 plan</p>
              <p className="mt-0.5 text-sm font-bold text-fg">See how the six workshop tracks scale into eight SIH 2027 builds</p>
              <p className="mt-0.5 text-xs text-muted">Shared Tier 0-3 hardware specs, LoRa 865-868 MHz rules, team splits, and staged BOM budget</p>
            </div>
            <span className="inline-flex items-center gap-1 text-sm font-medium text-blue-t">
              Open plan
              <ArrowRight aria-hidden className="h-4 w-4" />
            </span>
          </Link>

          {weekCard ? <ThisWeekCard data={weekCard} /> : null}

          {lines && lines.length > 0 ? (
            <section aria-labelledby="home-kit">
              <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
                <div>
                  <h2 id="home-kit" className="text-xl sm:text-2xl">
                    Your kit
                  </h2>
                  <p className="mt-1 text-sm text-muted">{missing > 0 ? `${lines.length - missing} of ${lines.length} items collected.` : "Everything is collected."}</p>
                </div>
                <Link href="/w/iot/team?tab=track" className="text-sm font-medium text-blue-t hover:underline">
                  See what to collect
                </Link>
              </div>
              <ul className="-mx-4 flex snap-x scroll-px-4 gap-3 overflow-x-auto px-4 pb-8 sm:mx-0 sm:grid sm:grid-cols-3 sm:overflow-visible sm:px-0 sm:pb-0">
                {lines.slice(0, 6).map((l) => (
                  <li key={l.partId} className="w-36 shrink-0 snap-start sm:w-auto">
                    <Link href={`/w/iot/workzone/${l.partId}`} className="group block overflow-hidden rounded-xl border border-line bg-paper-2 transition-colors hover:border-line-strong hover:bg-paper-3">
                      <span className="stage relative block aspect-square border-b border-line p-3">
                        <PartThumb partId={l.partId} />
                        <span aria-hidden className={cn("absolute right-2.5 top-2.5 h-2.5 w-2.5 rounded-full border border-paper", DOT[l.status])} />
                      </span>
                      <span className="block p-3">
                        <span className="block text-sm font-medium leading-snug text-fg">{PART_SHORT[l.partId]}</span>
                        <span className="block text-xs text-muted">
                          {l.held} of {l.required} collected
                        </span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          <section aria-labelledby="home-checkpoints">
            <h2 id="home-checkpoints" className="mb-4 text-xl sm:text-2xl">
              Checkpoints
            </h2>
            <ol className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-paper-2">
              {MILESTONES.map((m) => {
                const sub = subOf(m.id);
                const st = STATUS[sub?.status ?? "none"];
                const due = settings.milestones[m.id]?.due ?? defaultDue(settings.startDate, m);
                const open = settings.milestones[m.id]?.open;
                return (
                  <li key={m.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-4 sm:px-5">
                    <span className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-sm font-black", week === m.week ? "bg-blue text-white" : "bg-fg/8 text-soft")}>{m.code}</span>
                    <div className="min-w-0 flex-1">
                      <p className="font-bold">{m.title}</p>
                      <p className="text-sm text-muted">Week {m.week}{due ? `, due ${fmtDate(due)}` : ""}</p>
                    </div>
                    {open ? <Badge tone={st.tone}>{st.label}</Badge> : <Badge>Not open yet</Badge>}
                  </li>
                );
              })}
            </ol>
          </section>
        </div>

        <aside className="min-w-0 space-y-8">
          <ProgressCard summary={summary} />

          <Panel>
            <h2 className="text-xl">Your team</h2>
            {team ? (
              <>
                <ul className="mt-4 space-y-3">
                  {team.memberEmails.map((e) => (
                    <li key={e} className="flex items-center gap-3 text-sm">
                      <Avatar name={nameOf(e)} size={34} />
                      <span className="min-w-0 flex-1 truncate font-bold">{e === member.email ? `${nameOf(e)} (you)` : nameOf(e)}</span>
                      <span className="text-muted">{team.roles[e] ?? ""}</span>
                    </li>
                  ))}
                </ul>
                <Link href="/w/iot/team" className="mt-4 inline-flex min-h-11 items-center text-sm font-bold text-blue-t hover:underline">Open team page</Link>
              </>
            ) : (
              <p className="mt-2 text-sm text-muted">You will see your team here once you are placed in one.</p>
            )}
          </Panel>

          <section>
            <h2 className="mb-4 text-xl">Announcements</h2>
            {visible.length === 0 ? (
              <p className="bento-bay border-dashed px-4 py-8 text-center text-sm text-muted">Nothing yet. Organisers post updates here.</p>
            ) : (
              <ul className="space-y-3">
                {visible.map((a) => (
                  <li key={a.id}>
                    <Notice tone={a.pinned ? "yellow" : "blue"} title={a.title}>
                      <p className="whitespace-pre-line">{a.body}</p>
                      <p className="mt-2 text-xs text-muted">
                        {a.createdByName}, {fmtDateTime(a.createdAt)}
                        {a.trackId ? `, Track ${a.trackId} only` : ""}
                        {a.pinned ? ", pinned" : ""}
                      </p>
                    </Notice>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </aside>
      </div>
    </>
  );
}
