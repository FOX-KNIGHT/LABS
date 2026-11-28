"use client";
// Offline mode: what the person sees when the connection drops, and the button that saves the part guides on this device.
// The saving itself is in src/lib/client/offline.ts; the page that opens without a connection is src/app/saved.

import { CircleCheck, CloudDownload, RefreshCw, Trash2, WifiOff } from "lucide-react";
import { useEffect, useState, useSyncExternalStore } from "react";
import { megabytes, removeSaved, saveGuides, savedStatus, SAVED_HOME, type SavedInfo } from "@/lib/client/offline";
import { isIOS } from "@/lib/client/camera";
import { btn, cn } from "./styles";

function subscribe(cb: () => void) {
  window.addEventListener("online", cb);
  window.addEventListener("offline", cb);
  return () => {
    window.removeEventListener("online", cb);
    window.removeEventListener("offline", cb);
  };
}

/** False while the device has no connection. True on the server, so nothing flashes. */
export function useOnline(): boolean {
  return useSyncExternalStore(subscribe, () => navigator.onLine, () => true);
}

/** A thin bar under the header of the member area while there is no connection. */
export function OfflineStrip() {
  const online = useOnline();
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    void savedStatus().then((s) => setSaved(s.kind === "saved"));
  }, [online]);
  if (online) return null;
  return (
    <div role="status" className="border-b border-yellow/40 bg-paper-2 px-4 py-2 text-center text-sm font-medium text-fg">
      <WifiOff aria-hidden className="mr-1.5 inline h-4 w-4 align-[-3px] text-yellow-t" />
      No connection. Pages that need the server will not load.{" "}
      {saved ? (
        <a href={SAVED_HOME} className="text-blue-t underline underline-offset-4">
          Open the saved guides
        </a>
      ) : null}
    </div>
  );
}

/** Online or offline, for the header of the saved guides. */
export function ConnectionChip() {
  const online = useOnline();
  return (
    <span className={cn("inline-flex h-9 items-center gap-2 rounded-full border px-3.5 text-sm font-bold", online ? "border-green/40 bg-green/10 text-green-t" : "border-yellow/50 bg-yellow/15 text-yellow-t")} role="status">
      <i aria-hidden className={cn("h-2 w-2 rounded-full", online ? "bg-green" : "bg-yellow")} />
      {online ? "Online" : "Offline copy"}
    </span>
  );
}

type View = { k: "checking" } | { k: "unsupported" } | { k: "idle" } | { k: "saving"; done: number; total: number } | { k: "saved"; info: SavedInfo } | { k: "error"; msg: string };

const dateOf = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

/**
 * "Save for offline". `trackId` is the student's track, kept so the wiring check can load its plan with no connection.
 * Leave it out on pages that are themselves saved: the earlier value is kept.
 */
