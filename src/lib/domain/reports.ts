import Papa from "papaparse";
import { ATTENDANCE_LABEL, C, type ActivityEntry, type Announcement, type AttendanceRecord, type Doubt, type KitDoc, type LedgerEntry, type Member, type Submission, type SwapRequest, type Team, type TeamScore } from "@/lib/types";
import { PART_NAMES } from "@/content/part-types";
import { getTrack } from "@/content/tracks";
import { MILESTONES, SESSIONS } from "@/content/schedule";
import { RUBRIC } from "@/content/rubric";
import { getSettings, type Store } from "@/lib/store";
import { leaderboard } from "./work";
import { attendanceSummary } from "./attendance";
import { PART_ORDER } from "@/content/kits";

export const EXPORT_KINDS = ["roster", "teams", "kits", "ledger", "submissions", "doubts", "scores", "activity", "attendance", "attendance-summary", "json"] as const;
export type ExportKind = (typeof EXPORT_KINDS)[number];

export const EXPORT_LABEL: Record<ExportKind, string> = {
  roster: "Roster (people and teams)",
  teams: "Teams and tracks",
  kits: "Kits held per team",
  ledger: "Issue and return log",
  submissions: "Submissions and links",
  doubts: "Doubts and replies",
  scores: "Marks and leaderboard",
  activity: "Activity log",
  attendance: "Attendance (one row per person per session)",
  "attendance-summary": "Attendance summary (one row per person)",
  json: "Full JSON workshop backup",
};

export const EXPORT_HELP: Record<ExportKind, string> = {
  roster: "Every person on the roster with their team, role, registration number and status.",
  teams: "Each team with its section, track, members and invite code.",
  kits: "How many of each part every team holds right now.",
  ledger: "Every issue, return, damage and loss at the parts desk, newest first.",
  submissions: "Every checkpoint hand-in with its links, status and feedback.",
  doubts: "Every doubt with its replies and status.",
  scores: "Marks for every team and the leaderboard order.",
  activity: "The activity log, newest first (up to 2000 entries).",
  attendance: "Who was present, late, absent or excused at each session, and who marked it.",
  "attendance-summary": "For each person: sessions attended, late, absent, excused and the attendance percentage.",
  json: "Complete structured JSON export of settings, teams, members, kits, submissions, doubts, scores, announcements, attendance, and ledger.",
};

/** Stop spreadsheet programs from running a cell as a formula. */
const safe = (v: unknown): string => {
  const s = v == null ? "" : String(v);
  return /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
};

const rows = (data: Record<string, unknown>[]): string => Papa.unparse(data.map((r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, safe(v)]))));

