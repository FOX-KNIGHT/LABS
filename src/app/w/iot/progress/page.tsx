import Link from "@/components/link";
import { CalendarCheck, CircleCheck, Flag, Flame, MessageCircleQuestion, Package, Route, Send, Users, type LucideIcon } from "lucide-react";
import { Badge, Empty, PageTitle, Panel, SectionTitle, Tabs, TONE, TrackChip, cn, type Tone } from "@/components/ui";
import { BADGES, type BadgeIcon } from "@/content/badges";
import { PART_IDS, PART_SHORT } from "@/content/part-types";
import { SESSIONS, WEEKS, currentWeek } from "@/content/schedule";
import { requireMember } from "@/lib/auth/session";
import { attendanceSummary } from "@/lib/domain/attendance";
import { earnedBadges, loadBadgeInputs } from "@/lib/domain/badges";
import { getPathProgress } from "@/lib/domain/path";
import { leaderboard } from "@/lib/domain/work";
import { db, getSettings } from "@/lib/store";
import { ATTENDANCE_LABEL, C, type AttendanceStatus, type Team, type TeamScore } from "@/lib/types";

export const metadata = { title: "Progress" };
export const dynamic = "force-dynamic";

const ICONS: Record<BadgeIcon, LucideIcon> = { users: Users, flag: Flag, package: Package, help: MessageCircleQuestion, check: CircleCheck, send: Send, calendar: CalendarCheck, flame: Flame, route: Route };
const TABS = ["attendance", "quizzes", "badges", "rankings"] as const;
type Tab = (typeof TABS)[number];
const STATUS_TONE: Record<AttendanceStatus, Tone> = { present: "green", late: "yellow", absent: "red", excused: "blue" };
const day = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" }) : "");

function Ring({ percent }: { percent: number | null }) {
  const r = 52;
  const c = 2 * Math.PI * r;
  const p = percent ?? 0;
  const stroke = percent == null ? "var(--line)" : percent >= 80 ? "var(--green)" : percent >= 60 ? "var(--yellow)" : "var(--red)";
  return (
    <div className="relative h-36 w-36 shrink-0">
      <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90" aria-hidden>
        <circle cx="60" cy="60" r={r} fill="none" stroke="var(--line)" strokeWidth="10" />
        <circle cx="60" cy="60" r={r} fill="none" stroke={stroke} strokeWidth="10" strokeLinecap="round" strokeDasharray={`${(c * p) / 100} ${c}`} />
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">
        <div>
          <p className="font-display text-3xl font-bold tabular-nums">{percent == null ? "-" : `${percent}%`}</p>
          <p className="text-xs font-bold text-muted">attended</p>
        </div>
      </div>
    </div>
  );
}

