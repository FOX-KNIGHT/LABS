import { C, type KitDoc, type Settings, type Team } from "@/lib/types";
import { currentWeek } from "@/content/schedule";
import { getSettings, type Store } from "@/lib/store";
import { requiredKit } from "./kits";

/** The numbers shown on the host overview. Everything is counted in one pass so the page loads fast. */
export interface HostOverview {
  settings: Settings;
  week: number | null;
  participants: number;
  unplaced: number;
  teams: number;
  teamsWithTrack: number;
  teamsWithoutTrack: number;
  emptyTeams: number;
  doubtsOpen: number;
  doubtsAnswered: number;
  submissionsWaiting: number;
  submissionsChanges: number;
  swapsPending: number;
  kitsComplete: number;
  kitsPartial: number;
  kitsNotStarted: number;
}

export async function hostOverview(s: Store): Promise<HostOverview> {
  // Teams and kits are read, because the kit progress is worked out from them. The rest are only numbers, and this page is
  // opened often, so they are counted (one read for every 1,000 documents) instead of read (one for every document).
  const [settings, teams, kits, participants, unplaced, doubtsOpen, doubtsAnswered, submissionsWaiting, submissionsChanges, swapsPending] = await Promise.all([
    getSettings(s),
    s.list<Team>(C.teams),
    s.list<KitDoc>(C.kits),
    s.count(C.members),
    s.count(C.members, { teamId: null }),
    s.count(C.doubts, { status: "open" }),
    s.count(C.doubts, { status: "answered" }),
    s.count(C.submissions, { status: "submitted" }),
    s.count(C.submissions, { status: "changes" }),
    s.count(C.swaps, { status: "pending" }),
  ]);
  let kitsComplete = 0;
  let kitsPartial = 0;
  let kitsNotStarted = 0;
  for (const t of teams) {
    const need = requiredKit(t);
    if (!need) continue;
    const held = kits.find((k) => k.teamId === t.id)?.issued ?? {};
    const lines = Object.entries(need).filter(([, n]) => (n ?? 0) > 0) as [keyof typeof need, number][];
    const have = lines.reduce((n, [p, q]) => n + Math.min(held[p] ?? 0, q), 0);
    const want = lines.reduce((n, [, q]) => n + q, 0);
    if (have >= want && want > 0) kitsComplete++;
    else if (have > 0) kitsPartial++;
    else kitsNotStarted++;
  }
  return {
    settings,
    week: currentWeek(settings.startDate),
    participants,
    unplaced,
    teams: teams.length,
    teamsWithTrack: teams.filter((t) => t.trackId != null).length,
    teamsWithoutTrack: teams.filter((t) => t.trackId == null).length,
    emptyTeams: teams.filter((t) => t.memberEmails.length === 0).length,
    doubtsOpen,
    doubtsAnswered,
    submissionsWaiting,
    submissionsChanges,
    swapsPending,
    kitsComplete,
    kitsPartial,
    kitsNotStarted,
  };
}
