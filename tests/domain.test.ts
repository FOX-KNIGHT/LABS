import { beforeEach, describe, expect, it } from "vitest";
import { LocalStore } from "@/lib/store/local";
import { C, type Actor, type KitDoc, type Member, type Team, type TrackSlot } from "@/lib/types";
import { can, capsOf, LEVEL_CAPS } from "@/lib/permissions";
import { assignTrack, drawPickOrder, nextTurnTeamId, pickTrack, setPickMode, trackBoard } from "@/lib/domain/tracks";
import { issueFullKit, kitLines, ledgerFor, moveParts, returnAll, stockRows } from "@/lib/domain/kits";
import { addMemberToTeam, createTeam, decideSwap, importRoster, joinTeamByCode, requestSwap, selfCreateTeam } from "@/lib/domain/teams";
import { createHostCode, redeemHostCode, revokeHostCode } from "@/lib/domain/hosts";
import { cleanLink, leaderboard, reviewSubmission, saveScore, submitLinks } from "@/lib/domain/work";
import { LAB_STOCK } from "@/content/kits";
import { MILESTONES } from "@/content/schedule";
import { normCode } from "@/lib/ids";
import { Rejected } from "@/lib/result";
import { defaultSettings } from "@/lib/types";

const lead: Actor = { email: "lead@test.dev", name: "Lead", role: "lead" };
const volunteer: Actor = { email: "vol@test.dev", name: "Vol", role: "volunteer" };
let s: LocalStore;

beforeEach(async () => {
  s = new LocalStore(null);
  await s.set(C.settings, "main", defaultSettings());
});

async function makeTeams(n: number): Promise<Team[]> {
  const out: Team[] = [];
  for (let i = 1; i <= n; i++) {
    const r = await createTeam(s, lead, { name: `Team ${i}` });
    if (!r.ok || !r.data) throw new Error("create failed");
    out.push((await s.get<Team>(C.teams, r.data.id)) as Team);
  }
  return out;
}

describe("host levels", () => {
  it("gives the lead everything", () => {
    expect(capsOf("lead")).toHaveLength(13);
  });

  it("keeps the mentor to doubts, submissions and a read-only team list", () => {
    expect([...LEVEL_CAPS.mentor].sort()).toEqual(["attendance.mark", "doubts.manage", "submissions.review", "teams.view"]);
    expect(can("mentor", "scoring.manage")).toBe(false);
    expect(can("mentor", "issue.manage")).toBe(false);
    expect(can("mentor", "hosts.manage")).toBe(false);
  });

  it("keeps the volunteer to the parts desk and a read-only team list", () => {
    expect([...LEVEL_CAPS.volunteer].sort()).toEqual(["attendance.mark", "issue.manage", "stock.view", "teams.view"]);
    expect(can("volunteer", "doubts.manage")).toBe(false);
    expect(can("volunteer", "submissions.review")).toBe(false);
    expect(can("volunteer", "teams.manage")).toBe(false);
  });

  it("gives nothing to people who are not hosts", () => {
    expect(can(null, "teams.view")).toBe(false);
    expect(can(undefined, "issue.manage")).toBe(false);
  });
});

