import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { clearMockHandlers, setMockHandler } from "@/lib/ai/mock";
import { resetGeminiState } from "@/lib/ai/providers";
import { checkFeedbackThemes, checkReportNumbers } from "@/lib/ai/prompts/ops";
import { resetSearchMeaningCache, searchByMeaning } from "@/lib/ai/search-meaning";
import { buildCommandEntries } from "@/lib/command-index";
import { saveFeedback } from "@/lib/domain/feedback";
import { LocalStore } from "@/lib/store/local";
import { C, defaultSettings, type Host, type Member, type Team } from "@/lib/types";
import type { Identity } from "@/lib/auth/session";

const mockState = vi.hoisted(() => ({
  store: null as LocalStore | null,
  dir: "",
  identity: { kind: "none" } as unknown as Identity,
}));

vi.mock("@/lib/auth/session", () => ({
  loadIdentity: async () => mockState.identity,
}));
vi.mock("@/lib/store", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/store")>();
  return {
    ...actual,
    db: async () => mockState.store!,
  };
});

import { POST as readmePost } from "@/app/api/ai/readme-generator/route";
import { POST as pitchPost } from "@/app/api/ai/pitch-coach/route";
import { POST as judgingPost } from "@/app/api/ai/judging-questions/route";
import { POST as sihPost } from "@/app/api/ai/sih-planner/route";
import { POST as commandPost } from "@/app/api/ai/command-pick/route";
import { POST as reportPost } from "@/app/api/ai/event-report/route";
import { POST as themesPost } from "@/app/api/ai/feedback-themes/route";

function req(url: string, body: unknown): Request {
  return new Request(url, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      origin: "http://localhost:3000",
      host: "localhost:3000",
    },
    body: JSON.stringify(body),
  });
}

function makeHost(level: Host["level"]): Identity {
  return {
    kind: "host",
    session: { uid: `h-${level}`, email: `${level}@soa.ac.in`, name: level, exp: Date.now() + 60_000 } as never,
    host: { email: `${level}@soa.ac.in`, name: level, level, active: true, via: "bootstrap", addedBy: "seed", addedAt: "2026-11-01T00:00:00.000Z" },
  };
}

const studentMember: Member = {
  email: "asha@soa.ac.in",
  name: "Asha",
  regNo: "2401",
  branch: "CSE",
  teamId: "t1",
  status: "active",
  source: "roster",
  createdAt: "2026-11-01T00:00:00.000Z",
  lastSeenAt: "2026-11-01T00:00:00.000Z",
};

const sampleTeam: Team = {
  id: "t1",
  name: "Team Alpha",
  code: "ABCD1234",
  section: "A",
  trackId: 1,
  trackPickedAt: "2026-11-01T00:00:00.000Z",
  memberEmails: ["asha@soa.ac.in"],
  roles: {},
  source: "host",
  createdAt: "2026-11-01T00:00:00.000Z",
  createdBy: "seed",
};

