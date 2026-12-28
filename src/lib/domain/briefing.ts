// Capability-scoped numeric workshop briefing facts (no AI needed for numbers).
import { can } from "@/lib/permissions";
import { eventDay } from "@/lib/domain/day";
import { detectFollowups } from "@/lib/domain/followups";
import { stockRows } from "@/lib/domain/kits";
import { getSettings, type Store } from "@/lib/store";
import { C, type AttendanceRecord, type Doubt, type HostLevel, type Member, type PathProgress, type Submission, type Team } from "@/lib/types";
import { hostOverview } from "./overview";

export interface BriefingFacts {
  day: string;
  kitsPartialOrPending?: number;
  kitsComplete?: number;
  lowStockParts?: number;
  doubtsOpen?: number;
  doubtsByTopic?: Record<string, number>;
  doubtsOldOver24h?: number;
  stuckTeams?: number;
  absentStreakMembers?: number;
  missedMilestones?: number;
  submissionsWaiting?: number;
  attendancePresentRate?: number | null;
}

/**
 * Returns only the numeric facts that `level` is allowed to see.
 * Volunteers see stock & kits (and attendance); mentors see doubts, submissions, teams, attendance; leads see all.
 */
export async function computeBriefingFacts(s: Store, level: HostLevel, now = new Date()): Promise<BriefingFacts> {
  const day = eventDay(now);
  const facts: BriefingFacts = { day };

  const tasks: Promise<void>[] = [];
  if (can(level, "stock.view") || can(level, "issue.manage")) {
    tasks.push(
      (async () => {
        const [ov, stock] = await Promise.all([hostOverview(s), stockRows(s)]);
        facts.kitsComplete = ov.kitsComplete;
        facts.kitsPartialOrPending = ov.kitsPartial + ov.kitsNotStarted;
        facts.lowStockParts = stock.filter((r) => r.total > 0 && r.available <= Math.max(1, Math.floor(r.total * 0.2))).length;
      })(),
    );
  }
  if (can(level, "doubts.manage")) {
    tasks.push(
      (async () => {
        const openDoubts = await s.list<Doubt>(C.doubts, { where: { status: "open" } });
        facts.doubtsOpen = openDoubts.length;
        const byTopic: Record<string, number> = {};
        let old = 0;
        const cutoff = now.getTime() - 24 * 3_600_000;
        for (const d of openDoubts) {
          const t = d.aiTags?.topics?.[0] ?? d.category;
          byTopic[t] = (byTopic[t] ?? 0) + 1;
          if (Date.parse(d.createdAt) < cutoff) old++;
        }
        facts.doubtsByTopic = byTopic;
        facts.doubtsOldOver24h = old;
      })(),
    );
  }
  if (can(level, "submissions.review")) {
    tasks.push(
      (async () => {
        facts.submissionsWaiting = await s.count(C.submissions, { status: "submitted" });
      })(),
    );
  }
  if (can(level, "teams.view")) {
    tasks.push(
      (async () => {
        const [teams, members, progress, attendance, submissions, settings] = await Promise.all([
          s.list<Team>(C.teams),
          s.list<Member>(C.members),
          s.list<PathProgress>(C.pathProgress),
          s.list<AttendanceRecord>(C.attendance),
          s.list<Submission>(C.submissions),
          getSettings(s),
        ]);
        const fl = detectFollowups({ teams, members, progress, attendance, submissions, settings, todayIso: day });
        facts.stuckTeams = fl.stuckTeams.length;
        facts.absentStreakMembers = fl.absentMembers.length;
        facts.missedMilestones = fl.missedMilestones.length;
      })(),
    );
  }
  if (can(level, "attendance.mark")) {
    tasks.push(
      (async () => {
        const recs = await s.list<AttendanceRecord>(C.attendance);
        if (recs.length === 0) {
          facts.attendancePresentRate = null;
        } else {
          const okCount = recs.filter((r) => r.status === "present" || r.status === "late").length;
          facts.attendancePresentRate = Math.round((okCount / recs.length) * 100);
        }
      })(),
    );
  }

  await Promise.all(tasks);
  return facts;
}
