import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LocalStore } from "@/lib/store/local";
import { CountingStore } from "@/lib/store/count";
import { setStore } from "@/lib/store";
import { C, defaultSettings, type Actor, type Pulse, type Settings } from "@/lib/types";
import { SNAPSHOT_TTL_MS, applyPulse, bumpPulse, bumpWithin, forgetPulseSnapshot, pulseSnapshot, readPulse, teamOf } from "@/lib/domain/pulse";
import { POLL_MS, hasRisen, isWriting, mergeSeen, nextDelay, watched } from "@/lib/client/live";
import { marksOf, takeServerMarks, type Mark } from "@/lib/client/marks";
import { updateSettings } from "@/lib/domain/settings";
import { ok, fail } from "@/lib/result";
import { GET } from "@/app/api/pulse/route";

const lead: Actor = { email: "lead@test.dev", name: "Lead", role: "lead" };

const fresh = async (patch: Partial<Settings> = {}) => {
  const s = new LocalStore(null);
  await s.set(C.settings, "main", { ...defaultSettings(), ...patch });
  return s;
};

beforeEach(() => forgetPulseSnapshot());
afterEach(() => {
  setStore(null);
  vi.restoreAllMocks();
});

describe("pulse counters", () => {
  it("start at the time of the change and only touch what changed", () => {
    const p = applyPulse(null, { keys: ["ann"], teams: ["t1"] }, 5000);
    expect(p).toEqual({ ann: 5000, doubts: 0, subs: 0, att: 0, team: { t1: 5000 } });
  });

  it("always go up, even when a server clock runs behind", () => {
    const first = applyPulse(null, { keys: ["doubts"] }, 9000);
    const behind = applyPulse(first, { keys: ["doubts"] }, 4000);
    expect(behind.doubts).toBe(9001);
    expect(applyPulse(behind, { keys: ["doubts"] }, 4000).doubts).toBe(9002);
  });

  it("do not change the document they were given, and count each team on its own", () => {
    const first = applyPulse(null, { teams: ["a"] }, 100);
    const copy = JSON.parse(JSON.stringify(first)) as Pulse;
    const next = applyPulse(first, { teams: ["b", "a"] }, 200);
    expect(first).toEqual(copy);
    expect(next.team).toEqual({ a: 200, b: 200 });
  });

  it("keep the old numbers when nothing is said to have changed", () => {
    const first = applyPulse(null, { keys: ["subs", "att"] }, 100);
    expect(applyPulse(first, {}, 900)).toEqual(first);
  });

  it("are recorded in the database and keep rising", async () => {
    const s = await fresh();
    expect(await readPulse(s)).toEqual({ ann: 0, doubts: 0, subs: 0, att: 0, team: {} });
    await bumpPulse(s, { keys: ["ann"] });
    const one = await readPulse(s);
    await bumpPulse(s, { keys: ["ann"], teams: ["t9"] });
    const two = await readPulse(s);
    expect(one.ann).toBeGreaterThan(0);
    expect(two.ann).toBeGreaterThan(one.ann);
    expect(two.team.t9).toBeGreaterThan(0);
    expect(two.doubts).toBe(0);
  });

  it("start again from the clock if the document is ever cleared", async () => {
    const s = await fresh();
    await bumpPulse(s, { keys: ["att"] });
    const before = (await readPulse(s)).att;
    await s.clear([C.meta]);
    expect((await readPulse(s)).att).toBe(0);
    await new Promise((r) => setTimeout(r, 3));
    await bumpPulse(s, { keys: ["att"] });
    expect((await readPulse(s)).att).toBeGreaterThanOrEqual(before);
  });

  it("never turn a saved change into an error", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const s = await fresh();
    s.transaction = () => Promise.reject(new Error("database is busy"));
    await expect(bumpPulse(s, { keys: ["ann"] })).resolves.toBeUndefined();
    expect(warn).toHaveBeenCalled();
  });

  it("do not hold an action up for more than the time allowed", async () => {
    const s = await fresh();
    s.transaction = () => new Promise(() => {});
    const started = Date.now();
    await bumpWithin(s, { keys: ["ann"] }, 40);
    expect(Date.now() - started).toBeLessThan(1000);
  });

  it("say which team a finished action was about", () => {
    expect(teamOf(ok("done", { teamId: "t3" }))).toEqual(["t3"]);
    expect(teamOf(ok("done"))).toEqual([]);
    expect(teamOf(ok("done", { teamId: 7 }))).toEqual([]);
    expect(teamOf(fail("no"))).toEqual([]);
  });
});

