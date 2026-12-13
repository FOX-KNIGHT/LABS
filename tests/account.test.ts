import { beforeEach, describe, expect, it } from "vitest";
import { LocalStore } from "@/lib/store/local";
import { ALL_COLLECTIONS, C, defaultSettings, type ActivityEntry, type AttendanceRecord, type Doubt, type Member, type PathProgress, type ScanUsage, type Submission, type SwapRequest, type Team, type TeamScore } from "@/lib/types";
import { FORMER_EMAIL, FORMER_NAME, deleteMyAccount, updateHostProfile, updateMyProfile } from "@/lib/domain/account";
import { Rejected } from "@/lib/result";

const ANA = "ana@gmail.test";
const BEN = "ben@gmail.test";
const CY = "cy@gmail.test";
const LEAD = "lead@test.dev";
const AT = "2026-11-24T05:00:00.000Z";

let s: LocalStore;

const member = (email: string, name: string, teamId: string | null, extra: Partial<Member> = {}): Member => ({ email, name, regNo: "", branch: "", teamId, status: "active", source: "self", createdAt: AT, lastSeenAt: AT, ...extra });
const team = (id: string, name: string, emails: string[], extra: Partial<Team> = {}): Team => ({ id, name, code: "CODE" + id, memberEmails: emails, roles: Object.fromEntries(emails.map((e) => [e, "Builder"])), section: null, trackId: null, trackPickedAt: null, source: "self", createdBy: emails[0] ?? LEAD, createdAt: AT, ...extra });
const get = <T>(col: string, id: string) => s.get<T>(col, id);
const all = <T>(col: string) => s.list<T>(col);

