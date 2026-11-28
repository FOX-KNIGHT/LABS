import { allowedEmailDomains } from "@/lib/env";
import { C, JOIN_MODES, type Actor, type JoinMode, type Member } from "@/lib/types";
import { newEventCode, normCode, now, sameCode } from "@/lib/ids";
import { ok, Rejected, type ActionResult } from "@/lib/result";
import { getSettings, type Store } from "@/lib/store";
import { logTx, settingsTx } from "./common";
import { newMember, type Person } from "./teams";

/** What a person who is not yet in the event still has to do before they can start or join a team. */
export type JoinNeed = "none" | "event-code" | "roster" | "college-email";

export const JOIN_MODE_LABEL: Record<JoinMode, string> = {
  code: "with the event code",
  domain: "with a college email",
  roster: "only if the organisers add them",
};

/**
 * Decides what a signed-in person needs. People already on the roster never reach this: they are members from their first sign-in.
 * "domain" with no domains set closes the door rather than opening it to everyone.
 */
export function joinRequirement(mode: JoinMode, email: string, domains: readonly string[] = allowedEmailDomains): JoinNeed {
  if (mode === "code") return "event-code";
  if (mode === "domain" && domains.length > 0) {
    const d = email.split("@")[1]?.toLowerCase() ?? "";
    return domains.includes(d) ? "none" : "college-email";
  }
  return "roster";
}

/** The sentence to show when a person must do something first. Null when they can carry on. */
export function joinBlockMessage(need: JoinNeed): string | null {
  switch (need) {
    case "event-code":
      return "Type the event code first. The organisers share it with everyone who is taking part.";
    case "roster":
      return "The organisers add people to teams for this event. Make sure they have your email.";
    case "college-email":
      return "Please sign in with your college email to join a team.";
    default:
      return null;
  }
}

/** Throws when this person may not start or join a team yet. Members (roster or event code) always pass. */
export async function requireMayJoin(s: Store, person: { email: string; registered: boolean }, domains: readonly string[] = allowedEmailDomains): Promise<void> {
  if (person.registered) return;
  const settings = await getSettings(s);
  const msg = joinBlockMessage(joinRequirement(settings.joinMode, person.email, domains));
  if (msg) throw new Rejected(msg);
}

/** A person types the event code. If it is right they become a member with no team yet. */
export async function redeemEventCode(s: Store, person: Person, typed: string): Promise<ActionResult> {
  const code = normCode(typed);
  return s.transaction(async (tx) => {
    const settings = await settingsTx(tx);
    if (settings.joinMode !== "code") throw new Rejected("This event is not using an event code. Ask the organisers to add you.");
    if (!settings.joinCode || !sameCode(settings.joinCode, code)) throw new Rejected("That event code is not right. Check it with the organisers.");
    const existing = await tx.get<Member>(C.members, person.email);
    if (existing) return ok("You are already in the event.");
    tx.set(C.members, person.email, newMember(person.email, person.name, null, "self", { photo: person.photo }));
    logTx(tx, { email: person.email, name: person.name, role: "member" }, "member.join", `${person.name} joined with the event code`, person.email);
    return ok("You are in. Now find your team.");
  });
}

/** A lead chooses how people get in. The event code is made the first time "with the event code" is chosen. */
export async function setJoinMode(s: Store, actor: Actor, mode: string, domains: readonly string[] = allowedEmailDomains): Promise<ActionResult> {
  if (!(JOIN_MODES as readonly string[]).includes(mode)) throw new Rejected("Choose how people join.");
  const m = mode as JoinMode;
  if (m === "domain" && domains.length === 0) throw new Rejected("No college email domain is set for this site, so that choice is not available. Whoever runs the site sets it in the ALLOWED_EMAIL_DOMAINS setting.");
  return s.transaction(async (tx) => {
    const cur = await settingsTx(tx);
    tx.set(C.settings, "main", { ...cur, joinMode: m, joinCode: m === "code" && !cur.joinCode ? newEventCode() : cur.joinCode, updatedAt: now(), updatedBy: actor.email });
    logTx(tx, actor, "join.mode", `People now join ${JOIN_MODE_LABEL[m]}`);
    return ok("Saved.");
  });
}

/** Replaces the event code. People already in stay in; anyone who has not joined yet needs the new one. The code is never written to the activity log. */
export async function makeEventCode(s: Store, actor: Actor): Promise<ActionResult<{ code: string }>> {
  return s.transaction(async (tx) => {
    const cur = await settingsTx(tx);
    let code = newEventCode();
    while (code === cur.joinCode) code = newEventCode();
    tx.set(C.settings, "main", { ...cur, joinCode: code, updatedAt: now(), updatedBy: actor.email });
    logTx(tx, actor, "join.code", "Made a new event code");
    return ok("New event code made.", { code });
  });
}
