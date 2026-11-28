import { C, type Actor, type MilestoneSetting, type Team, type TrackSlot } from "@/lib/types";
import { MILESTONE_IDS, type MilestoneId } from "@/content/schedule";
import { now } from "@/lib/ids";
import { ok, Rejected, type ActionResult } from "@/lib/result";
import type { Store } from "@/lib/store";
import { cleanName, logTx, settingsTx } from "./common";

export interface SettingsInput {
  editionName: string;
  startDate: string | null;
  seatsPerTrack: number;
  maxTeamSize: number;
  selfFormation: boolean;
  swapRequests: boolean;
  scannerOn: boolean;
  scannerLaptop: boolean;
  showLeaderboard: boolean;
  /** left out means "keep what it is now" */
  liveRefresh?: boolean;
  /** scans per participant per day, 0 for no limit. Left out means "keep what it is now" */
  scanLimit?: number;
  milestones: Record<MilestoneId, MilestoneSetting>;
}

const isoDate = (v: string | null): boolean => v === null || (/^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`)));

/** Event-wide switches and numbers. Never lowers a limit below what is already in use. */
export async function updateSettings(s: Store, actor: Actor, input: SettingsInput): Promise<ActionResult> {
  const name = cleanName(input.editionName, 60);
  if (name.length < 2) throw new Rejected("Give the event a name.");
  if (!isoDate(input.startDate)) throw new Rejected("The start date is not a valid date.");
  if (!Number.isInteger(input.seatsPerTrack) || input.seatsPerTrack < 1 || input.seatsPerTrack > 6) throw new Rejected("Teams per track must be between 1 and 6.");
  if (!Number.isInteger(input.maxTeamSize) || input.maxTeamSize < 2 || input.maxTeamSize > 8) throw new Rejected("Team size must be between 2 and 8.");
  for (const id of MILESTONE_IDS) {
    const m = input.milestones[id];
    if (!m || !isoDate(m.due)) throw new Rejected(`The due date for ${id.toUpperCase()} is not a valid date.`);
  }
  return s.transaction(async (tx) => {
    const current = await settingsTx(tx);
    const teams = await tx.list<Team>(C.teams);
    const slots = await tx.list<TrackSlot>(C.slots);
    const big = teams.find((t) => t.memberEmails.length > input.maxTeamSize);
    if (big) throw new Rejected(`${big.name} already has ${big.memberEmails.length} members. Move people first, or keep the limit at ${big.memberEmails.length} or more.`);
    const crowded = slots.find((x) => x.teamIds.length > input.seatsPerTrack);
    if (crowded) throw new Rejected(`Track ${crowded.trackId} already has ${crowded.teamIds.length} teams. Move a team first, or keep the limit at ${crowded.teamIds.length} or more.`);
    tx.set(C.settings, "main", {
      ...current,
      editionName: name,
      startDate: input.startDate,
      seatsPerTrack: input.seatsPerTrack,
      maxTeamSize: input.maxTeamSize,
      selfFormation: input.selfFormation,
      swapRequests: input.swapRequests,
      scannerOn: input.scannerOn,
      scannerLaptop: input.scannerLaptop,
      showLeaderboard: input.showLeaderboard,
      liveRefresh: input.liveRefresh ?? current.liveRefresh,
      scanLimit: input.scanLimit === undefined ? current.scanLimit : Math.min(Math.max(Math.round(input.scanLimit), 0), 50),
      milestones: input.milestones,
      updatedAt: now(),
      updatedBy: actor.email,
    });
    logTx(tx, actor, "settings.update", "Updated the event settings");
    return ok("Settings saved.");
  });
}