async function seed() {
  s = new LocalStore(null);
  await s.set(C.settings, "main", defaultSettings());
  await s.set(C.members, ANA, member(ANA, "Ana Rao", "t1", { regNo: "22CSE001", branch: "CSE", photo: "https://photos.test/ana.jpg" }));
  await s.set(C.members, BEN, member(BEN, "Ben Roy", "t1"));
  await s.set(C.members, CY, member(CY, "Cy Das", "t2"));
  await s.set(C.teams, "t1", team("t1", "Team One", [BEN, ANA], { createdBy: ANA }));
  await s.set(C.teams, "t2", team("t2", "Team Two", [CY]));
  const reply = (id: string, by: string, byName: string, side: "member" | "host") => ({ id, by, byName, side, text: `reply from ${byName}`, at: AT });
  const doubt = (id: string, askedBy: string, askedByName: string, replies: Doubt["replies"]): Doubt => ({ id, teamId: "t1", teamName: "Team One", trackId: null, askedBy, askedByName, title: "Why is the sensor reading zero?", body: "It reads zero all the time.", category: "hardware", partId: null, status: "answered", isPublic: false, createdAt: AT, updatedAt: AT, replies });
  await s.set(C.doubts, "d1", doubt("d1", ANA, "Ana Rao", [reply("r1", ANA, "Ana Rao", "member"), reply("r2", LEAD, "Lead Host", "host"), reply("r3", BEN, "Ben Roy", "member")]));
  await s.set(C.doubts, "d2", doubt("d2", BEN, "Ben Roy", [reply("r4", ANA, "Ana Rao", "member")]));
  await s.set(C.doubts, "d3", doubt("d3", BEN, "Ben Roy", [reply("r5", LEAD, "Lead Host", "host")]));
  const sub = (id: string, by: string): Submission => ({ id, teamId: "t1", teamName: "Team One", milestoneId: id.endsWith("m1") ? "m1" : "m2", links: {}, note: "", status: "submitted", feedback: "", version: 1, submittedBy: by, submittedAt: AT, updatedAt: AT, reviewedBy: null, reviewedAt: null });
  await s.set(C.submissions, "t1__m1", sub("t1__m1", ANA));
  await s.set(C.submissions, "t1__m2", sub("t1__m2", BEN));
  const path: PathProgress = { teamId: "t1", done: { s1: { by: ANA, byName: "Ana Rao", at: AT }, s2: { by: BEN, byName: "Ben Roy", at: AT } }, updatedAt: AT };
  await s.set(C.pathProgress, "t1", path);
  const att = (n: number, email: string, name: string): AttendanceRecord => ({ id: `${n}__${email}`, session: n, email, name, teamId: "t1", status: "present", note: "", markedBy: LEAD, markedByName: "Lead Host", markedAt: AT });
  await s.set(C.attendance, `1__${ANA}`, att(1, ANA, "Ana Rao"));
  await s.set(C.attendance, `2__${ANA}`, att(2, ANA, "Ana Rao"));
  await s.set(C.attendance, `1__${BEN}`, att(1, BEN, "Ben Roy"));
  const scan = (email: string, used: number): ScanUsage => ({ id: `${email}__2026-11-24`, email, day: "2026-11-24", used, updatedAt: AT });
  await s.set(C.scanUsage, `${ANA}__2026-11-24`, scan(ANA, 3));
  await s.set(C.scanUsage, `${ANA}__2026-11-23`, { ...scan(ANA, 5), id: `${ANA}__2026-11-23`, day: "2026-11-23" });
  await s.set(C.scanUsage, `${BEN}__2026-11-24`, scan(BEN, 2));
  const score: TeamScore = { teamId: "t1", m1: 4, m2: null, m3: null, prototype: null, documentation: null, viva: { [ANA]: 8, [BEN]: 7 }, notes: "", updatedBy: LEAD, updatedAt: AT };
  await s.set(C.scores, "t1", score);
  const swap = (id: string, requester: string, requesterName: string, withEmail: string | null, withName: string | null, status: SwapRequest["status"]): SwapRequest => ({ id, requester, requesterName, teamId: "t1", teamName: "Team One", kind: "swap", withEmail, withName, toTeamId: null, toTeamName: null, reason: `${requesterName} would like to move`, status, createdAt: AT, decidedBy: null, decidedAt: null, decisionNote: "" });
  await s.set(C.swaps, "s1", swap("s1", ANA, "Ana Rao", CY, "Cy Das", "pending"));
  await s.set(C.swaps, "s2", swap("s2", BEN, "Ben Roy", ANA, "Ana Rao", "approved"));
  const act = (id: string, actor: string, actorName: string, summary: string, target = "t1"): ActivityEntry => ({ id, at: AT, actor, actorName, actorRole: actor === LEAD ? "lead" : "member", action: "x", summary, target });
  await s.set(C.activity, "a1", act("a1", ANA, "Ana Rao", "Ana Rao asked a doubt"));
  await s.set(C.activity, "a2", act("a2", ANA, "Ana Rao", `Ana Rao (${ANA}) joined Team One`, ANA));
  await s.set(C.activity, "a3", act("a3", BEN, "Ben Roy", "Ben Roy asked a doubt"));
  await s.set(C.activity, "a4", act("a4", LEAD, "Lead Host", "Placed Ana Rao in Team One"));
}

const ana = async () => (await get<Member>(C.members, ANA)) as Member;
const run = async (email = ANA) => deleteMyAccount(s, (await get<Member>(C.members, email)) as Member);

beforeEach(seed);