export default async function ProgressPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const id = await requireMember();
  const q = await searchParams;
  const tab: Tab = (TABS as readonly string[]).includes(q.tab ?? "") ? (q.tab as Tab) : "attendance";
  const s = await db();
  const [settings, inputs, pathProg] = await Promise.all([
    getSettings(s),
    loadBadgeInputs(s, id.member, id.team),
    id.team ? getPathProgress(s, id.team.id) : Promise.resolve(null),
  ]);
  const quizMap = pathProg?.quizzes ?? {};
  const quizzesDone = Object.keys(quizMap).length;
  const earned = earnedBadges(inputs);
  const sum = attendanceSummary(inputs.attendance);
  const byS = new Map(inputs.attendance.map((r) => [r.session, r]));
  const week = currentWeek(settings.startDate);

  return (
    <>
      <PageTitle eyebrow="Telemetry & Badges" title="Progress">Your attendance, the badges you have earned and, when your hosts publish them, the team rankings.</PageTitle>
      <Tabs
        base="/w/iot/progress"
        current={tab}
        tabs={[
          { id: "attendance", label: "Attendance" },
          { id: "quizzes", label: "Quizzes", count: quizzesDone },
          { id: "badges", label: "Badges", count: earned.size },
          { id: "rankings", label: "Rankings" },
        ]}
      />

      {tab === "attendance" ? (
        <>
          <Panel className="flex flex-col items-center gap-5 sm:flex-row sm:items-center">
            <Ring percent={sum.percent} />
            <div className="text-center sm:text-left">
              <p className="font-display text-2xl font-bold">{sum.counted ? `${sum.present + sum.late} of ${sum.counted} sessions` : "No sessions marked yet"}</p>
              <p className="mt-1 text-muted">
                {sum.counted ? `${sum.present} present, ${sum.late} late, ${sum.absent} absent${sum.excused ? `, ${sum.excused} excused` : ""}.` : "Your hosts mark attendance at each session. It shows up here the same day."}
              </p>
              <p className="mt-3 max-w-xl text-sm leading-relaxed text-muted">Present and late both count as attended. Excused sessions are left out of your percentage. Sessions that have not been marked are not counted.</p>
            </div>
          </Panel>
          {WEEKS.map((w) => (
            <section key={w.week}>
              <SectionTitle title={`Week ${w.week}: ${w.name}`} />
              <div className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-2">
                {SESSIONS.filter((x) => x.week === w.week).map((x) => {
                  const rec = byS.get(x.n);
                  const future = !rec && week != null && week < x.week;
                  return (
                    <Panel key={x.n} className="flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-bold">Session {x.n} <span className="font-normal text-muted">{x.kind}</span></p>
                        <p className="truncate text-sm text-muted">{x.title}</p>
                      </div>
                      {rec ? <Badge tone={STATUS_TONE[rec.status]}>{ATTENDANCE_LABEL[rec.status]}</Badge> : <Badge>{future ? "Coming up" : "Not marked yet"}</Badge>}
                    </Panel>
                  );
                })}
              </div>
            </section>
          ))}
        </>
      ) : null}

      {tab === "quizzes" ? (
        <>
          <p className="mb-4 text-muted">
            {quizzesDone} of {PART_IDS.length} part concept checks completed by your team. Quizzes are marked on your device and saved once per part.
          </p>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {PART_IDS.map((pid) => {
              const entry = quizMap[pid];
              return (
                <Link key={pid} href={`/w/iot/workzone/${pid}`} className="block transition-transform hover:-translate-y-0.5">
                  <Panel className="flex items-center justify-between gap-3">
                    <span className="font-bold text-fg">{PART_SHORT[pid]}</span>
                    {entry ? (
                      <Badge tone={entry.score === entry.total ? "green" : "blue"}>
                        {entry.score}/{entry.total}
                      </Badge>
                    ) : (
                      <Badge tone="neutral">Not taken</Badge>
                    )}
                  </Panel>
                </Link>
              );
            })}
          </div>
        </>
      ) : null}

      {tab === "badges" ? (
        <>
          <p className="mb-4 text-muted">{earned.size} of {BADGES.length} earned. Team badges come from what your whole team does.</p>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {BADGES.map((b) => {
              const has = earned.has(b.id);
              const Icon = ICONS[b.icon];
              return (
                <Panel key={b.id} className={cn("flex items-start gap-3", !has && "opacity-70")}>
                  <span className={cn("grid h-12 w-12 shrink-0 place-items-center rounded-xl border border-line", has ? cn(TONE[b.tone].soft, TONE[b.tone].text) : "bg-paper-3 text-muted")}>
                    <Icon aria-hidden className="h-6 w-6" />
                  </span>
                  <div className="min-w-0">
                    <p className="font-bold">{b.name}</p>
                    <p className="text-sm text-muted">{has ? (earned.get(b.id) ? `Earned ${day(earned.get(b.id) ?? null)}` : "Earned") : b.how}</p>
                  </div>
                </Panel>
              );
            })}
          </div>
        </>
      ) : null}

      {tab === "rankings" ? await Rankings({ show: settings.showLeaderboard, teamId: id.team?.id ?? null }) : null}
    </>
  );
}

async function Rankings({ show, teamId }: { show: boolean; teamId: string | null }) {
  if (!show) return <Empty title="Rankings are not published yet">Your hosts will switch them on after the first marks are in. Check back later.</Empty>;
  const s = await db();
  const rows = leaderboard(await s.list<Team>(C.teams), await s.list<TeamScore>(C.scores)).filter((r) => r.scored);
  if (!rows.length) return <Empty title="No marks yet">Rankings appear here as soon as your hosts enter the first marks.</Empty>;
  const podium = [rows[1], rows[0], rows[2]].filter(Boolean);
  const heights = ["h-24", "h-32", "h-20"];
  const places = [2, 1, 3];
  return (
    <>
      <div className="mx-auto mb-6 grid max-w-xl grid-cols-3 items-end gap-3">
        {podium.map((r, i) => {
          const place = rows.length >= 3 ? places[i] : rows.indexOf(r) + 1;
          return (
            <div key={r.teamId} className="text-center">
              <p className={cn("truncate text-sm font-bold", r.teamId === teamId && "text-blue-t")}>{r.teamName}</p>
              <p className="text-xs text-muted tabular-nums">{r.total} marks</p>
              <div className={cn("plate mt-2 grid place-items-center rounded-t-xl border border-b-0 font-display text-3xl font-bold", rows.length >= 3 ? heights[i] : "h-24", place === 1 ? "border-yellow/40 bg-yellow/25 text-yellow-t" : place === 2 ? "border-blue/35 bg-blue/18 text-blue-t" : "border-red/35 bg-red/18 text-red-t")}>{place}</div>
            </div>
          );
        })}
      </div>
      <Panel className="divide-y divide-line !p-0">
        {rows.map((r, i) => (
          <div key={r.teamId} className={cn("flex items-center gap-3 px-4 py-3", r.teamId === teamId && "bg-blue/10")}>
            <span className="w-8 text-center font-bold tabular-nums text-muted">{i + 1}</span>
            <span className="min-w-0 flex-1 truncate font-bold">{r.teamName}{r.teamId === teamId ? " (your team)" : ""}</span>
            {r.trackId ? <TrackChip trackId={r.trackId} full={false} /> : null}
            <span className="w-16 text-right font-bold tabular-nums">{r.total}</span>
          </div>
        ))}
      </Panel>
    </>
  );
}
