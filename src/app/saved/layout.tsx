// The guides that open with no connection. They hold nothing personal (the same pages for everyone), but only people who are signed in may save them.
// Links here are plain <a> links on purpose: with no connection, a full page load is answered from the saved copy by the service worker (public/sw.js).
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { loadIdentity, type Identity } from "@/lib/auth/session";
import { isQuotaError } from "@/lib/store/quota";
import { ThemeToggle } from "@/components/chrome";
import { ConnectionChip } from "@/components/offline";
import { btn } from "@/components/styles";

export const metadata = { title: "Saved guides", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function SavedLayout({ children }: { children: ReactNode }) {
  // These guides hold nothing personal, so they stay open even when the database's daily allowance is used up.
  let id: Identity | null = null;
  try {
    id = await loadIdentity();
  } catch (e) {
    if (!isQuotaError(e)) throw e;
  }
  if (id?.kind === "anon") redirect("/signin");
  if (id?.kind === "unregistered") redirect("/join");
  return (
    <div className="flex min-h-dvh flex-col">
      <div className="gbar" />
      <header className="bar sticky top-[env(safe-area-inset-top)] z-20 border-b border-line">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          <a href="/saved" className="flex min-w-0 items-center gap-3" aria-label="AURIX saved guides">
            <span className="font-display text-xl font-bold tracking-[-0.02em] text-fg">AURIX</span>
            <span aria-hidden className="inline-flex items-center gap-0.5">
              <i className="h-2.5 w-1 bg-blue" />
              <i className="h-2.5 w-1 bg-red" />
              <i className="h-2.5 w-1 bg-yellow" />
              <i className="h-2.5 w-1 bg-green" />
            </span>
          </a>
          <div className="flex items-center gap-2">
            <ConnectionChip />
            <a href="/saved/bench" className={btn("soft", "sm")}>
              3D Bench
            </a>
            <a href={id?.kind === "host" ? "/host" : "/w/iot"} className={btn("ghost", "sm", "max-sm:hidden")}>
              Open app
            </a>
            <ThemeToggle />
          </div>
        </div>
      </header>
      <main id="main" className="mx-auto w-full max-w-6xl flex-1 px-4 pb-16 pt-6 sm:px-6 sm:pt-10">
        {children}
      </main>
    </div>
  );
}
