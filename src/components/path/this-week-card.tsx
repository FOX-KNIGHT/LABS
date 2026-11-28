import Link from "@/components/link";
import { ArrowRight, Circle } from "lucide-react";
import { Panel } from "@/components/ui";
import type { ThisWeekData } from "@/lib/domain/path";

/** Current week card for the member Home. */
export function ThisWeekCard({ data }: { data: ThisWeekData }) {
  const pct = data.total ? Math.round((data.done / data.total) * 100) : 0;
  return (
    <Panel accent="blue">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-xl">
            Week {data.week}: {data.name}
          </h2>
          <p className="text-sm text-muted">{data.goal}</p>
        </div>
        <span className="font-display text-2xl font-bold tabular-nums">
          {data.done}/{data.total}
        </span>
      </div>
      <div className="mt-3 h-2 overflow-hidden rounded-full bg-paper-3" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="This week's progress">
        <div className="h-full w-full origin-left rounded-full bg-green transition-transform duration-300 motion-reduce:transition-none" style={{ transform: `scaleX(${pct / 100})` }} />
      </div>
      {data.todo.length ? (
        <ul className="mt-4 space-y-2">
          {data.todo.map((s) => (
            <li key={s.id} className="flex items-start gap-2.5 text-[15px] leading-snug">
              <Circle aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-muted" />
              {s.title}
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-4 font-medium text-green-t">Every step this week is ticked. Well done.</p>
      )}
      <div className="mt-4 flex flex-wrap gap-5">
        <Link href="/w/iot/path" className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-blue-t hover:underline">
          Open build path
          <ArrowRight aria-hidden className="h-4 w-4" />
        </Link>
        <Link href="/w/iot/workzone/bench" className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-muted hover:text-fg hover:underline">
          System wiring bench
          <ArrowRight aria-hidden className="h-4 w-4" />
        </Link>
      </div>
    </Panel>
  );
}
