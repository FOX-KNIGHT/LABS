import { C, type Actor, type PickMode, type Settings, type Team, type TrackSlot } from "@/lib/types";
import { isTrackId, TRACKS, getTrack } from "@/content/tracks";
import type { TrackId } from "@/content/part-types";
import { now, shuffle } from "@/lib/ids";
import { ok, Rejected, type ActionResult } from "@/lib/result";
import { getSettings, type Store } from "@/lib/store";
import { logTx, settingsTx } from "./common";

/** The team whose turn it is: the first team in the drawn order that has no track yet. */
export function nextTurnTeamId(settings: Settings, teams: Team[]): string | null {
  const free = new Set(teams.filter((t) => t.trackId == null).map((t) => t.id));
  return settings.pickOrder.find((id) => free.has(id)) ?? null;
}

export interface TrackBoardRow {
  trackId: TrackId;
  seats: number;
  taken: number;
  teams: { id: string; name: string }[];
}

export async function trackBoard(s: Store): Promise<{ rows: TrackBoardRow[]; settings: Settings; teams: Team[]; nextTeamId: string | null }> {
  const [slots, teams, st] = await Promise.all([s.list<TrackSlot>(C.slots), s.list<Team>(C.teams), getSettings(s)]);
  const byTeam = new Map(teams.map((t) => [t.id, t]));
  const rows = TRACKS.map((t) => {
    const slot = slots.find((x) => x.trackId === t.id);
    const ids = (slot?.teamIds ?? []).filter((id) => byTeam.has(id));
    return { trackId: t.id, seats: st.seatsPerTrack, taken: ids.length, teams: ids.map((id) => ({ id, name: byTeam.get(id)?.name ?? id })) };
  });
  return { rows, settings: st, teams, nextTeamId: nextTurnTeamId(st, teams) };
}

/** A team picks its own track, following the pick mode and the seat limit. */
export async function pickTrack(s: Store, actor: Actor, teamId: string, trackId: number): Promise<ActionResult> {
  if (!isTrackId(trackId)) throw new Rejected("Choose one of the six tracks.");
  return s.transaction(async (tx) => {
    const settings = await settingsTx(tx);
    const teams = await tx.list<Team>(C.teams);
    const team = teams.find((t) => t.id === teamId);
    if (!team) throw new Rejected("Team not found.");
    if (actor.role === "member" && !team.memberEmails.includes(actor.email)) throw new Rejected("That is not your team.");
    if (team.trackId != null) throw new Rejected("Your team already has a track. Ask the organisers to change it.");
    if (settings.trackPickMode === "closed") throw new Rejected("Track picking has not opened yet.");
    if (settings.trackPickMode === "turns") {
      const next = nextTurnTeamId(settings, teams);
      if (next !== teamId) {
        const who = teams.find((t) => t.id === next)?.name;
        throw new Rejected(who ? `It is ${who}'s turn to pick.` : "Your team is not in the pick order yet.");
      }
    }
    const slot = (await tx.get<TrackSlot>(C.slots, String(trackId))) ?? { trackId: trackId as TrackId, teamIds: [] };
    if (slot.teamIds.length >= settings.seatsPerTrack) throw new Rejected("That track is full. Pick another one.");
    const at = now();
    tx.set(C.slots, String(trackId), { ...slot, teamIds: [...slot.teamIds, teamId] });
    tx.update(C.teams, teamId, { trackId, trackPickedAt: at });
    logTx(tx, actor, "track.pick", `${team.name} picked Track ${trackId} (${getTrack(trackId)?.name})`, teamId);
    return ok(`Your team picked ${getTrack(trackId)?.name}.`);
  });
}

/** A host sets, changes or clears a team's track. The seat limit still applies. */
export async function assignTrack(s: Store, actor: Actor, teamId: string, trackId: number | null): Promise<ActionResult> {
  if (trackId != null && !isTrackId(trackId)) throw new Rejected("Choose one of the six tracks.");
  return s.transaction(async (tx) => {
    const settings = await settingsTx(tx);
    const team = await tx.get<Team>(C.teams, teamId);
    if (!team) throw new Rejected("Team not found.");
    if (team.trackId === trackId) return ok("No change.");
    if (team.trackId != null) {
      const old = await tx.get<TrackSlot>(C.slots, String(team.trackId));
      if (old) tx.set(C.slots, String(team.trackId), { ...old, teamIds: old.teamIds.filter((id) => id !== teamId) });
    }
    if (trackId != null) {
      const slot = (await tx.get<TrackSlot>(C.slots, String(trackId))) ?? { trackId: trackId as TrackId, teamIds: [] };
      if (slot.teamIds.length >= settings.seatsPerTrack) throw new Rejected(`Track ${trackId} is full.`);
      tx.set(C.slots, String(trackId), { ...slot, teamIds: [...slot.teamIds, teamId] });
    }
    tx.update(C.teams, teamId, { trackId, trackPickedAt: trackId == null ? null : now() });
    logTx(tx, actor, "track.assign", trackId == null ? `Cleared the track of ${team.name}` : `Assigned ${team.name} to Track ${trackId}`, teamId);
    return ok(trackId == null ? "Track cleared." : `${team.name} is on Track ${trackId}.`);
  });
}

export async function setPickMode(s: Store, actor: Actor, mode: PickMode): Promise<ActionResult> {
  return s.transaction(async (tx) => {
    const settings = await settingsTx(tx);
    if (mode === "turns" && settings.pickOrder.length === 0) throw new Rejected("Draw the pick order first.");
    tx.set(C.settings, "main", { ...settings, trackPickMode: mode, updatedAt: now(), updatedBy: actor.email });
    logTx(tx, actor, "track.mode", `Track picking set to ${mode}`);
    return ok(`Track picking is now ${mode === "closed" ? "closed" : mode === "turns" ? "in turns" : "open to everyone"}.`);
  });
}

/** Shuffle all teams into a pick order, like drawing numbers 1 to N at kickoff. */
export async function drawPickOrder(s: Store, actor: Actor): Promise<ActionResult> {
  return s.transaction(async (tx) => {
    const settings = await settingsTx(tx);
    const teams = await tx.list<Team>(C.teams);
    if (teams.length === 0) throw new Rejected("There are no teams yet.");
    const order = shuffle(teams.map((t) => t.id));
    tx.set(C.settings, "main", { ...settings, pickOrder: order, updatedAt: now(), updatedBy: actor.email });
    logTx(tx, actor, "track.draw", `Drew the pick order for ${teams.length} teams`);
    return ok(`Pick order drawn for ${teams.length} teams.`);
  });
}
