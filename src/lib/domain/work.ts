import { C, type Actor, type Announcement, type Doubt, type DoubtCategory, type Submission, type Team, type TeamScore } from "@/lib/types";
import { MILESTONE_BY_ID, type MilestoneId } from "@/content/schedule";
import { RUBRIC, TEAM_MAX, VIVA_MAX } from "@/content/rubric";
import { isPartId, type PartId, type TrackId } from "@/content/part-types";
import { newId, now } from "@/lib/ids";
import { ok, Rejected, type ActionResult } from "@/lib/result";
import type { Store } from "@/lib/store";
import { cleanText, logTx, settingsTx } from "./common";

// ───────────── links ─────────────
/** Accept only full https links. Returns the cleaned link or null. */
export function cleanLink(raw: string): string | null {
  try {
    const u = new URL(raw.trim());
    if (u.protocol !== "https:" || !u.hostname.includes(".") || raw.length > 600) return null;
    return u.toString();
  } catch {
    return null;
  }
}

/** A short label for a link, such as GitHub or Google Drive. */
export function linkKind(url: string): string {
  let h = "";
  try {
    h = new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "Link";
  }
  if (h.endsWith("github.com")) return "GitHub";
  if (h.endsWith("gitlab.com")) return "GitLab";
  if (h === "drive.google.com" || h === "docs.google.com") return "Google Drive";
  if (h.endsWith("youtube.com") || h === "youtu.be") return "YouTube";
  if (h.endsWith("loom.com")) return "Loom";
  if (h.endsWith("figma.com")) return "Figma";
  if (h.endsWith("fritzing.org") || h.endsWith("tinkercad.com")) return "Circuit";
  return h;
}

// ───────────── submissions ─────────────
export const submissionId = (teamId: string, m: MilestoneId): string => `${teamId}__${m}`;

export async function submitLinks(s: Store, actor: Actor, team: Team, milestoneId: MilestoneId, input: { links: Record<string, string>; note: string }): Promise<ActionResult<{ teamId: string }>> {
  const ms = MILESTONE_BY_ID[milestoneId];
  if (!ms) throw new Rejected("Unknown milestone.");
  return s.transaction(async (tx) => {
    const settings = await settingsTx(tx);
    if (!settings.milestones[milestoneId]?.open) throw new Rejected(`${ms.code} is closed for submissions.`);
    const id = submissionId(team.id, milestoneId);
    const prev = await tx.get<Submission>(C.submissions, id);
    if (prev?.status === "approved") throw new Rejected("This submission is approved and locked. Ask a mentor to reopen it.");
    const links: Record<string, string> = {};
    for (const f of ms.fields) {
      const raw = (input.links[f.key] ?? "").trim();
      if (!raw) {
        if (f.required) throw new Rejected(`Add a link for "${f.label}".`);
        continue;
      }
      const clean = cleanLink(raw);
      if (!clean) throw new Rejected(`"${f.label}" must be a full https link, for example https://github.com/your-team/repo.`);
      links[f.key] = clean;
    }
    const doc: Submission = {
      id, teamId: team.id, teamName: team.name, milestoneId, links, note: cleanText(input.note, 500), status: "submitted", feedback: "",
      version: (prev?.version ?? 0) + 1, submittedBy: actor.email, submittedAt: prev?.submittedAt ?? now(), updatedAt: now(), reviewedBy: null, reviewedAt: null,
    };
    tx.set(C.submissions, id, doc);
    logTx(tx, actor, "submission.submit", `${team.name} submitted ${ms.code}`, id);
    return ok(`${ms.code} submitted.`, { teamId: team.id });
  });
}

export async function reviewSubmission(s: Store, actor: Actor, id: string, decision: "approved" | "changes", feedback: string): Promise<ActionResult<{ teamId: string }>> {
  const fb = cleanText(feedback, 600);
  if (decision === "changes" && fb.length < 3) throw new Rejected("Tell the team what to change.");
  return s.transaction(async (tx) => {
    const sub = await tx.get<Submission>(C.submissions, id);
    if (!sub) throw new Rejected("Submission not found.");
    tx.update(C.submissions, id, { status: decision, feedback: fb, reviewedBy: actor.email, reviewedAt: now() });
    logTx(tx, actor, "submission.review", `${decision === "approved" ? "Approved" : "Asked for changes on"} ${sub.teamName} ${MILESTONE_BY_ID[sub.milestoneId].code}`, id);
    return ok(decision === "approved" ? "Approved." : "Sent back for changes.", { teamId: sub.teamId });
  });
}

export async function reopenSubmission(s: Store, actor: Actor, id: string): Promise<ActionResult<{ teamId: string }>> {
  const sub = await s.get<Submission>(C.submissions, id);
  if (!sub) throw new Rejected("Submission not found.");
  await s.update(C.submissions, id, { status: "changes", reviewedBy: actor.email, reviewedAt: now() });
  return ok("Reopened for the team.", { teamId: sub.teamId });
}

