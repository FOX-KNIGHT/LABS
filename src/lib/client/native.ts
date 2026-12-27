// The AURIX phone app (Android and iPhone) is a native shell that opens this website. The shell adds a small bridge object
// to the page (window.Capacitor). This file talks to that bridge directly, without importing Capacitor,
// so the website stays a plain website in every browser and nothing here runs outside the app.

interface Bridge {
  isNativePlatform?: () => boolean;
  getPlatform?: () => string;
  nativePromise?: (plugin: string, method: string, options?: unknown) => Promise<unknown>;
}

function bridge(): Bridge | null {
  if (typeof window === "undefined") return null;
  const b = (window as unknown as { Capacitor?: Bridge }).Capacitor;
  return b && typeof b.isNativePlatform === "function" && b.isNativePlatform() ? b : null;
}

export type NativePlatform = "android" | "ios";

/** "android" or "ios" inside the phone app, null in every browser. */
export function nativePlatform(): NativePlatform | null {
  const p = bridge()?.getPlatform?.();
  return p === "android" || p === "ios" ? p : null;
}

export const isNativeApp = (): boolean => nativePlatform() !== null;

export function isIOS(): boolean {
  if (typeof navigator === "undefined") return false;
  return /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}

/** True when the page runs as an installed app (home screen icon) and not in a browser tab. */
export function isStandalone(): boolean {
  if (typeof window === "undefined") return false;
  const nav = typeof navigator !== "undefined" ? (navigator as Navigator & { standalone?: boolean }) : undefined;
  return window.matchMedia?.("(display-mode: standalone)").matches === true || nav?.standalone === true || isNativeApp();
}

export type NativeSignInCode = "native/cancelled" | "native/no-account" | "native/not-set-up" | "native/unavailable" | "native/failed";

/** A sign-in problem inside the phone app. The message is written for the student. */
export class NativeSignInError extends Error {
  constructor(
    readonly code: NativeSignInCode,
    message: string,
  ) {
    super(message);
    this.name = "NativeSignInError";
  }
}

const text = (e: unknown): string => {
  if (typeof e === "string") return e;
  if (e && typeof e === "object") {
    const o = e as { message?: unknown; code?: unknown; errorMessage?: unknown };
    return [o.code, o.message, o.errorMessage].filter((v) => typeof v === "string" || typeof v === "number").join(" ");
  }
  return "";
};

/** Turns what the native sign-in plugin reports into one of a few plain messages. The plugin's own wording differs between Android and iPhone. */
export function describeNativeSignInError(e: unknown): NativeSignInError {
  const t = text(e);
  if (/cancel/i.test(t)) return new NativeSignInError("native/cancelled", "Sign-in was cancelled. Try again when you are ready.");
  if (/no credential|no google account|no accounts|NoCredential/i.test(t)) {
    return new NativeSignInError("native/no-account", "No Google account was found on this phone. Add one in the phone's settings, then try again.");
  }
  if (/developer_error|developer error|\b28444\b|\b10:|client ?id|not configured|configuration/i.test(t)) {
    return new NativeSignInError("native/not-set-up", "This app is not set up for Google sign-in yet. Ask the organisers to check the Firebase settings.");
  }
  if (/not implemented|unimplemented|not available|no such plugin/i.test(t)) {
    return new NativeSignInError("native/unavailable", "Sign-in is not available in this version of the app. Update the app, or open AURIX in your browser.");
  }
  return new NativeSignInError("native/failed", "Sign-in did not work. Please try again.");
}

export interface NativeGoogleCredential {
  idToken: string;
  accessToken: string | null;
}

/**
 * Opens the phone's own Google sign-in and returns Google's tokens. The website then finishes the sign-in with its normal Firebase code.
 * (Google refuses sign-in inside an embedded browser, which is why the app cannot use the web pop-up.)
 */
export async function nativeGoogleSignIn(): Promise<NativeGoogleCredential> {
  const b = bridge();
  if (!b?.nativePromise) throw new NativeSignInError("native/unavailable", "Sign-in is not available in this version of the app. Update the app, or open AURIX in your browser.");
  let result: unknown;
  try {
    result = await b.nativePromise("FirebaseAuthentication", "signInWithGoogle", {});
  } catch (e) {
    console.warn("native sign-in", text(e));
    throw describeNativeSignInError(e);
  }
  const cred = (result as { credential?: { idToken?: unknown; accessToken?: unknown } } | null)?.credential;
  const idToken = typeof cred?.idToken === "string" ? cred.idToken : "";
  if (!idToken) throw new NativeSignInError("native/failed", "Sign-in did not work. Please try again.");
  return { idToken, accessToken: typeof cred?.accessToken === "string" ? cred.accessToken : null };
}

/** Clears the phone's remembered Google choice, so the next sign-in asks which account to use. Never throws. */
export async function nativeGoogleSignOut(): Promise<void> {
  try {
    await bridge()?.nativePromise?.("FirebaseAuthentication", "signOut", {});
  } catch {
    /* nothing to clear */
  }
}
