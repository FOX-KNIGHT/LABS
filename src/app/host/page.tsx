import Link from "@/components/link";
import { Activity, ArrowRight, ClipboardList, FileDown, Inbox, Megaphone, Package, ShieldCheck, SlidersHorizontal, Trophy, UserCheck, Users, type LucideIcon } from "lucide-react";
import { requireHost } from "@/lib/auth/session";
import { readAiStatus } from "@/lib/domain/ai-usage";
import { computeBriefingFacts } from "@/lib/domain/briefing";
import { eventDay } from "@/lib/domain/day";
import { aiCacheKeys, readAiCache } from "@/lib/ai/cache";
import { DailyBriefingPanel } from "@/components/host/daily-briefing-panel";
import type { DailyBriefingCache } from "@/app/api/ai/daily-briefing/route";
import { aiProvider } from "@/lib/env";
import { can } from "@/lib/permissions";
import { db } from "@/lib/store";
import { hostOverview } from "@/lib/domain/overview";
import { HOST_LEVEL_HELP, HOST_LEVEL_LABEL, type Capability, type PickMode } from "@/lib/types";
import { fmtDate } from "@/content/schedule";
import { QuickForm } from "@/components/forms";
import { setAiOnAction } from "@/actions/host-ops";
import { Badge, Notice, PageTitle, Panel, SectionTitle, Stat, TONE, cn, type Tone } from "@/components/ui";

export const metadata = { title: "Overview" };
export const dynamic = "force-dynamic";

const PICK_LABEL: Record<PickMode, string> = { closed: "Closed", turns: "In turns", open: "Open to all" };

interface Door {
  href: string;
  label: string;
  text: string;
  icon: LucideIcon;
  tone: Tone;
  caps: Capability[];
}

const DOORS: Door[] = [
  { href: "/host/desk", label: "Parts desk", text: "Issue parts to a team and take them back. See who holds what.", icon: Package, tone: "green", caps: ["issue.manage", "stock.view"] },
  { href: "/host/attendance", label: "Attendance", text: "Mark who is present at each session. Students see it in their app.", icon: UserCheck, tone: "green", caps: ["attendance.mark"] },
  { href: "/host/teams", label: "Teams", text: "Rosters, team members, roles and change requests.", icon: Users, tone: "blue", caps: ["teams.view"] },
  { href: "/host/tracks", label: "Tracks and event", text: "Track picking, event dates, milestone windows and switches.", icon: SlidersHorizontal, tone: "yellow", caps: ["tracks.manage"] },
  { href: "/host/doubts", label: "Doubts", text: "Answer the questions teams ask while they build.", icon: Inbox, tone: "red", caps: ["doubts.manage"] },
  { href: "/host/submissions", label: "Submissions", text: "Review the links each team hands in for each milestone.", icon: ClipboardList, tone: "purple", caps: ["submissions.review"] },
  { href: "/host/announcements", label: "Announcements", text: "Post news to everyone or to one track.", icon: Megaphone, tone: "yellow", caps: ["announcements.manage"] },
  { href: "/host/scores", label: "Scoring", text: "Enter marks out of 100 and see the leaderboard.", icon: Trophy, tone: "green", caps: ["scoring.manage"] },
  { href: "/host/reports", label: "Reports", text: "Download rosters, kits, marks and logs as CSV files.", icon: FileDown, tone: "blue", caps: ["reports.view"] },
  { href: "/host/activity", label: "Activity log", text: "Who changed what, and when.", icon: Activity, tone: "neutral", caps: ["activity.view"] },
  { href: "/host/hosts", label: "Hosts and codes", text: "Add hosts, set their level and make invite codes.", icon: ShieldCheck, tone: "red", caps: ["hosts.manage"] },
];

function weekText(week: number | null): string {
  if (week == null) return "Start date not set";
  if (week === 0) return "Not started yet";
  if (week > 4) return "Finished";
  return `Week ${week} of 4`;
}