// ───────────── doubts ─────────────
/** Removes host-only unapproved AI drafts from any student-facing doubt object. */
export function stripDoubtDraft(d: Doubt): Doubt {
  if (!("aiDraft" in d)) return d;
  const copy = { ...d };
  delete copy.aiDraft;
  return copy;
}

export async function askDoubt(s: Store, actor: Actor, team: Team, input: { title: string; body: string; category: DoubtCategory; partId?: string | null }): Promise<ActionResult<{ id: string; teamId: string; doubt: Doubt }>> {
  const title = cleanText(input.title, 120);
  const body = cleanText(input.body, 2000);
  if (title.length < 4) throw new Rejected("Give your doubt a short title.");
  if (body.length < 5) throw new Rejected("Describe the doubt so a mentor can help.");
  const d: Doubt = {
    id: newId("d"), teamId: team.id, teamName: team.name, trackId: team.trackId, askedBy: actor.email, askedByName: actor.name, title, body, category: input.category,
    partId: input.partId && isPartId(input.partId) ? (input.partId as PartId) : null, status: "open", isPublic: false, createdAt: now(), updatedAt: now(), replies: [],
  };
  await s.set(C.doubts, d.id, d);
  await s.set(C.activity, newId("a"), { id: newId("a"), at: now(), actor: actor.email, actorName: actor.name, actorRole: actor.role, action: "doubt.ask", summary: `${team.name} asked: ${title}`, target: d.id });
  return ok("Your doubt was sent. A mentor will reply here.", { id: d.id, teamId: team.id, doubt: stripDoubtDraft(d) });
}

export async function replyDoubt(s: Store, actor: Actor, doubtId: string, text: string, side: "member" | "host", teamId?: string, opts?: { aiAssisted?: boolean }): Promise<ActionResult<{ teamId: string }>> {
  const t = cleanText(text, 2000);
  if (t.length < 2) throw new Rejected("Write a reply first.");
  return s.transaction(async (tx) => {
    const d = await tx.get<Doubt>(C.doubts, doubtId);
    if (!d) throw new Rejected("Doubt not found.");
    if (side === "member" && d.teamId !== teamId) throw new Rejected("That doubt belongs to another team.");
    const replyEntry = {
      id: newId("r"),
      by: actor.email,
      byName: actor.name,
      side,
      text: t,
      at: now(),
      ...(side === "host" && opts?.aiAssisted ? { aiAssisted: true } : {}),
    };
    const replies = [...d.replies, replyEntry];
    const status = side === "host" ? "answered" : "open";
    tx.update(C.doubts, doubtId, { replies, status, updatedAt: now() });
    logTx(tx, actor, "doubt.reply", `${side === "host" ? "Replied to" : "Followed up on"} "${d.title}"`, doubtId);
    return ok("Reply sent.", { teamId: d.teamId });
  });
}

export async function setDoubtStatus(s: Store, actor: Actor, doubtId: string, status: "open" | "answered" | "resolved", teamId?: string): Promise<ActionResult<{ teamId: string }>> {
  const d = await s.get<Doubt>(C.doubts, doubtId);
  if (!d || (teamId && d.teamId !== teamId)) throw new Rejected("Doubt not found.");
  await s.update(C.doubts, doubtId, { status, updatedAt: now() });
  return ok(status === "resolved" ? "Marked as resolved." : "Reopened.", { teamId: d.teamId });
}

export async function setDoubtPublic(s: Store, actor: Actor, doubtId: string, isPublic: boolean): Promise<ActionResult> {
  const d = await s.get<Doubt>(C.doubts, doubtId);
  if (!d) throw new Rejected("Doubt not found.");
  if (isPublic && d.replies.every((r) => r.side !== "host")) throw new Rejected("Answer the doubt before sharing it.");
  await s.update(C.doubts, doubtId, { isPublic });
  return ok(isPublic ? "Shared with every team." : "Made private to the team.");
}

export async function setDoubtAiTags(s: Store, doubtId: string, tags: { trackId: TrackId | null; partIds: PartId[]; topics: string[] }): Promise<ActionResult<{ teamId: string }>> {
  const d = await s.get<Doubt>(C.doubts, doubtId);
  if (!d) throw new Rejected("Doubt not found.");
  const partIds = [...new Set(tags.partIds.filter(isPartId))].slice(0, 4);
  const topics = [...new Set(tags.topics.map((t) => cleanText(t, 32).toLowerCase()).filter(Boolean))].slice(0, 3);
  await s.update(C.doubts, doubtId, {
    aiTags: { trackId: tags.trackId, partIds, topics, taggedAt: now() },
    updatedAt: now(),
  });
  return ok("Tags updated.", { teamId: d.teamId });
}

