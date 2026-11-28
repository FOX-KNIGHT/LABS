"use client";
// Scanning needs a camera held over a part, so the scanner and everything built on it is offered on phones and tablets.
// A laptop is told apart by its pointer (a mouse or trackpad), not by the width of the window, so a narrow browser window on a laptop still gets the laptop pages.
// A laptop webcam can scan too. That is off by default; the lead host switches it on in "Tracks and event". The member area then carries data-laptop-scan="1".
// The CSS classes `touch-only` and `fine-only` (globals.css) hide things before the page is hydrated, so nothing flashes.

import { useEffect, useState, type ReactNode } from "react";
import { cn } from "./styles";

/** True on a phone or tablet, false on a laptop and while the page is still loading. */
export function useCoarsePointer(): boolean {
  const [coarse, setCoarse] = useState(false);
  useEffect(() => {
    const q = window.matchMedia("(pointer: coarse)");
    setCoarse(q.matches);
    const on = () => setCoarse(q.matches);
    q.addEventListener("change", on);
    return () => q.removeEventListener("change", on);
  }, []);
  return coarse;
}

/** True where scanning is offered: on a phone or tablet always, and on a laptop only when the lead host has switched laptop scanning on. */
export function useScanAllowed(): boolean {
  const [allowed, setAllowed] = useState(false);
  useEffect(() => {
    const q = window.matchMedia("(pointer: coarse)");
    const on = () => setAllowed(q.matches || !!document.querySelector('[data-laptop-scan="1"]'));
    on();
    q.addEventListener("change", on);
    return () => q.removeEventListener("change", on);
  }, []);
  return allowed;
}

/** Shows its children where scanning is offered. Elsewhere they are never created, so the camera is never asked for. */
export function TouchOnly({ children, className }: { children: ReactNode; className?: string }) {
  const allowed = useScanAllowed();
  return <div className={cn("touch-only", className)}>{allowed ? children : null}</div>;
}
