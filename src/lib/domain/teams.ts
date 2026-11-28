import { C, type Actor, type Host, type Member, type SwapRequest, type Team } from "@/lib/types";
import { bootstrapLeadEmails } from "@/lib/env";
import { newId, newTeamCode, normEmail, now, shuffle } from "@/lib/ids";
import { ok, Rejected, type ActionResult } from "@/lib/result";
import type { Store, Tx } from "@/lib/store";
import { cleanName, cleanText, isEmail, logTx, settingsTx } from "./common";

export interface Person {
  email: string;
  name: string;
  photo?: string;
}

const taken = (teams: Team[], name: string, exceptId?: string) => teams.some((t) => t.id !== exceptId && t.name.toLowerCase() === name.toLowerCase());
const asActor = (p: Person): Actor => ({ email: p.email, name: p.name, role: "member" });

export function newMember(email: string, name: string, teamId: string | null, source: Member["source"], extra: Partial<Member> = {}): Member {
  return { email, name, regNo: "", branch: "", teamId, status: source === "self" ? "active" : "invited", source, createdAt: now(), lastSeenAt: source === "self" ? now() : null, ...extra };
}

function newTeam(name: string, source: Team["source"], createdBy: string, section: Team["section"] = null): Team {
  return { id: newId("t"), name, code: newTeamCode(), memberEmails: [], roles: {}, section, trackId: null, trackPickedAt: null, source, createdBy, createdAt: now() };
}

// ───────────── hosts manage teams ─────────────
export async function createTeam(s: Store, actor: Actor, input: { name: string; section?: "A" | "B" | null }): Promise<ActionResult<{ id: string }>> {
  const name = cleanName(input.name);
  if (name.length < 2) throw new Rejected("Give the team a name of at least 2 characters.");
  return s.transaction(async (tx) => {
    const teams = await tx.list<Team>(C.teams);
    if (taken(teams, name)) throw new Rejected("A team with that name already exists.");
    const t = newTeam(name, "host", actor.email, input.section ?? null);
    tx.set(C.teams, t.id, t);
    logTx(tx, actor, "team.create", `Created team ${name}`, t.id);
    return ok(`Team ${name} created.`, { id: t.id });
  });
}

export async function renameTeam(s: Store, actor: Actor, teamId: string, rawName: string): Promise<ActionResult> {
  const name = cleanName(rawName);
  if (name.length < 2) throw new Rejected("Give the team a name of at least 2 characters.");
  return s.transaction(async (tx) => {
    const team = await tx.get<Team>(C.teams, teamId);
    if (!team) throw new Rejected("Team not found.");
    if (actor.role === "member" && !team.memberEmails.includes(actor.email)) throw new Rejected("That is not your team.");
    const teams = await tx.list<Team>(C.teams);
    if (taken(teams, name, teamId)) throw new Rejected("A team with that name already exists.");
    tx.update(C.teams, teamId, { name });
    logTx(tx, actor, "team.rename", `Renamed ${team.name} to ${name}`, teamId);
    return ok("Team name updated.");
  });
}

export async function setSection(s: Store, actor: Actor, teamId: string, section: "A" | "B" | null): Promise<ActionResult> {
  await s.update(C.teams, teamId, { section });
  return ok("Section updated.");
}

export async function setRole(s: Store, actor: Actor, teamId: string, email: string, role: string): Promise<ActionResult> {
  return s.transaction(async (tx) => {
    const team = await tx.get<Team>(C.teams, teamId);
    if (!team || !team.memberEmails.includes(email)) throw new Rejected("Member not found in that team.");
    if (actor.role === "member" && !team.memberEmails.includes(actor.email)) throw new Rejected("That is not your team.");
    const roles = { ...team.roles };
    if (role) roles[email] = cleanText(role, 40);
    else delete roles[email];
    tx.update(C.teams, teamId, { roles });
    return ok("Role saved.");
  });
}

async function detach(tx: Tx, teams: Team[], email: string): Promise<void> {
  const old = teams.find((t) => t.memberEmails.includes(email));
  if (!old) return;
  const roles = { ...old.roles };
  delete roles[email];
  old.memberEmails = old.memberEmails.filter((e) => e !== email);
  old.roles = roles;
  tx.update(C.teams, old.id, { memberEmails: old.memberEmails, roles });
}