describe("Phase 4 Tier D: teams, Demo Day, search, report, and feedback", () => {
  beforeEach(async () => {
    vi.stubEnv("AI_PROVIDER", "mock");
    vi.stubEnv("AURIX_MODE", "demo");
    resetGeminiState();
    clearMockHandlers();
    resetSearchMeaningCache();
    const g = globalThis as { __aurixRate?: Map<string, unknown> };
    g.__aurixRate?.clear();
    mockState.dir = mkdtempSync(join(tmpdir(), "aurix-tierd-"));
    const store = new LocalStore(join(mockState.dir, "db.json"));
    mockState.store = store;
    mockState.identity = makeHost("lead");
    await store.set(C.settings, "main", defaultSettings());
    await store.set(C.teams, sampleTeam.id, sampleTeam);
    await store.set(C.members, studentMember.email, studentMember);
  });

  afterEach(() => {
    if (mockState.dir) rmSync(mockState.dir, { recursive: true, force: true });
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("README generator injects wiring table and keeps [TEAM MEMBERS] placeholder", async () => {
    mockState.identity = {
      kind: "member",
      session: { uid: "u1", email: studentMember.email, name: studentMember.name, exp: Date.now() + 60_000 } as never,
      member: studentMember,
      team: sampleTeam,
    };
    const res = await readmePost(
      req("http://localhost:3000/api/ai/readme-generator", {
        projectName: "Smart Door Alert",
        whatItDoes: "Detects motion and sounds a buzzer.",
        partIds: ["esp32", "hcsr04", "buzzer"],
        trackId: 1,
      }),
    );
    const body = await res.json();
    expect(body.ok).toBe(true);
    expect(body.markdown).toContain("[TEAM MEMBERS]");
    expect(body.markdown).toContain("ESP32 pin");
  });

  it("pitch coach reviews slots and caps judge practice at 5 turns", async () => {
    const review = await pitchPost(
      req("http://localhost:3000/api/ai/pitch-coach", {
        mode: "review",
        minutes: 3,
        notes: "Our device measures door state and alerts offline on the buzzer during power cuts.",
      }),
    );
    expect((await review.json()).likelyQuestions).toHaveLength(3);

    const practice = await pitchPost(
      req("http://localhost:3000/api/ai/pitch-coach", {
        mode: "practice",
        notes: "Sensor demo",
        history: [
          { role: "team", text: "1" },
          { role: "team", text: "2" },
          { role: "team", text: "3" },
          { role: "team", text: "4" },
          { role: "team", text: "5" },
        ],
      }),
    );
    expect((await practice.json()).done).toBe(true);
  });

  it("judging questions cache once per team and deny non-scoring roles", async () => {
    mockState.identity = makeHost("mentor");
    expect((await judgingPost(req("http://localhost:3000/api/ai/judging-questions", { teamId: "t1" }))).status).toBe(403);

    mockState.identity = makeHost("lead");
    const first = await (await judgingPost(req("http://localhost:3000/api/ai/judging-questions", { teamId: "t1" }))).json();
    expect(first.ok).toBe(true);
    expect(first.cached).toBe(false);
    expect(first.questions).toHaveLength(3);

    const second = await (await judgingPost(req("http://localhost:3000/api/ai/judging-questions", { teamId: "t1" }))).json();
    expect(second.cached).toBe(true);
  });

  it("SIH'27 planner requires sign-in and leads with deterministic rule scope checks", async () => {
    mockState.identity = { kind: "none" } as unknown as Identity;
    expect((await sihPost(req("http://localhost:3000/api/ai/sih-planner", { statement: "Build a LoRa flood sensor with camera AI." }))).status).toBe(401);

    mockState.identity = {
      kind: "member",
      session: { uid: "u1", email: studentMember.email, name: studentMember.name, exp: Date.now() + 60_000 } as never,
      member: studentMember,
      team: sampleTeam,
    };
    const body = await (
      await sihPost(req("http://localhost:3000/api/ai/sih-planner", { statement: "Build a LoRa flood sensor with camera AI and 230V mains relay." }))
    ).json();
    expect(body.ok).toBe(true);
    expect(body.portalReminder).toMatch(/official SIH portal/i);
    expect(body.scopeCheck.some((x: { item: string; status: string }) => /High-voltage/i.test(x.item) && x.status === "too-big")).toBe(true);
  });

  it("command-pick enforces role-filtered candidates and falls back cleanly without embeddings file", async () => {
    const memberEntries = buildCommandEntries("member");
    const res = await searchByMeaning("servo twitching", memberEntries, 5);
    expect(res.source).toBe("lexical");
    expect(res.items.length).toBeGreaterThan(0);

    mockState.identity = {
      kind: "member",
      session: { uid: "u1", email: studentMember.email, name: studentMember.name, exp: Date.now() + 60_000 } as never,
      member: studentMember,
      team: sampleTeam,
    };
    setMockHandler("command_pick", () => ({ ids: ["host:scores", "route:help"] }));
    const rejected = await commandPost(
      req("http://localhost:3000/api/ai/command-pick", {
        query: "give me host scoring page",
        candidates: [{ id: "host:scores", title: "Scores", subtitle: "Host" }, { id: "route:help", title: "Help", subtitle: "Member" }],
      }),
    );
    // host:scores is stripped out of the member's candidate pool before reaching the model, so returning it fails validation!
    expect(rejected.status).toBe(502);
  });

  it("event report rejects invented numbers and feedback themes verify verbatim quotes and counts", async () => {
    expect(checkReportNumbers("We served 9999 students.", { teamsTotal: 1, membersTotal: 1 })).toMatch(/Invented numbers/);
    expect(checkReportNumbers("We served 1 team and 1 student.", { teamsTotal: 1, membersTotal: 1 })).toBeNull();

    setMockHandler("event_report", () => ({ markdown: "# Report\nWe had 9999 participants." }));
    const fallbackRes = await (await reportPost(req("http://localhost:3000/api/ai/event-report", {}))).json();
    expect(fallbackRes.ok).toBe(true);
    expect(fallbackRes.fallback).toBe(true);
    expect(fallbackRes.report.aggregates.teamsTotal).toBe(1);

    const store = mockState.store!;
    await saveFeedback(store, studentMember.email, { clarity: 5, pace: 4, support: 5, comment: "The 3D wiring guide helped our team debug fast." });
    expect(
      checkFeedbackThemes({ themes: [{ theme: "3D guide", count: 5, sampleQuotes: ["helped our team"] }] }, ["The 3D wiring guide helped our team debug fast."]),
    ).toMatch(/exceeds response count/);
    expect(
      checkFeedbackThemes({ themes: [{ theme: "3D guide", count: 1, sampleQuotes: ["invented quote"] }] }, ["The 3D wiring guide helped our team debug fast."]),
    ).toMatch(/not found verbatim/);

    setMockHandler("feedback_themes", () => ({
      themes: [{ theme: "3D guide", count: 1, sampleQuotes: ["3D wiring guide helped"] }],
    }));
    mockState.identity = makeHost("mentor");
    expect((await themesPost(req("http://localhost:3000/api/ai/feedback-themes", {}))).status).toBe(403);

    mockState.identity = makeHost("lead");
    const themeRes = await (await themesPost(req("http://localhost:3000/api/ai/feedback-themes", {}))).json();
    expect(themeRes.ok).toBe(true);
    expect(themeRes.themes[0].count).toBe(1);
  });
});
