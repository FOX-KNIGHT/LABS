"use client";
// Device pointer helpers. A laptop is told apart by its pointer (mouse/trackpad), not viewport width.
// CSS classes `touch-only` and `fine-only` hide things before hydration so nothing flashes.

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

/** Shows its children on touch devices (phones and tablets). */
export function TouchOnly({ children, className }: { children: ReactNode; className?: string }) {
  const coarse = useCoarsePointer();
  return <div className={cn("touch-only", className)}>{coarse ? children : null}</div>;
}
