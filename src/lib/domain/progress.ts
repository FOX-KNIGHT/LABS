import { BADGES } from "@/content/badges";
import { getSettings, type Store } from "@/lib/store";
import { C, type Member, type Team, type TeamScore } from "@/lib/types";
import { attendanceSummary } from "./attendance";
import { earnedBadges, loadBadgeInputs } from "./badges";
import { leaderboard, type LeaderRow } from "./work";

export interface ProgressSummary {
  attendancePercent: number | null;
  sessionsMarked: number;
  badgesEarned: number;
  badgesTotal: number;
  /** only when the hosts have published the leaderboard and the team has marks */
  rank: { position: number; of: number } | null;
}

// The rank on a student's Home is the same for everyone, and reading every team and score for it costs two reads per team.
// So each server instance builds it once every five minutes. Scores change a few times a week, so a rank that is a few
// minutes old does no harm, and the Rankings tab on the Progress page always reads the current scores.
const RANK_TTL_MS = 5 * 60_000;
let rankCache: { store: Store; at: number; rows: LeaderRow[] } | null = null;
async function scoredTeams(s: Store): Promise<LeaderRow[]> {
  if (rankCache && rankCache.store === s && Date.now() - rankCache.at < RANK_TTL_MS) return rankCache.rows;
  const rows = leaderboard(await s.list<Team>(C.teams), await s.list<TeamScore>(C.scores)).filter((r) => r.scored);
  rankCache = { store: s, at: Date.now(), rows };
  return rows;
}

export async function progressSummary(s: Store, member: Member, team: Team | null): Promise<ProgressSummary> {
  const inputs = await loadBadgeInputs(s, member, team);
  const sum = attendanceSummary(inputs.attendance);
  let rank: ProgressSummary["rank"] = null;
  const settings = await getSettings(s);
  if (settings.showLeaderboard && team) {
    const rows = await scoredTeams(s);
    const at = rows.findIndex((r) => r.teamId === team.id);
    if (at >= 0) rank = { position: at + 1, of: rows.length };
  }
  return { attendancePercent: sum.percent, sessionsMarked: sum.marked, badgesEarned: earnedBadges(inputs).size, badgesTotal: BADGES.length, rank };
}
