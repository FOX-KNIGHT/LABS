"use server";

import { after } from "next/server";
import { redirect } from "next/navigation";
import { runDoubtEnrichment } from "@/lib/ai/doubts-ai";
import { actionMember, actorOf, forgetSignIn } from "@/lib/auth/session";
import { MILESTONE_BY_ID, isMilestoneId } from "@/content/schedule";
import { ROLES } from "@/content/rubric";
import { DOUBT_CATEGORIES, type DoubtCategory } from "@/lib/types";
import { fail, Rejected, type FormState } from "@/lib/result";
import { db } from "@/lib/store";
import { deleteMyAccount, updateMyProfile } from "@/lib/domain/account";
import { cancelSwap, leaveTeam, renameTeam, requestSwap, setRole } from "@/lib/domain/teams";
import { pickTrack } from "@/lib/domain/tracks";
import { askDoubt, replyDoubt, setDoubtStatus, submitLinks } from "@/lib/domain/work";
import { run, str, teamOf } from "./util";

/** Every member action works on the caller's own team, read from the database. Ids in the form are never trusted for that. */
async function myTeam() {
  const id = await actionMember();
  if (!id.team) throw new Rejected("Join or create a team first.");
  return { id, team: id.team, actor: actorOf(id) };
}

// ───────────── team ─────────────
export async function renameMyTeamAction(_prev: FormState, fd: FormData): Promise<FormState> {
  return run(async () => {
    const { team, actor } = await myTeam();
    return renameTeam(await db(), actor, team.id, str(fd, "name", 40));
  });
}

export async function setMyRoleAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const email = str(fd, "email", 120).toLowerCase();
  const role = str(fd, "role", 40);
  return run(async () => {
    const { team, actor } = await myTeam();
    if (role && !ROLES.some((r) => r.name === role)) throw new Rejected("Choose one of the listed roles.");
    return setRole(await db(), actor, team.id, email, role);
  });
}

export async function leaveTeamAction(_prev: FormState, _fd: FormData): Promise<FormState> {
  const r = await run(async () => {
    const id = await actionMember();
    return leaveTeam(await db(), id.member);
  });
  if (r.ok) redirect("/join");
  return r;
}

export async function requestSwapAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const kind = str(fd, "kind", 8);
  if (kind !== "swap" && kind !== "move") return fail("Choose swap or move.");
  return run(async () => {
    const id = await actionMember();
    return requestSwap(await db(), id.member, { kind, withEmail: str(fd, "withEmail", 120), toTeamId: str(fd, "toTeamId", 40), reason: str(fd, "reason", 300) });
  });
}

export async function cancelSwapAction(_prev: FormState, fd: FormData): Promise<FormState> {
  return run(async () => {
    const id = await actionMember();
    return cancelSwap(await db(), id.member, str(fd, "id", 40));
  });
}

// ───────────── account ─────────────
/** Deletes the signed-in participant's account (see lib/domain/account.ts), signs them out and sends them to the sign-in page. */
export async function updateMyProfileAction(_prev: FormState, fd: FormData): Promise<FormState> {
  let teamId = "";
  return run(async () => {
    const id = await actionMember();
    teamId = id.member.teamId ?? "";
    return updateMyProfile(await db(), id.member, {
      name: str(fd, "name", 60),
      regNo: str(fd, "regNo", 30),
      branch: str(fd, "branch", 40),
      role: fd.has("role") ? str(fd, "role", 40) : undefined,
    });
  }, () => (teamId ? { teams: [teamId] } : {}));
}

export async function deleteMyAccountAction(_prev: FormState, fd: FormData): Promise<FormState> {
  if (str(fd, "confirm", 20).toUpperCase() !== "DELETE") return fail("Type DELETE in the box to confirm.");
  let email = "";
  const r = await run(async () => {
    const id = await actionMember();
    email = id.member.email;
    return deleteMyAccount(await db(), id.member);
  });
  if (!r.ok) return r;
  await forgetSignIn(email);
  redirect("/signin?deleted=1");
}

// ───────────── track ─────────────
export async function pickTrackAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const trackId = Number(str(fd, "trackId", 2));
  return run(async () => {
    const { team, actor } = await myTeam();
    return pickTrack(await db(), actor, team.id, trackId);
  });
}

// ───────────── submissions ─────────────
export async function submitMilestoneAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const mid = str(fd, "milestone", 4);
  if (!isMilestoneId(mid)) return fail("Unknown milestone.");
  const ms = MILESTONE_BY_ID[mid];
  const links: Record<string, string> = {};
  for (const f of ms.fields) links[f.key] = str(fd, `link:${f.key}`, 600);
  return run(async () => {
    const { team, actor } = await myTeam();
    if (team.trackId == null) throw new Rejected("Pick your track before you submit.");
    return submitLinks(await db(), actor, team, mid, { links, note: str(fd, "note", 500) });
  }, (r) => ({ keys: ["subs"], teams: teamOf(r) }));
}

// ───────────── doubts ─────────────
export async function askDoubtAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const category = str(fd, "category", 12) as DoubtCategory;
  if (!DOUBT_CATEGORIES.some((c) => c.id === category)) return fail("Choose what the doubt is about.");
  return run(async () => {
    const { team, actor } = await myTeam();
    const store = await db();
    const res = await askDoubt(store, actor, team, { title: str(fd, "title", 120), body: str(fd, "body", 2000), category, partId: str(fd, "partId", 30) || null });
    if (res.ok && res.data?.doubt) {
      const saved = res.data.doubt;
      after(async () => {
        await runDoubtEnrichment(store, saved);
      });
    }
    return res;
  }, (r) => ({ keys: ["doubts"], teams: teamOf(r) }));
}

export async function replyMyDoubtAction(_prev: FormState, fd: FormData): Promise<FormState> {
  return run(async () => {
    const { team, actor } = await myTeam();
    return replyDoubt(await db(), actor, str(fd, "id", 40), str(fd, "text", 2000), "member", team.id);
  }, (r) => ({ keys: ["doubts"], teams: teamOf(r) }));
}

export async function setMyDoubtStatusAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const status = str(fd, "status", 10);
  if (status !== "open" && status !== "resolved") return fail("Unknown status.");
  return run(async () => {
    const { team, actor } = await myTeam();
    return setDoubtStatus(await db(), actor, str(fd, "id", 40), status, team.id);
  }, (r) => ({ keys: ["doubts"], teams: teamOf(r) }));
}