describe("track seats", () => {
  it("holds a track to two teams, even when six ask at the same moment", async () => {
    const teams = await makeTeams(6);
    await setPickMode(s, lead, "open");
    const results = await Promise.allSettled(teams.map((t) => pickTrack(s, lead, t.id, 1)));
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(2);
    const slot = await s.get<TrackSlot>(C.slots, "1");
    expect(slot?.teamIds).toHaveLength(2);
    const board = await trackBoard(s);
    expect(board.rows.find((r) => r.trackId === 1)).toMatchObject({ seats: 2, taken: 2 });
  });

  it("says the track is full and lets the team pick another", async () => {
    const [a, b, c] = await makeTeams(3);
    await setPickMode(s, lead, "open");
    await pickTrack(s, lead, a.id, 4);
    await pickTrack(s, lead, b.id, 4);
    await expect(pickTrack(s, lead, c.id, 4)).rejects.toThrow(/full/i);
    await expect(pickTrack(s, lead, c.id, 5)).resolves.toMatchObject({ ok: true });
  });

  it("does nothing while picking is closed", async () => {
    const [a] = await makeTeams(1);
    await expect(pickTrack(s, lead, a.id, 1)).rejects.toThrow(/not opened/i);
  });

  it("follows the drawn order in turns mode", async () => {
    const teams = await makeTeams(4);
    await expect(setPickMode(s, lead, "turns")).rejects.toThrow(/pick order/i);
    await drawPickOrder(s, lead);
    await setPickMode(s, lead, "turns");
    const { settings } = await trackBoard(s);
    const [first, second] = settings.pickOrder;
    await expect(pickTrack(s, lead, second, 1)).rejects.toThrow(/turn/i);
    await pickTrack(s, lead, first, 1);
    const after = await trackBoard(s);
    expect(after.nextTeamId).toBe(second);
    expect(nextTurnTeamId(after.settings, after.teams)).toBe(second);
    await expect(pickTrack(s, lead, second, 1)).resolves.toMatchObject({ ok: true });
    expect(teams).toHaveLength(4);
  });

  it("stops a member from picking for another team, and a team from picking twice", async () => {
    const [a, b] = await makeTeams(2);
    await addMemberToTeam(s, lead, { email: "mia@test.dev", name: "Mia", teamId: a.id });
    await setPickMode(s, lead, "open");
    const mia: Actor = { email: "mia@test.dev", name: "Mia", role: "member" };
    await expect(pickTrack(s, mia, b.id, 1)).rejects.toThrow(/not your team/i);
    await pickTrack(s, mia, a.id, 1);
    await expect(pickTrack(s, mia, a.id, 2)).rejects.toThrow(/already has a track/i);
  });

  it("lets a host move a team and frees the old seat, and keeps the old seat when the new track is full", async () => {
    const [a, b, c] = await makeTeams(3);
    await assignTrack(s, lead, a.id, 1);
    await assignTrack(s, lead, b.id, 2);
    await assignTrack(s, lead, c.id, 2);
    await expect(assignTrack(s, lead, a.id, 2)).rejects.toThrow(/full/i);
    expect((await s.get<Team>(C.teams, a.id))?.trackId).toBe(1);
    expect((await s.get<TrackSlot>(C.slots, "1"))?.teamIds).toEqual([a.id]);
    await assignTrack(s, lead, b.id, 3);
    expect((await s.get<TrackSlot>(C.slots, "2"))?.teamIds).toEqual([c.id]);
    await assignTrack(s, lead, a.id, null);
    expect((await s.get<TrackSlot>(C.slots, "1"))?.teamIds).toEqual([]);
    expect((await s.get<Team>(C.teams, a.id))?.trackId).toBeNull();
  });

  it("rejects a track that does not exist", async () => {
    const [a] = await makeTeams(1);
    await setPickMode(s, lead, "open");
    await expect(pickTrack(s, lead, a.id, 7)).rejects.toBeInstanceOf(Rejected);
  });
});

