import { allStepIds, stepsFor, type PathStep } from "@/content/path";
import { now } from "@/lib/ids";
import { ok, Rejected, type ActionResult } from "@/lib/result";
import type { Store } from "@/lib/store";
import { C, type Actor, type PathProgress, type Team } from "@/lib/types";

export async function getPathProgress(s: Store, teamId: string): Promise<PathProgress | null> {
  return s.get<PathProgress>(C.pathProgress, teamId);
}

/** Tick or untick a step for a whole team. Only members of that team may do it. */
export async function setStep(s: Store, actor: Actor, teamId: string, stepId: string, done: boolean): Promise<ActionResult> {
  return s.transaction(async (tx) => {
    const team = await tx.get<Team>(C.teams, teamId);
    if (!team) throw new Rejected("Team not found.");
    if (!team.memberEmails.includes(actor.email)) throw new Rejected("Only members of this team can tick its steps.");
    if (team.trackId == null) throw new Rejected("Pick a track first. Your build path follows your track.");
    if (!allStepIds(team.trackId).includes(stepId)) throw new Rejected("That step is not on your team's path.");
    const cur = await tx.get<PathProgress>(C.pathProgress, teamId);
    const next = { ...(cur?.done ?? {}) };
    if (done) next[stepId] = { by: actor.email, byName: actor.name, at: now() };
    else delete next[stepId];
    tx.set(C.pathProgress, teamId, { teamId, done: next, updatedAt: now() } satisfies PathProgress);
    return ok(done ? "Step ticked." : "Step unticked.");
  });
}

export interface PathSummary {
  weeks: { week: number; name: string; done: number; total: number }[];
  done: number;
  total: number;
  percent: number;
  /** the first step nobody has ticked yet, with its week */
  next: { week: number; step: PathStep } | null;
}

export function pathSummary(trackId: number | null | undefined, progress: Pick<PathProgress, "done"> | null): PathSummary {
  const done = progress?.done ?? {};
  const weeks = stepsFor(trackId).map((w) => ({ week: w.week, name: w.name, done: w.steps.filter((s) => done[s.id]).length, total: w.steps.length }));
  const total = weeks.reduce((n, w) => n + w.total, 0);
  const got = weeks.reduce((n, w) => n + w.done, 0);
  let next: PathSummary["next"] = null;
  for (const w of stepsFor(trackId)) {
    const s = w.steps.find((x) => !done[x.id]);
    if (s) {
      next = { week: w.week, step: s };
      break;
    }
  }
  return { weeks, done: got, total, percent: total ? Math.round((got / total) * 100) : 0, next };
}

export interface ThisWeekData {
  week: number;
  name: string;
  goal: string;
  done: number;
  total: number;
  /** up to three steps still to do this week */
  todo: PathStep[];
}

/** What to show for the current week. Before the event starts it shows Week 1, after it ends Week 4. */
export function thisWeek(trackId: number | null | undefined, progress: Pick<PathProgress, "done"> | null, currentWeek: number | null): ThisWeekData | null {
  const weeks = stepsFor(trackId);
  if (!weeks.length) return null;
  const n = Math.min(4, Math.max(1, currentWeek ?? 1));
  const w = weeks[n - 1];
  const done = progress?.done ?? {};
  return { week: w.week, name: w.name, goal: w.goal, done: w.steps.filter((s) => done[s.id]).length, total: w.steps.length, todo: w.steps.filter((s) => !done[s.id]).slice(0, 3) };
}