/** Host puts a person in a team. Creates the member record when the email is new. */
export async function addMemberToTeam(s: Store, actor: Actor, input: { email: string; name?: string; teamId: string }): Promise<ActionResult> {
  const email = normEmail(input.email);
  if (!isEmail(email)) throw new Rejected("Enter a valid email address.");
  return s.transaction(async (tx) => {
    const settings = await settingsTx(tx);
    const teams = await tx.list<Team>(C.teams);
    const team = teams.find((t) => t.id === input.teamId);
    if (!team) throw new Rejected("Team not found.");
    if (team.memberEmails.includes(email)) throw new Rejected("They are already in this team.");
    if (team.memberEmails.length >= settings.maxTeamSize) throw new Rejected(`${team.name} already has ${settings.maxTeamSize} members.`);
    let m = await tx.get<Member>(C.members, email);
    if (!m) m = newMember(email, cleanName(input.name ?? "", 60) || email.split("@")[0], null, "roster");
    await detach(tx, teams, email);
    team.memberEmails.push(email);
    tx.update(C.teams, team.id, { memberEmails: team.memberEmails });
    tx.set(C.members, email, { ...m, teamId: team.id });
    logTx(tx, actor, "team.add", `Placed ${m.name} in ${team.name}`, team.id);
    return ok(`${m.name} is now in ${team.name}.`);
  });
}

export async function removeMemberFromTeam(s: Store, actor: Actor, email: string): Promise<ActionResult> {
  return s.transaction(async (tx) => {
    const m = await tx.get<Member>(C.members, email);
    if (!m) throw new Rejected("Member not found.");
    const teams = await tx.list<Team>(C.teams);
    await detach(tx, teams, email);
    tx.update(C.members, email, { teamId: null });
    logTx(tx, actor, "team.remove", `Removed ${m.name} from their team`, email);
    return ok(`${m.name} is now unassigned.`);
  });
}

export async function deleteMember(s: Store, actor: Actor, email: string): Promise<ActionResult> {
  return s.transaction(async (tx) => {
    const m = await tx.get<Member>(C.members, email);
    if (!m) throw new Rejected("Member not found.");
    const teams = await tx.list<Team>(C.teams);
    await detach(tx, teams, email);
    tx.delete(C.members, email);
    logTx(tx, actor, "member.delete", `Removed ${m.name} (${email}) from the roster`, email);
    return ok(`${m.name} was removed from the roster.`);
  });
}

export async function deleteTeam(s: Store, actor: Actor, teamId: string): Promise<ActionResult> {
  return s.transaction(async (tx) => {
    const team = await tx.get<Team>(C.teams, teamId);
    if (!team) throw new Rejected("Team not found.");
    if (team.memberEmails.length > 0) throw new Rejected("Move the members out first.");
    const kit = await tx.get<{ issued: Record<string, number> }>(C.kits, teamId);
    if (kit && Object.values(kit.issued).some((n) => n > 0)) throw new Rejected("This team still holds parts. Return them first.");
    if (team.trackId != null) {
      const slot = await tx.get<{ trackId: number; teamIds: string[] }>(C.slots, String(team.trackId));
      if (slot) tx.set(C.slots, String(team.trackId), { ...slot, teamIds: slot.teamIds.filter((id) => id !== teamId) });
    }
    tx.delete(C.teams, teamId);
    logTx(tx, actor, "team.delete", `Deleted team ${team.name}`, teamId);
    return ok(`Team ${team.name} was deleted.`);
  });
}