describe("parts desk", () => {
  async function teamOnTrack(trackId: number, n = 1): Promise<Team[]> {
    const teams = await makeTeams(n);
    for (const t of teams) await assignTrack(s, lead, t.id, trackId);
    return teams;
  }

  it("issues the whole family kit and tracks the stock", async () => {
    const [a] = await teamOnTrack(1);
    const r = await issueFullKit(s, volunteer, a.id);
    expect(r.ok).toBe(true);
    const kit = await s.get<KitDoc>(C.kits, a.id);
    expect(kit?.issued).toMatchObject({ esp32: 1, breadboard: 1, jumpers: 1, "usb-cable": 1, hcsr04: 2, "ir-obstacle": 2, sg90: 1, buzzer: 1, "storage-box": 1 });
    const fresh = (await s.get<Team>(C.teams, a.id)) as Team;
    expect(kitLines(fresh, kit)?.every((l) => l.status === "issued")).toBe(true);
    const rows = await stockRows(s);
    expect(rows.find((x) => x.partId === "esp32")).toMatchObject({ out: 1, available: LAB_STOCK.esp32 - 1 });
    expect((await ledgerFor(s, a.id)).length).toBe(9);
    await expect(issueFullKit(s, volunteer, a.id)).rejects.toThrow(/already complete/i);
  });

  it("will not issue more than the kit needs", async () => {
    const [a] = await teamOnTrack(1);
    await moveParts(s, volunteer, a.id, [{ partId: "esp32", qty: 1, type: "issue" }]);
    await expect(moveParts(s, volunteer, a.id, [{ partId: "esp32", qty: 1, type: "issue" }])).rejects.toThrow(/needs 1 and already holds 1/);
    await expect(moveParts(s, volunteer, a.id, [{ partId: "rc522", qty: 1, type: "issue" }])).rejects.toThrow(/needs 0/);
  });

  it("will not issue a kit before the team has a track", async () => {
    const [a] = await makeTeams(1);
    await expect(issueFullKit(s, volunteer, a.id)).rejects.toThrow(/not picked a track/i);
  });

  it("takes everything back on return and puts it back in stock", async () => {
    const [a] = await teamOnTrack(3);
    await issueFullKit(s, volunteer, a.id);
    await returnAll(s, volunteer, a.id);
    expect((await s.get<KitDoc>(C.kits, a.id))?.issued).toEqual({});
    const rows = await stockRows(s);
    expect(rows.every((r) => r.out === 0 && r.available === LAB_STOCK[r.partId])).toBe(true);
    await expect(returnAll(s, volunteer, a.id)).rejects.toThrow(/holds nothing/i);
  });

  it("writes off damaged and lost parts for good", async () => {
    const [a] = await teamOnTrack(1);
    await issueFullKit(s, volunteer, a.id);
    await moveParts(s, volunteer, a.id, [{ partId: "hcsr04", qty: 1, type: "damaged" }]);
    await moveParts(s, volunteer, a.id, [{ partId: "sg90", qty: 1, type: "lost" }]);
    await returnAll(s, volunteer, a.id);
    const rows = await stockRows(s);
    expect(rows.find((r) => r.partId === "hcsr04")).toMatchObject({ writtenOff: 1, available: LAB_STOCK.hcsr04 - 1 });
    expect(rows.find((r) => r.partId === "sg90")).toMatchObject({ writtenOff: 1, available: LAB_STOCK.sg90 - 1 });
    await expect(moveParts(s, volunteer, a.id, [{ partId: "buzzer", qty: 1, type: "return" }])).rejects.toThrow(/holds 0/);
  });

  it("lends the multimeter to one team at a time", async () => {
    const [a, b] = await makeTeams(2);
    await moveParts(s, volunteer, a.id, [{ partId: "multimeter", qty: 1, type: "issue" }]);
    await expect(moveParts(s, volunteer, a.id, [{ partId: "multimeter", qty: 1, type: "issue" }])).rejects.toThrow(/only 1 at a time/);
    await expect(moveParts(s, volunteer, b.id, [{ partId: "multimeter", qty: 1, type: "issue" }])).rejects.toThrow(/only 0 in stock/);
    await moveParts(s, volunteer, a.id, [{ partId: "multimeter", qty: 1, type: "return" }]);
    await expect(moveParts(s, volunteer, b.id, [{ partId: "multimeter", qty: 1, type: "issue" }])).resolves.toMatchObject({ ok: true });
  });

  it("is all or nothing: a bad line in a batch changes nothing", async () => {
    const [a] = await teamOnTrack(1);
    await expect(
      moveParts(s, volunteer, a.id, [
        { partId: "esp32", qty: 1, type: "issue" },
        { partId: "rc522", qty: 1, type: "issue" },
      ]),
    ).rejects.toBeInstanceOf(Rejected);
    expect(await s.get<KitDoc>(C.kits, a.id)).toBeNull();
    expect(await ledgerFor(s, a.id)).toHaveLength(0);
  });

  it("checks the part and the quantity", async () => {
    const [a] = await teamOnTrack(1);
    await expect(moveParts(s, volunteer, a.id, [])).rejects.toThrow(/nothing/i);
    await expect(moveParts(s, volunteer, a.id, [{ partId: "esp32", qty: 0, type: "issue" }])).rejects.toThrow(/quantity/i);
    await expect(moveParts(s, volunteer, a.id, [{ partId: "nope" as never, qty: 1, type: "issue" }])).rejects.toThrow(/quantity/i);
  });
});

