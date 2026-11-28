"use client";

import { ChevronDown } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";

/** A section that is open on a laptop and closed on a phone, unless `forceOpen` is set (for example after a search). */
export function Collapsible({ title, hint, forceOpen = false, children }: { title: string; hint?: string; forceOpen?: boolean; children: ReactNode }) {
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || forceOpen) return;
    el.open = window.matchMedia("(pointer: fine)").matches;
  }, [forceOpen]);
  return (
    <details ref={ref} open className="group">
      <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 rounded-2xl border border-line bg-panel px-4 py-3 shadow-card transition hover:border-blue/40 sm:px-5 [&::-webkit-details-marker]:hidden">
        <span className="min-w-0">
          <span className="block font-display text-xl font-bold leading-tight">{title}</span>
          {hint ? <span className="block text-sm text-muted">{hint}</span> : null}
        </span>
        <ChevronDown aria-hidden className="h-5 w-5 shrink-0 text-muted transition group-open:rotate-180" />
      </summary>
      <div className="pt-5">{children}</div>
    </details>
  );
}
