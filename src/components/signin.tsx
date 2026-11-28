"use client";

import { ArrowRight, Check, LoaderCircle } from "lucide-react";
import { useState } from "react";
import { NativeSignInError, isNativeApp, nativeGoogleSignIn, nativeGoogleSignOut } from "@/lib/client/native";
import type { FirebaseWebConfig } from "@/lib/env";
import { cn } from "./styles";
import { Avatar, Badge } from "./ui";

export interface PersonaLite {
  email: string;
  name: string;
  blurb: string;
  group: string;
}

const GoogleMark = () => (
  <svg aria-hidden viewBox="0 0 48 48" className="h-5 w-5 shrink-0">
    <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.9 2.4 30.4 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.1C12.4 13.6 17.7 9.5 24 9.5z" />
    <path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.6 5.9c4.4-4.1 7-10.1 7-17.6z" />
    <path fill="#FBBC05" d="M10.5 28.7c-.5-1.5-.8-3-.8-4.7s.3-3.2.8-4.7l-7.9-6.1C.9 16.4 0 20.1 0 24s.9 7.6 2.6 10.8l7.9-6.1z" />
    <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.6-5.9c-2.1 1.4-4.9 2.3-8.3 2.3-6.3 0-11.6-4.1-13.5-9.8l-7.9 6.1C6.5 42.6 14.6 48 24 48z" />
  </svg>
);

function friendly(code: string): string {
  if (code.includes("popup-closed") || code.includes("cancelled-popup")) return "The sign-in window was closed. Try again when you are ready.";
  if (code.includes("popup-blocked")) return "Your browser blocked the sign-in window. Allow pop-ups for this site and try again.";
  if (code.includes("network")) return "No connection. Check your internet and try again.";
  if (code.includes("unauthorized-domain")) return "This web address is not authorised for sign-in yet. Ask the organisers to add it in Firebase.";
  return "Sign-in did not work. Please try again.";
}

export function SignInPanel({
  demo,
  personas,
  firebase,
  currentEmail,
}: {
  demo: boolean;
  personas: PersonaLite[];
  firebase: FirebaseWebConfig | null;
  currentEmail?: string | null;
}) {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function google() {
    if (!firebase) return;
    setBusy("google");
    setError(null);
    try {
      const { getApp, getApps, initializeApp } = await import("firebase/app");
      const { GoogleAuthProvider, getAuth, signInWithCredential, signInWithPopup, signOut } = await import("firebase/auth");
      const app = getApps().length ? getApp() : initializeApp(firebase);
      const auth = getAuth(app);
      let cred;
      if (isNativeApp()) {
        const g = await nativeGoogleSignIn();
        cred = await signInWithCredential(auth, GoogleAuthProvider.credential(g.idToken, g.accessToken));
      } else {
        const provider = new GoogleAuthProvider();
        provider.setCustomParameters({ prompt: "select_account" });
        cred = await signInWithPopup(auth, provider);
      }
      const idToken = await cred.user.getIdToken(true);
      const res = await fetch("/api/session", {
        method: "POST",
        credentials: "same-origin",
        cache: "no-store",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ idToken }),
      });
      await signOut(auth);
      if (isNativeApp()) void nativeGoogleSignOut();
      const body = (await res.json().catch(() => null)) as { ok?: boolean; error?: string; redirectTo?: string } | null;
      if (!res.ok || !body?.ok) throw new Error(body?.error || "Sign-in failed. Please try again.");
      window.location.assign(body.redirectTo || "/");
    } catch (e) {
      if (e instanceof NativeSignInError) {
        setError(e.message);
      } else {
        const code = typeof e === "object" && e && "code" in e ? String((e as { code: unknown }).code) : "";
        setError(code ? friendly(code) : e instanceof Error ? e.message : "Sign-in did not work. Please try again.");
      }
      setBusy(null);
    }
  }

  async function asPersona(email: string) {
    setBusy(email);
    setError(null);
    try {
      const res = await fetch("/api/demo/signin", {
        method: "POST",
        credentials: "same-origin",
        cache: "no-store",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const body = (await res.json().catch(() => null)) as { ok?: boolean; error?: string; redirectTo?: string } | null;
      if (!res.ok || !body?.ok) {
        setError(body?.error || "Demo sign-in is not available here.");
        setBusy(null);
        return;
      }
      window.location.assign(body.redirectTo || "/");
    } catch {
      setError("Could not reach the server. Check that it is running and try again.");
      setBusy(null);
    }
  }

  if (demo) {
    const groups = Array.from(new Set(personas.map((p) => p.group)));
    return (
      <div>
        <p className="mb-4 text-sm leading-relaxed text-muted">Demo mode: pick a sample person. Nothing here is real, and you can switch person at any time.</p>
        {groups.map((g) => (
          <div key={g} className="mb-5 last:mb-0">
            <h3 className="mb-2 font-sans text-xs font-medium text-muted">{g}</h3>
            <ul className="grid gap-2.5 sm:grid-cols-2">
              {personas
                .filter((p) => p.group === g)
                .map((p) => {
                  const active = currentEmail === p.email;
                  return (
                    <li key={p.email}>
                      <button
                        type="button"
                        disabled={busy !== null || active}
                        onClick={() => asPersona(p.email)}
                        className={cn(
                          "group flex h-full w-full items-center gap-3 rounded-lg border px-3.5 py-3 text-left transition-colors",
                          active
                            ? "border-accent bg-accent/12"
                            : "cursor-pointer border-line bg-paper hover:border-line-strong hover:bg-paper-3 disabled:cursor-default disabled:opacity-55",
                        )}
                      >
                        <Avatar name={p.name} size={36} />
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center gap-2">
                            <span className="truncate font-medium text-fg">{p.name}</span>
                            {active ? <Badge tone="blue">Active</Badge> : null}
                          </span>
                          <span className="mt-0.5 block text-xs leading-snug text-muted">{p.blurb}</span>
                        </span>
                        {busy === p.email ? (
                          <LoaderCircle aria-hidden className="h-4 w-4 shrink-0 animate-spin text-blue-t" />
                        ) : active ? (
                          <Check aria-hidden className="h-4 w-4 shrink-0 text-blue-t" />
                        ) : (
                          <ArrowRight aria-hidden className="h-4 w-4 shrink-0 text-muted opacity-0 transition-opacity group-hover:opacity-100" />
                        )}
                      </button>
                    </li>
                  );
                })}
            </ul>
          </div>
        ))}
        {error ? <p role="alert" className="mt-3 rounded-lg border border-red/40 bg-red/12 px-3 py-2 text-sm font-medium text-red-t">{error}</p> : null}
      </div>
    );
  }

  return (
    <div>
      <button
        type="button"
        onClick={google}
        disabled={busy !== null || !firebase}
        className="plate flex h-12 w-full cursor-pointer items-center justify-center gap-3 whitespace-nowrap rounded-lg border border-line-strong bg-paper px-5 text-[15px] font-medium text-fg transition-colors hover:border-fg/40 hover:bg-paper-3 disabled:opacity-50"
      >
        {busy === "google" ? <LoaderCircle aria-hidden className="h-5 w-5 animate-spin" /> : <GoogleMark />}
        Continue with Google
      </button>
      <p className="mt-3 text-sm leading-relaxed text-muted">Use your college email. Organisers use the same button and are recognised by their email.</p>
      {error ? <p role="alert" className="mt-4 rounded-lg border border-red/40 bg-red/12 px-3 py-2 text-sm font-medium text-red-t">{error}</p> : null}
    </div>
  );
}
