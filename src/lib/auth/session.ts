import { cache } from "react";
import { cookies, headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { bootstrapLeadEmails, demoBlocked, isDemo } from "@/lib/env";
import { db } from "@/lib/store";
import { isQuotaError } from "@/lib/store/quota";
import { C, type Actor, type Capability, type Host, type Member, type Team } from "@/lib/types";
import { can } from "@/lib/permissions";
import { normEmail, now } from "@/lib/ids";
import { Rejected } from "@/lib/result";
import { demoPersona } from "@/lib/demo/personas";

export const SESSION_COOKIE = "aurix_session";
export const DEMO_COOKIE = "aurix_demo";

/** Cookie flags shared by set and clear operations so browsers always match and remove cookies reliably. */
export function authCookieOptions(secure: boolean, maxAge: number) {
  return { httpOnly: true, secure, sameSite: "lax" as const, path: "/", maxAge };
}

async function isSecureFromHeaders(): Promise<boolean> {
  const h = await headers();
  const proto = h.get("x-forwarded-proto")?.split(",")[0]?.trim().toLowerCase();
  if (proto) return proto === "https";
  const source = h.get("origin") ?? h.get("referer");
  if (source) {
    try {
      return new URL(source).protocol === "https:";
    } catch {
      /* ignore malformed header */
    }
  }
  return false;
}

export interface Session {
  email: string;
  name: string;
  picture?: string;
}

export type Identity =
  | { kind: "anon" }
  | { kind: "unregistered"; session: Session }
  | { kind: "member"; session: Session; member: Member; team: Team | null }
  | { kind: "host"; session: Session; host: Host };

async function readSession(): Promise<Session | null> {
  const jar = await cookies();
  if (isDemo) {
    if (demoBlocked()) return null;
    const v = jar.get(DEMO_COOKIE)?.value;
    const p = v ? demoPersona(v) : null;
    return p ? { email: p.email, name: p.name } : null;
  }
  const c = jar.get(SESSION_COOKIE)?.value;
  if (!c) return null;
  try {
    const { adminAuth } = await import("./admin");
    const d = await (await adminAuth()).verifySessionCookie(c, false);
    if (!d.email || d.email_verified === false) return null;
    return { email: normEmail(d.email), name: (d.name as string | undefined) || d.email.split("@")[0], picture: d.picture };
  } catch {
    return null;
  }
}

/** A write that only keeps things tidy (when someone was last seen). If the database's daily allowance is used up it is skipped, never an error. */
async function bestEffort(write: () => Promise<unknown>): Promise<void> {
  try {
    await write();
  } catch (e) {
    if (!isQuotaError(e)) throw e;
  }
}

/**
 * Signs this browser out for good after the person deleted their account, and removes their Google sign-in record
 * (name, email, photo) from Firebase Authentication. A failure there is logged, not shown: the account itself is already gone.
 */
export async function forgetSignIn(email: string): Promise<void> {
  const jar = await cookies();
  const secure = await isSecureFromHeaders();
  jar.set(SESSION_COOKIE, "", authCookieOptions(secure, 0));
  jar.set(DEMO_COOKIE, "", authCookieOptions(secure, 0));
  if (isDemo) return;
  try {
    const { adminAuth } = await import("./admin");
    const auth = await adminAuth();
    const user = await auth.getUserByEmail(email);
    await auth.deleteUser(user.uid);
  } catch (e) {
    console.warn("could not remove the sign-in record after an account deletion:", e instanceof Error ? e.message : e);
  }
}

/** Where a newly signed-in person should land right after authentication. */
export async function postSignInPath(email: string): Promise<string> {
  const clean = normEmail(email);
  const s = await db();
  if (bootstrapLeadEmails.includes(clean)) return "/host";
  const host = await s.get<Host>(C.hosts, clean);
  if (host?.active) return "/host";
  const member = await s.get<Member>(C.members, clean);
  if (member) return member.teamId ? "/w/iot" : "/join";
  return "/join";
}

async function resolveIdentityFromSession(session: Session): Promise<Identity> {
  const s = await db();
  const email = session.email;

  if (bootstrapLeadEmails.includes(email)) {
    let h = await s.get<Host>(C.hosts, email);
    if (!h || !h.active || h.level !== "lead") {
      h = { email, name: h?.name || session.name, level: "lead", active: true, via: "bootstrap", addedBy: "system", addedAt: h?.addedAt ?? now() };
      const lead = h;
      await bestEffort(() => s.set(C.hosts, email, lead));
    }
    return { kind: "host", session, host: h };
  }

  const host = await s.get<Host>(C.hosts, email);
  if (host?.active) return { kind: "host", session, host };

  const member = await s.get<Member>(C.members, email);
  if (member) {
    const stale = !member.lastSeenAt || Date.now() - new Date(member.lastSeenAt).getTime() > 3600_000;
    let m = member;
    if (member.status === "invited" || stale) {
      m = { ...member, status: "active", lastSeenAt: now(), name: member.name || session.name, photo: session.picture ?? member.photo };
      const seen = m;
      await bestEffort(() => s.set(C.members, email, seen));
    }
    const team = m.teamId ? await s.get<Team>(C.teams, m.teamId) : null;
    return { kind: "member", session, member: m, team };
  }
  return { kind: "unregistered", session };
}

/**
 * Verifies an optional `Authorization: Bearer <Firebase ID token>` header for native apps.
 * Strictly requires a verified email. Returns null when absent, invalid, or running in demo mode.
 */
export async function loadBearerIdentity(req: Request): Promise<Identity | null> {
  if (isDemo) return null;
  const authHeader = req.headers.get("authorization") ?? "";
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  if (!match) return null;
  const token = match[1].trim();
  if (!token) return null;
  try {
    const { adminAuth } = await import("./admin");
    const decoded = await (await adminAuth()).verifyIdToken(token, false);
    if (!decoded.email || decoded.email_verified !== true) return null;
    return resolveIdentityFromSession({
      email: normEmail(decoded.email),
      name: (decoded.name as string | undefined) || decoded.email.split("@")[0],
      picture: decoded.picture,
    });
  } catch {
    return null;
  }
}

/**
 * Who is making this request. Hosts are matched first, then members. Resolved from the database on every request.
 * Throws QuotaError when the database's daily allowance is used up: pages go through getIdentity (below), which shows the resting page.
 */
export const loadIdentity = cache(async (): Promise<Identity> => {
  const session = await readSession();
  if (!session) return { kind: "anon" };
  return resolveIdentityFromSession(session);
});

/** For pages and layouts: the same, but when the daily allowance is used up the person is sent to the calm "resting" page. */
export async function getIdentity(): Promise<Identity> {
  try {
    return await loadIdentity();
  } catch (e) {
    if (isQuotaError(e)) redirect("/resting");
    throw e;
  }
}

// ───────────── guards for pages (redirect or 404) ─────────────
export async function requireMember() {
  const id = await getIdentity();
  if (id.kind === "anon") redirect("/signin");
  if (id.kind === "host") redirect("/host");
  if (id.kind === "unregistered") redirect("/join");
  return id;
}

/** Hosts only. Anyone else sees a plain 404, so the host area is invisible to participants. */
export async function requireHost(cap?: Capability) {
  const id = await getIdentity();
  if (id.kind === "anon") redirect("/signin");
  if (id.kind !== "host") notFound();
  if (cap && !can(id.host.level, cap)) notFound();
  return id;
}

// ───────────── guards for actions and routes (throw a readable error) ─────────────
export async function actionMember() {
  const id = await loadIdentity();
  if (id.kind !== "member") throw new Rejected("Please sign in as a participant to do that.");
  return id;
}

export async function actionHost(cap?: Capability) {
  const id = await loadIdentity();
  if (id.kind !== "host" || (cap && !can(id.host.level, cap))) throw new Rejected("You do not have access to do that.");
  return id;
}

export async function actionPerson() {
  const id = await loadIdentity();
  if (id.kind !== "unregistered") throw new Rejected("Please sign in first.");
  return id;
}

export function actorOf(id: Identity): Actor {
  if (id.kind === "host") return { email: id.host.email, name: id.host.name, role: id.host.level };
  if (id.kind === "member") return { email: id.member.email, name: id.member.name, role: "member" };
  if (id.kind === "unregistered") return { email: id.session.email, name: id.session.name, role: "member" };
  return { email: "anonymous", name: "Anonymous", role: "system" };
}