describe("roster import", () => {
  it("creates people, teams and placements, and reports the bad rows", async () => {
    const r = await importRoster(s, lead, [
      { name: "Asha Roy", email: "Asha@Test.dev", regNo: "2441001", branch: "CSE", team: "Nova", section: "a" },
      { name: "Ben Das", email: "ben@test.dev", team: "nova" },
      { name: "Chitra", email: "not-an-email" },
      { name: "Dev", email: "dev@test.dev" },
    ]);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.data).toMatchObject({ created: 3, updated: 0, teamsCreated: 1, assigned: 2 });
    expect(r.data?.skipped).toEqual([{ row: 4, reason: "Invalid email" }]);
    const asha = await s.get<Member>(C.members, "asha@test.dev");
    expect(asha).toMatchObject({ name: "Asha Roy", regNo: "2441001", status: "invited", source: "roster" });
    const teams = await s.list<Team>(C.teams);
    expect(teams).toHaveLength(1);
    expect(teams[0].memberEmails.sort()).toEqual(["asha@test.dev", "ben@test.dev"]);
    expect(teams[0].section).toBe("A");
    expect((await s.get<Member>(C.members, "dev@test.dev"))?.teamId).toBeNull();
  });

  it("updates people on a second import instead of duplicating them", async () => {
    await importRoster(s, lead, [{ name: "Asha", email: "asha@test.dev", team: "Nova" }]);
    const r = await importRoster(s, lead, [{ name: "Asha Roy", email: "asha@test.dev", branch: "ECE", team: "Pulse" }]);
    expect(r.ok && r.data).toMatchObject({ created: 0, updated: 1, teamsCreated: 1, assigned: 1 });
    expect(await s.list<Member>(C.members)).toHaveLength(1);
    const teams = await s.list<Team>(C.teams);
    expect(teams.find((t) => t.name === "Nova")?.memberEmails).toEqual([]);
    expect(teams.find((t) => t.name === "Pulse")?.memberEmails).toEqual(["asha@test.dev"]);
  });

  it("stops at the team size limit", async () => {
    const rows = Array.from({ length: 6 }, (_, i) => ({ name: `P${i}`, email: `p${i}@test.dev`, team: "Full" }));
    const r = await importRoster(s, lead, rows);
    expect(r.ok && r.data?.assigned).toBe(5);
    expect(r.ok && r.data?.skipped).toEqual([{ row: 7, reason: "Full is full" }]);
  });

  it("refuses an empty or oversized file", async () => {
    await expect(importRoster(s, lead, [])).rejects.toThrow(/no rows/i);
    await expect(importRoster(s, lead, Array.from({ length: 301 }, (_, i) => ({ name: "x", email: `x${i}@t.dev` })))).rejects.toThrow(/300/);
  });
});

describe("forming teams", () => {
  it("lets a student create a team and a friend join it with the code", async () => {
    const made = await selfCreateTeam(s, { email: "kai@test.dev", name: "Kai" }, "Orbit");
    expect(made.ok).toBe(true);
    const team = (await s.list<Team>(C.teams))[0];
    expect(team.code).toHaveLength(6);
    const joined = await joinTeamByCode(s, { email: "lu@test.dev", name: "Lu" }, team.code);
    expect(joined).toMatchObject({ ok: true });
    expect((await s.get<Team>(C.teams, team.id))?.memberEmails).toEqual(["kai@test.dev", "lu@test.dev"]);
    expect(await joinTeamByCode(s, { email: "zed@test.dev", name: "Zed" }, "NOCODE")).toBeNull();
    await expect(joinTeamByCode(s, { email: "lu@test.dev", name: "Lu" }, team.code)).rejects.toThrow(/already registered/i);
  });

  it("closes team creation and joining when the hosts turn self-formation off", async () => {
    await s.set(C.settings, "main", { ...defaultSettings(), selfFormation: false });
    await expect(selfCreateTeam(s, { email: "kai@test.dev", name: "Kai" }, "Orbit")).rejects.toThrow(/closed/i);
  });

  it("stops a team from growing past the limit", async () => {
    await selfCreateTeam(s, { email: "a@test.dev", name: "A" }, "Orbit");
    const team = (await s.list<Team>(C.teams))[0];
    for (const n of ["b", "c", "d", "e"]) await joinTeamByCode(s, { email: `${n}@test.dev`, name: n }, team.code);
    await expect(joinTeamByCode(s, { email: "f@test.dev", name: "F" }, team.code)).rejects.toThrow(/full/i);
  });

  it("swaps two people when the hosts approve", async () => {
    await importRoster(s, lead, [
      { name: "Asha", email: "asha@test.dev", team: "Nova" },
      { name: "Ben", email: "ben@test.dev", team: "Pulse" },
    ]);
    const asha = (await s.get<Member>(C.members, "asha@test.dev")) as Member;
    const sent = await requestSwap(s, asha, { kind: "swap", withEmail: "ben@test.dev", reason: "We work better together" });
    expect(sent.ok).toBe(true);
    await expect(requestSwap(s, asha, { kind: "swap", withEmail: "ben@test.dev", reason: "again" })).rejects.toThrow(/already have a request/i);
    const swaps = await s.list<{ id: string }>(C.swaps);
    const done = await decideSwap(s, lead, swaps[0].id, true, "ok");
    expect(done.ok).toBe(true);
    const teams = await s.list<Team>(C.teams);
    expect(teams.find((t) => t.name === "Nova")?.memberEmails).toEqual(["ben@test.dev"]);
    expect(teams.find((t) => t.name === "Pulse")?.memberEmails).toEqual(["asha@test.dev"]);
    await expect(decideSwap(s, lead, swaps[0].id, false, "")).rejects.toThrow(/already decided/i);
  });
});

