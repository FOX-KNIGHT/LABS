import type { Capability, HostLevel } from "./types";

const ALL: readonly Capability[] = [
  "issue.manage",
  "stock.view",
  "teams.view",
  "teams.manage",
  "tracks.manage",
  "doubts.manage",
  "submissions.review",
  "announcements.manage",
  "scoring.manage",
  "reports.view",
  "activity.view",
  "hosts.manage",
  "attendance.mark",
];

/**
 * What each host level may do. This is the single place to change it.
 * Mentors and volunteers can also see the team list (read only), because they need it to find a team.
 */
export const LEVEL_CAPS: Record<HostLevel, readonly Capability[]> = {
  lead: ALL,
  mentor: ["doubts.manage", "submissions.review", "teams.view", "attendance.mark"],
  volunteer: ["issue.manage", "stock.view", "teams.view", "attendance.mark"],
};

export function can(level: HostLevel | null | undefined, cap: Capability): boolean {
  return !!level && LEVEL_CAPS[level].includes(cap);
}

export function capsOf(level: HostLevel): readonly Capability[] {
  return LEVEL_CAPS[level];
}
