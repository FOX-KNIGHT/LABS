import { beforeEach, describe, expect, it } from "vitest";
import { LocalStore } from "@/lib/store/local";
import { C, defaultSettings, type ActivityEntry, type Actor, type Member, type Settings } from "@/lib/types";
import { EVENT_CODE_LENGTH, formatEventCode, newEventCode, normCode, sameCode } from "@/lib/ids";
import { joinBlockMessage, joinRequirement, makeEventCode, redeemEventCode, requireMayJoin, setJoinMode } from "@/lib/domain/join";
import { joinTeamByCode, selfCreateTeam, importRoster } from "@/lib/domain/teams";
import { Rejected } from "@/lib/result";
import { getSettings } from "@/lib/store";

const lead: Actor = { email: "lead@test.dev", name: "Lead", role: "lead" };
const ana = { email: "ana@gmail.test", name: "Ana Rao" };
const ben = { email: "ben@gmail.test", name: "Ben Roy" };
let s: LocalStore;

const setup = async (patch: Partial<Settings> = {}) => {
  s = new LocalStore(null);
  await s.set(C.settings, "main", { ...defaultSettings(), joinCode: "K7M2QX4P", ...patch });
};
const settings = () => getSettings(s);
const logs = async () => (await s.list<ActivityEntry>(C.activity)).map((a) => `${a.action}: ${a.summary}`);

describe("event code basics", () => {
  it("makes 8-character codes without look-alike characters", () => {
    for (let i = 0; i < 200; i++) {
      const c = newEventCode();
      expect(c).toHaveLength(EVENT_CODE_LENGTH);
      expect(c).toMatch(/^[A-HJ-NP-Z2-9]{8}$/);
    }
  });

  it("shows a code in groups of four and reads typed codes loosely", () => {
    expect(formatEventCode("K7M2QX4P")).toBe("K7M2-QX4P");
    expect(normCode(" k7m2-qx4p ")).toBe("K7M2QX4P");
  });

  it("compares codes exactly", () => {
    expect(sameCode("K7M2QX4P", "K7M2QX4P")).toBe(true);
    expect(sameCode("K7M2QX4P", "K7M2QX4Q")).toBe(false);
    expect(sameCode("K7M2QX4P", "K7M2QX4")).toBe(false);
    expect(sameCode("", "")).toBe(true);
  });

  it("starts new settings in event-code mode with no code yet", () => {
    const d = defaultSettings();
    expect(d.joinMode).toBe("code");
    expect(d.joinCode).toBe("");
  });
});

describe("what a person must do first", () => {
  it("asks for the event code in code mode, whatever the email", () => {
    expect(joinRequirement("code", "a@gmail.com", [])).toBe("event-code");
    expect(joinRequirement("code", "a@iter.ac.in", ["iter.ac.in"])).toBe("event-code");
  });

  it("lets allowed domains straight in, in domain mode", () => {
    expect(joinRequirement("domain", "a@iter.ac.in", ["iter.ac.in"])).toBe("none");
    expect(joinRequirement("domain", "a@ITER.ac.in", ["iter.ac.in"])).toBe("none");
    expect(joinRequirement("domain", "a@gmail.com", ["iter.ac.in"])).toBe("college-email");
  });

  it("closes the door, not opens it, when domain mode has no domains", () => {
    expect(joinRequirement("domain", "a@gmail.com", [])).toBe("roster");
  });

  it("keeps roster mode closed", () => {
    expect(joinRequirement("roster", "a@iter.ac.in", ["iter.ac.in"])).toBe("roster");
  });

  it("has a plain sentence for every blocked case and none for the open one", () => {
    expect(joinBlockMessage("none")).toBeNull();
    expect(joinBlockMessage("event-code")).toMatch(/event code/i);
    expect(joinBlockMessage("roster")).toMatch(/organisers/i);
    expect(joinBlockMessage("college-email")).toMatch(/college email/i);
  });
});

describe("typing the event code", () => {
  beforeEach(() => setup());

  it("makes a member with no team, however the code is typed", async () => {
    const r = await redeemEventCode(s, ana, " k7m2-qx4p ");
    expect(r.ok).toBe(true);
    const m = await s.get<Member>(C.members, ana.email);
    expect(m).toMatchObject({ email: ana.email, name: ana.name, teamId: null, status: "active", source: "self" });
    expect(await logs()).toContain("member.join: Ana Rao joined with the event code");
  });

  it("turns a wrong code away and creates nothing", async () => {
    await expect(redeemEventCode(s, ana, "K7M2QX4Q")).rejects.toThrow(/not right/);
    await expect(redeemEventCode(s, ana, "")).rejects.toBeInstanceOf(Rejected);
    expect(await s.get<Member>(C.members, ana.email)).toBeNull();
  });

  it("never accepts an empty code, even when none has been made", async () => {
    await setup({ joinCode: "" });
    await expect(redeemEventCode(s, ana, "")).rejects.toBeInstanceOf(Rejected);
    await expect(redeemEventCode(s, ana, "AAAAAAAA")).rejects.toBeInstanceOf(Rejected);
  });

  it("is switched off in the other modes", async () => {
    for (const joinMode of ["domain", "roster"] as const) {
      await setup({ joinMode });
      await expect(redeemEventCode(s, ana, "K7M2QX4P")).rejects.toThrow(/not using an event code/);
    }
  });

  it("leaves someone who is already on the roster exactly as they were", async () => {
    await importRoster(s, lead, [{ email: ben.email, name: "Ben R", regNo: "2441", branch: "CSE", team: "Team Nova" }]);
    const before = await s.get<Member>(C.members, ben.email);
    const r = await redeemEventCode(s, ben, "K7M2QX4P");
    expect(r.ok).toBe(true);
    expect(await s.get<Member>(C.members, ben.email)).toEqual(before);
  });

  it("lets the new member start a team and another join it with the team code", async () => {
    await redeemEventCode(s, ana, "K7M2QX4P");
    const made = await selfCreateTeam(s, ana, "Team Orbit");
    expect(made.ok).toBe(true);
    await redeemEventCode(s, ben, "K7M2QX4P");
    const team = (await s.list<{ code: string }>(C.teams))[0];
    const joined = await joinTeamByCode(s, ben, team.code);
    expect(joined?.ok).toBe(true);
    expect((await s.get<Member>(C.members, ben.email))?.teamId).not.toBeNull();
  });
});

