"use server";

import { z } from "zod";
import { actionHost, actorOf } from "@/lib/auth/session";
import { MILESTONE_IDS } from "@/content/schedule";
import { HOST_LEVELS, type PickMode } from "@/lib/types";
import { fail, Rejected, type FormState } from "@/lib/result";
import { db } from "@/lib/store";
import { addMemberToTeam, autoAssign, createTeam, decideSwap, deleteMember, deleteTeam, importRoster, removeMemberFromTeam, renameTeam, setRole, setSection } from "@/lib/domain/teams";
import { parseRosterCsv } from "@/lib/domain/roster-csv";
import { assignTrack, drawPickOrder, setPickMode } from "@/lib/domain/tracks";
import { issueFullKit, moveParts, returnAll, type Move } from "@/lib/domain/kits";
import { addHost, createHostCode, revokeHostCode, setHostActive, setHostLevel } from "@/lib/domain/hosts";
import { updateHostProfile } from "@/lib/domain/account";
import { updateSettings } from "@/lib/domain/settings";
import { makeEventCode, setJoinMode } from "@/lib/domain/join";
import { testConnection } from "@/lib/ai/recognize";
import { flag, int, run, str } from "./util";

// ───────────── parts desk (issue and return) ─────────────
const MovesSchema = z
  .array(z.object({ partId: z.string().min(1).max(30), qty: z.number().int().min(1).max(50), type: z.enum(["issue", "return", "damaged", "lost"]) }))
  .min(1)
  .max(40);

export async function moveAction(_prev: FormState, fd: FormData): Promise<FormState> {
  let moves: Move[];
  try {
    moves = MovesSchema.parse(JSON.parse(str(fd, "moves", 6000))) as Move[];
  } catch {
    return fail("Choose at least one part and a quantity.");
  }
  return run(async () => {
    const id = await actionHost("issue.manage");
    return moveParts(await db(), actorOf(id), str(fd, "teamId", 40), moves, str(fd, "note", 200));
  });
}

export async function issueFullKitAction(_prev: FormState, fd: FormData): Promise<FormState> {
  return run(async () => {
    const id = await actionHost("issue.manage");
    return issueFullKit(await db(), actorOf(id), str(fd, "teamId", 40));
  });
}

export async function returnAllAction(_prev: FormState, fd: FormData): Promise<FormState> {
  return run(async () => {
    const id = await actionHost("issue.manage");
    return returnAll(await db(), actorOf(id), str(fd, "teamId", 40));
  });
}

/** One form for the whole desk, so there is one status line: the button pressed (`intent`) decides what runs. */
export async function deskAction(prev: FormState, fd: FormData): Promise<FormState> {
  const intent = str(fd, "intent", 20);
  if (intent === "full-kit") return issueFullKitAction(prev, fd);
  if (intent === "return-all") return returnAllAction(prev, fd);
  return moveAction(prev, fd);
}

// ───────────── teams and roster ─────────────
export async function createTeamAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const section = str(fd, "section", 1);
  return run(async () => {
    const id = await actionHost("teams.manage");
    return createTeam(await db(), actorOf(id), { name: str(fd, "name", 40), section: section === "A" || section === "B" ? section : null });
  });
}

export async function renameTeamAction(_prev: FormState, fd: FormData): Promise<FormState> {
  return run(async () => {
    const id = await actionHost("teams.manage");
    return renameTeam(await db(), actorOf(id), str(fd, "teamId", 40), str(fd, "name", 40));
  });
}

export async function setSectionAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const section = str(fd, "section", 1);
  return run(async () => {
    const id = await actionHost("teams.manage");
    return setSection(await db(), actorOf(id), str(fd, "teamId", 40), section === "A" || section === "B" ? section : null);
  });
}

export async function setMemberRoleAction(_prev: FormState, fd: FormData): Promise<FormState> {
  return run(async () => {
    const id = await actionHost("teams.manage");
    return setRole(await db(), actorOf(id), str(fd, "teamId", 40), str(fd, "email", 120).toLowerCase(), str(fd, "role", 40));
  });
}

export async function addMemberAction(_prev: FormState, fd: FormData): Promise<FormState> {
  return run(async () => {
    const id = await actionHost("teams.manage");
    return addMemberToTeam(await db(), actorOf(id), { email: str(fd, "email", 120), name: str(fd, "name", 60), teamId: str(fd, "teamId", 40) });
  });
}

export async function removeMemberAction(_prev: FormState, fd: FormData): Promise<FormState> {
  return run(async () => {
    const id = await actionHost("teams.manage");
    return removeMemberFromTeam(await db(), actorOf(id), str(fd, "email", 120).toLowerCase());
  });
}

export async function deleteMemberAction(_prev: FormState, fd: FormData): Promise<FormState> {
  return run(async () => {
    const id = await actionHost("teams.manage");
    return deleteMember(await db(), actorOf(id), str(fd, "email", 120).toLowerCase());
  });
}

export async function deleteTeamAction(_prev: FormState, fd: FormData): Promise<FormState> {
  return run(async () => {
    const id = await actionHost("teams.manage");
    return deleteTeam(await db(), actorOf(id), str(fd, "teamId", 40));
  });
}

export async function autoAssignAction(_prev: FormState, _fd: FormData): Promise<FormState> {
  return run(async () => {
    const id = await actionHost("teams.manage");
    return autoAssign(await db(), actorOf(id));
  });
}

/** The roster arrives as text, typed, pasted or read from a file in the browser. */
export async function importRosterAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const parsed = parseRosterCsv(str(fd, "csv", 400_000));
  if (parsed.error) return fail(parsed.error);
  return run(async () => {
    const id = await actionHost("teams.manage");
    return importRoster(await db(), actorOf(id), parsed.rows);
  });
}