describe("host invite codes", () => {
  it("lets a person become a host with a valid code, once", async () => {
    const made = await createHostCode(s, lead, { level: "mentor", maxUses: 1, days: 7, note: "Week 1 mentors" });
    expect(made.ok).toBe(true);
    const code = normCode(made.ok ? (made.data?.code ?? "") : "");
    expect(code).toHaveLength(12);
    const r = await redeemHostCode(s, { email: "m1@test.dev", name: "M1" }, code);
    expect(r).toMatchObject({ ok: true, data: { level: "mentor" } });
    await expect(redeemHostCode(s, { email: "m2@test.dev", name: "M2" }, code)).rejects.toThrow(/not valid/i);
  });

  it("answers null for a code that is not a host code, so it can be tried as a team code", async () => {
    expect(await redeemHostCode(s, { email: "x@test.dev", name: "X" }, "ABC123")).toBeNull();
  });

  it("rejects a revoked code", async () => {
    const made = await createHostCode(s, lead, { level: "volunteer", maxUses: 5, days: 7, note: "" });
    const code = normCode(made.ok ? (made.data?.code ?? "") : "");
    await revokeHostCode(s, lead, code);
    await expect(redeemHostCode(s, { email: "v@test.dev", name: "V" }, code)).rejects.toThrow(/not valid/i);
  });
});

describe("submissions and marks", () => {
  const m1 = MILESTONES[0];
  const links = Object.fromEntries(m1.fields.filter((f) => f.required).map((f) => [f.key, "https://github.com/aurix/demo"]));

  it("accepts only full https links", () => {
    expect(cleanLink("https://github.com/a/b")).toBe("https://github.com/a/b");
    expect(cleanLink("http://github.com/a/b")).toBeNull();
    expect(cleanLink("javascript:alert(1)")).toBeNull();
    expect(cleanLink("github.com/a/b")).toBeNull();
    expect(cleanLink("https://localhost/x")).toBeNull();
  });

  it("takes links, locks an approved submission and lets a mentor reopen it", async () => {
    const [team] = await makeTeams(1);
    await expect(submitLinks(s, lead, team, "m1", { links: {}, note: "" })).rejects.toThrow(/Add a link/);
    await expect(submitLinks(s, lead, team, "m1", { links: { ...links, [m1.fields[0].key]: "http://insecure.dev/x" }, note: "" })).rejects.toThrow(/https/);
    await submitLinks(s, lead, team, "m1", { links, note: "first try" });
    await submitLinks(s, lead, team, "m1", { links, note: "second try" });
    const id = `${team.id}__m1`;
    await expect(reviewSubmission(s, lead, id, "changes", "")).rejects.toThrow(/what to change/i);
    await reviewSubmission(s, lead, id, "approved", "Nice");
    await expect(submitLinks(s, lead, team, "m1", { links, note: "late edit" })).rejects.toThrow(/approved and locked/i);
  });

  it("keeps marks inside the rubric and ranks teams", async () => {
    const [a, b] = await makeTeams(2);
    await addMemberToTeam(s, lead, { email: "mia@test.dev", name: "Mia", teamId: a.id });
    await expect(saveScore(s, lead, a.id, { m1: 7, m2: null, m3: null, prototype: null, documentation: null, viva: {}, notes: "" })).rejects.toThrow(/between 0 and 6/);
    await saveScore(s, lead, a.id, { m1: 6, m2: 7, m3: 7, prototype: 38, documentation: 18, viva: { "mia@test.dev": 18 }, notes: "" });
    await saveScore(s, lead, b.id, { m1: 3, m2: null, m3: null, prototype: 20, documentation: null, viva: {}, notes: "" });
    const rows = leaderboard(await s.list<Team>(C.teams), await s.list(C.scores));
    expect(rows[0]).toMatchObject({ teamId: a.id, teamMark: 76, vivaAvg: 18, total: 94 });
    expect(rows[1]).toMatchObject({ teamId: b.id, teamMark: 23, vivaAvg: null, total: 23 });
  });
});
