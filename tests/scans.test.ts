import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LocalStore } from "@/lib/store/local";
import { C, defaultSettings, type Actor, type ScanUsage, type Settings } from "@/lib/types";
import { refundScan, reserveScan, scanDay, scansLeft } from "@/lib/domain/scans";
import { updateSettings } from "@/lib/domain/settings";
import { AiError, DEFAULT_GEMINI_MODELS, geminiModels, quotaDetails, resetGeminiState, visionJson } from "@/lib/ai/providers";
import { aiPerMinute, shouldRefund } from "@/lib/ai/guard";
import { LONGEST_WAIT_S, MAX_RETRIES, callAi, leftText, retryDelay, type CallOptions } from "@/lib/client/ai-call";

const lead: Actor = { email: "lead@test.dev", name: "Lead", role: "lead" };

const fresh = async () => {
  const s = new LocalStore(null);
  await s.set(C.settings, "main", defaultSettings());
  return s;
};

describe("the daily scan allowance", () => {
  it("starts a new day at midnight in the event's time zone (India by default)", () => {
    // 18:29 UTC is 23:59 in India; one minute later it is the next day there
    expect(scanDay(new Date("2026-11-23T18:29:00Z"), "Asia/Kolkata")).toBe("2026-11-23");
    expect(scanDay(new Date("2026-11-23T18:30:00Z"), "Asia/Kolkata")).toBe("2026-11-24");
    expect(scanDay(new Date("2026-11-23T18:30:00Z"), "UTC")).toBe("2026-11-23");
  });

  it("lets a person scan up to the limit and then says no", async () => {
    const s = await fresh();
    const now = new Date("2026-11-24T05:00:00Z");
    const seen: (number | null)[] = [];
    for (let i = 0; i < 3; i++) {
      const r = await reserveScan(s, "a@x.dev", 3, now);
      expect(r.ok).toBe(true);
      seen.push(r.left);
    }
    expect(seen).toEqual([2, 1, 0]);
    const fourth = await reserveScan(s, "a@x.dev", 3, now);
    expect(fourth).toMatchObject({ ok: false, left: 0, used: 3 });
    expect(await scansLeft(s, "a@x.dev", 3, now)).toBe(0);
  });

  it("counts each person separately", async () => {
    const s = await fresh();
    const now = new Date("2026-11-24T05:00:00Z");
    await reserveScan(s, "a@x.dev", 1, now);
    expect((await reserveScan(s, "a@x.dev", 1, now)).ok).toBe(false);
    expect((await reserveScan(s, "b@x.dev", 1, now)).ok).toBe(true);
  });

  it("gives everyone a fresh allowance the next day", async () => {
    const s = await fresh();
    await reserveScan(s, "a@x.dev", 1, new Date("2026-11-24T05:00:00Z"));
    expect((await reserveScan(s, "a@x.dev", 1, new Date("2026-11-24T05:10:00Z"))).ok).toBe(false);
    expect((await reserveScan(s, "a@x.dev", 1, new Date("2026-11-25T05:00:00Z"))).ok).toBe(true);
  });

  it("never lets scans arriving together go past the limit", async () => {
    const s = await fresh();
    const now = new Date("2026-11-24T05:00:00Z");
    const all = await Promise.all(Array.from({ length: 12 }, () => reserveScan(s, "a@x.dev", 5, now)));
    expect(all.filter((r) => r.ok)).toHaveLength(5);
    expect(all.filter((r) => !r.ok)).toHaveLength(7);
    expect(((await s.get<ScanUsage>(C.scanUsage, "a@x.dev__2026-11-24")) as ScanUsage).used).toBe(5);
  });

  it("stores nothing when there is no limit", async () => {
    const s = await fresh();
    const r = await reserveScan(s, "a@x.dev", 0, new Date("2026-11-24T05:00:00Z"));
    expect(r).toMatchObject({ ok: true, left: null });
    expect(await s.list(C.scanUsage)).toHaveLength(0);
    expect(await scansLeft(s, "a@x.dev", 0)).toBeNull();
  });

  it("gives a scan back when the AI service failed, and never goes below zero", async () => {
    const s = await fresh();
    const now = new Date("2026-11-24T05:00:00Z");
    const r = await reserveScan(s, "a@x.dev", 2, now);
    expect(r.ok && r.left).toBe(1);
    await refundScan(s, "a@x.dev", r.day, now);
    expect(await scansLeft(s, "a@x.dev", 2, now)).toBe(2);
    await refundScan(s, "a@x.dev", r.day, now);
    await refundScan(s, "a@x.dev", r.day, now);
    expect(await scansLeft(s, "a@x.dev", 2, now)).toBe(2);
  });

  it("does not complain when a scan cannot be given back", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const s = await fresh();
    s.transaction = () => Promise.reject(new Error("database is busy"));
    await expect(refundScan(s, "a@x.dev", "2026-11-24")).resolves.toBeUndefined();
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });

  it("refunds everything except a photo the AI service refused to look at", () => {
    expect(shouldRefund(new AiError("quota", "busy"))).toBe(true);
    expect(shouldRefund(new AiError("unavailable", "down"))).toBe(true);
    expect(shouldRefund(new AiError("output", "unreadable"))).toBe(true);
    expect(shouldRefund(new AiError("blocked", "no"))).toBe(false);
    expect(shouldRefund(new Error("boom"))).toBe(true);
  });

  it("is set by a lead host, between 0 and 50, and kept when a save does not mention it", async () => {
    const s = await fresh();
    const base = { editionName: "Lab", startDate: null, seatsPerTrack: 2, maxTeamSize: 5, selfFormation: true, swapRequests: true, scannerOn: true, scannerLaptop: false, showLeaderboard: false, milestones: defaultSettings().milestones };
    expect(((await s.get<Settings>(C.settings, "main")) as Settings).scanLimit).toBe(5);
    await updateSettings(s, lead, { ...base, scanLimit: 8 });
    expect(((await s.get<Settings>(C.settings, "main")) as Settings).scanLimit).toBe(8);
    await updateSettings(s, lead, base);
    expect(((await s.get<Settings>(C.settings, "main")) as Settings).scanLimit).toBe(8);
    await updateSettings(s, lead, { ...base, scanLimit: 999 });
    expect(((await s.get<Settings>(C.settings, "main")) as Settings).scanLimit).toBe(50);
    await updateSettings(s, lead, { ...base, scanLimit: 0 });
    expect(((await s.get<Settings>(C.settings, "main")) as Settings).scanLimit).toBe(0);
  });
});

