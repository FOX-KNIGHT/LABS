import { afterEach, describe, expect, it } from "vitest";
import { LocalStore } from "@/lib/store/local";
import { setStore } from "@/lib/store";
import { C, defaultSettings, type Host, type Member } from "@/lib/types";
import { authCookieOptions, postSignInPath } from "@/lib/auth/session";
import { isSecureRequest, sameOrigin } from "@/lib/http";

const AT = "2026-11-28T06:00:00.000Z";

afterEach(() => {
  setStore(null);
});

describe("auth HTTP helpers", () => {
  it("validates same-origin requests across Fetch metadata, Origin, forwarded host, and Referer", () => {
    expect(sameOrigin(new Request("http://localhost:3001/api/session", { headers: { "sec-fetch-site": "same-origin" } }))).toBe(true);
    expect(sameOrigin(new Request("http://localhost:3001/api/session", { headers: { "sec-fetch-site": "cross-site" } }))).toBe(false);
    expect(
      sameOrigin(
        new Request("https://aurix.vercel.app/api/session", {
          headers: { origin: "https://aurix.vercel.app", "x-forwarded-host": "aurix.vercel.app, internal.edge" },
        }),
      ),
    ).toBe(true);
    expect(
      sameOrigin(
        new Request("http://localhost:3001/api/session", {
          headers: { origin: "https://evil.example", host: "localhost:3001" },
        }),
      ),
    ).toBe(false);
    expect(
      sameOrigin(
        new Request("http://localhost:3001/api/demo/signin", {
          headers: { referer: "http://localhost:3001/host", host: "localhost:3001" },
        }),
      ),
    ).toBe(true);
    expect(sameOrigin(new Request("http://localhost:3001/api/demo/signin"))).toBe(false);
  });

  it("detects HTTPS requests accurately without marking local HTTP production builds secure", () => {
    expect(isSecureRequest(new Request("http://localhost:3001/api/demo/signin"))).toBe(false);
    expect(isSecureRequest(new Request("https://aurix.vercel.app/api/session"))).toBe(true);
    expect(isSecureRequest(new Request("http://internal/api/session", { headers: { "x-forwarded-proto": "https, http" } }))).toBe(true);
    expect(isSecureRequest(new Request("https://internal/api/session", { headers: { "x-forwarded-proto": "http" } }))).toBe(false);
  });

  it("builds consistent cookie options for both setting and clearing auth cookies", () => {
    expect(authCookieOptions(true, 3600)).toEqual({ httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: 3600 });
    expect(authCookieOptions(false, 0)).toEqual({ httpOnly: true, secure: false, sameSite: "lax", path: "/", maxAge: 0 });
  });
});

describe("postSignInPath", () => {
  it("routes hosts, teamed members, unteamed members, and newcomers to their landing page", async () => {
    const s = new LocalStore(null);
    await s.set(C.settings, "main", defaultSettings());
    const host: Host = { email: "mentor@test.dev", name: "Mentor", level: "mentor", active: true, via: "code", addedBy: "lead@test.dev", addedAt: AT };
    const inactiveHost: Host = { email: "retired@test.dev", name: "Retired", level: "mentor", active: false, via: "code", addedBy: "lead@test.dev", addedAt: AT };
    const teamed: Member = { email: "aarav@test.dev", name: "Aarav", regNo: "", branch: "", teamId: "t1", status: "active", source: "roster", createdAt: AT, lastSeenAt: AT };
    const unteamed: Member = { email: "solo@test.dev", name: "Solo", regNo: "", branch: "", teamId: null, status: "active", source: "self", createdAt: AT, lastSeenAt: AT };
    await s.set(C.hosts, host.email, host);
    await s.set(C.hosts, inactiveHost.email, inactiveHost);
    await s.set(C.members, teamed.email, teamed);
    await s.set(C.members, unteamed.email, unteamed);
    await s.set(C.members, inactiveHost.email, { ...teamed, email: inactiveHost.email });
    setStore(s);

    expect(await postSignInPath(host.email)).toBe("/host");
    expect(await postSignInPath(inactiveHost.email)).toBe("/w/iot");
    expect(await postSignInPath(teamed.email)).toBe("/w/iot");
    expect(await postSignInPath(unteamed.email)).toBe("/join");
    expect(await postSignInPath("newcomer@test.dev")).toBe("/join");
  });
});
