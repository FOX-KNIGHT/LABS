import { describe, expect, it, vi } from "vitest";
import { LocalStore } from "@/lib/store/local";
import { QuotaError, isQuotaError, mapQuota } from "@/lib/store/quota";
import { QuotaSimStore } from "@/lib/store/quota-sim";
import { nextQuotaReset, quotaMessage, resetLabel } from "@/lib/quota-time";
import { Rejected, fail, guard, toFail } from "@/lib/result";

const iso = (d: Date) => d.toISOString();

describe("recognising 'the daily allowance is used up'", () => {
  it("says yes to what Firestore, gRPC and the REST API say", () => {
    expect(isQuotaError(new QuotaError())).toBe(true);
    expect(isQuotaError({ code: 8 })).toBe(true);
    expect(isQuotaError({ code: "resource-exhausted" })).toBe(true);
    expect(isQuotaError({ code: "RESOURCE_EXHAUSTED" })).toBe(true);
    expect(isQuotaError({ status: "RESOURCE_EXHAUSTED" })).toBe(true);
    expect(isQuotaError(Object.assign(new Error("8 RESOURCE_EXHAUSTED: Quota exceeded."), {}))).toBe(true);
    expect(isQuotaError(new Error("Quota exceeded for quota metric 'Read requests'"))).toBe(true);
    expect(isQuotaError({ name: "QuotaError" })).toBe(true);
  });

  it("says no to everything else, including other database errors", () => {
    expect(isQuotaError(new Error("boom"))).toBe(false);
    expect(isQuotaError(null)).toBe(false);
    expect(isQuotaError(undefined)).toBe(false);
    expect(isQuotaError("RESOURCE_EXHAUSTED")).toBe(false);
    expect(isQuotaError(42)).toBe(false);
    expect(isQuotaError({ code: 5 })).toBe(false); // not found
    expect(isQuotaError({ code: 14 })).toBe(false); // unavailable
    expect(isQuotaError({ code: "permission-denied" })).toBe(false);
    expect(isQuotaError(new Rejected("Pick a track."))).toBe(false);
  });

  it("turns a used-up allowance into one error and leaves every other error alone", async () => {
    await expect(mapQuota(async () => 7)).resolves.toBe(7);
    await expect(mapQuota(async () => Promise.reject({ code: 8 }))).rejects.toBeInstanceOf(QuotaError);
    const same = new QuotaError();
    await expect(mapQuota(async () => Promise.reject(same))).rejects.toBe(same);
    const other = new Error("something else");
    await expect(mapQuota(async () => Promise.reject(other))).rejects.toBe(other);
  });
});

describe("what a person sees when an action meets the limit", () => {
  const message = "The platform has reached its daily limit, so this could not be done right now. It starts again by itself at";

  it("is the calm message, not 'Something went wrong'", () => {
    const r = toFail(new QuotaError());
    expect(r.ok).toBe(false);
    expect(r.error.startsWith(message)).toBe(true);
    expect(r.error).toMatch(/Everything saved before is safe\.$/);
    expect(toFail({ code: 8 }).error.startsWith(message)).toBe(true);
  });

  it("still shows a Rejected message as it is, and hides unknown errors", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(toFail(new Rejected("Pick a track."))).toEqual(fail("Pick a track."));
    expect(toFail(new Error("secret detail"))).toEqual(fail("Something went wrong. Please try again."));
    spy.mockRestore();
  });

  it("is what guard() returns when the database stops mid-way", async () => {
    const r = await guard(async () => {
      throw new QuotaError();
    });
    expect(r.ok).toBe(false);
    expect(!r.ok && r.error.startsWith(message)).toBe(true);
  });

  it("never mentions money", () => {
    expect(quotaMessage(new Date("2026-11-24T05:00:00Z"))).not.toMatch(/free|paid|price|cost|₹|rs\.|\$|budget|card/i);
  });
});