export async function buildCsv(s: Store, kind: ExportKind): Promise<string> {
  const [teams, members] = await Promise.all([s.list<Team>(C.teams, { orderBy: "name" }), s.list<Member>(C.members, { orderBy: "name" })]);
  const teamName = (id: string | null) => teams.find((t) => t.id === id)?.name ?? "";
  switch (kind) {
    case "roster":
      return rows(members.map((m) => ({ Name: m.name, Email: m.email, "Reg no": m.regNo, Branch: m.branch, Team: teamName(m.teamId), Role: teams.find((t) => t.id === m.teamId)?.roles[m.email] ?? "", Status: m.status, Joined: m.source })));
    case "teams":
      return rows(teams.map((t) => ({ Team: t.name, Section: t.section ?? "", Track: t.trackId ? `${t.trackId} ${getTrack(t.trackId)?.name}` : "", Members: t.memberEmails.length, "Member emails": t.memberEmails.join(" "), "Invite code": t.code })));
    case "kits": {
      const kits = await s.list<KitDoc>(C.kits);
      return rows(teams.map((t) => {
        const k = kits.find((x) => x.teamId === t.id);
        const row: Record<string, unknown> = { Team: t.name, Track: t.trackId ?? "" };
        for (const p of PART_ORDER) if ((k?.issued[p] ?? 0) > 0) row[PART_NAMES[p]] = k?.issued[p];
        return row;
      }));
    }
    case "ledger": {
      const l = await s.list<LedgerEntry>(C.ledger, { orderBy: "at", dir: "desc" });
      return rows(l.map((e) => ({ Time: e.at, Team: e.teamName, Part: PART_NAMES[e.partId], Quantity: e.qty, Action: e.type, By: e.byName, Note: e.note })));
    }
    case "submissions": {
      const subs = await s.list<Submission>(C.submissions, { orderBy: "updatedAt", dir: "desc" });
      return rows(subs.map((x) => {
        const ms = MILESTONES.find((m) => m.id === x.milestoneId);
        const row: Record<string, unknown> = { Team: x.teamName, Milestone: `${ms?.code} ${ms?.title}`, Status: x.status, Updated: x.updatedAt, Feedback: x.feedback, Note: x.note };
        for (const f of ms?.fields ?? []) row[f.label] = x.links[f.key] ?? "";
        return row;
      }));
    }
    case "doubts": {
      const d = await s.list<Doubt>(C.doubts, { orderBy: "createdAt", dir: "desc" });
      return rows(d.map((x) => ({ Time: x.createdAt, Team: x.teamName, "Asked by": x.askedByName, Title: x.title, Category: x.category, Status: x.status, Public: x.isPublic ? "yes" : "", Question: x.body, Replies: x.replies.map((r) => `${r.byName}: ${r.text}`).join(" | ") })));
    }
    case "scores": {
      const sc = await s.list<TeamScore>(C.scores);
      return rows(leaderboard(teams, sc).map((r, i) => {
        const x = sc.find((q) => q.teamId === r.teamId);
        const row: Record<string, unknown> = { Rank: i + 1, Team: r.teamName, Track: r.trackId ?? "" };
        for (const q of RUBRIC.team) row[`${q.label} (/${q.max})`] = x?.[q.key as "m1" | "m2" | "m3" | "prototype" | "documentation"] ?? "";
        row["Team marks (/80)"] = r.teamMark;
        row["Viva average (/20)"] = r.vivaAvg == null ? "" : Math.round(r.vivaAvg * 10) / 10;
        row["Total (/100)"] = r.total;
        return row;
      }));
    }
    case "attendance": {
      const recs = await s.list<AttendanceRecord>(C.attendance);
      const byEmail = new Map(members.map((m) => [m.email, m]));
      return rows(
        [...recs]
          .sort((a, b) => a.session - b.session || a.name.localeCompare(b.name))
          .map((r) => {
            const def = SESSIONS[r.session - 1];
            return { Session: r.session, Week: def?.week ?? "", Kind: def?.kind ?? "", Title: def?.title ?? "", Name: r.name, "Reg no": byEmail.get(r.email)?.regNo ?? "", Team: teamName(r.teamId), Status: ATTENDANCE_LABEL[r.status], Note: r.note, "Marked by": r.markedByName, "Marked at": r.markedAt };
          }),
      );
    }
    case "attendance-summary": {
      const recs = await s.list<AttendanceRecord>(C.attendance);
      return rows(
        members.map((m) => {
          const mine = recs.filter((r) => r.email === m.email);
          const sum = attendanceSummary(mine);
          return { Name: m.name, "Reg no": m.regNo, Team: teamName(m.teamId), Present: sum.present, Late: sum.late, Absent: sum.absent, Excused: sum.excused, "Sessions marked": sum.marked, "Attendance %": sum.percent ?? "" };
        }),
      );
    }
    case "activity": {
      const a = await s.list<ActivityEntry>(C.activity, { orderBy: "at", dir: "desc", limit: 2000 });
      return rows(a.map((e) => ({ Time: e.at, Who: e.actorName, Role: e.actorRole, Action: e.action, What: e.summary })));
    }
    case "json":
      return buildJsonReport(s);
  }
}

export async function buildJsonReport(s: Store): Promise<string> {
  const [settings, teams, members, kits, ledger, submissions, doubts, scores, announcements, attendance, swaps, activity] = await Promise.all([
    getSettings(s),
    s.list<Team>(C.teams, { orderBy: "name" }),
    s.list<Member>(C.members, { orderBy: "name" }),
    s.list<KitDoc>(C.kits),
    s.list<LedgerEntry>(C.ledger, { orderBy: "at", dir: "desc" }),
    s.list<Submission>(C.submissions, { orderBy: "updatedAt", dir: "desc" }),
    s.list<Doubt>(C.doubts, { orderBy: "createdAt", dir: "desc" }),
    s.list<TeamScore>(C.scores),
    s.list<Announcement>(C.announcements, { orderBy: "createdAt", dir: "desc" }),
    s.list<AttendanceRecord>(C.attendance),
    s.list<SwapRequest>(C.swaps, { orderBy: "createdAt", dir: "desc" }),
    s.list<ActivityEntry>(C.activity, { orderBy: "at", dir: "desc", limit: 1000 }),
  ]);
  return JSON.stringify(
    {
      exportedAt: new Date().toISOString(),
      settings,
      teams,
      members,
      kits,
      ledger,
      submissions,
      doubts,
      scores,
      leaderboard: leaderboard(teams, scores),
      announcements,
      attendance,
      swaps,
      activity,
    },
    null,
    2,
  );
}