describe("a participant deleting their own account", () => {
  it("removes the profile and the place in the team, and no one else's", async () => {
    const r = await run();
    expect(r.ok).toBe(true);
    expect(await get(C.members, ANA)).toBeNull();
    const t1 = (await get<Team>(C.teams, "t1")) as Team;
    expect(t1.memberEmails).toEqual([BEN]);
    expect(Object.keys(t1.roles)).toEqual([BEN]);
    expect(await get(C.members, BEN)).not.toBeNull();
    expect(await get(C.members, CY)).not.toBeNull();
    expect((await get<Team>(C.teams, "t2"))?.memberEmails).toEqual([CY]);
  });

  it("removes their scan counts, attendance and viva mark, and only theirs", async () => {
    await run();
    expect((await all<ScanUsage>(C.scanUsage)).map((u) => u.email)).toEqual([BEN]);
    expect((await all<AttendanceRecord>(C.attendance)).map((a) => a.email)).toEqual([BEN]);
    expect(((await get<TeamScore>(C.scores, "t1")) as TeamScore).viva).toEqual({ [BEN]: 7 });
  });

  it("puts 'Former member' on what they wrote in shared items, and keeps the words", async () => {
    await run();
    const d1 = (await get<Doubt>(C.doubts, "d1")) as Doubt;
    expect(d1.askedBy).toBe(FORMER_EMAIL);
    expect(d1.askedByName).toBe(FORMER_NAME);
    expect(d1.replies.map((r) => [r.by, r.byName])).toEqual([
      [FORMER_EMAIL, FORMER_NAME],
      [LEAD, "Lead Host"],
      [BEN, "Ben Roy"],
    ]);
    expect(d1.replies[0].text).toBe("reply from Ana Rao"); // the words stay with the team
    expect(d1.title).toBe("Why is the sensor reading zero?");
    const d2 = (await get<Doubt>(C.doubts, "d2")) as Doubt;
    expect(d2.askedBy).toBe(BEN);
    expect(d2.replies[0].by).toBe(FORMER_EMAIL);
    expect(((await get<Doubt>(C.doubts, "d3")) as Doubt).replies[0].by).toBe(LEAD);
    expect(((await get<Submission>(C.submissions, "t1__m1")) as Submission).submittedBy).toBe(FORMER_EMAIL);
    expect(((await get<Submission>(C.submissions, "t1__m2")) as Submission).submittedBy).toBe(BEN);
    const path = (await get<PathProgress>(C.pathProgress, "t1")) as PathProgress;
    expect(path.done.s1).toMatchObject({ by: FORMER_EMAIL, byName: FORMER_NAME });
    expect(path.done.s2).toMatchObject({ by: BEN, byName: "Ben Roy" });
  });

  it("anonymises their lines in the activity log, including the name and email inside the sentence", async () => {
    await run();
    const a1 = (await get<ActivityEntry>(C.activity, "a1")) as ActivityEntry;
    expect(a1).toMatchObject({ actor: FORMER_EMAIL, actorName: FORMER_NAME, summary: `${FORMER_NAME} asked a doubt` });
    const a2 = (await get<ActivityEntry>(C.activity, "a2")) as ActivityEntry;
    expect(a2.summary).toBe(`${FORMER_NAME} (${FORMER_EMAIL}) joined Team One`);
    expect(a2.target).toBe("");
    expect(((await get<ActivityEntry>(C.activity, "a3")) as ActivityEntry).actor).toBe(BEN);
    // lines an organiser wrote about the person are the organisers' record: they are left alone (the privacy notice says so)
    expect(((await get<ActivityEntry>(C.activity, "a4")) as ActivityEntry).summary).toBe("Placed Ana Rao in Team One");
  });

  it("cancels a waiting swap request and makes swaps about them anonymous", async () => {
    await run();
    const s1 = (await get<SwapRequest>(C.swaps, "s1")) as SwapRequest;
    expect(s1).toMatchObject({ requester: FORMER_EMAIL, requesterName: FORMER_NAME, status: "cancelled", reason: "" });
    const s2 = (await get<SwapRequest>(C.swaps, "s2")) as SwapRequest;
    expect(s2).toMatchObject({ requester: BEN, withEmail: FORMER_EMAIL, withName: FORMER_NAME, status: "approved" });
  });

  it("leaves no trace of the email, name, registration number or photo anywhere in the data, apart from organiser-written lines and free text", async () => {
    await run();
    const rows: unknown[] = [];
    for (const col of ALL_COLLECTIONS) for (const d of await s.list<{ id?: string; actor?: string }>(col)) if (!(col === C.activity && d.actor === LEAD)) rows.push([col, d]);
    const text = JSON.stringify(rows);
    for (const needle of [ANA, "22CSE001", "ana.jpg"]) expect(text).not.toContain(needle);
    // the name appears only inside the free text of replies, which stays with the team
    expect(text.replace(/reply from Ana Rao/g, "")).not.toContain("Ana Rao");
  });

  it("writes one neutral line to the activity log", async () => {
    await run();
    const line = (await all<ActivityEntry>(C.activity)).find((a) => a.action === "member.delete.self") as ActivityEntry;
    expect(line.summary).toBe("A participant deleted their own account");
    expect(JSON.stringify(line)).not.toMatch(/Ana|ana@/);
  });

  it("deletes a team that nobody belongs to any more, if it has no track and no parts", async () => {
    await run(CY);
    expect(await get(C.teams, "t2")).toBeNull();
  });

  it("keeps an empty team that holds a track seat or parts, for the organisers to sort out", async () => {
    await s.update(C.teams, "t2", { trackId: 3 });
    await run(CY);
    expect((await get<Team>(C.teams, "t2"))?.memberEmails).toEqual([]);

    await seed();
    await s.set(C.kits, "t2", { teamId: "t2", issued: { esp32: 1 }, updatedAt: AT });
    await run(CY);
    expect((await get<Team>(C.teams, "t2"))?.memberEmails).toEqual([]);
  });

  it("takes their email off a team they created", async () => {
    await run();
    expect(((await get<Team>(C.teams, "t1")) as Team).createdBy).toBe(FORMER_EMAIL);
  });

  it("works for someone without a team", async () => {
    await s.set(C.members, "dee@gmail.test", member("dee@gmail.test", "Dee Sen", null));
    expect((await run("dee@gmail.test")).ok).toBe(true);
    expect(await get(C.members, "dee@gmail.test")).toBeNull();
    expect(await get(C.teams, "t1")).not.toBeNull();
  });

  it("does not mangle other words when a name is very short", async () => {
    await s.set(C.members, "al@gmail.test", member("al@gmail.test", "Al", null));
    await s.set(C.activity, "a9", { id: "a9", at: AT, actor: "al@gmail.test", actorName: "Al", actorRole: "member", action: "x", summary: "Al asked about Alloys", target: "" });
    await run("al@gmail.test");
    expect(((await get<ActivityEntry>(C.activity, "a9")) as ActivityEntry).summary).toBe("Al asked about Alloys");
  });

  it("says so when the account is already gone, and changes nothing", async () => {
    const m = await ana();
    await deleteMyAccount(s, m);
    const before = JSON.stringify(await all(C.doubts));
    await expect(deleteMyAccount(s, m)).rejects.toBeInstanceOf(Rejected);
    expect(JSON.stringify(await all(C.doubts))).toBe(before);
  });

  it("can be tried again if the last step fails: nothing is half-deleted that matters", async () => {
    const m = await ana();
    const real = s.transaction.bind(s);
    let failed = false;
    s.transaction = ((fn: never) => {
      if (!failed) {
        failed = true;
        return Promise.reject(new Error("database is busy"));
      }
      return real(fn);
    }) as typeof s.transaction;
    await expect(deleteMyAccount(s, m)).rejects.toThrow("busy");
    expect(await get(C.members, ANA)).not.toBeNull(); // still there, so the person can try again
    expect((await deleteMyAccount(s, m)).ok).toBe(true);
    expect(await get(C.members, ANA)).toBeNull();
    expect(((await get<Doubt>(C.doubts, "d1")) as Doubt).askedBy).toBe(FORMER_EMAIL);
  });
});