describe("the shared answer", () => {
  it("is read once and then kept for a few seconds", async () => {
    const counted = new CountingStore(await fresh());
    const first = await pulseSnapshot(counted, 1_000);
    const reads = counted.reads;
    expect(reads).toBeGreaterThan(0);
    await pulseSnapshot(counted, 1_000 + SNAPSHOT_TTL_MS - 1);
    expect(counted.reads).toBe(reads);
    const later = await pulseSnapshot(counted, 1_000 + SNAPSHOT_TTL_MS + 1);
    expect(counted.reads).toBeGreaterThan(reads);
    expect(later).toEqual(first);
  });

  it("includes a change right away on the server that recorded it", async () => {
    const s = await fresh();
    const before = await pulseSnapshot(s, 1_000);
    expect(before.v.doubts).toBe(0);
    await bumpPulse(s, { keys: ["doubts"], teams: ["t1"] });
    const after = await pulseSnapshot(s, 1_001);
    expect(after.v.doubts).toBeGreaterThan(0);
    expect(after.t.t1).toBeGreaterThan(0);
  });

  it("follows the lead host's switch", async () => {
    const s = await fresh();
    expect((await pulseSnapshot(s, 1)).on).toBe(true);
    await updateSettings(s, lead, {
      editionName: "Lab", startDate: null, seatsPerTrack: 2, maxTeamSize: 5, selfFormation: true, swapRequests: true, scannerOn: true, scannerLaptop: false, showLeaderboard: false, liveRefresh: false,
      milestones: defaultSettings().milestones,
    });
    expect((await pulseSnapshot(s, 1 + SNAPSHOT_TTL_MS + 1)).on).toBe(false);
  });

  it("keeps the switch as it was when a save does not mention it", async () => {
    const s = await fresh({ liveRefresh: false });
    await updateSettings(s, lead, {
      editionName: "Lab", startDate: null, seatsPerTrack: 2, maxTeamSize: 5, selfFormation: true, swapRequests: true, scannerOn: true, scannerLaptop: false, showLeaderboard: false,
      milestones: defaultSettings().milestones,
    });
    expect(((await s.get<Settings>(C.settings, "main")) as Settings).liveRefresh).toBe(false);
  });

  it("is switched on for an event saved before the switch existed", async () => {
    const s = new LocalStore(null);
    const { liveRefresh: _gone, ...old } = defaultSettings();
    void _gone;
    await s.set(C.settings, "main", old);
    expect((await pulseSnapshot(s, 1)).on).toBe(true);
  });
});

describe("GET /api/pulse", () => {
  it("answers with counters only, for a cache to keep for a few seconds", async () => {
    const s = await fresh();
    setStore(s);
    await bumpPulse(s, { keys: ["ann"], teams: ["t1"] });
    const res = await GET();
    expect(res.status).toBe(200);
    // the hosting network may keep it for 20 seconds; the browser must always ask again and may not serve an old copy
    expect(res.headers.get("vercel-cdn-cache-control")).toBe("max-age=20");
    expect(res.headers.get("cache-control")).toBe("public, max-age=0, must-revalidate");
    const body = await res.json();
    expect(Object.keys(body).sort()).toEqual(["ok", "on", "t", "v"]);
    expect(body.ok).toBe(true);
    expect(body.on).toBe(true);
    expect(Object.keys(body.v).sort()).toEqual(["ann", "att", "doubts", "subs"]);
    expect(body.v.ann).toBeGreaterThan(0);
    expect(body.t.t1).toBeGreaterThan(0);
  });

  it("says it is unavailable, and not to be kept, when the database cannot be read", async () => {
    const s = await fresh();
    s.get = () => Promise.reject(new Error("down"));
    setStore(s);
    const res = await GET();
    expect(res.status).toBe(503);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(res.headers.get("vercel-cdn-cache-control")).toBeNull();
    expect(await res.json()).toEqual({ ok: false });
  });
});