describe("who may start or join a team", () => {
  it("lets members through in every mode", async () => {
    for (const joinMode of ["code", "domain", "roster"] as const) {
      await setup({ joinMode });
      await expect(requireMayJoin(s, { email: ana.email, registered: true }, [])).resolves.toBeUndefined();
    }
  });

  it("stops a stranger in code mode until they type the code", async () => {
    await setup();
    await expect(requireMayJoin(s, { email: ana.email, registered: false }, [])).rejects.toThrow(/event code first/i);
  });

  it("lets an allowed domain through in domain mode, and no one else", async () => {
    await setup({ joinMode: "domain" });
    await expect(requireMayJoin(s, { email: "a@iter.ac.in", registered: false }, ["iter.ac.in"])).resolves.toBeUndefined();
    await expect(requireMayJoin(s, { email: "a@gmail.com", registered: false }, ["iter.ac.in"])).rejects.toThrow(/college email/i);
  });

  it("stops a stranger in roster mode", async () => {
    await setup({ joinMode: "roster" });
    await expect(requireMayJoin(s, { email: ana.email, registered: false }, [])).rejects.toThrow(/organisers/i);
  });
});

describe("a lead changes how people join", () => {
  beforeEach(() => setup({ joinCode: "" }));

  it("rejects an unknown choice", async () => {
    await expect(setJoinMode(s, lead, "everyone", [])).rejects.toBeInstanceOf(Rejected);
  });

  it("will not offer college email when the site has no domain set", async () => {
    await expect(setJoinMode(s, lead, "domain", [])).rejects.toThrow(/ALLOWED_EMAIL_DOMAINS/);
    expect((await settings()).joinMode).toBe("code");
  });

  it("switches to the roster and back, and makes a code the first time one is needed", async () => {
    expect((await setJoinMode(s, lead, "roster", [])).ok).toBe(true);
    expect(await settings()).toMatchObject({ joinMode: "roster", joinCode: "" });
    expect((await setJoinMode(s, lead, "code", [])).ok).toBe(true);
    const made = (await settings()).joinCode;
    expect(made).toMatch(/^[A-HJ-NP-Z2-9]{8}$/);
    await setJoinMode(s, lead, "roster", []);
    await setJoinMode(s, lead, "code", []);
    expect((await settings()).joinCode).toBe(made);
    expect(await logs()).toContain("join.mode: People now join only if the organisers add them");
  });

  it("allows college email when a domain is set", async () => {
    expect((await setJoinMode(s, lead, "domain", ["iter.ac.in"])).ok).toBe(true);
    expect((await settings()).joinMode).toBe("domain");
  });
});

describe("a lead makes a new event code", () => {
  beforeEach(() => setup());

  it("replaces the code: the old one stops working and the new one works", async () => {
    const r = await makeEventCode(s, lead);
    expect(r.ok).toBe(true);
    const code = (r as { data: { code: string } }).data.code;
    expect(code).not.toBe("K7M2QX4P");
    expect((await settings()).joinCode).toBe(code);
    await expect(redeemEventCode(s, ana, "K7M2QX4P")).rejects.toThrow(/not right/);
    expect((await redeemEventCode(s, ana, code)).ok).toBe(true);
  });

  it("keeps people who already joined", async () => {
    await redeemEventCode(s, ana, "K7M2QX4P");
    await makeEventCode(s, lead);
    expect(await s.get<Member>(C.members, ana.email)).not.toBeNull();
  });

  it("never writes the code into the activity log", async () => {
    const r = await makeEventCode(s, lead);
    const code = (r as { data: { code: string } }).data.code;
    const all = JSON.stringify(await s.list(C.activity));
    expect(all).not.toContain(code);
    expect(all).not.toContain("K7M2QX4P");
    expect(await logs()).toContain("join.code: Made a new event code");
  });

  it("keeps the other settings when it changes the code", async () => {
    await s.set(C.settings, "main", { ...defaultSettings(), joinCode: "K7M2QX4P", editionName: "Winter Lab", showLeaderboard: true });
    await makeEventCode(s, lead);
    expect(await settings()).toMatchObject({ editionName: "Winter Lab", showLeaderboard: true });
  });
});
