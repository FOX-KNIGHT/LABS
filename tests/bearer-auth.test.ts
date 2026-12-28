import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { aiGuard } from "@/lib/ai/guard";
import { LocalStore } from "@/lib/store/local";
import { C, defaultSettings, type Member } from "@/lib/types";

const mockAuth = vi.hoisted(() => ({
  verifyIdToken: vi.fn(),
  store: null as LocalStore | null,
}));

vi.mock("@/lib/auth/admin", () => ({
  adminAuth: async () => ({ verifyIdToken: mockAuth.verifyIdToken }),
}));
vi.mock("@/lib/store", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/store")>();
  return { ...actual, db: async () => mockAuth.store! };
});
vi.mock("@/lib/env", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/env")>();
  return { ...actual, isDemo: false, aiProvider: () => "mock" };
});

const member: Member = {
  email: "native@soa.ac.in",
  name: "Native Student",
  regNo: "2402",
  branch: "ECE",
  teamId: "t1",
  status: "active",
  source: "self",
  createdAt: "2026-11-01T00:00:00.000Z",
  lastSeenAt: "2026-11-01T00:00:00.000Z",
};

describe("aiGuard Bearer Firebase ID token path", () => {
  let dir = "";

  beforeEach(async () => {
    dir = mkdtempSync(join(tmpdir(), "aurix-bearer-"));
    const store = new LocalStore(join(dir, "db.json"));
    mockAuth.store = store;
    mockAuth.verifyIdToken.mockReset();
    const g = globalThis as { __aurixRate?: Map<string, unknown> };
    g.__aurixRate?.clear();
    await store.set(C.settings, "main", defaultSettings());
    await store.set(C.members, member.email, member);
  });

  afterEach(() => {
    if (dir) rmSync(dir, { recursive: true, force: true });
  });

  it("allows verified Bearer token without same-origin header and enforces roles", async () => {
    mockAuth.verifyIdToken.mockResolvedValueOnce({ email: member.email, email_verified: true, name: member.name });
    const crossOriginReq = new Request("https://aurix.example/api/ai/ask-guide", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: "Bearer valid-token",
        host: "aurix.example",
      },
      body: JSON.stringify({ partId: "esp32", question: "Hi?" }),
    });
    const granted = await aiGuard(crossOriginReq, { feature: "ask_guide", audience: "member", store: mockAuth.store! });
    expect(granted.ok).toBe(true);

    // Same member token is still forbidden from host-only routes.
    mockAuth.verifyIdToken.mockResolvedValueOnce({ email: member.email, email_verified: true, name: member.name });
    const forbiddenReq = new Request("https://aurix.example/api/ai/scoring-assistant", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: "Bearer valid-token",
        host: "aurix.example",
      },
      body: JSON.stringify({ teamId: "t1" }),
    });
    const denied = await aiGuard(forbiddenReq, {
      feature: "scoring_assistant",
      audience: "host",
      capability: "scoring.manage",
      store: mockAuth.store!,
    });
    expect(denied.ok).toBe(false);
    if (!denied.ok) expect(denied.response.status).toBe(403);
  });

  it("rejects unverified email and invalid tokens without bypassing same-origin", async () => {
    mockAuth.verifyIdToken.mockResolvedValueOnce({ email: member.email, email_verified: false });
    const unverifiedReq = new Request("https://aurix.example/api/ai/ask-guide", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: "Bearer unverified",
        origin: "https://evil.example",
        host: "aurix.example",
      },
      body: JSON.stringify({}),
    });
    const res1 = await aiGuard(unverifiedReq, { feature: "ask_guide", audience: "member", store: mockAuth.store! });
    expect(res1.ok).toBe(false);
    if (!res1.ok) expect(res1.response.status).toBe(403);

    mockAuth.verifyIdToken.mockRejectedValueOnce(new Error("bad token"));
    const badReq = new Request("https://aurix.example/api/ai/ask-guide", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: "Bearer bad",
        origin: "https://evil.example",
        host: "aurix.example",
      },
      body: JSON.stringify({}),
    });
    const res2 = await aiGuard(badReq, { feature: "ask_guide", audience: "member", store: mockAuth.store! });
    expect(res2.ok).toBe(false);
    if (!res2.ok) expect(res2.response.status).toBe(403);
  });
});
