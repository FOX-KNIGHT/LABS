import { SESSIONS, currentWeek } from "@/content/schedule";
import { now } from "@/lib/ids";
import { ok, Rejected, type ActionResult } from "@/lib/result";
import type { Store } from "@/lib/store";
import { ATTENDANCE_LABEL, ATTENDANCE_STATUSES, C, type Actor, type AttendanceRecord, type AttendanceStatus, type Member, type Team } from "@/lib/types";
import { logTx } from "./common";

export const attendanceId = (session: number, email: string): string => `${session}__${email}`;
export const isSession = (n: number): boolean => Number.isInteger(n) && n >= 1 && n <= SESSIONS.length;
export const isStatus = (v: string): v is AttendanceStatus => (ATTENDANCE_STATUSES as readonly string[]).includes(v);

function build(session: number, m: Member, status: AttendanceStatus, note: string, actor: Actor): AttendanceRecord {
  return { id: attendanceId(session, m.email), session, email: m.email, name: m.name, teamId: m.teamId, status, note, markedBy: actor.email, markedByName: actor.name, markedAt: now() };
}

/** Mark one person at one session. Status "none" removes the mark (undo). */
export async function markAttendance(s: Store, actor: Actor, input: { session: number; email: string; status: AttendanceStatus | "none"; note?: string }): Promise<ActionResult> {
  if (!isSession(input.session)) throw new Rejected(`Choose a session from 1 to ${SESSIONS.length}.`);
  const email = input.email.trim().toLowerCase();
  return s.transaction(async (tx) => {
    const m = await tx.get<Member>(C.members, email);
    if (!m) throw new Rejected("That person is not on the roster.");
    const id = attendanceId(input.session, email);
    const prev = await tx.get<AttendanceRecord>(C.attendance, id);
    if (input.status === "none") {
      if (prev) {
        tx.delete(C.attendance, id);
        logTx(tx, actor, "attendance.clear", `Cleared the mark for ${m.name}, session ${input.session}`, id);
      }
      return ok("Mark removed.");
    }
    if (!isStatus(input.status)) throw new Rejected("Choose present, late, absent or excused.");
    tx.set(C.attendance, id, build(input.session, m, input.status, (input.note ?? prev?.note ?? "").slice(0, 200), actor));
    logTx(tx, actor, "attendance.mark", `${ATTENDANCE_LABEL[input.status]}: ${m.name}, session ${input.session}`, id);
    return ok(`${m.name}: ${ATTENDANCE_LABEL[input.status].toLowerCase()}.`);
  });
}

/** Mark everyone in a team. With onlyUnmarked, people who already have a mark keep it. */
export async function markTeamAttendance(s: Store, actor: Actor, input: { session: number; teamId: string; status: AttendanceStatus; onlyUnmarked: boolean }): Promise<ActionResult> {
  if (!isSession(input.session)) throw new Rejected(`Choose a session from 1 to ${SESSIONS.length}.`);
  if (!isStatus(input.status)) throw new Rejected("Choose present, late, absent or excused.");
  return s.transaction(async (tx) => {
    const team = await tx.get<Team>(C.teams, input.teamId);
    if (!team) throw new Rejected("Team not found.");
    let n = 0;
    for (const email of team.memberEmails) {
      const m = await tx.get<Member>(C.members, email);
      if (!m) continue;
      const id = attendanceId(input.session, email);
      if (input.onlyUnmarked && (await tx.get<AttendanceRecord>(C.attendance, id))) continue;
      tx.set(C.attendance, id, build(input.session, m, input.status, "", actor));
      n++;
    }
    if (n) logTx(tx, actor, "attendance.team", `${team.name}: ${n} marked ${input.status}, session ${input.session}`, team.id);
    return ok(n ? `${n} ${n === 1 ? "person" : "people"} marked ${ATTENDANCE_LABEL[input.status].toLowerCase()}.` : "Everyone in the team already has a mark.");
  });
}

export async function memberAttendance(s: Store, email: string): Promise<AttendanceRecord[]> {
  return s.list<AttendanceRecord>(C.attendance, { where: { email } });
}

export interface AttendanceSummary {
  present: number;
  late: number;
  absent: number;
  excused: number;
  /** sessions with any mark */
  marked: number;
  /** sessions that count toward the percentage (excused ones do not) */
  counted: number;
  /** present or late, out of counted. Null until one session counts. */
  percent: number | null;
}

/** Present and late both count as attended. Excused sessions leave the percentage out. Unmarked sessions are not counted. */
export function attendanceSummary(records: Pick<AttendanceRecord, "status">[]): AttendanceSummary {
  const n = (st: AttendanceStatus) => records.filter((r) => r.status === st).length;
  const present = n("present");
  const late = n("late");
  const absent = n("absent");
  const excused = n("excused");
  const counted = present + late + absent;
  return { present, late, absent, excused, marked: records.length, counted, percent: counted ? Math.round(((present + late) / counted) * 100) : null };
}

/** The session a helper most likely wants: the first of this week with no marks yet, otherwise the last of this week. */
export function suggestedSession(startDate: string | null | undefined, today: Date, marked: ReadonlySet<number>): number {
  const w = currentWeek(startDate, today);
  if (w == null || w <= 0) return 1;
  if (w >= 5) return SESSIONS.length;
  const first = w * 2 - 1;
  return marked.has(first) ? first + 1 : first;
}

/** Longest run of attended sessions in a row. Excused and unmarked sessions neither add nor break a run. */
export function longestStreak(records: Pick<AttendanceRecord, "session" | "status">[]): number {
  let best = 0;
  let run = 0;
  for (const r of [...records].sort((a, b) => a.session - b.session)) {
    if (r.status === "excused") continue;
    run = r.status === "absent" ? 0 : run + 1;
    best = Math.max(best, run);
  }
  return best;
}