describe("when a page refreshes itself", () => {
  const reply = { v: { ann: 50, doubts: 70 }, t: { t1: 90 } };

  it("reads only the numbers the page cares about", () => {
    expect(watched(reply, ["ann", "t:t1", "t:other", "subs"])).toEqual({ ann: 50, "t:t1": 90, "t:other": 0, subs: 0 });
    expect(watched({}, ["ann"])).toEqual({ ann: 0 });
  });

  it("refreshes only when a number has gone up", () => {
    const seen = { ann: 50, "t:t1": 90 };
    expect(hasRisen(seen, { ann: 50, "t:t1": 90 })).toBe(false);
    expect(hasRisen(seen, { ann: 51, "t:t1": 90 })).toBe(true);
    expect(hasRisen(seen, { ann: 50, "t:t1": 120 })).toBe(true);
    expect(hasRisen({}, { ann: 5 })).toBe(true);
    expect(hasRisen({ ann: 5 }, { ann: 0 })).toBe(false);
  });

  it("ignores an older answer that a cache still holds", () => {
    expect(hasRisen({ doubts: 200 }, { doubts: 150 })).toBe(false);
  });

  it("remembers the highest number it has seen", () => {
    expect(mergeSeen({ ann: 5, subs: 9 }, { ann: 3, subs: 12, att: 1 })).toEqual({ ann: 5, subs: 12, att: 1 });
  });

  it("waits longer after failures, never longer than five minutes, and spreads the checks out", () => {
    const mid = () => 0.5;
    expect(nextDelay(0, mid)).toBe(POLL_MS);
    expect(nextDelay(1, mid)).toBe(POLL_MS * 2);
    expect(nextDelay(2, mid)).toBe(300_000);
    expect(nextDelay(30, mid)).toBe(300_000);
    expect(nextDelay(0, () => 0)).toBe(Math.round(POLL_MS * 0.8));
    expect(nextDelay(0, () => 1)).toBe(Math.round(POLL_MS * 1.2));
    expect(nextDelay(-3, mid)).toBe(POLL_MS);
  });

  it("does not redraw under someone who is writing", () => {
    const el = (o: object) => o as unknown as Element;
    expect(isWriting(null)).toBe(false);
    expect(isWriting(el({ tagName: "TEXTAREA", value: "  " }))).toBe(false);
    expect(isWriting(el({ tagName: "TEXTAREA", value: "my doubt" }))).toBe(true);
    expect(isWriting(el({ tagName: "INPUT", type: "text", value: "abc" }))).toBe(true);
    expect(isWriting(el({ tagName: "INPUT", type: "text", value: "" }))).toBe(false);
    expect(isWriting(el({ tagName: "INPUT", type: "checkbox", value: "on" }))).toBe(false);
    expect(isWriting(el({ tagName: "BUTTON" }))).toBe(false);
    expect(isWriting(el({ tagName: "DIV", isContentEditable: true }))).toBe(true);
  });
});

describe("the attendance board when fresh data arrives", () => {
  type St = "present" | "late" | "absent" | "excused";
  const row = (email: string, status: St | null, by = "", at = "") => ({ email, status, by, at });

  it("leaves everything alone when nothing changed", () => {
    const rows = [row("a@x", "present", "h@x", "t1"), row("b@x", null)];
    const { take } = takeServerMarks<St>(marksOf(rows), rows, new Set());
    expect(take).toEqual({});
  });

  it("takes over a mark another host made", () => {
    const before = marksOf([row("a@x", null), row("b@x", "late", "h@x", "t1")]);
    const rows = [row("a@x", "present", "other@x", "t2"), row("b@x", "late", "h@x", "t1")];
    const { take, server } = takeServerMarks<St>(before, rows, new Set());
    expect(take).toEqual({ "a@x": { status: "present", by: "other@x", at: "t2" } });
    expect(server["b@x"]).toEqual({ status: "late", by: "h@x", at: "t1" });
  });

  it("takes over a mark that was removed", () => {
    const before = marksOf([row("a@x", "absent", "h@x", "t1")]);
    const { take } = takeServerMarks<St>(before, [row("a@x", null)], new Set());
    expect(take["a@x"]).toEqual({ status: null, by: "", at: "" });
  });

  it("never undoes a tap that is still being saved", () => {
    const before = marksOf([row("a@x", null)]);
    const rows = [row("a@x", "absent", "other@x", "t5")];
    const first = takeServerMarks<St>(before, rows, new Set(["a@x"]));
    expect(first.take).toEqual({});
    // once the tap is saved, the next draw brings in the saved value
    const next = takeServerMarks<St>(first.server, [row("a@x", "present", "me@x", "t6")], new Set());
    expect(next.take["a@x"]).toMatchObject({ status: "present", by: "me@x" });
  });

  it("adds people who joined after the page was first drawn", () => {
    const before = marksOf([row("a@x", null)]);
    const { take } = takeServerMarks<St>(before, [row("a@x", null), row("new@x", null)], new Set());
    expect(Object.keys(take)).toEqual(["new@x"]);
  });

  it("builds the first copy from the rows", () => {
    const m: Record<string, Mark<St>> = marksOf([row("a@x", "excused", "h@x", "t")]);
    expect(m["a@x"]).toEqual({ status: "excused", by: "h@x", at: "t" });
  });
});
