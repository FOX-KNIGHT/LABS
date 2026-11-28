import { cookies } from "next/headers";
import { authCookieOptions, DEMO_COOKIE, postSignInPath } from "@/lib/auth/session";
import { demoBlocked, isDemo } from "@/lib/env";
import { demoPersona } from "@/lib/demo/personas";
import { isSecureRequest, json, readJson, sameOrigin } from "@/lib/http";

export const dynamic = "force-dynamic";

// Demo mode only: sign in as one of the sample people. Switched off in production unless AURIX_ALLOW_PUBLIC_DEMO=1.
export async function POST(req: Request) {
  if (!isDemo || demoBlocked()) return json({ ok: false, error: "Demo sign-in is not available." }, 404);
  if (!sameOrigin(req)) return json({ ok: false, error: "That request did not come from this site." }, 403);
  const body = await readJson(req, 2_000);
  const email = typeof body?.email === "string" ? body.email : "";
  if (!demoPersona(email)) return json({ ok: false, error: "Unknown sample person." }, 400);
  const jar = await cookies();
  jar.set(DEMO_COOKIE, email, authCookieOptions(isSecureRequest(req), 60 * 60 * 12));
  const redirectTo = await postSignInPath(email);
  return json({ ok: true, redirectTo });
}

export async function DELETE(req: Request) {
  if (!sameOrigin(req)) return json({ ok: false, error: "That request did not come from this site." }, 403);
  const jar = await cookies();
  jar.set(DEMO_COOKIE, "", authCookieOptions(isSecureRequest(req), 0));
  return json({ ok: true });
}
