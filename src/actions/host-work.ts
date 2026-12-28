"use server";

import { actionHost, actorOf } from "@/lib/auth/session";
import { isTrackId } from "@/content/tracks";
import { C, type Team } from "@/lib/types";
import { fail, Rejected, type FormState } from "@/lib/result";
import { db } from "@/lib/store";
import { deleteAnnouncement, postAnnouncement, reopenSubmission, replyDoubt, reviewSubmission, saveScore, setDoubtAiTags, setDoubtPublic, setDoubtStatus, togglePin } from "@/lib/domain/work";
import { isPartId, type PartId } from "@/content/part-types";
import { DOUBT_TOPICS } from "@/lib/ai/prompts/ops";
import { flag, num, run, str, teamOf } from "./util";

// ───────────── doubts ─────────────
export async function hostReplyDoubtAction(_prev: FormState, fd: FormData): Promise<FormState> {
  return run(async () => {
    const id = await actionHost("doubts.manage");
    return replyDoubt(await db(), actorOf(id), str(fd, "id", 40), str(fd, "text", 2000), "host", undefined, {
      aiAssisted: flag(fd, "aiAssisted"),
    });
  }, (r) => ({ keys: ["doubts"], teams: teamOf(r) }));
}

export async function hostDoubtStatusAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const status = str(fd, "status", 10);
  if (status !== "open" && status !== "answered" && status !== "resolved") return fail("Unknown status.");
  return run(async () => {
    const id = await actionHost("doubts.manage");
    return setDoubtStatus(await db(), actorOf(id), str(fd, "id", 40), status);
  }, (r) => ({ keys: ["doubts"], teams: teamOf(r) }));
}

export async function hostDoubtPublicAction(_prev: FormState, fd: FormData): Promise<FormState> {
  return run(async () => {
    const id = await actionHost("doubts.manage");
    return setDoubtPublic(await db(), actorOf(id), str(fd, "id", 40), flag(fd, "public"));
  }, { keys: ["doubts"] });
}

export async function hostDoubtTagsAction(_prev: FormState, fd: FormData): Promise<FormState> {
  return run(async () => {
    await actionHost("doubts.manage");
    const rawTrack = str(fd, "trackId", 4);
    const trackId = rawTrack && isTrackId(Number(rawTrack)) ? (Number(rawTrack) as 1 | 2 | 3 | 4 | 5 | 6) : null;
    const rawParts = str(fd, "partIds", 200)
      .split(",")
      .map((p) => p.trim())
      .filter(isPartId) as PartId[];
    const rawTopics = str(fd, "topics", 160)
      .split(",")
      .map((t) => t.trim().toLowerCase())
      .filter((t) => (DOUBT_TOPICS as readonly string[]).includes(t));
    return setDoubtAiTags(await db(), str(fd, "id", 40), { trackId, partIds: rawParts, topics: rawTopics });
  }, { keys: ["doubts"] });
}

// ───────────── submissions ─────────────
export async function reviewSubmissionAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const decision = str(fd, "decision", 10);
  if (decision !== "approved" && decision !== "changes") return fail("Choose approve or ask for changes.");
  return run(async () => {
    const id = await actionHost("submissions.review");
    return reviewSubmission(await db(), actorOf(id), str(fd, "id", 60), decision, str(fd, "feedback", 600));
  }, (r) => ({ keys: ["subs"], teams: teamOf(r) }));
}

export async function reopenSubmissionAction(_prev: FormState, fd: FormData): Promise<FormState> {
  return run(async () => {
    const id = await actionHost("submissions.review");
    return reopenSubmission(await db(), actorOf(id), str(fd, "id", 60));
  }, (r) => ({ keys: ["subs"], teams: teamOf(r) }));
}

// ───────────── announcements ─────────────
export async function postAnnouncementAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const raw = str(fd, "trackId", 5);
  const trackId = raw === "" || raw === "all" ? null : Number(raw);
  if (trackId != null && !isTrackId(trackId)) return fail("Choose one of the six tracks, or everyone.");
  return run(async () => {
    const id = await actionHost("announcements.manage");
    return postAnnouncement(await db(), actorOf(id), { title: str(fd, "title", 120), body: str(fd, "body", 2000), pinned: flag(fd, "pinned"), trackId });
  }, { keys: ["ann"] });
}

export async function deleteAnnouncementAction(_prev: FormState, fd: FormData): Promise<FormState> {
  return run(async () => {
    const id = await actionHost("announcements.manage");
    return deleteAnnouncement(await db(), actorOf(id), str(fd, "id", 40));
  }, { keys: ["ann"] });
}

export async function togglePinAction(_prev: FormState, fd: FormData): Promise<FormState> {
  return run(async () => {
    await actionHost("announcements.manage");
    return togglePin(await db(), str(fd, "id", 40));
  }, { keys: ["ann"] });
}

// ───────────── scoring ─────────────
/** The members to mark are read from the team itself, so a form cannot add marks for people outside it. */
export async function saveScoreAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const teamId = str(fd, "teamId", 40);
  return run(async () => {
    const id = await actionHost("scoring.manage");
    const s = await db();
    const team = await s.get<Team>(C.teams, teamId);
    if (!team) throw new Rejected("Team not found.");
    const viva: Record<string, number | null> = {};
    for (const email of team.memberEmails) viva[email] = num(fd, `viva:${email}`);
    return saveScore(s, actorOf(id), teamId, {
      m1: num(fd, "m1"),
      m2: num(fd, "m2"),
      m3: num(fd, "m3"),
      prototype: num(fd, "prototype"),
      documentation: num(fd, "documentation"),
      viva,
      notes: str(fd, "notes", 600),
    });
  });
}
