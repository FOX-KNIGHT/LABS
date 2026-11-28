"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { IDLE_MS, RESUME_AFTER_MS, hasRisen, isWriting, mergeSeen, nextDelay, type PulseReply, watched } from "@/lib/client/live";

/**
 * Keeps a page up to date without reloading it. Every minute or two, while the page is in view and someone is using it,
 * it asks one small shared answer ("did anything change?"). Only when a number it watches has gone up does it redraw the page,
 * and not while someone is in the middle of writing something, unless the page keeps what they typed anyway (`whileTyping`).
 */
export function LiveRefresh({ watch, start, whileTyping = false }: { watch: string[]; start: Record<string, number>; whileTyping?: boolean }) {
  const router = useRouter();
  const watchKey = watch.join("|");
  const seen = useRef<Record<string, number>>(start);

  // A page that was just drawn (first time, after our own change, or after we refreshed it) already shows at least these numbers.
  useEffect(() => {
    seen.current = mergeSeen(seen.current, start);
  }, [start]);

  useEffect(() => {
    const keys = watchKey ? watchKey.split("|") : [];
    let failures = 0;
    let lastCheck = Date.now();
    let lastTouch = Date.now();
    let timer: ReturnType<typeof setTimeout> | undefined;
    let stopped = false;

    const schedule = (ms = nextDelay(failures)) => {
      if (timer) clearTimeout(timer);
      if (!stopped) timer = setTimeout(check, ms);
    };

    async function check() {
      timer = undefined;
      if (stopped) return;
      // out of sight, or nobody has touched the page for a while: do not ask the server at all
      if (document.visibilityState !== "visible" || Date.now() - lastTouch > IDLE_MS) return schedule();
      lastCheck = Date.now();
      try {
        const res = await fetch("/api/pulse", { credentials: "omit" });
        if (!res.ok) throw new Error(String(res.status));
        const reply = (await res.json()) as PulseReply;
        if (!reply.ok) throw new Error("not ok");
        failures = 0;
        if (reply.on === false) {
          stopped = true; // a lead turned live updates off
          return;
        }
        const now = watched(reply, keys);
        if (hasRisen(seen.current, now) && (whileTyping || !isWriting(document.activeElement))) {
          seen.current = mergeSeen(seen.current, now);
          router.refresh();
        }
      } catch {
        failures += 1;
      }
      schedule();
    }

    const touch = () => {
      const wasAway = Date.now() - lastTouch > IDLE_MS;
      lastTouch = Date.now();
      if (wasAway && Date.now() - lastCheck > RESUME_AFTER_MS) schedule(1_000 + Math.random() * 4_000);
    };
    const onVisible = () => {
      if (document.visibilityState === "visible" && Date.now() - lastCheck > RESUME_AFTER_MS) schedule(500 + Math.random() * 3_000);
    };

    schedule();
    document.addEventListener("visibilitychange", onVisible);
    for (const ev of ["pointerdown", "keydown", "touchstart", "scroll"]) window.addEventListener(ev, touch, { passive: true });
    return () => {
      stopped = true;
      if (timer) clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
      for (const ev of ["pointerdown", "keydown", "touchstart", "scroll"]) window.removeEventListener(ev, touch);
    };
  }, [watchKey, router, whileTyping]);

  return null;
}
