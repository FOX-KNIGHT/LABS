import { C, HOST_LEVELS, type Actor, type Host, type HostCode, type HostLevel, type Member } from "@/lib/types";
import { newHostCode, normEmail, now } from "@/lib/ids";
import { ok, Rejected, type ActionResult } from "@/lib/result";
import type { Store, Tx } from "@/lib/store";
import { bootstrapLeadEmails } from "@/lib/env";
import { cleanName, cleanText, isEmail, logTx } from "./common";
import type { Person } from "./teams";

const isLevel = (v: string): v is HostLevel => (HOST_LEVELS as readonly string[]).includes(v);

async function activeLeads(tx: Tx): Promise<Host[]> {
  return (await tx.list<Host>(C.hosts)).filter((h) => h.active && h.level === "lead");
}

/** Lead adds a host by email. They are recognised as a host the next time they sign in. */
export async function addHost(s: Store, actor: Actor, input: { email: string; name: string; level: string }): Promise<ActionResult> {
  const email = normEmail(input.email);
  if (!isEmail(email)) throw new Rejected("Enter a valid email address.");
  if (!isLevel(input.level)) throw new Rejected("Choose a host level.");
  const name = cleanName(input.name, 60) || email.split("@")[0];
  return s.transaction(async (tx) => {
    const asMember = await tx.get<Member>(C.members, email);
    if (asMember?.teamId) throw new Rejected(`${asMember.name} is in a team as a participant. Remove them from the team first.`);
    const cur = await tx.get<Host>(C.hosts, email);
    const host: Host = { email, name, level: input.level as HostLevel, active: true, via: "list", addedBy: actor.email, addedAt: cur?.addedAt ?? now() };
    tx.set(C.hosts, email, host);
    logTx(tx, actor, "host.add", `Added ${name} as ${host.level}`, email);
    return ok(`${name} can now sign in as ${host.level}.`);
  });
}

export async function setHostLevel(s: Store, actor: Actor, email: string, level: string): Promise<ActionResult> {
  if (!isLevel(level)) throw new Rejected("Choose a host level.");
  return s.transaction(async (tx) => {
    const h = await tx.get<Host>(C.hosts, email);
    if (!h) throw new Rejected("Host not found.");
    if (h.level === "lead" && level !== "lead" && !bootstrapLeadEmails.includes(email) && (await activeLeads(tx)).filter((x) => x.email !== email).length === 0) {
      throw new Rejected("There must be at least one lead host.");
    }
    if (bootstrapLeadEmails.includes(email) && level !== "lead") throw new Rejected("This person is a lead host set in the server settings.");
    tx.update(C.hosts, email, { level });
    logTx(tx, actor, "host.level", `Changed ${h.name} to ${level}`, email);
    return ok("Level updated.");
  });
}

export async function setHostActive(s: Store, actor: Actor, email: string, active: boolean): Promise<ActionResult> {
  return s.transaction(async (tx) => {
    const h = await tx.get<Host>(C.hosts, email);
    if (!h) throw new Rejected("Host not found.");
    if (!active) {
      if (email === actor.email) throw new Rejected("You cannot switch off your own access.");
      if (bootstrapLeadEmails.includes(email)) throw new Rejected("This person is a lead host set in the server settings.");
      if (h.level === "lead" && (await activeLeads(tx)).filter((x) => x.email !== email).length === 0) throw new Rejected("There must be at least one lead host.");
    }
    tx.update(C.hosts, email, { active });
    logTx(tx, actor, active ? "host.enable" : "host.disable", `${active ? "Re-enabled" : "Switched off"} ${h.name}`, email);
    return ok(active ? "Access restored." : "Access switched off.");
  });
}

export async function createHostCode(s: Store, actor: Actor, input: { level: string; maxUses: number; days: number; note: string }): Promise<ActionResult<{ code: string }>> {
  if (!isLevel(input.level)) throw new Rejected("Choose a host level.");
  const maxUses = Math.min(Math.max(Math.floor(input.maxUses) || 1, 1), 50);
  const days = Math.min(Math.max(Math.floor(input.days) || 7, 1), 60);
  const code = newHostCode();
  const doc: HostCode = {
    code, level: input.level as HostLevel, maxUses, uses: 0, usedBy: [], expiresAt: new Date(Date.now() + days * 86400000).toISOString(), revoked: false,
    note: cleanText(input.note, 80), createdBy: actor.email, createdAt: now(),
  };
  await s.transaction(async (tx) => {
    tx.set(C.hostCodes, code, doc);
    logTx(tx, actor, "hostcode.create", `Created a ${doc.level} invite code (${maxUses} use${maxUses > 1 ? "s" : ""}, ${days} days)`, code);
  });
  return ok("Invite code created.", { code });
}

export async function revokeHostCode(s: Store, actor: Actor, code: string): Promise<ActionResult> {
  await s.transaction(async (tx) => {
    tx.update(C.hostCodes, code, { revoked: true });
    logTx(tx, actor, "hostcode.revoke", "Revoked an invite code", code);
  });
  return ok("Code revoked.");
}

/** Returns null when the code is not a host code. Throws a generic message when it is but cannot be used. */
export async function redeemHostCode(s: Store, person: Person, code: string): Promise<ActionResult<{ level: HostLevel }> | null> {
  return s.transaction(async (tx) => {
    const hc = await tx.get<HostCode>(C.hostCodes, code);
    if (!hc) return null;
    const expired = hc.expiresAt != null && new Date(hc.expiresAt).getTime() < Date.now();
    if (hc.revoked || expired || hc.uses >= hc.maxUses) throw new Rejected("That code is not valid any more.");
    const asMember = await tx.get<Member>(C.members, person.email);
    if (asMember?.teamId) throw new Rejected("This account is in a team as a participant, so it cannot become a host.");
    const host: Host = { email: person.email, name: person.name, level: hc.level, active: true, via: "code", addedBy: hc.createdBy, addedAt: now() };
    tx.set(C.hosts, person.email, host);
    tx.update(C.hostCodes, code, { uses: hc.uses + 1, usedBy: [...hc.usedBy, person.email] });
    logTx(tx, { email: person.email, name: person.name, role: hc.level }, "host.join", `${person.name} joined as ${hc.level} with an invite code`, person.email);
    return ok("Welcome to the host team.", { level: hc.level });
  });
}
