// Deterministic rules for stuck teams, repeated absences, and missed milestones.
import { MILESTONES, defaultDue } from "@/content/schedule";
import type { AttendanceRecord, Member, PathProgress, Settings, Submission, Team } from "@/lib/types";

export const STUCK_TEAM_DAYS = 3;

export interface StuckTeamFlag {
  teamId: string;
  teamName: string;
  daysSinceUpdate: number;
}

export interface AbsentMemberFlag {
  email: string;
  name: string;
  teamId: string | null;
  consecutiveAbsent: number;
}

export interface MissedMilestoneFlag {
  teamId: string;
  teamName: string;
  milestoneCode: string;
  due: string;
}

export function detectFollowups(input: {
  teams: Team[];
  members: Member[];
  progress: PathProgress[];
  attendance: AttendanceRecord[];
  submissions: Submission[];
  settings: Settings;
  todayIso: string;
  stuckDays?: number;
}) {
  const threshold = input.stuckDays ?? STUCK_TEAM_DAYS;
  const nowMs = Date.parse(`${input.todayIso}T00:00:00Z`);
  const progByTeam = new Map(input.progress.map((p) => [p.teamId, p]));

  const stuckTeams: StuckTeamFlag[] = [];
  for (const t of input.teams) {
    const p = progByTeam.get(t.id);
    const refIso = p?.updatedAt ?? t.createdAt;
    const refMs = Date.parse(refIso);
    if (Number.isNaN(refMs)) continue;
    const days = Math.floor((nowMs - refMs) / 86_400_000);
    if (days >= threshold) {
      stuckTeams.push({ teamId: t.id, teamName: t.name, daysSinceUpdate: days });
    }
  }

  const absentMembers: AbsentMemberFlag[] = [];
  for (const m of input.members) {
    const mine = input.attendance
      .filter((a) => a.email === m.email)
      .sort((a, b) => b.session - a.session);
    if (mine.length >= 2 && mine[0].status === "absent" && mine[1].status === "absent") {
      let streak = 0;
      for (const r of mine) {
        if (r.status === "absent") streak++;
        else break;
      }
      absentMembers.push({ email: m.email, name: m.name, teamId: m.teamId, consecutiveAbsent: streak });
    }
  }

  const missedMilestones: MissedMilestoneFlag[] = [];
  for (const t of input.teams) {
    for (const ms of MILESTONES) {
      const due = input.settings.milestones[ms.id]?.due ?? defaultDue(input.settings.startDate, ms);
      if (!due || due >= input.todayIso) continue;
      const sub = input.submissions.find((x) => x.teamId === t.id && x.milestoneId === ms.id);
      if (!sub) {
        missedMilestones.push({ teamId: t.id, teamName: t.name, milestoneCode: ms.code, due });
      }
    }
  }

  return { stuckTeams, absentMembers, missedMilestones };
}