export default async function HostHome() {
  const { host } = await requireHost();
  const level = host.level;
  const store = await db();
  const [o, aiStatus, briefingFacts, briefingCache] = await Promise.all([
    hostOverview(store),
    readAiStatus(store),
    computeBriefingFacts(store, level),
    readAiCache<DailyBriefingCache>(store, aiCacheKeys.briefing(eventDay())),
  ]);
  const envProvider = (() => {
    try {
      return aiProvider();
    } catch {
      return "off";
    }
  })();
  const aiAvailable = envProvider !== "off" && aiStatus.aiOn;
  const cachedBriefing = briefingCache?.data?.byLevel?.[level] ?? null;
  const regeneratesLeft = Math.max(0, 3 - (briefingCache?.data?.regeneratesUsed ?? 0));
  const isLead = can(level, "hosts.manage");
  const first = host.name.split(" ")[0] || host.name;

  const todo: { n: number; label: string; href: string; tone: Tone }[] = [];
  if (can(level, "doubts.manage") && o.doubtsOpen > 0) todo.push({ n: o.doubtsOpen, label: o.doubtsOpen === 1 ? "doubt is waiting for a reply" : "doubts are waiting for a reply", href: "/host/doubts", tone: "red" });
  if (can(level, "submissions.review") && o.submissionsWaiting > 0) todo.push({ n: o.submissionsWaiting, label: o.submissionsWaiting === 1 ? "submission needs a review" : "submissions need a review", href: "/host/submissions", tone: "purple" });
  if (can(level, "teams.manage") && o.swapsPending > 0) todo.push({ n: o.swapsPending, label: o.swapsPending === 1 ? "team change request is waiting" : "team change requests are waiting", href: "/host/teams?tab=requests", tone: "yellow" });
  if (can(level, "tracks.manage") && o.teamsWithoutTrack > 0) todo.push({ n: o.teamsWithoutTrack, label: o.teamsWithoutTrack === 1 ? "team has no track yet" : "teams have no track yet", href: "/host/tracks", tone: "blue" });
  if (can(level, "teams.manage") && o.unplaced > 0) todo.push({ n: o.unplaced, label: o.unplaced === 1 ? "person is not in a team" : "people are not in a team", href: "/host/teams?tab=people", tone: "blue" });
  if (can(level, "issue.manage") && o.kitsPartial + o.kitsNotStarted > 0) todo.push({ n: o.kitsPartial + o.kitsNotStarted, label: o.kitsPartial + o.kitsNotStarted === 1 ? "team still needs parts" : "teams still need parts", href: "/host/desk", tone: "green" });

  const doors = DOORS.filter((d) => d.caps.some((c) => can(level, c)));

  return (
    <>
      <PageTitle title="Overview" actions={<Badge tone="yellow">{o.settings.editionName}</Badge>}>
        {HOST_LEVEL_LABEL[level]} ({first}): {HOST_LEVEL_HELP[level]}
      </PageTitle>

      <section aria-labelledby="host-live-metrics">
        <h2 id="host-live-metrics" className="mb-3 text-sm font-medium text-muted">
          Event status
        </h2>
        <dl className="plate grid grid-cols-2 divide-y divide-line overflow-hidden rounded-[10px] border border-line bg-paper-2 lg:grid-cols-4 lg:divide-x lg:divide-y-0">
          <div className="p-4">
            <dt className="text-xs font-medium text-muted">Timeline</dt>
            <dd className="font-display mt-1.5 text-2xl font-bold tabular-nums text-fg">{weekText(o.week)}</dd>
            <dd className="mt-1 text-xs text-muted">{o.settings.startDate ? `Week 1 starts ${fmtDate(o.settings.startDate)}` : "Set date under Tracks and event"}</dd>
          </div>
          <div className="border-l border-line border-t-2 border-t-blue p-4 lg:border-l-0">
            <dt className="text-xs font-medium text-muted">Teams</dt>
            <dd className="font-display mt-1.5 text-2xl font-bold tabular-nums text-blue-t">{o.teams}</dd>
            <dd className="mt-1 text-xs tabular-nums text-muted">{o.teamsWithTrack} with a track</dd>
          </div>
          <div className="border-t-2 border-t-green p-4">
            <dt className="text-xs font-medium text-muted">Participants</dt>
            <dd className="font-display mt-1.5 text-2xl font-bold tabular-nums text-green-t">{o.participants}</dd>
            <dd className="mt-1 text-xs text-muted">{o.unplaced > 0 ? `${o.unplaced} not in a team` : "Everyone is in a team"}</dd>
          </div>
          <div className="border-l border-line border-t-2 border-t-yellow p-4 lg:border-l-0">
            <dt className="text-xs font-medium text-muted">Track picking</dt>
            <dd className="font-display mt-1.5 text-2xl font-bold text-yellow-t">{PICK_LABEL[o.settings.trackPickMode]}</dd>
            <dd className="mt-1 text-xs tabular-nums text-muted">{o.settings.seatsPerTrack} teams per track</dd>
          </div>
        </dl>
        {can(level, "issue.manage") || can(level, "stock.view") ? (
          <div className="mt-3 grid grid-cols-3 gap-3">
            <Stat label="Kits complete" value={o.kitsComplete} tone="green" />
            <Stat label="Kits partly issued" value={o.kitsPartial} tone="blue" />
            <Stat label="Kits not started" value={o.kitsNotStarted} />
          </div>
        ) : null}
        <Panel className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <p className="font-sans text-sm font-bold text-fg">Live AI help</p>
              <Badge tone={envProvider === "off" || !aiStatus.aiOn ? "neutral" : "green"}>
                {envProvider === "off" ? "Switched off by server" : aiStatus.aiOn ? `On (${envProvider})` : "Off"}
              </Badge>
            </div>
            <p className="mt-0.5 text-xs tabular-nums text-muted">
              Used today: {aiStatus.siteTotal} of {aiStatus.siteCap} calls across the event.
            </p>
          </div>
          {isLead ? (
            <QuickForm
              action={setAiOnAction}
              fields={{ aiOn: aiStatus.aiOn ? "" : "on" }}
              variant={aiStatus.aiOn ? "soft" : "primary"}
            >
              {aiStatus.aiOn ? "Switch AI off" : "Switch AI on"}
            </QuickForm>
          ) : null}
        </Panel>
        <DailyBriefingPanel
          facts={briefingFacts}
          initialLines={cachedBriefing?.lines ?? null}
          initialGeneratedAt={cachedBriefing?.generatedAt ?? null}
          initialRegeneratesLeft={regeneratesLeft}
          isLead={isLead}
          aiAvailable={aiAvailable}
        />
      </section>

      <SectionTitle title="Needs you now" />
      {todo.length === 0 ? (
        <Notice tone="green" title="Nothing is waiting">
          No open doubts, reviews, or requests for your role. New items show up here and in the sidebar.
        </Notice>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {todo.map((t) => (
            <li key={t.href + t.label}>
              <Link href={t.href} className={cn("group flex h-full items-center gap-4 rounded-xl border bg-paper-2 p-4 transition-colors hover:border-line-strong hover:bg-paper-3", TONE[t.tone].border)}>
                <span className={cn("font-display flex h-11 min-w-11 items-center justify-center rounded-lg border border-line px-2 text-2xl font-bold tabular-nums", TONE[t.tone].soft, TONE[t.tone].text)}>{t.n}</span>
                <span className="min-w-0 flex-1 font-medium leading-snug text-fg">{t.label}</span>
                <ArrowRight aria-hidden className="h-4 w-4 shrink-0 text-muted transition-transform group-hover:translate-x-0.5 group-hover:text-blue-t" />
              </Link>
            </li>
          ))}
        </ul>
      )}

      <SectionTitle title="Desk modules" />
      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {doors.map((d) => (
          <li key={d.href}>
            <Link href={d.href} className="group block h-full">
              <Panel className="h-full transition-colors group-hover:border-line-strong group-hover:bg-paper-3">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <span className={cn("flex h-10 w-10 items-center justify-center rounded-lg border border-line", TONE[d.tone].soft, TONE[d.tone].text)}>
                    <d.icon aria-hidden className="h-5 w-5" />
                  </span>
                  <ArrowRight aria-hidden className="h-4 w-4 text-muted opacity-0 transition-opacity group-hover:text-blue-t group-hover:opacity-100" />
                </div>
                <h3 className="font-sans text-base font-bold text-fg">{d.label}</h3>
                <p className="mt-1 text-sm leading-relaxed text-muted">{d.text}</p>
              </Panel>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