describe("the models the scanner tries", () => {
  it("default to the two that Google lists as free of charge", () => {
    expect(DEFAULT_GEMINI_MODELS).toEqual(["gemini-3.1-flash-lite", "gemini-3.5-flash"]);
    expect(geminiModels({})).toEqual(["gemini-3.1-flash-lite", "gemini-3.5-flash"]);
  });

  it("can be replaced by a list, with a single chosen model going first and no repeats", () => {
    expect(geminiModels({ GEMINI_MODELS: "a, b ,c" })).toEqual(["a", "b", "c"]);
    expect(geminiModels({ GEMINI_MODEL: "x", GEMINI_MODELS: "a,b" })).toEqual(["x", "a", "b"]);
    expect(geminiModels({ GEMINI_MODEL: "gemini-3.5-flash" })).toEqual(["gemini-3.5-flash", "gemini-3.1-flash-lite"]);
  });
});

describe("reading Gemini's 'quota used up' answer", () => {
  const body = (quotaId: string, retryDelay?: string) =>
    JSON.stringify({
      error: {
        code: 429,
        status: "RESOURCE_EXHAUSTED",
        details: [{ "@type": "type.googleapis.com/google.rpc.QuotaFailure", violations: [{ quotaId }] }, ...(retryDelay ? [{ "@type": "type.googleapis.com/google.rpc.RetryInfo", retryDelay }] : [])],
      },
    });

  it("tells the per-minute limit from the per-day limit", () => {
    expect(quotaDetails(body("GenerateRequestsPerMinutePerProjectPerModel-FreeTier", "34s"))).toEqual({ daily: false, retryAfterSec: 34 });
    expect(quotaDetails(body("GenerateRequestsPerDayPerProjectPerModel-FreeTier"))).toEqual({ daily: true, retryAfterSec: null });
  });

  it("rounds a fractional wait up and copes with text that is not JSON", () => {
    expect(quotaDetails(body("GenerateRequestsPerMinutePerProjectPerModel-FreeTier", "12.2s")).retryAfterSec).toBe(13);
    expect(quotaDetails("quota exceeded, GenerateRequestsPerDayPerProjectPerModel").daily).toBe(true);
    expect(quotaDetails('oops "retryDelay": "7s"').retryAfterSec).toBe(7);
    expect(quotaDetails("nothing useful")).toEqual({ daily: false, retryAfterSec: null });
  });
});

