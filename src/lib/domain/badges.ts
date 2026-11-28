import { MILESTONES } from "@/content/schedule";
import { getSettings, type Store } from "@/lib/store";
import { C, type AttendanceRecord, type Doubt, type KitDoc, type Member, type PathProgress, type Submission, type Team } from "@/lib/types";
import { attendanceSummary, longestStreak, memberAttendance } from "./attendance";
import { kitLines } from "./kits";

export interface BadgeInputs {
  member: Member;
  team: Team | null;
  maxTeamSize: number;
  kitComplete: boolean;
  doubts: Doubt[];
  submissions: Submission[];
  attendance: AttendanceRecord[];
  /** how many build-path steps the team has ticked */
  pathSteps: number;
}

export async function loadBadgeInputs(s: Store, member: Member, team: Team | null): Promise<BadgeInputs> {
  const settings = await getSettings(s);
  const attendance = await memberAttendance(s, member.email);
  let kitComplete = false;
  let doubts: Doubt[] = [];
  let submissions: Submission[] = [];
  let pathSteps = 0;
  if (team) {
    const kit = await s.get<KitDoc>(C.kits, team.id);
    const lines = kitLines(team, kit);
    kitComplete = !!lines && lines.length > 0 && lines.every((l) => l.held >= l.required);
    doubts = await s.list<Doubt>(C.doubts, { where: { teamId: team.id } });
    submissions = await s.list<Submission>(C.submissions, { where: { teamId: team.id } });
    pathSteps = Object.keys((await s.get<PathProgress>(C.pathProgress, team.id))?.done ?? {}).length;
  }
  return { member, team, maxTeamSize: settings.maxTeamSize, kitComplete, doubts, submissions, attendance, pathSteps };
}

const earliest = (xs: (string | null | undefined)[]): string | null => xs.filter((x): x is string => !!x).sort()[0] ?? null;

/** Badge id to the date it was earned (null when the date is not known). Badges not earned are absent. */
export function earnedBadges(i: BadgeInputs): Map<string, string | null> {
  const out = new Map<string, string | null>();
  const give = (id: string, ok: boolean, at: string | null = null) => ok && out.set(id, at);
  const t = i.team;
  give("team-up", !!t, i.member.createdAt);
  give("full-crew", !!t && t.memberEmails.length >= i.maxTeamSize);
  give("track-chosen", !!t && t.trackId != null, t?.trackPickedAt ?? null);
  give("kit-collected", i.kitComplete);
  const mine = i.doubts.filter((d) => d.askedBy === i.member.email);
  give("first-doubt", mine.length > 0, earliest(mine.map((d) => d.createdAt)));
  give("unstuck", i.doubts.some((d) => d.status === "resolved"));
  give("first-handin", i.submissions.length > 0, earliest(i.submissions.map((x) => x.submittedAt)));
  for (const m of MILESTONES) {
    const ok = i.submissions.find((x) => x.milestoneId === m.id && x.status === "approved");
    give(`${m.id}-cleared`, !!ok, ok?.reviewedAt ?? null);
  }
  const sum = attendanceSummary(i.attendance);
  const attended = i.attendance.filter((r) => r.status === "present" || r.status === "late");
  give("showing-up", attended.length > 0, earliest(attended.map((r) => r.markedAt)));
  give("never-missed", sum.counted >= 2 && sum.absent === 0);
  give("on-a-roll", longestStreak(i.attendance) >= 3);
  give("on-the-path", i.pathSteps >= 5);
  give("pathfinder", i.pathSteps >= 15);
  return out;
}
