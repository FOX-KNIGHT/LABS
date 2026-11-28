import Link from "@/components/link";
import { AttendanceBoard, type BoardRow } from "@/components/host/attendance-board";
import { Live, liveStart } from "@/components/live";
import { PageTitle, cn } from "@/components/ui";
import { SESSIONS } from "@/content/schedule";
import { requireHost } from "@/lib/auth/session";
import { isSession, suggestedSession } from "@/lib/domain/attendance";
import { db, getSettings } from "@/lib/store";
import { C, type AttendanceRecord, type Member, type Team } from "@/lib/types";

export const metadata = { title: "Attendance" };
export const dynamic = "force-dynamic";

export default async function AttendancePage({ searchParams }: { searchParams: Promise<{ session?: string }> }) {
  await requireHost("attendance.mark");
  const live = await liveStart(["att"]);
  const sp = await searchParams;
  const s = await db();
  const [settings, members, teams] = await Promise.all([getSettings(s), s.list<Member>(C.members), s.list<Team>(C.teams)]);
  // Only the records of the session on screen are read. Reading every session would cost hundreds of reads on each visit.
  const asked = Number(sp.session);
  const guess = suggestedSession(settings.startDate, new Date(), new Set());
  let session = isSession(asked) ? asked : guess;
  // When no session is asked for, the one to show is the suggested one, or the next if the suggested one is already marked.
  // That only needs to know whether it has any marks, so they are counted (one read) instead of read.
  if (!isSession(asked) && (await s.count(C.attendance, { session })) > 0) {
    session = suggestedSession(settings.startDate, new Date(), new Set([guess]));
  }
  const records: AttendanceRecord[] = await s.list<AttendanceRecord>(C.attendance, { where: { session } });
  const def = SESSIONS[session - 1];
  const mine = new Map(records.map((r) => [r.email, r]));
  const teamName = new Map(teams.map((t) => [t.id, t.name]));
  const rows: BoardRow[] = members
    .map((m) => ({ email: m.email, name: m.name, regNo: m.regNo, teamId: m.teamId, teamName: m.teamId ? teamName.get(m.teamId) ?? "No team" : "Not in a team", status: mine.get(m.email)?.status ?? null, by: mine.get(m.email)?.markedBy ?? "", at: mine.get(m.email)?.markedAt ?? "" }))
    .sort((a, b) => a.teamName.localeCompare(b.teamName, "en", { numeric: true }) || a.name.localeCompare(b.name));

  return (
    <>
      <Live live={live} whileTyping />
      <PageTitle eyebrow="Session Register" title="Attendance">Tap a status for each person. It saves straight away, and students see it on their Progress page.</PageTitle>
      <nav aria-label="Sessions" className="-mx-4 mb-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0">
        {SESSIONS.map((x) => (
          <Link
            key={x.n}
            href={`/host/attendance?session=${x.n}`}
            aria-current={x.n === session ? "page" : undefined}
            className={cn(
              "shrink-0 rounded-xl border px-3.5 py-2 text-left shadow-card transition",
              x.n === session ? "border-blue/60 bg-blue/14 ring-1 ring-inset ring-blue/25" : "border-line bg-panel hover:border-blue/40 hover:bg-panel2/60",
            )}
          >
            <span className="block text-sm font-bold">Session {x.n}</span>
            <span className="block text-xs text-muted">Week {x.week}, {x.kind}</span>
            {x.n === session ? <span className="block text-xs text-muted">{records.length ? `${records.length} marked` : "Not marked"}</span> : null}
          </Link>
        ))}
      </nav>
      <p className="mb-4 text-sm text-muted"><span className="font-bold text-soft">Session {session}:</span> {def.title}</p>
      <AttendanceBoard key={session} session={session} rows={rows} />
    </>
  );
}