export function SaveOffline({ trackId, className }: { trackId?: number | null; className?: string }) {
  const online = useOnline();
  const [view, setView] = useState<View>({ k: "checking" });
  const [ios, setIos] = useState(false);

  useEffect(() => {
    let live = true;
    setIos(isIOS());
    void savedStatus().then((s) => {
      if (live) setView(s.kind === "saved" ? { k: "saved", info: s.info } : s.kind === "none" ? { k: "idle" } : { k: "unsupported" });
    });
    return () => {
      live = false;
    };
  }, []);

  async function save() {
    setView({ k: "saving", done: 0, total: 1 });
    try {
      const info = await saveGuides(trackId, (done, total) => setView((v) => (v.k === "saving" ? { k: "saving", done: Math.max(done, v.done), total } : v)));
      setView({ k: "saved", info });
    } catch (e) {
      const s = await savedStatus();
      setView({ k: "error", msg: e instanceof Error ? e.message : "Saving did not finish. Try again." });
      if (s.kind === "saved") window.setTimeout(() => setView({ k: "saved", info: s.info }), 4000);
    }
  }

  async function remove() {
    await removeSaved();
    setView({ k: "idle" });
  }

  if (view.k === "checking") return <div className={cn("skel h-32", className)} aria-hidden />;

  const outdated = view.k === "saved" && online && !!view.info.build && view.info.build !== (process.env.NEXT_PUBLIC_BUILD_ID ?? "");

  return (
    <section aria-label="Save for offline" className={cn("rounded-xl border bg-paper-2 p-4 sm:p-5", view.k === "saved" ? "border-green/45" : "border-line", className)}>
      <div className="min-w-0">
        <div className="flex items-center gap-3">
          <span aria-hidden className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-line", view.k === "saved" ? "bg-green/15 text-green-t" : "bg-blue/12 text-blue-t")}>
            {view.k === "saved" ? <CircleCheck className="h-5 w-5" /> : <CloudDownload className="h-5 w-5" />}
          </span>
          <h2 className="font-sans text-lg font-bold leading-snug">{view.k === "saved" ? "Saved on this device" : "Use the guides without a connection"}</h2>
        </div>
        <div className="mt-2.5">
          {view.k === "saved" ? (
            <>
              <p className="text-sm leading-relaxed text-muted">
                All {view.info.guides} part guides were saved on {dateOf(view.info.savedAt)} ({megabytes(view.info.bytes)}). The 3D models, pinouts, wiring checks, starter code and Try it simulations open with no connection.
              </p>
              {outdated ? <p className="mt-2 rounded-lg bg-yellow/15 px-3 py-2 text-sm font-medium text-yellow-t">The guides were updated. Save them again to get the new version.</p> : null}
            </>
          ) : (
            <>
              <p className="text-sm leading-relaxed text-muted">
                {view.k === "unsupported"
                  ? "Saving for offline works on the live site, in a browser that allows it. It is not available in this window."
                  : "Save the part guides on this device first. The 3D models, pinouts, wiring checks, starter code and Try it simulations then open anywhere in the lab, even where the Wi-Fi is weak."}
              </p>
            </>
          )}

          {view.k === "saving" ? (
            <div className="mt-3" role="status" aria-live="polite">
              <div className="h-2 overflow-hidden rounded-full bg-paper-3">
                <div
                  className="h-full w-full origin-left rounded-full bg-accent transition-transform duration-300 motion-reduce:transition-none"
                  style={{ transform: `scaleX(${Math.max(0, Math.min(1, view.done / Math.max(1, view.total)))})` }}
                />
              </div>
              <p className="mt-1.5 text-sm font-medium text-soft">
                Saving {Math.min(view.done, view.total)} of {view.total} files. Keep this page open.
              </p>
            </div>
          ) : null}

          {view.k === "error" ? (
            <p role="alert" className="mt-3 rounded-lg bg-red/12 px-3 py-2 text-sm font-bold text-red-t">
              {view.msg}
            </p>
          ) : null}

          <div className="mt-3.5 flex flex-wrap gap-2">
            {view.k === "idle" || view.k === "error" ? (
              <button type="button" className={btn("primary", "md")} onClick={() => void save()} disabled={!online}>
                <CloudDownload aria-hidden className="h-4 w-4" />
                Save for offline
              </button>
            ) : null}
            {view.k === "saved" ? (
              <>
                <button type="button" className={btn(outdated ? "primary" : "ghost", "md")} onClick={() => void save()} disabled={!online}>
                  <RefreshCw aria-hidden className="h-4 w-4" />
                  Save again
                </button>
                <a href={SAVED_HOME} className={btn("ghost", "md")}>
                  Open guides
                </a>
                <button type="button" className={btn("ghost", "md")} onClick={() => void remove()}>
                  <Trash2 aria-hidden className="h-4 w-4" />
                  Remove
                </button>
              </>
            ) : null}
          </div>
          {!online && (view.k === "idle" || view.k === "error") ? <p className="mt-2 text-sm text-muted">Connect to the internet first, then save.</p> : null}
          <p className="mt-3 text-xs leading-relaxed text-muted">
            Scanning, your team, doubts and submissions still need a connection.
            {ios ? " On iPhone, Safari can clear saved files if you do not open AURIX for about a week. Open it once with internet to keep them." : ""}
          </p>
        </div>
      </div>
    </section>
  );
}