// ───────────── announcements ─────────────
/** Home shows five announcements, the pinned ones first, so a sixth pinned one would never be seen. It also keeps Home cheap to load. */
export const MAX_PINNED = 5;

async function checkRoomToPin(s: Store): Promise<void> {
  if ((await s.count(C.announcements, { pinned: true })) >= MAX_PINNED) {
    throw new Rejected("Five announcements are already pinned, and Home shows five. Unpin one first.");
  }
}

export async function postAnnouncement(s: Store, actor: Actor, input: { title: string; body: string; pinned: boolean; trackId: TrackId | null }): Promise<ActionResult> {
  const title = cleanText(input.title, 120);
  const body = cleanText(input.body, 2000);
  if (title.length < 3 || body.length < 3) throw new Rejected("Add a title and a message.");
  if (input.pinned) await checkRoomToPin(s);
  const a: Announcement = { id: newId("n"), title, body, pinned: input.pinned, trackId: input.trackId, createdBy: actor.email, createdByName: actor.name, createdAt: now() };
  await s.transaction(async (tx) => {
    tx.set(C.announcements, a.id, a);
    logTx(tx, actor, "announcement.post", `Posted "${title}"`, a.id);
  });
  return ok("Announcement posted.");
}

export async function deleteAnnouncement(s: Store, actor: Actor, id: string): Promise<ActionResult> {
  await s.transaction(async (tx) => {
    tx.delete(C.announcements, id);
    logTx(tx, actor, "announcement.delete", "Deleted an announcement", id);
  });
  return ok("Announcement deleted.");
}

export async function togglePin(s: Store, id: string): Promise<ActionResult> {
  const a = await s.get<Announcement>(C.announcements, id);
  if (!a) throw new Rejected("Announcement not found.");
  if (!a.pinned) await checkRoomToPin(s);
  await s.update(C.announcements, id, { pinned: !a.pinned });
  return ok(a.pinned ? "Unpinned." : "Pinned.");
}

// ───────────── scoring ─────────────
export interface ScoreInput {
  m1: number | null;
  m2: number | null;
  m3: number | null;
  prototype: number | null;
  documentation: number | null;
  viva: Record<string, number | null>;
  notes: string;
}

export async function saveScore(s: Store, actor: Actor, teamId: string, input: ScoreInput): Promise<ActionResult> {
  return s.transaction(async (tx) => {
    const team = await tx.get<Team>(C.teams, teamId);
    if (!team) throw new Rejected("Team not found.");
    const out: TeamScore = { teamId, m1: null, m2: null, m3: null, prototype: null, documentation: null, viva: {}, notes: cleanText(input.notes, 600), updatedBy: actor.email, updatedAt: now() };
    for (const r of RUBRIC.team) {
      const v = input[r.key as "m1" | "m2" | "m3" | "prototype" | "documentation"];
      if (v == null) continue;
      if (!Number.isFinite(v) || v < 0 || v > r.max) throw new Rejected(`${r.label} must be between 0 and ${r.max}.`);
      out[r.key as "m1" | "m2" | "m3" | "prototype" | "documentation"] = Math.round(v * 2) / 2;
    }
    for (const [email, v] of Object.entries(input.viva)) {
      if (v == null) continue;
      if (!team.memberEmails.includes(email)) continue;
      if (!Number.isFinite(v) || v < 0 || v > VIVA_MAX) throw new Rejected(`A viva mark must be between 0 and ${VIVA_MAX}.`);
      out.viva[email] = Math.round(v * 2) / 2;
    }
    tx.set(C.scores, teamId, out);
    logTx(tx, actor, "score.save", `Saved marks for ${team.name}`, teamId);
    return ok(`Marks saved for ${team.name}.`);
  });
}

export interface LeaderRow {
  teamId: string;
  teamName: string;
  trackId: TrackId | null;
  teamMark: number; // out of 80
  vivaAvg: number | null; // out of 20
  total: number; // out of 100
  scored: boolean;
}

export function leaderboard(teams: Team[], scores: TeamScore[]): LeaderRow[] {
  const rows = teams.map((t) => {
    const sc = scores.find((x) => x.teamId === t.id);
    const teamMark = sc ? RUBRIC.team.reduce((n, r) => n + (sc[r.key as "m1" | "m2" | "m3" | "prototype" | "documentation"] ?? 0), 0) : 0;
    const vivas = sc ? Object.values(sc.viva) : [];
    const vivaAvg = vivas.length ? vivas.reduce((a, b) => a + b, 0) / vivas.length : null;
    return { teamId: t.id, teamName: t.name, trackId: t.trackId, teamMark, vivaAvg, total: Math.round((teamMark + (vivaAvg ?? 0)) * 10) / 10, scored: !!sc };
  });
  return rows.sort((a, b) => b.total - a.total || a.teamName.localeCompare(b.teamName));
}

export { TEAM_MAX, VIVA_MAX };
