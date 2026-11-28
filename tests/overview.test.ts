import { describe, expect, it } from "vitest";
import { FAMILY_KIT } from "@/content/kits";
import { hostOverview } from "@/lib/domain/overview";
import { CountingStore } from "@/lib/store/count";
import { LocalStore } from "@/lib/store/local";
import { C } from "@/lib/types";

// The host overview is opened often and used to read every doubt, submission and member just to show a number.
// It now reads only the teams and kits it needs for kit progress and counts the rest. These tests pin down the numbers
// it shows and what it costs, so a change that reads whole collections again shows up here.

const TEAMS = 12;

const seed = async () => {
  const s = new CountingStore(new LocalStore(null));
  for (let i = 0; i < TEAMS; i++) {
    const members = i < 11 ? Array.from({ length: 5 }, (_, k) => `m${i}-${k}@x.org`) : [];
    await s.set(C.teams, `t${i + 1}`, {
      id: `t${i + 1}`,
      name: `Team ${i + 1}`,
      code: `CODE${i + 1}`,
      memberEmails: members,
      roles: {},
      section: null,
      trackId: i < 10 ? (i % 6) + 1 : null, // six tracks, at most two teams on each; the last two teams have not chosen
      trackPickedAt: null,
      source: "host",
      createdBy: "lead@x.org",
      createdAt: "2026-11-01T00:00:00Z",
    });
    for (const email of members) {
      await s.set(C.members, email, { email, name: email, regNo: "", branch: "", teamId: `t${i + 1}`, status: "active", source: "roster", createdAt: "2026-11-01T00:00:00Z", lastSeenAt: null });
    }
  }
  for (let k = 0; k < 5; k++) {
    const email = `free${k}@x.org`;
    await s.set(C.members, email, { email, name: email, regNo: "", branch: "", teamId: null, status: "active", source: "self", createdAt: "2026-11-01T00:00:00Z", lastSeenAt: null });
  }
  // tracks 1 and 2 are in the same family: the first team holds its whole kit, the second only a part of it
  await s.set(C.kits, "t1", { teamId: "t1", issued: { ...FAMILY_KIT["motion-flow"] }, updatedAt: "2026-11-05T00:00:00Z" });
  await s.set(C.kits, "t2", { teamId: "t2", issued: { esp32: 1 }, updatedAt: "2026-11-05T00:00:00Z" });
  for (let i = 0; i < 400; i++) await s.set(C.doubts, `d${i}`, { id: `d${i}`, status: i < 30 ? "open" : i < 50 ? "answered" : "resolved" });
  for (let i = 0; i < 40; i++) await s.set(C.submissions, `s${i}`, { id: `s${i}`, status: i < 12 ? "submitted" : i < 15 ? "changes" : "approved" });
  for (let i = 0; i < 7; i++) await s.set(C.swaps, `w${i}`, { id: `w${i}`, status: i < 2 ? "pending" : "approved" });
  s.reads = 0;
  s.writes = 0;
  return s;
};

describe("the host overview", () => {
  it("shows the right numbers", async () => {
    const s = await seed();
    const o = await hostOverview(s);
    expect(o).toMatchObject({
      participants: 60,
      unplaced: 5,
      teams: 12,
      teamsWithTrack: 10,
      teamsWithoutTrack: 2,
      emptyTeams: 1,
      doubtsOpen: 30,
      doubtsAnswered: 20,
      submissionsWaiting: 12,
      submissionsChanges: 3,
      swapsPending: 2,
      kitsComplete: 1,
      kitsPartial: 1,
      kitsNotStarted: 8,
    });
  });

  it("reads the settings, the teams and the kits, and counts everything else", async () => {
    const s = await seed();
    await hostOverview(s);
    // 1 for the settings, 12 teams, 2 kits and one read for each of the 7 counts
    expect(s.reads).toBe(1 + 12 + 2 + 7);
    expect(s.byCollection[C.doubts]).toBe(2);
    expect(s.byCollection[C.members]).toBe(2);
    expect(s.byCollection[C.submissions]).toBe(2);
    expect(s.byCollection[C.swaps]).toBe(1);
  });

  it("costs the same however many doubts and submissions have been dealt with", async () => {
    const s = await seed();
    await hostOverview(s);
    const before = s.reads;
    for (let i = 0; i < 2000; i++) await s.set(C.doubts, `later${i}`, { id: `later${i}`, status: "resolved" });
    for (let i = 0; i < 700; i++) await s.set(C.submissions, `more${i}`, { id: `more${i}`, status: "approved" });
    s.reads = 0;
    const o = await hostOverview(s);
    expect(o.doubtsOpen).toBe(30);
    expect(o.submissionsWaiting).toBe(12);
    expect(s.reads).toBe(before);
  });
});
