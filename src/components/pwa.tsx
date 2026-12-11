"use client";

import { CircleCheck, Download, EllipsisVertical, Share, SquarePlus, X } from "lucide-react";
import { useEffect, useState, useSyncExternalStore } from "react";
import { isIOS, isStandalone } from "@/lib/client/camera";
import { btn, cn } from "./styles";

// Chrome on Android fires this once the page is installable. It is kept here so any page can offer the install button later.
interface InstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

let deferred: InstallPromptEvent | null = null;
let installed = false;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferred = e as InstallPromptEvent;
    emit();
  });
  window.addEventListener("appinstalled", () => {
    deferred = null;
    installed = true;
    emit();
  });
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};

/** Registers the service worker (production only) and clears stale SW caches in development so HMR/chunk URLs never go stale. */
export function PwaRegister() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    if (process.env.NODE_ENV !== "production") {
      const hadController = Boolean(navigator.serviceWorker.controller);
      void (async () => {
        const regs = await navigator.serviceWorker.getRegistrations().catch(() => []);
        await Promise.all(regs.map((r) => r.unregister().catch(() => false)));
        if ("caches" in window) {
          const keys = await caches.keys().catch(() => []);
          await Promise.all(
            keys
              .filter((k) => k.startsWith("aurix-") && !k.startsWith("aurix-saved-"))
              .map((k) => caches.delete(k).catch(() => false)),
          );
        }
        if (hadController && regs.length > 0 && !sessionStorage.getItem("aurix-sw-dev-cleaned")) {
          sessionStorage.setItem("aurix-sw-dev-cleaned", "1");
          window.location.reload();
        }
      })();
      return;
    }
    const register = () => void navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).catch(() => {});
    if (document.readyState === "complete") register();
    else window.addEventListener("load", register, { once: true });
  }, []);
  return null;
}

type Kind = "installed" | "prompt" | "ios" | "other";

function useInstallKind(): { kind: Kind | null; install: () => Promise<void> } {
  const canPrompt = useSyncExternalStore(subscribe, () => deferred !== null, () => false);
  const wasInstalled = useSyncExternalStore(subscribe, () => installed, () => false);
  const [env, setEnv] = useState<{ standalone: boolean; ios: boolean } | null>(null);
  useEffect(() => {
    setEnv({ standalone: isStandalone(), ios: isIOS() });
  }, []);
  async function install() {
    const e = deferred;
    if (!e) return;
    await e.prompt();
    await e.userChoice.catch(() => null);
    deferred = null;
    emit();
  }
  if (!env) return { kind: null, install };
  if (env.standalone || wasInstalled) return { kind: "installed", install };
  if (canPrompt) return { kind: "prompt", install };
  if (env.ios) return { kind: "ios", install };
  return { kind: "other", install };
}

function IosSteps() {
  return (
    <ol className="mt-3 space-y-2.5 text-sm leading-relaxed text-soft">
      <li className="flex items-start gap-3">
        <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-blue/15 text-blue-t">
          <Share aria-hidden className="h-4 w-4" />
        </span>
        <span>
          Tap the <strong className="text-fg">Share</strong> button in Safari. It is the square with an arrow, at the bottom of the screen.
        </span>
      </li>
      <li className="flex items-start gap-3">
        <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-blue/15 text-blue-t">
          <SquarePlus aria-hidden className="h-4 w-4" />
        </span>
        <span>
          Scroll down and tap <strong className="text-fg">Add to Home Screen</strong>, then <strong className="text-fg">Add</strong>.
        </span>
      </li>
    </ol>
  );
}

const DISMISS_KEY = "aurix-install-dismissed";

/**
 * Offers the app on the home screen.
 * "card" is the full explanation (About page). "banner" is a small strip on the Workzone page that appears on phones only and can be dismissed.
 */
export function InstallApp({ variant = "card" }: { variant?: "card" | "banner" }) {
  const { kind, install } = useInstallKind();
  const [dismissed, setDismissed] = useState(true);
  useEffect(() => {
    try {
      setDismissed(localStorage.getItem(DISMISS_KEY) === "1");
    } catch {
      setDismissed(false);
    }
  }, []);

  if (kind === null) return null;

  if (variant === "banner") {
    if (dismissed || kind === "installed" || kind === "other") return null;
    return (
      <div className="bento-bay mb-5 border-blue/40 bg-blue/10 p-4 md:hidden" role="region" aria-label="Install the app">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="font-bold">Put AURIX on your home screen</p>
            <p className="mt-0.5 text-sm leading-relaxed text-soft">It opens full screen on the scanner, like any other app.</p>
          </div>
          <button
            type="button"
            aria-label="Hide this"
            className="-mr-1 -mt-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-muted transition hover:bg-fg/5 hover:text-fg"
            onClick={() => {
              setDismissed(true);
              try {
                localStorage.setItem(DISMISS_KEY, "1");
              } catch {
                /* private mode: it comes back next visit */
              }
            }}
          >
            <X aria-hidden className="h-4 w-4" />
          </button>
        </div>
        {kind === "prompt" ? (
          <button type="button" className={btn("primary", "md", "mt-3")} onClick={() => void install()}>
            <Download aria-hidden className="h-4 w-4" />
            Install the app
          </button>
        ) : (
          <IosSteps />
        )}
      </div>
    );
  }

  return (
    <div className={cn("bento-bay p-4 sm:p-5", kind === "installed" && "border-green/45")}>
      {kind === "installed" ? (
        <p className="flex items-center gap-2 font-bold text-green-t">
          <CircleCheck aria-hidden className="h-5 w-5" />
          AURIX is installed on this device.
        </p>
      ) : kind === "prompt" ? (
        <>
          <p className="font-bold">Install AURIX on this phone</p>
          <p className="mt-1 text-sm leading-relaxed text-muted">The app opens full screen on the scanner, with its own icon. It uses the same account and the same data as the website.</p>
          <button type="button" className={btn("primary", "md", "mt-3")} onClick={() => void install()}>
            <Download aria-hidden className="h-4 w-4" />
            Install the app
          </button>
        </>
      ) : kind === "ios" ? (
        <>
          <p className="font-bold">Add AURIX to your iPhone or iPad</p>
          <p className="mt-1 text-sm leading-relaxed text-muted">Two taps, and it opens full screen on the scanner with its own icon.</p>
          <IosSteps />
        </>
      ) : (
        <>
          <p className="font-bold">Get the app on your phone</p>
          <ul className="mt-2 space-y-2 text-sm leading-relaxed text-soft">
            <li className="flex items-start gap-3">
              <EllipsisVertical aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-blue-t" />
              <span>
                <strong className="text-fg">Android (Chrome):</strong> open the browser menu and tap <strong className="text-fg">Install app</strong> or <strong className="text-fg">Add to Home screen</strong>.
              </span>
            </li>
            <li className="flex items-start gap-3">
              <Share aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-blue-t" />
              <span>
                <strong className="text-fg">iPhone (Safari):</strong> tap Share, then <strong className="text-fg">Add to Home Screen</strong>.
              </span>
            </li>
          </ul>
        </>
      )}
    </div>
  );
}
