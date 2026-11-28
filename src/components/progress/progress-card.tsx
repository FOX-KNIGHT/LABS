import Link from "@/components/link";
import { ArrowRight } from "lucide-react";
import { Panel } from "@/components/ui";
import type { ProgressSummary } from "@/lib/domain/progress";

/** Compact member Home progress card. */
export function ProgressCard({ summary }: { summary: ProgressSummary }) {
  const items = [
    { label: "Attendance", value: summary.attendancePercent == null ? "None yet" : `${summary.attendancePercent}%` },
    { label: "Badges", value: `${summary.badgesEarned} of ${summary.badgesTotal}` },
    ...(summary.rank ? [{ label: "Team rank", value: `${summary.rank.position} of ${summary.rank.of}` }] : []),
  ];
  return (
    <Panel>
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-xl">Your progress</h2>
        <Link href="/w/iot/progress" className="inline-flex items-center gap-1.5 text-sm font-medium text-blue-t hover:underline">
          See all
          <ArrowRight aria-hidden className="h-4 w-4" />
        </Link>
      </div>
      <dl className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
        {items.map((x) => (
          <div key={x.label} className="rounded-lg border border-line bg-paper-3 px-3 py-2.5">
            <dt className="text-xs font-medium text-muted">{x.label}</dt>
            <dd className="font-display mt-0.5 text-xl font-bold tabular-nums text-fg">{x.value}</dd>
          </div>
        ))}
      </dl>
    </Panel>
  );
}