export async function decideSwapAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const decision = str(fd, "decision", 8);
  if (decision !== "approve" && decision !== "reject") return fail("Choose approve or reject.");
  return run(async () => {
    const id = await actionHost("teams.manage");
    return decideSwap(await db(), actorOf(id), str(fd, "id", 40), decision === "approve", str(fd, "note", 200));
  });
}

// ───────────── tracks and event controls ─────────────
export async function assignTrackAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const raw = str(fd, "trackId", 2);
  const trackId = raw === "" || raw === "none" ? null : Number(raw);
  return run(async () => {
    const id = await actionHost("tracks.manage");
    return assignTrack(await db(), actorOf(id), str(fd, "teamId", 40), trackId);
  });
}

export async function setPickModeAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const mode = str(fd, "mode", 8);
  if (mode !== "closed" && mode !== "turns" && mode !== "open") return fail("Choose a pick mode.");
  return run(async () => {
    const id = await actionHost("tracks.manage");
    return setPickMode(await db(), actorOf(id), mode as PickMode);
  });
}

export async function drawPickOrderAction(_prev: FormState, _fd: FormData): Promise<FormState> {
  return run(async () => {
    const id = await actionHost("tracks.manage");
    return drawPickOrder(await db(), actorOf(id));
  });
}

export async function saveSettingsAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const seats = int(fd, "seatsPerTrack");
  const size = int(fd, "maxTeamSize");
  if (seats == null || size == null) return fail("Teams per track and team size must be whole numbers.");
  const scans = int(fd, "scanLimit");
  if (scans != null && (scans < 0 || scans > 50)) return fail("Scans per person per day must be between 0 and 50. Use 0 for no limit.");
  const date = (key: string): string | null => str(fd, key, 10) || null;
  const milestones = Object.fromEntries(MILESTONE_IDS.map((m) => [m, { open: flag(fd, `open:${m}`), due: date(`due:${m}`) }])) as Parameters<typeof updateSettings>[2]["milestones"];
  return run(async () => {
    const id = await actionHost("tracks.manage");
    return updateSettings(await db(), actorOf(id), {
      editionName: str(fd, "editionName", 60),
      startDate: date("startDate"),
      seatsPerTrack: seats,
      maxTeamSize: size,
      selfFormation: flag(fd, "selfFormation"),
      swapRequests: flag(fd, "swapRequests"),
      scannerOn: flag(fd, "scannerOn"),
      scannerLaptop: flag(fd, "scannerLaptop"),
      showLeaderboard: flag(fd, "showLeaderboard"),
      liveRefresh: flag(fd, "liveRefresh"),
      scanLimit: scans ?? undefined,
      milestones,
    });
  });
}

export async function setJoinModeAction(_prev: FormState, fd: FormData): Promise<FormState> {
  return run(async () => {
    const id = await actionHost("tracks.manage");
    return setJoinMode(await db(), actorOf(id), str(fd, "joinMode", 10));
  });
}

export async function makeEventCodeAction(_prev: FormState, _fd: FormData): Promise<FormState> {
  return run(async () => {
    const id = await actionHost("tracks.manage");
    return makeEventCode(await db(), actorOf(id));
  });
}

/** Lets a lead check that the AI key works, without scanning a part. */
export async function testAiAction(_prev: FormState, _fd: FormData): Promise<FormState> {
  return run(async () => {
    await actionHost("tracks.manage");
    const r = await testConnection();
    if (!r.ok) throw new Rejected(r.error);
    return { ok: true as const, message: r.provider === "mock" ? "Demo scanner is active. No AI key is needed in demo mode." : `The scanner works. Provider: ${r.provider}${r.model ? `, model ${r.model}` : ""}.` };
  });
}

// ───────────── host team ─────────────
export async function addHostAction(_prev: FormState, fd: FormData): Promise<FormState> {
  return run(async () => {
    const id = await actionHost("hosts.manage");
    return addHost(await db(), actorOf(id), { email: str(fd, "email", 120), name: str(fd, "name", 60), level: str(fd, "level", 10) });
  });
}

export async function setHostLevelAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const level = str(fd, "level", 10);
  if (!(HOST_LEVELS as readonly string[]).includes(level)) return fail("Choose a host level.");
  return run(async () => {
    const id = await actionHost("hosts.manage");
    return setHostLevel(await db(), actorOf(id), str(fd, "email", 120).toLowerCase(), level);
  });
}

export async function setHostActiveAction(_prev: FormState, fd: FormData): Promise<FormState> {
  return run(async () => {
    const id = await actionHost("hosts.manage");
    return setHostActive(await db(), actorOf(id), str(fd, "email", 120).toLowerCase(), flag(fd, "active"));
  });
}

export async function createHostCodeAction(_prev: FormState, fd: FormData): Promise<FormState> {
  return run(async () => {
    const id = await actionHost("hosts.manage");
    return createHostCode(await db(), actorOf(id), { level: str(fd, "level", 10), maxUses: int(fd, "maxUses") ?? 1, days: int(fd, "days") ?? 7, note: str(fd, "note", 80) });
  });
}

export async function revokeHostCodeAction(_prev: FormState, fd: FormData): Promise<FormState> {
  return run(async () => {
    const id = await actionHost("hosts.manage");
    return revokeHostCode(await db(), actorOf(id), str(fd, "code", 20));
  });
}

export async function updateMyHostProfileAction(_prev: FormState, fd: FormData): Promise<FormState> {
  return run(async () => {
    const id = await actionHost();
    return updateHostProfile(await db(), id.host, { name: str(fd, "name", 60) });
  });
}
