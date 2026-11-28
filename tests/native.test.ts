import { afterEach, describe, expect, it, vi } from "vitest";
import { NativeSignInError, describeNativeSignInError, isNativeApp, nativeGoogleSignIn, nativeGoogleSignOut, nativePlatform } from "@/lib/client/native";
import { describeCameraProblem, isStandalone } from "@/lib/client/camera";

type Call = [string, string, unknown];

/** Pretends to be the phone app's bridge, the way the Capacitor shell adds it to the page. */
function installBridge(platform: "android" | "ios", answer: (c: Call) => unknown, calls: Call[] = []) {
  (globalThis as unknown as { window: unknown }).window = {
    Capacitor: {
      isNativePlatform: () => true,
      getPlatform: () => platform,
      nativePromise: async (plugin: string, method: string, options?: unknown) => {
        calls.push([plugin, method, options]);
        const r = answer([plugin, method, options]);
        if (r instanceof Error) throw r;
        if (r && typeof r === "object" && "reject" in (r as object)) throw (r as { reject: unknown }).reject;
        return r;
      },
    },
    matchMedia: () => ({ matches: false }),
  };
  return calls;
}

afterEach(() => {
  delete (globalThis as { window?: unknown }).window;
  vi.restoreAllMocks();
});

describe("phone app detection", () => {
  it("is not the app in a browser, on a server, or when the bridge says it is the web", () => {
    expect(isNativeApp()).toBe(false);
    expect(nativePlatform()).toBeNull();
    (globalThis as unknown as { window: unknown }).window = { Capacitor: { isNativePlatform: () => false, getPlatform: () => "web" } };
    expect(isNativeApp()).toBe(false);
    (globalThis as unknown as { window: unknown }).window = { Capacitor: {} };
    expect(isNativeApp()).toBe(false);
  });

  it("knows Android and iPhone, and nothing else", () => {
    installBridge("android", () => ({}));
    expect(nativePlatform()).toBe("android");
    expect(isNativeApp()).toBe(true);
    installBridge("ios", () => ({}));
    expect(nativePlatform()).toBe("ios");
    (globalThis as unknown as { window: unknown }).window = { Capacitor: { isNativePlatform: () => true, getPlatform: () => "electron" } };
    expect(nativePlatform()).toBeNull();
  });

  it("counts as an installed app, so the home-screen prompts stay away", () => {
    expect(isStandalone()).toBe(false);
    installBridge("android", () => ({}));
    expect(isStandalone()).toBe(true);
  });
});

describe("native Google sign-in", () => {
  it("asks the phone's own dialog and returns Google's tokens", async () => {
    const calls = installBridge("android", () => ({ user: null, credential: { providerId: "google.com", idToken: "id-token", accessToken: "access-token" } }));
    await expect(nativeGoogleSignIn()).resolves.toEqual({ idToken: "id-token", accessToken: "access-token" });
    expect(calls).toEqual([["FirebaseAuthentication", "signInWithGoogle", {}]]);
  });

  it("works when Google gives an ID token only", async () => {
    installBridge("ios", () => ({ credential: { idToken: "only-id" } }));
    await expect(nativeGoogleSignIn()).resolves.toEqual({ idToken: "only-id", accessToken: null });
  });

  it("fails clearly when the answer has no ID token", async () => {
    installBridge("ios", () => ({ credential: null }));
    await expect(nativeGoogleSignIn()).rejects.toMatchObject({ code: "native/failed" });
  });

  it("reports a cancelled dialog as a calm message, not an error", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    installBridge("android", () => ({ reject: { message: "activity is cancelled by the user." } }));
    const e = await nativeGoogleSignIn().catch((x) => x);
    expect(e).toBeInstanceOf(NativeSignInError);
    expect(e.code).toBe("native/cancelled");
    expect(e.message).toMatch(/cancelled/);
  });

  it("is unavailable outside the app", async () => {
    await expect(nativeGoogleSignIn()).rejects.toMatchObject({ code: "native/unavailable" });
  });

  it("clears the phone's remembered choice, and never throws", async () => {
    const calls = installBridge("android", () => ({}));
    await nativeGoogleSignOut();
    expect(calls).toEqual([["FirebaseAuthentication", "signOut", {}]]);
    installBridge("android", () => new Error("boom"));
    await expect(nativeGoogleSignOut()).resolves.toBeUndefined();
    delete (globalThis as { window?: unknown }).window;
    await expect(nativeGoogleSignOut()).resolves.toBeUndefined();
  });
});

describe("native sign-in messages", () => {
  const code = (e: unknown) => describeNativeSignInError(e).code;
  it("sorts what the plugin says into a few plain cases", () => {
    expect(code({ message: "The user canceled the sign-in flow." })).toBe("native/cancelled");
    expect(code("SIGN_IN_CANCELLED")).toBe("native/cancelled");
    expect(code({ message: "No credentials available" })).toBe("native/no-account");
    expect(code({ code: "10", message: "10: Developer console is not set up correctly." })).toBe("native/not-set-up");
    expect(code({ message: "[28444] Developer console is not set up correctly" })).toBe("native/not-set-up");
    expect(code({ message: '"FirebaseAuthentication.signInWithGoogle()" is not implemented on android' })).toBe("native/unavailable");
    expect(code({ message: "something odd" })).toBe("native/failed");
    expect(code(undefined)).toBe("native/failed");
  });

  it("writes every message for a student, with no technical words", () => {
    for (const e of ["cancel", "no credentials", "developer_error", "not implemented", "odd"]) {
      const m = describeNativeSignInError(e).message;
      expect(m.length).toBeGreaterThan(20);
      expect(m).not.toMatch(/exception|plugin|credential manager|stack/i);
    }
  });
});

describe("camera help inside the phone app", () => {
  const denied = { name: "NotAllowedError" };
  it("points to the phone's settings for the app, not the browser", () => {
    installBridge("android", () => ({}));
    expect(describeCameraProblem(denied).message).toMatch(/Apps, then AURIX, then Permissions/);
    installBridge("ios", () => ({}));
    expect(describeCameraProblem(denied).message).toMatch(/tap AURIX/);
  });
  it("keeps the browser advice in a browser", () => {
    expect(describeCameraProblem(denied).message).toMatch(/lock icon/);
  });
});