describe("editing participant and host profiles", () => {
  it("updates name, registration number, branch, and valid team role cleanly", async () => {
    const m = await ana();
    const res = await updateMyProfile(s, m, { name: "Ana   Rao Updated", regNo: "2441099", branch: "ECE", role: "Firmware lead" });
    expect(res.ok).toBe(true);
    const updated = (await get<Member>(C.members, ANA)) as Member;
    expect(updated.name).toBe("Ana Rao Updated");
    expect(updated.regNo).toBe("2441099");
    expect(updated.branch).toBe("ECE");
    const t1 = (await get<Team>(C.teams, "t1")) as Team;
    expect(t1.roles[ANA]).toBe("Firmware lead");
  });

  it("rejects short names or unlisted team roles", async () => {
    const m = await ana();
    await expect(updateMyProfile(s, m, { name: "A" })).rejects.toBeInstanceOf(Rejected);
    await expect(updateMyProfile(s, m, { name: "Ana Rao", role: "NotARole" })).rejects.toBeInstanceOf(Rejected);
  });

  it("updates a host display name safely", async () => {
    await s.set(C.hosts, LEAD, { email: LEAD, name: "Lead Host", level: "lead", active: true, via: "bootstrap", addedBy: "system", addedAt: AT });
    const res = await updateHostProfile(s, (await get(C.hosts, LEAD))!, { name: "Dr. Lead Host" });
    expect(res.ok).toBe(true);
    expect(((await get<{ name: string }>(C.hosts, LEAD))!).name).toBe("Dr. Lead Host");
  });
});
