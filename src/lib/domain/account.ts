import {
  C,
  type ActivityEntry,
  type AttendanceRecord,
  type Doubt,
  type KitDoc,
  type Member,
  type PathProgress,
  type ScanUsage,
  type Submission,
  type SwapRequest,
  type Team,
  type TeamScore,
} from "@/lib/types";
import { ok, Rejected, type ActionResult } from "@/lib/result";
import type { Store } from "@/lib/store";
import { logTx } from "./common";

/** What stays on shared team items (doubts, submissions, the activity log) in place of a person who deleted their account. */
export const FORMER_NAME = "Former member";
export const FORMER_EMAIL = "former.member@aurix.invalid";

const holds = (kit: KitDoc | null) => !!kit && Object.values(kit.issued).some((n) => (n ?? 0) > 0);

/**
 * A participant deletes their own account.
 *
 * Removed: the profile (name, email, registration number, branch, photo), the place in the team, the scan counters,
 * the attendance marks and the viva mark.
 * Kept, with the name replaced by "Former member": what the person wrote in the team's doubts, the submissions the
 * team sent, ticks on the build path, and the organisers' activity log. The text of a doubt or a reply stays with the team.
 *
 * The scrubbing comes first and can safely run twice, so if something fails half-way the person simply tries again.
 */
export async function deleteMyAccount(s: Store, member: Member): Promise<ActionResult> {
  const email = member.email;
  const teamId = member.teamId;
  const name = member.name.trim();
  const scrub = (text: string): string => {
    let out = text.split(email).join(FORMER_EMAIL);
    if (name.length >= 3) out = out.split(name).join(FORMER_NAME);
    return out;
  };

  // 1. names on shared things
  const jobs: Promise<unknown>[] = [];
  if (teamId) {
    for (const d of await s.list<Doubt>(C.doubts, { where: { teamId } })) {
      const mineReplies = d.replies.some((r) => r.by === email);
      if (d.askedBy !== email && !mineReplies) continue;
      jobs.push(
        s.update(C.doubts, d.id, {
          askedBy: d.askedBy === email ? FORMER_EMAIL : d.askedBy,
          askedByName: d.askedBy === email ? FORMER_NAME : d.askedByName,
          replies: d.replies.map((r) => (r.by === email ? { ...r, by: FORMER_EMAIL, byName: FORMER_NAME } : r)),
        }),
      );
    }
    for (const sub of await s.list<Submission>(C.submissions, { where: { teamId } })) {
      if (sub.submittedBy === email) jobs.push(s.update(C.submissions, sub.id, { submittedBy: FORMER_EMAIL }));
    }
    const path = await s.get<PathProgress>(C.pathProgress, teamId);
    if (path && Object.values(path.done).some((d) => d.by === email)) {
      const done = Object.fromEntries(Object.entries(path.done).map(([k, d]) => [k, d.by === email ? { ...d, by: FORMER_EMAIL, byName: FORMER_NAME } : d]));
      jobs.push(s.update(C.pathProgress, teamId, { done }));
    }
  }
  for (const a of await s.list<ActivityEntry>(C.activity, { where: { actor: email } })) {
    jobs.push(s.update(C.activity, a.id, { actor: FORMER_EMAIL, actorName: FORMER_NAME, summary: scrub(a.summary), target: a.target === email ? "" : a.target }));
  }
  const swaps = new Map<string, SwapRequest>();
  for (const r of [...(await s.list<SwapRequest>(C.swaps, { where: { requester: email } })), ...(await s.list<SwapRequest>(C.swaps, { where: { withEmail: email } }))]) swaps.set(r.id, r);
  for (const r of swaps.values()) {
    jobs.push(
      s.update(C.swaps, r.id, {
        requester: r.requester === email ? FORMER_EMAIL : r.requester,
        requesterName: r.requester === email ? FORMER_NAME : r.requesterName,
        withEmail: r.withEmail === email ? FORMER_EMAIL : r.withEmail,
        withName: r.withEmail === email ? FORMER_NAME : r.withName,
        status: r.status === "pending" ? "cancelled" : r.status,
        reason: r.requester === email ? "" : r.reason,
      }),
    );
  }
  await Promise.all(jobs);

  // 2. the profile and everything that is only about this person, together
  return s.transaction(async (tx) => {
    const m = await tx.get<Member>(C.members, email);
    if (!m) throw new Rejected("This account is already deleted.");
    const teams = await tx.list<Team>(C.teams);
    const mine = teams.find((t) => t.memberEmails.includes(email)) ?? null;
    const attendance = await tx.list<AttendanceRecord>(C.attendance, { where: { email } });
    const scans = await tx.list<ScanUsage>(C.scanUsage, { where: { email } });
    const score = mine ? await tx.get<TeamScore>(C.scores, mine.id) : null;
    const kit = mine ? await tx.get<KitDoc>(C.kits, mine.id) : null;

    if (mine) {
      const rest = mine.memberEmails.filter((e) => e !== email);
      const roles = { ...mine.roles };
      delete roles[email];
      // a team nobody belongs to any more goes too, unless it holds a track seat or parts that the organisers still have to sort out
      if (rest.length === 0 && mine.trackId == null && !holds(kit)) tx.delete(C.teams, mine.id);
      else tx.update(C.teams, mine.id, { memberEmails: rest, roles, ...(mine.createdBy === email ? { createdBy: FORMER_EMAIL } : {}) });
      if (score && email in score.viva) {
        const viva = { ...score.viva };
        delete viva[email];
        tx.update(C.scores, mine.id, { viva });
      }
    }
    for (const t of teams) if (t.id !== mine?.id && t.createdBy === email) tx.update(C.teams, t.id, { createdBy: FORMER_EMAIL });
    for (const a of attendance) tx.delete(C.attendance, a.id);
    for (const u of scans) tx.delete(C.scanUsage, u.id);
    tx.delete(C.members, email);
    // nothing in this line names the person
    logTx(tx, { email: FORMER_EMAIL, name: FORMER_NAME, role: "member" }, "member.delete.self", "A participant deleted their own account", mine?.id ?? "");
    return ok("Your account was deleted.");
  });
}
