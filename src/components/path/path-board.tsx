"use client";

import Link from "@/components/link";
import { Check, ChevronDown, ExternalLink } from "lucide-react";
import { useState, useTransition } from "react";
import { toggleStepAction } from "@/actions/path";
import { cn } from "@/components/styles";
import { timeAgo } from "@/components/ui";
import { partName } from "@/content/kits";
import type { PathWeek } from "@/content/path";

type Done = Record<string, { byName: string; at: string }>;

export function PathBoard({ weeks, initialDone, currentWeek }: { weeks: PathWeek[]; initialDone: Done; currentWeek: number | null }) {
  const [done, setDone] = useState<Done>(initialDone);
  const [error, setError] = useState<string | null>(null);
  const [, start] = useTransition();
  const total = weeks.reduce((n, w) => n + w.steps.length, 0);
  const got = weeks.reduce((n, w) => n + w.steps.filter((s) => done[s.id]).length, 0);
  const pct = total ? Math.round((got / total) * 100) : 0;
  const open = Math.min(4, Math.max(1, currentWeek ?? 1));

  function toggle(id: string) {
    const was = done[id];
    setError(null);
    setDone((d) => {
      const n = { ...d };
      if (was) delete n[id];
      else n[id] = { byName: "You", at: new Date().toISOString() };
      return n;
    });
    start(async () => {
      const fd = new FormData();
      fd.set("step", id);
      if (!was) fd.set("done", "on");
      const res = await toggleStepAction(null, fd);
      if (!res?.ok) {
        setDone((d) => {
          const n = { ...d };
          if (was) n[id] = was;
          else delete n[id];
          return n;
        });
        setError(res && !res.ok ? res.error : "Could not save that tick. Check your connection and try again.");
      }
    });
  }

  return (
    <div>
      <div className="sticky top-[calc(4rem+env(safe-area-inset-top))] z-20 -mx-4 mb-5 border-b border-line bg-paper-2 px-4 py-3 sm:mx-0 sm:rounded-xl sm:border">
        <div className="flex items-center justify-between gap-3 text-sm font-medium">
          <span>
            {got} of {total} steps
          </span>
          <span className="tabular-nums text-blue-t">{pct}% complete</span>
        </div>
        <div className="mt-2 h-2 overflow-hidden rounded-full bg-paper-3" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Build path progress">
          <div className="h-full w-full origin-left rounded-full bg-green transition-transform duration-300 motion-reduce:transition-none" style={{ transform: `scaleX(${pct / 100})` }} />
        </div>
      </div>
      {error ? <p role="alert" className="mb-3 rounded-lg bg-red/15 px-3 py-2 text-sm font-bold text-red-t">{error}</p> : null}

      <div className="space-y-4">
        {weeks.map((w) => {
          const n = w.steps.filter((s) => done[s.id]).length;
          const complete = n === w.steps.length;
          const isNow = w.week === open;
          return (
            <details key={w.week} open={isNow || (currentWeek != null && w.week < open && !complete)} className={cn("group rounded-2xl border bg-panel/80", isNow ? "border-blue/60" : "border-line")}>
              <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-3.5">
                <span className={cn("grid h-9 w-9 shrink-0 place-items-center rounded-full text-sm font-bold", complete ? "bg-green text-white" : isNow ? "bg-blue text-white" : "bg-fg/10 text-muted")}>{complete ? <Check aria-hidden className="h-5 w-5" /> : w.week}</span>
                <span className="min-w-0 flex-1">
                  <span className="block font-display text-lg font-bold leading-tight">Week {w.week}: {w.name}{isNow ? <span className="ml-2 rounded-full bg-blue/15 px-2 py-0.5 align-middle text-xs font-bold text-blue-t">This week</span> : null}</span>
                  <span className="block text-sm text-muted">{w.goal}</span>
                </span>
                <span className="shrink-0 text-sm font-bold tabular-nums text-muted">{n}/{w.steps.length}</span>
                <ChevronDown aria-hidden className="h-5 w-5 shrink-0 text-muted transition group-open:rotate-180" />
              </summary>
              <ol className="divide-y divide-line border-t border-line">
                {w.steps.map((s) => {
                  const d = done[s.id];
                  return (
                    <li key={s.id} className="flex gap-3 px-4 py-3.5">
                      <button type="button" role="checkbox" aria-checked={!!d} aria-label={`${d ? "Untick" : "Tick"}: ${s.title}`} onClick={() => toggle(s.id)} className={cn("mt-0.5 grid h-11 w-11 shrink-0 place-items-center rounded-xl border-2 transition", d ? "border-green bg-green text-white" : "border-line hover:border-blue")}>
                        {d ? <Check aria-hidden className="h-6 w-6" /> : null}
                      </button>
                      <div className="min-w-0 flex-1">
                        <p className={cn("font-bold leading-snug", d && "text-muted line-through decoration-1")}>{s.title}</p>
                        <p className="mt-0.5 text-sm leading-relaxed text-muted">{s.why}</p>
                        <details className="mt-1.5">
                          <summary className="inline-flex min-h-8 cursor-pointer items-center text-sm font-bold text-blue-t">How to do it</summary>
                          <p className="mt-1 text-[15px] leading-relaxed text-soft">{s.how}</p>
                        </details>
                        <div className="mt-2 flex flex-wrap items-center gap-2">
                          {s.partIds.map((p) => (
                            <Link key={p} href={`/w/iot/workzone/${p}`} className="inline-flex min-h-8 items-center rounded-full border border-line px-3 text-xs font-bold text-soft hover:bg-fg/5">{partName(p)}</Link>
                          ))}
                          {s.milestone ? <Link href="/w/iot/submission" className="inline-flex min-h-8 items-center gap-1.5 rounded-full bg-blue/15 px-3 text-xs font-bold text-blue-t hover:bg-blue/25">Open Submit<ExternalLink aria-hidden className="h-3.5 w-3.5" /></Link> : null}
                          {d ? <span className="text-xs text-muted">Ticked by {d.byName}, {timeAgo(d.at)}</span> : null}
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ol>
            </details>
          );
        })}
      </div>
    </div>
  );
}
