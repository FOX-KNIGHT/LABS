import { cookies } from "next/headers";
import { authCookieOptions, postSignInPath, SESSION_COOKIE } from "@/lib/auth/session";
import { isDemo } from "@/lib/env";
import { clientIp, isSecureRequest, json, readJson, sameOrigin } from "@/lib/http";
import { rateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

const FIVE_DAYS = 5 * 24 * 60 * 60;

// POST { idToken }  Turns a fresh Google sign-in from the browser into a secure session cookie.
export async function POST(req: Request) {
  if (isDemo) return json({ ok: false, error: "Demo mode uses sample sign-ins." }, 400);
  if (!sameOrigin(req)) return json({ ok: false, error: "That request did not come from this site." }, 403);
  if (!rateLimit(`session:${clientIp(req)}`, 20, 60_000)) return json({ ok: false, error: "Too many sign-in attempts. Wait a minute." }, 429);
  const body = await readJson(req, 20_000);
  const idToken = typeof body?.idToken === "string" ? body.idToken : "";
  if (!idToken) return json({ ok: false, error: "Sign-in failed. Please try again." }, 400);
  try {
    const { adminAuth } = await import("@/lib/auth/admin");
    const auth = await adminAuth();
    const decoded = await auth.verifyIdToken(idToken);
    if (!decoded.email || decoded.email_verified === false) return json({ ok: false, error: "Your Google account has no verified email." }, 403);
    // the ID token must be recent for a session cookie to be created from it
    if (Date.now() / 1000 - decoded.auth_time > 5 * 60) return json({ ok: false, error: "Please sign in again." }, 401);
    const cookie = await auth.createSessionCookie(idToken, { expiresIn: FIVE_DAYS * 1000 });
    const jar = await cookies();
    jar.set(SESSION_COOKIE, cookie, authCookieOptions(isSecureRequest(req), FIVE_DAYS));
    const redirectTo = await postSignInPath(decoded.email);
    return json({ ok: true, redirectTo });
  } catch (e) {
    console.error("session error", e instanceof Error ? e.message : e);
    return json({ ok: false, error: "Sign-in failed. Please try again." }, 401);
  }
}

export async function DELETE(req: Request) {
  if (!sameOrigin(req)) return json({ ok: false, error: "That request did not come from this site." }, 403);
  const jar = await cookies();
  jar.set(SESSION_COOKIE, "", authCookieOptions(isSecureRequest(req), 0));
  return json({ ok: true });
}
