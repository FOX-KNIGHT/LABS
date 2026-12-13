import {
  C,
  type ActivityEntry,
  type AttendanceRecord,
  type Doubt,
  type Host,
  type KitDoc,
  type Member,
  type PathProgress,
  type ScanUsage,
  type Submission,
  type SwapRequest,
  type Team,
  type TeamScore,
} from "@/lib/types";
import { ROLES } from "@/content/rubric";
import { ok, Rejected, type ActionResult } from "@/lib/result";
import type { Store } from "@/lib/store";
import { cleanName, cleanText, logTx } from "./common";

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

/** Updates the signed-in participant's editable profile fields (name, regNo, branch) and optional team role. */
export async function updateMyProfile(
  s: Store,
  member: Member,
  input: { name: string; regNo?: string; branch?: string; role?: string },
): Promise<ActionResult> {
  const name = cleanName(input.name, 60);
  if (name.length < 2) throw new Rejected("Enter your full name (at least 2 characters).");
  const regNo = cleanText(input.regNo ?? "", 30);
  const branch = cleanText(input.branch ?? "", 40);
  const role = input.role !== undefined ? cleanText(input.role, 40) : undefined;
  if (role && !ROLES.some((r) => r.name === role)) throw new Rejected("Choose one of the listed team roles.");

  return s.transaction(async (tx) => {
    const cur = await tx.get<Member>(C.members, member.email);
    if (!cur) throw new Rejected("Participant record not found.");
    tx.update(C.members, member.email, { name, regNo, branch });

    if (cur.teamId && role !== undefined) {
      const team = await tx.get<Team>(C.teams, cur.teamId);
      if (team && team.memberEmails.includes(member.email)) {
        const roles = { ...team.roles };
        if (role) roles[member.email] = role;
        else delete roles[member.email];
        tx.update(C.teams, team.id, { roles });
      }
    }
    logTx(tx, { email: member.email, name, role: "member" }, "member.profile.update", `${name} updated their profile`, cur.teamId ?? member.email);
    return ok("Profile saved.");
  });
}

/** Updates an organiser's display name on their Host record. */
export async function updateHostProfile(s: Store, host: Host, input: { name: string }): Promise<ActionResult> {
  const name = cleanName(input.name, 60);
  if (name.length < 2) throw new Rejected("Enter a display name of at least 2 characters.");
  return s.transaction(async (tx) => {
    const cur = await tx.get<Host>(C.hosts, host.email);
    if (!cur) throw new Rejected("Host record not found.");
    tx.update(C.hosts, host.email, { name });
    logTx(tx, { email: host.email, name, role: host.level }, "host.profile.update", `${name} updated host profile`, host.email);
    return ok("Host profile updated.");
  });
}