describe("asking Gemini with several models", () => {
  const photo = { mime: "image/jpeg" as const, base64: "AAAA", bytes: 3 };
  const call = () => visionJson({ system: "s", user: "u", image: photo, schema: { type: "object" }, toolName: "t" });
  const okBody = (text: string) => ({ candidates: [{ content: { parts: [{ text }] } }] });
  const reply = (status: number, json: unknown) => new Response(JSON.stringify(json), { status, headers: { "content-type": "application/json" } });
  const quota = (id: string, retry = "20s") => ({ error: { code: 429, status: "RESOURCE_EXHAUSTED", details: [{ "@type": "type.googleapis.com/google.rpc.QuotaFailure", violations: [{ quotaId: id }] }, { "@type": "type.googleapis.com/google.rpc.RetryInfo", retryDelay: retry }] } });
  const MIN = "GenerateRequestsPerMinutePerProjectPerModel-FreeTier";
  const DAY = "GenerateRequestsPerDayPerProjectPerModel-FreeTier";
  let calls: string[];

  function serve(answers: Record<string, () => Response>) {
    calls = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        const model = decodeURIComponent(/models\/([^:]+):/.exec(url)?.[1] ?? "");
        calls.push(model);
        return (answers[model] ?? (() => reply(500, {})))();
      }),
    );
  }

  beforeEach(() => {
    resetGeminiState();
    vi.stubEnv("AI_PROVIDER", "gemini");
    vi.stubEnv("GEMINI_API_KEY", "test-key");
    vi.stubEnv("GEMINI_MODEL", "");
    vi.stubEnv("GEMINI_MODELS", "");
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("uses the first model when it answers", async () => {
    serve({ "gemini-3.1-flash-lite": () => reply(200, okBody('{"ok":true}')) });
    expect(await call()).toEqual({ ok: true });
    expect(calls).toEqual(["gemini-3.1-flash-lite"]);
  });

  it("moves to the next model when the first has used up its allowance, and does not ask the first again for a while", async () => {
    serve({ "gemini-3.1-flash-lite": () => reply(429, quota(MIN, "30s")), "gemini-3.5-flash": () => reply(200, okBody('{"ok":true}')) });
    expect(await call()).toEqual({ ok: true });
    expect(calls).toEqual(["gemini-3.1-flash-lite", "gemini-3.5-flash"]);
    await call();
    expect(calls).toEqual(["gemini-3.1-flash-lite", "gemini-3.5-flash", "gemini-3.5-flash"]);
  });

  it("reports 'busy, try again in N seconds' when every model is waiting on its per-minute limit", async () => {
    serve({ "gemini-3.1-flash-lite": () => reply(429, quota(MIN, "20s")), "gemini-3.5-flash": () => reply(429, quota(MIN, "9s")) });
    const err = (await call().catch((e) => e)) as AiError;
    expect(err).toBeInstanceOf(AiError);
    expect(err.kind).toBe("quota");
    expect(err.info?.daily).toBe(false);
    expect(err.info?.retryAfterSec).toBeLessThanOrEqual(9);
    expect(err.message).toMatch(/busy/i);
    // asked again at once, nobody is bothered: both models are resting
    const before = calls.length;
    await call().catch(() => {});
    expect(calls.length).toBe(before);
  });

  it("says the scanner is done for the day, and when it returns, when every model used up its daily allowance", async () => {
    serve({ "gemini-3.1-flash-lite": () => reply(429, quota(DAY)), "gemini-3.5-flash": () => reply(429, quota(DAY)) });
    const err = (await call().catch((e) => e)) as AiError;
    expect(err.kind).toBe("quota");
    expect(err.info?.daily).toBe(true);
    expect(err.message).toMatch(/limit for today/i);
    expect(err.message).toMatch(/IST/);
  });

  it("skips a model that does not exist for the key, for good", async () => {
    serve({ "gemini-3.1-flash-lite": () => reply(404, { error: { code: 404 } }), "gemini-3.5-flash": () => reply(200, okBody('{"ok":true}')) });
    await call();
    await call();
    expect(calls).toEqual(["gemini-3.1-flash-lite", "gemini-3.5-flash", "gemini-3.5-flash"]);
  });

  it("stops at a real error instead of trying more models", async () => {
    serve({ "gemini-3.1-flash-lite": () => reply(403, { error: { code: 403 } }), "gemini-3.5-flash": () => reply(200, okBody('{"ok":true}')) });
    const err = (await call().catch((e) => e)) as AiError;
    expect(err.kind).toBe("config");
    expect(calls).toEqual(["gemini-3.1-flash-lite"]);
  });

  it("uses the web address from GEMINI_API_BASE when one is set", async () => {
    vi.stubEnv("GEMINI_API_BASE", "http://localhost:9999/");
    const urls: string[] = [];
    vi.stubGlobal("fetch", vi.fn(async (url: string) => (urls.push(url), reply(200, okBody('{"ok":true}')))));
    await call();
    expect(urls[0]).toMatch(/^http:\/\/localhost:9999\/v1beta\/models\/gemini-3\.1-flash-lite:generateContent$/);
  });
});