/** Deal people without a team into the emptiest teams, then into new balanced teams. */
export async function autoAssign(s: Store, actor: Actor): Promise<ActionResult> {
  return s.transaction(async (tx) => {
    const settings = await settingsTx(tx);
    const max = settings.maxTeamSize;
    const members = await tx.list<Member>(C.members);
    const teams = await tx.list<Team>(C.teams);
    const pool = shuffle(members.filter((m) => !m.teamId));
    if (pool.length === 0) throw new Rejected("Everyone already has a team.");
    const changed = new Set<string>();
    const place = (m: Member, t: Team) => {
      t.memberEmails.push(m.email);
      m.teamId = t.id;
      changed.add(t.id);
      tx.set(C.members, m.email, m);
    };
    while (pool.length) {
      const open = teams.filter((t) => t.memberEmails.length < max).sort((a, b) => a.memberEmails.length - b.memberEmails.length)[0];
      if (!open) break;
      place(pool.shift() as Member, open);
    }
    let created = 0;
    if (pool.length) {
      const k = Math.ceil(pool.length / max);
      let n = teams.length;
      const fresh: Team[] = [];
      for (let i = 0; i < k; i++) {
        let name: string;
        do name = `Team ${++n}`;
        while (taken([...teams, ...fresh], name));
        fresh.push(newTeam(name, "host", actor.email));
      }
      pool.forEach((m, i) => place(m, fresh[i % k]));
      fresh.forEach((t) => teams.push(t));
      created = k;
    }
    for (const t of teams) if (changed.has(t.id)) tx.set(C.teams, t.id, t);
    logTx(tx, actor, "team.autoassign", `Auto-assigned ${members.filter((m) => m.teamId).length ? "unassigned members" : "members"} (${created} new teams)`);
    return ok(`Teams are filled${created ? `, with ${created} new team${created > 1 ? "s" : ""}` : ""}.`);
  });
}

// ───────────── roster import ─────────────
export interface RosterRow {
  name: string;
  email: string;
  regNo?: string;
  branch?: string;
  team?: string;
  section?: string;
}
export interface ImportSummary {
  created: number;
  updated: number;
  teamsCreated: number;
  assigned: number;
  skipped: { row: number; reason: string }[];
}

export async function importRoster(s: Store, actor: Actor, rows: RosterRow[]): Promise<ActionResult<ImportSummary>> {
  if (rows.length === 0) throw new Rejected("The file has no rows.");
  if (rows.length > 300) throw new Rejected("Import at most 300 rows at a time.");
  return s.transaction(async (tx) => {
    const settings = await settingsTx(tx);
    const members = new Map((await tx.list<Member>(C.members)).map((m) => [m.email, m]));
    const teams = await tx.list<Team>(C.teams);
    const byName = new Map(teams.map((t) => [t.name.toLowerCase(), t]));
    const byId = new Map(teams.map((t) => [t.id, t]));
    const hostEmails = new Set([...bootstrapLeadEmails, ...(await tx.list<Host>(C.hosts)).filter((h) => h.active).map((h) => h.email)]);
    const dirtyTeams = new Set<string>();
    const dirtyMembers = new Set<string>();
    const sum: ImportSummary = { created: 0, updated: 0, teamsCreated: 0, assigned: 0, skipped: [] };
    rows.forEach((r, i) => {
      const line = i + 2; // header is line 1
      const email = normEmail(r.email ?? "");
      if (!isEmail(email)) return void sum.skipped.push({ row: line, reason: "Invalid email" });
      if (hostEmails.has(email)) return void sum.skipped.push({ row: line, reason: "This email belongs to a host" });
      const name = cleanName(r.name || email.split("@")[0], 60);
      let m = members.get(email);
      if (m) {
        m = { ...m, name: name || m.name, regNo: cleanText(r.regNo ?? m.regNo, 30), branch: cleanText(r.branch ?? m.branch, 40) };
        sum.updated++;
      } else {
        m = newMember(email, name, null, "roster", { regNo: cleanText(r.regNo ?? "", 30), branch: cleanText(r.branch ?? "", 40) });
        sum.created++;
      }
      members.set(email, m);
      dirtyMembers.add(email);
      const teamName = cleanName(r.team ?? "");
      if (!teamName) return;
      let t = byName.get(teamName.toLowerCase());
      if (!t) {
        t = newTeam(teamName, "host", actor.email);
        byName.set(teamName.toLowerCase(), t);
        byId.set(t.id, t);
        sum.teamsCreated++;
      }
      const sec = (r.section ?? "").trim().toUpperCase();
      if (sec === "A" || sec === "B") {
        t.section = sec;
        dirtyTeams.add(t.id);
      }
      if (m.teamId === t.id) return;
      if (t.memberEmails.length >= settings.maxTeamSize) return void sum.skipped.push({ row: line, reason: `${t.name} is full` });
      if (m.teamId) {
        const old = byId.get(m.teamId);
        if (old) {
          old.memberEmails = old.memberEmails.filter((e) => e !== email);
          delete old.roles[email];
          dirtyTeams.add(old.id);
        }
      }
      t.memberEmails.push(email);
      m.teamId = t.id;
      dirtyTeams.add(t.id);
      sum.assigned++;
    });
    dirtyMembers.forEach((e) => tx.set(C.members, e, members.get(e) as Member));
    dirtyTeams.forEach((id) => tx.set(C.teams, id, byId.get(id) as Team));
    logTx(tx, actor, "roster.import", `Imported roster: ${sum.created} new, ${sum.updated} updated, ${sum.teamsCreated} new teams`);
    return ok(`Roster imported: ${sum.created} new, ${sum.updated} updated.`, sum);
  });
}

