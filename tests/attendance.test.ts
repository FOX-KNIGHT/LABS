import { beforeEach, describe, expect, it } from "vitest";
import { LocalStore } from "@/lib/store/local";
import { C, defaultSettings, type Actor, type AttendanceRecord, type Member, type Team } from "@/lib/types";
import { attendanceId, attendanceSummary, longestStreak, markAttendance, markTeamAttendance, memberAttendance, suggestedSession } from "@/lib/domain/attendance";
import { can } from "@/lib/permissions";
import { Rejected } from "@/lib/result";

const helper: Actor = { email: "vol@test.dev", name: "Vol", role: "volunteer" };
let s: LocalStore;

beforeEach(async () => {
  s = new LocalStore(null);
  await s.set(C.settings, "main", defaultSettings());
  const mk = (email: string, name: string): Member => ({ email, name, regNo: "1", branch: "CSE", teamId: "t1", status: "active", source: "roster", createdAt: "2026-11-01T00:00:00Z", lastSeenAt: null });
  await s.set(C.members, "a@x.dev", mk("a@x.dev", "Asha"));
  await s.set(C.members, "b@x.dev", mk("b@x.dev", "Bo"));
  await s.set(C.teams, "t1", { id: "t1", name: "Team One", code: "ABC123", memberEmails: ["a@x.dev", "b@x.dev"], roles: {}, section: null, trackId: null, trackPickedAt: null, source: "host", createdBy: "x", createdAt: "x" } satisfies Team);
});

describe("attendance", () => {
  it("lets every host level mark attendance", () => {
    expect(can("lead", "attendance.mark") && can("mentor", "attendance.mark") && can("volunteer", "attendance.mark")).toBe(true);
  });

  it("marks one person, keeps one record per session, and clears it again", async () => {
    await markAttendance(s, helper, { session: 3, email: "A@x.dev", status: "present" });
    await markAttendance(s, helper, { session: 3, email: "a@x.dev", status: "late" });
    const recs = await memberAttendance(s, "a@x.dev");
    expect(recs).toHaveLength(1);
    expect(recs[0]).toMatchObject({ id: attendanceId(3, "a@x.dev"), status: "late", markedBy: "vol@test.dev" });
    await markAttendance(s, helper, { session: 3, email: "a@x.dev", status: "none" });
    expect(await memberAttendance(s, "a@x.dev")).toHaveLength(0);
  });

  it("rejects an unknown session or person", async () => {
    await expect(markAttendance(s, helper, { session: 9, email: "a@x.dev", status: "present" })).rejects.toBeInstanceOf(Rejected);
    await expect(markAttendance(s, helper, { session: 1, email: "nobody@x.dev", status: "present" })).rejects.toBeInstanceOf(Rejected);
  });

  it("marks a whole team and can leave existing marks alone", async () => {
    await markAttendance(s, helper, { session: 1, email: "a@x.dev", status: "absent" });
    const r = await markTeamAttendance(s, helper, { session: 1, teamId: "t1", status: "present", onlyUnmarked: true });
    expect(r.ok && r.message).toContain("1 person");
    const a = await s.get<AttendanceRecord>(C.attendance, attendanceId(1, "a@x.dev"));
    const b = await s.get<AttendanceRecord>(C.attendance, attendanceId(1, "b@x.dev"));
    expect([a?.status, b?.status]).toEqual(["absent", "present"]);
  });

  it("counts present and late as attended and leaves excused sessions out", () => {
    const sum = attendanceSummary([{ status: "present" }, { status: "late" }, { status: "absent" }, { status: "excused" }]);
    expect(sum).toMatchObject({ present: 1, late: 1, absent: 1, excused: 1, marked: 4, counted: 3, percent: 67 });
    expect(attendanceSummary([{ status: "excused" }]).percent).toBeNull();
    expect(attendanceSummary([]).percent).toBeNull();
  });

  it("finds the longest run of attended sessions", () => {
    expect(longestStreak([{ session: 1, status: "present" }, { session: 2, status: "late" }, { session: 3, status: "excused" }, { session: 4, status: "present" }, { session: 5, status: "absent" }])).toBe(3);
  });

  it("suggests the first unmarked session of this week", () => {
    const day = new Date("2026-11-18T10:00:00Z"); // Week 2 when Week 1 starts on 8 Nov
    expect(suggestedSession("2026-11-08", day, new Set())).toBe(3);
    expect(suggestedSession("2026-11-08", day, new Set([3]))).toBe(4);
    expect(suggestedSession(null, day, new Set())).toBe(1);
    expect(suggestedSession("2026-11-08", new Date("2027-03-01T00:00:00Z"), new Set())).toBe(8);
  });
});