describe("when the allowance starts again (midnight in California)", () => {
  it("is 8:00 UTC in winter, which is 1:30 pm in India", () => {
    expect(iso(nextQuotaReset(new Date("2026-11-24T05:00:00Z")))).toBe("2026-11-24T08:00:00.000Z");
    expect(iso(nextQuotaReset(new Date("2026-11-24T09:00:00Z")))).toBe("2026-11-25T08:00:00.000Z");
  });

  it("is 7:00 UTC in summer, which is 12:30 pm in India", () => {
    expect(iso(nextQuotaReset(new Date("2026-07-10T20:00:00Z")))).toBe("2026-07-11T07:00:00.000Z");
  });

  it("is always strictly in the future, even at the very moment of the reset", () => {
    expect(iso(nextQuotaReset(new Date("2026-11-24T08:00:00.000Z")))).toBe("2026-11-25T08:00:00.000Z");
    expect(iso(nextQuotaReset(new Date("2026-11-24T07:59:59.999Z")))).toBe("2026-11-24T08:00:00.000Z");
  });

  it("follows the clocks changing in spring (Sunday 8 March 2026)", () => {
    // still winter time at the midnight that starts 8 March
    expect(iso(nextQuotaReset(new Date("2026-03-07T20:00:00Z")))).toBe("2026-03-08T08:00:00.000Z");
    // summer time by the next midnight
    expect(iso(nextQuotaReset(new Date("2026-03-08T09:00:00Z")))).toBe("2026-03-09T07:00:00.000Z");
    expect(iso(nextQuotaReset(new Date("2026-03-08T12:00:00Z")))).toBe("2026-03-09T07:00:00.000Z");
  });

  it("follows the clocks changing in autumn (Sunday 1 November 2026)", () => {
    expect(iso(nextQuotaReset(new Date("2026-10-31T20:00:00Z")))).toBe("2026-11-01T07:00:00.000Z");
    // 08:00 UTC is 1 am summer time, before the clocks go back
    expect(iso(nextQuotaReset(new Date("2026-11-01T08:00:00Z")))).toBe("2026-11-02T08:00:00.000Z");
    // 10:00 UTC is 2 am winter time, after
    expect(iso(nextQuotaReset(new Date("2026-11-01T10:00:00Z")))).toBe("2026-11-02T08:00:00.000Z");
  });

  it("copes with the end of a month and of a year", () => {
    expect(iso(nextQuotaReset(new Date("2026-11-30T12:00:00Z")))).toBe("2026-12-01T08:00:00.000Z");
    expect(iso(nextQuotaReset(new Date("2026-12-31T12:00:00Z")))).toBe("2027-01-01T08:00:00.000Z");
    expect(iso(nextQuotaReset(new Date("2028-02-28T12:00:00Z")))).toBe("2028-02-29T08:00:00.000Z");
  });

  it("is said in Indian time, and as today or tomorrow", () => {
    expect(resetLabel(new Date("2026-11-24T05:00:00Z"))).toMatchObject({ time: "1:30 pm", zone: "IST", day: "today", text: "about 1:30 pm IST today" });
    expect(resetLabel(new Date("2026-11-24T09:00:00Z"))).toMatchObject({ time: "1:30 pm", zone: "IST", day: "tomorrow", text: "about 1:30 pm IST tomorrow" });
    expect(resetLabel(new Date("2026-07-10T03:00:00Z")).text).toBe("about 12:30 pm IST today");
  });

  it("can be said in another time zone", () => {
    const r = resetLabel(new Date("2026-11-24T05:00:00Z"), "America/New_York");
    expect(r.time).toBe("3:00 am");
    expect(r.zone).toMatch(/^(EST|GMT-5)$/);
  });

  it("is put into the message people see", () => {
    expect(quotaMessage(new Date("2026-11-24T05:00:00Z"))).toBe("The platform has reached its daily limit, so this could not be done right now. It starts again by itself at about 1:30 pm IST today. Everything saved before is safe.");
  });
});

describe("the development switch that pretends the allowance is used up", () => {
  const make = async () => {
    const inner = new LocalStore(null);
    await inner.set("things", "a", { n: 1 });
    return { sim: new QuotaSimStore(inner), inner };
  };

  it("lets everything through until it is switched on", async () => {
    const { sim } = await make();
    expect(await sim.get("things", "a")).toEqual({ n: 1 });
    await sim.set("things", "b", { n: 2 });
    expect((await sim.list("things")).length).toBe(2);
  });

  it("stops reads, writes or both, with the same error the database gives", async () => {
    const { sim, inner } = await make();
    sim.mode = "reads";
    await expect(sim.get("things", "a")).rejects.toBeInstanceOf(QuotaError);
    await expect(sim.list("things")).rejects.toBeInstanceOf(QuotaError);
    await expect(sim.transaction(async (tx) => tx.get("things", "a"))).rejects.toBeInstanceOf(QuotaError);
    await sim.set("things", "c", { n: 3 }); // writes still work
    expect(await inner.get("things", "c")).toEqual({ n: 3 });

    sim.mode = "writes";
    expect(await sim.get("things", "a")).toEqual({ n: 1 }); // reads still work
    await expect(sim.set("things", "d", {})).rejects.toBeInstanceOf(QuotaError);
    await expect(sim.update("things", "a", { n: 9 })).rejects.toBeInstanceOf(QuotaError);
    await expect(sim.delete("things", "a")).rejects.toBeInstanceOf(QuotaError);
    await expect(sim.transaction(async (tx) => void tx.set("things", "e", {}))).rejects.toBeInstanceOf(QuotaError);
    expect(await inner.get("things", "d")).toBeNull();
    expect(await inner.get("things", "a")).toEqual({ n: 1 });

    sim.mode = "all";
    await expect(sim.get("things", "a")).rejects.toBeInstanceOf(QuotaError);
    await expect(sim.set("things", "f", {})).rejects.toBeInstanceOf(QuotaError);

    sim.mode = "off";
    expect(await sim.get("things", "a")).toEqual({ n: 1 });
  });

  it("can be found through a global, even if the module was loaded twice", async () => {
    const { sim } = await make();
    const handle = (globalThis as unknown as { __aurixQuotaSim?: { mode: string } }).__aurixQuotaSim;
    expect(handle).toBe(sim);
  });
});