// ───────────── students form teams themselves ─────────────
export async function selfCreateTeam(s: Store, person: Person, rawName: string): Promise<ActionResult<{ id: string }>> {
  const name = cleanName(rawName);
  if (name.length < 2) throw new Rejected("Give your team a name of at least 2 characters.");
  return s.transaction(async (tx) => {
    const settings = await settingsTx(tx);
    if (!settings.selfFormation) throw new Rejected("Team creation is closed. Ask the organisers to place you in a team.");
    const existing = await tx.get<Member>(C.members, person.email);
    if (existing?.teamId) throw new Rejected("You are already registered in a team.");
    const teams = await tx.list<Team>(C.teams);
    if (taken(teams, name)) throw new Rejected("A team with that name already exists.");
    const t = newTeam(name, "self", person.email);
    t.memberEmails.push(person.email);
    tx.set(C.teams, t.id, t);
    tx.set(C.members, person.email, existing ? { ...existing, teamId: t.id } : newMember(person.email, person.name, t.id, "self", { photo: person.photo }));
    logTx(tx, asActor(person), "team.create", `${person.name} created team ${name}`, t.id);
    return ok(`Team ${name} created.`, { id: t.id });
  });
}

/** Returns null when no team has this code. */
export async function joinTeamByCode(s: Store, person: Person, code: string): Promise<ActionResult<{ teamId: string }> | null> {
  return s.transaction(async (tx) => {
    const found = await tx.list<Team>(C.teams, { where: { code } });
    const team = found[0];
    if (!team) return null;
    const settings = await settingsTx(tx);
    if (!settings.selfFormation) throw new Rejected("Joining by code is closed. Ask the organisers to place you in a team.");
    const existing = await tx.get<Member>(C.members, person.email);
    if (existing?.teamId) throw new Rejected("You are already registered in a team.");
    if (team.memberEmails.length >= settings.maxTeamSize) throw new Rejected(`${team.name} is full.`);
    tx.update(C.teams, team.id, { memberEmails: [...team.memberEmails, person.email] });
    tx.set(C.members, person.email, existing ? { ...existing, teamId: team.id } : newMember(person.email, person.name, team.id, "self", { photo: person.photo }));
    logTx(tx, asActor(person), "team.join", `${person.name} joined ${team.name} with the team code`, team.id);
    return ok(`You joined ${team.name}.`, { teamId: team.id });
  });
}

export async function leaveTeam(s: Store, member: Member): Promise<ActionResult> {
  return s.transaction(async (tx) => {
    const settings = await settingsTx(tx);
    const team = member.teamId ? await tx.get<Team>(C.teams, member.teamId) : null;
    if (!team) throw new Rejected("You are not in a team.");
    if (team.trackId != null) throw new Rejected("Your team has picked a track. Ask the organisers to move you.");
    if (!settings.selfFormation || team.source !== "self") throw new Rejected("Ask the organisers to move you to another team.");
    const rest = team.memberEmails.filter((e) => e !== member.email);
    const roles = { ...team.roles };
    delete roles[member.email];
    if (rest.length === 0) tx.delete(C.teams, team.id);
    else tx.update(C.teams, team.id, { memberEmails: rest, roles });
    tx.update(C.members, member.email, { teamId: null });
    logTx(tx, asActor(member), "team.leave", `${member.name} left ${team.name}`, team.id);
    return ok("You left the team.");
  });
}

