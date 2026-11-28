"use server";

import { actionHost, actorOf } from "@/lib/auth/session";
import { fail, guard, type FormState } from "@/lib/result";
import { db } from "@/lib/store";
import { isStatus, markAttendance, markTeamAttendance } from "@/lib/domain/attendance";
import { announce, flag, int, str } from "./util";

/** Other hosts who have the board open are told, so their boards catch up. */
async function marked<T extends FormState>(r: T): Promise<T> {
  if (r?.ok) await announce({ keys: ["att"] });
  return r;
}

// These actions do not refresh the whole layout: the attendance board keeps its own state, so a tap feels instant.
export async function markAttendanceAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const session = int(fd, "session");
  const status = str(fd, "status", 10);
  if (session == null) return fail("Choose a session.");
  if (status !== "none" && !isStatus(status)) return fail("Choose present, late, absent or excused.");
  return guard(async () => {
    const id = await actionHost("attendance.mark");
    return markAttendance(await db(), actorOf(id), { session, email: str(fd, "email", 120), status: status as never });
  }).then(marked);
}

export async function markTeamAttendanceAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const session = int(fd, "session");
  const status = str(fd, "status", 10);
  if (session == null) return fail("Choose a session.");
  if (!isStatus(status)) return fail("Choose present, late, absent or excused.");
  return guard(async () => {
    const id = await actionHost("attendance.mark");
    return markTeamAttendance(await db(), actorOf(id), { session, teamId: str(fd, "teamId", 40), status, onlyUnmarked: flag(fd, "onlyUnmarked") });
  }).then(marked);
}