describe("the per-minute ceiling", () => {
  it("is 10 unless set, and sensible when set", () => {
    expect(aiPerMinute({})).toBe(10);
    expect(aiPerMinute({ AI_RPM: "15" })).toBe(15);
    expect(aiPerMinute({ AI_RPM: "0" })).toBe(10);
    expect(aiPerMinute({ AI_RPM: "abc" })).toBe(10);
    expect(aiPerMinute({ AI_RPM: "99999" })).toBe(600);
  });
});

describe("the browser asking the scanner", () => {
  const reply = (status: number, json: unknown) => new Response(JSON.stringify(json), { status, headers: { "content-type": "application/json" } });
  const pick = (b: Record<string, unknown>) => b.result as string | undefined;
  const sleeps: number[] = [];
  const sleep = async (ms: number) => void sleeps.push(ms);
  beforeEach(() => void (sleeps.length = 0));

  const run = (answers: Response[], extra: Partial<CallOptions<string>> = {}) => {
    const queue = [...answers];
    const fetchImpl = vi.fn(async () => queue.shift() ?? reply(500, {})) as unknown as typeof fetch;
    return callAi<string>("/api/ai/recognize", { image: "x" }, { pick, fallback: "fallback", fetchImpl, sleep, random: () => 0, ...extra }).then((r) => ({ r, fetchImpl }));
  };

  it("returns the answer and how many scans are left", async () => {
    const { r } = await run([reply(200, { ok: true, result: "found", left: 3 })]);
    expect(r).toEqual({ ok: true, data: "found", left: 3 });
  });

  it("waits and asks again by itself when the scanner is busy", async () => {
    const waits: number[] = [];
    const { r, fetchImpl } = await run([reply(429, { ok: false, kind: "busy", retryAfter: 6, error: "busy" }), reply(200, { ok: true, result: "found", left: 4 })], { onWait: (s) => waits.push(s) });
    expect(r).toMatchObject({ ok: true, data: "found" });
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    expect(waits).toEqual([6]);
    expect(sleeps).toEqual([6000]);
  });

  it("gives up after two retries and shows the message", async () => {
    const busy = () => reply(429, { ok: false, kind: "busy", retryAfter: 5, error: "The scanner is busy.", left: 4 });
    const { r, fetchImpl } = await run([busy(), busy(), busy(), busy()]);
    expect(fetchImpl).toHaveBeenCalledTimes(MAX_RETRIES + 1);
    expect(r).toEqual({ ok: false, kind: "busy", message: "The scanner is busy.", left: 4 });
  });

  it("does not ask again when the person is out of scans or the day's limit is reached", async () => {
    const a = await run([reply(429, { ok: false, kind: "limit", error: "No scans left.", left: 0 })]);
    expect(a.fetchImpl).toHaveBeenCalledTimes(1);
    expect(a.r).toMatchObject({ ok: false, kind: "limit", left: 0 });
    const b = await run([reply(429, { ok: false, kind: "quota", daily: true, retryAfter: 3, error: "Done for today." })]);
    expect(b.fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("asks again after a short per-minute pause from the AI service, but not after a long one", async () => {
    const short = await run([reply(429, { ok: false, kind: "quota", daily: false, retryAfter: 8 }), reply(200, { ok: true, result: "x", left: null })]);
    expect(short.fetchImpl).toHaveBeenCalledTimes(2);
    const long = await run([reply(429, { ok: false, kind: "quota", daily: false, retryAfter: LONGEST_WAIT_S + 1, error: "busy" })]);
    expect(long.fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("spreads the waits out so a room of phones does not ask together", () => {
    expect(retryDelay({ kind: "busy", retryAfter: 6 }, () => 0)).toBe(6);
    expect(retryDelay({ kind: "busy", retryAfter: 6 }, () => 1)).toBe(9);
    expect(retryDelay({ kind: "busy", retryAfter: 600 }, () => 0)).toBe(LONGEST_WAIT_S);
    expect(retryDelay({ kind: "busy" }, () => 0)).toBe(6);
    expect(retryDelay({ kind: "slow" })).toBeNull();
    expect(retryDelay({ kind: "paused" })).toBeNull();
  });

  it("reports no connection, and stops quietly when the person cancels", async () => {
    const down = (async () => {
      throw new TypeError("failed");
    }) as unknown as typeof fetch;
    const r = await callAi<string>("/x", {}, { pick, fallback: "f", fetchImpl: down, sleep });
    expect(r).toMatchObject({ ok: false, kind: "network" });
    const ctl = new AbortController();
    const cancelled = await callAi<string>("/x", {}, { pick, fallback: "f", signal: ctl.signal, sleep: async () => ctl.abort(), fetchImpl: (async () => reply(429, { kind: "busy", retryAfter: 5 })) as unknown as typeof fetch });
    expect(cancelled).toEqual({ aborted: true });
  });

  it("uses the fallback message when the reply says nothing", async () => {
    const { r } = await run([reply(502, {})]);
    expect(r).toMatchObject({ ok: false, message: "fallback" });
  });

  it("words the scans left", () => {
    expect(leftText(3)).toBe("3 scans left today");
    expect(leftText(1)).toBe("1 scan left today");
    expect(leftText(0)).toBe("0 scans left today");
    expect(leftText(null)).toBeNull();
    expect(leftText(undefined)).toBeNull();
  });
});