// ───────────── swap and move requests ─────────────
export async function requestSwap(
  s: Store,
  member: Member,
  input: { kind: "swap" | "move"; withEmail?: string; toTeamId?: string; reason: string },
): Promise<ActionResult> {
  const reason = cleanText(input.reason, 300);
  if (reason.length < 3) throw new Rejected("Tell the organisers why you want the change.");
  return s.transaction(async (tx) => {
    const settings = await settingsTx(tx);
    if (!settings.swapRequests) throw new Rejected("Swap requests are closed.");
    const teams = await tx.list<Team>(C.teams);
    const mine = teams.find((t) => t.id === member.teamId);
    if (!mine) throw new Rejected("You are not in a team yet.");
    const open = await tx.list<SwapRequest>(C.swaps, { where: { requester: member.email, status: "pending" } });
    if (open.length) throw new Rejected("You already have a request waiting for the organisers.");
    const r: SwapRequest = {
      id: newId("s"), requester: member.email, requesterName: member.name, teamId: mine.id, teamName: mine.name, kind: input.kind,
      withEmail: null, withName: null, toTeamId: null, toTeamName: null, reason, status: "pending", createdAt: now(), decidedBy: null, decidedAt: null, decisionNote: "",
    };
    if (input.kind === "swap") {
      const other = await tx.get<Member>(C.members, normEmail(input.withEmail ?? ""));
      if (!other || !other.teamId || other.teamId === mine.id) throw new Rejected("Pick a member of a different team.");
      r.withEmail = other.email;
      r.withName = other.name;
    } else {
      const to = teams.find((t) => t.id === input.toTeamId);
      if (!to || to.id === mine.id) throw new Rejected("Pick a different team.");
      if (to.memberEmails.length >= settings.maxTeamSize) throw new Rejected(`${to.name} is full.`);
      r.toTeamId = to.id;
      r.toTeamName = to.name;
    }
    tx.set(C.swaps, r.id, r);
    logTx(tx, asActor(member), "swap.request", `${member.name} asked for a ${input.kind}`, r.id);
    return ok("Request sent. The organisers will decide.");
  });
}

export async function cancelSwap(s: Store, member: Member, id: string): Promise<ActionResult> {
  const r = await s.get<SwapRequest>(C.swaps, id);
  if (!r || r.requester !== member.email || r.status !== "pending") throw new Rejected("That request cannot be cancelled.");
  await s.update(C.swaps, id, { status: "cancelled", decidedAt: now() });
  return ok("Request cancelled.");
}

export async function decideSwap(s: Store, actor: Actor, id: string, approve: boolean, note: string): Promise<ActionResult> {
  return s.transaction(async (tx) => {
    const r = await tx.get<SwapRequest>(C.swaps, id);
    if (!r || r.status !== "pending") throw new Rejected("This request was already decided.");
    const decided = { status: approve ? "approved" : "rejected", decidedBy: actor.email, decidedAt: now(), decisionNote: cleanText(note, 200) };
    if (approve) {
      const settings = await settingsTx(tx);
      const teams = await tx.list<Team>(C.teams);
      const byId = new Map(teams.map((t) => [t.id, t]));
      const move = async (email: string, toId: string) => {
        const m = await tx.get<Member>(C.members, email);
        if (!m) throw new Rejected("A member in this request no longer exists.");
        const from = m.teamId ? byId.get(m.teamId) : undefined;
        const to = byId.get(toId) as Team;
        if (from) {
          from.memberEmails = from.memberEmails.filter((e) => e !== email);
          delete from.roles[email];
        }
        to.memberEmails.push(email);
        tx.set(C.members, email, { ...m, teamId: toId });
      };
      if (r.kind === "move") {
        const to = byId.get(r.toTeamId ?? "");
        if (!to) throw new Rejected("The target team no longer exists.");
        if (to.memberEmails.length >= settings.maxTeamSize) throw new Rejected(`${to.name} is full now.`);
        await move(r.requester, to.id);
      } else {
        const other = await tx.get<Member>(C.members, r.withEmail ?? "");
        const me = await tx.get<Member>(C.members, r.requester);
        if (!other?.teamId || !me?.teamId) throw new Rejected("Both people must still be in teams.");
        const a = me.teamId;
        const b = other.teamId;
        await move(r.requester, b);
        await move(other.email, a);
      }
      for (const t of teams) tx.set(C.teams, t.id, t);
    }
    tx.update(C.swaps, id, decided);
    logTx(tx, actor, approve ? "swap.approve" : "swap.reject", `${approve ? "Approved" : "Rejected"} ${r.requesterName}'s ${r.kind} request`, id);
    return ok(approve ? "Approved. The teams were updated." : "Rejected.");
  });
}
