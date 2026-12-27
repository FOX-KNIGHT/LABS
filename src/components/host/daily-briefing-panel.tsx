"use client";

import { useState } from "react";
import { AiNote } from "@/components/ai-note";
import { Badge, Panel } from "@/components/ui";
import { useAiCall } from "@/components/use-ai-call";
import type { BriefingFacts } from "@/lib/domain/briefing";

export function DailyBriefingPanel({
  facts,
  initialLines,
  initialGeneratedAt,
  initialRegeneratesLeft,
  isLead,
  aiAvailable,
}: {
  facts: BriefingFacts;
  initialLines: string[] | null;
  initialGeneratedAt: string | null;
  initialRegeneratesLeft: number;
  isLead: boolean;
  aiAvailable: boolean;
}) {
  const [lines, setLines] = useState<string[] | null>(initialLines);
  const [generatedAt, setGeneratedAt] = useState<string | null>(initialGeneratedAt);
  const [regenLeft, setRegenLeft] = useState(initialRegeneratesLeft);

  const ai = useAiCall<{ regenerate?: boolean }, { lines: string[]; generatedAt: string; regeneratesLeft?: number }>(
    "daily_briefing",
    "/api/ai/daily-briefing",
    (b) =>
      Array.isArray(b.lines)
        ? {
            lines: b.lines as string[],
            generatedAt: String(b.generatedAt ?? ""),
            regeneratesLeft: typeof b.regeneratesLeft === "number" ? b.regeneratesLeft : undefined,
          }
        : undefined,
    "Daily briefing summary is unavailable right now.",
  );

  async function trigger(regenerate: boolean) {
    const res = await ai.run({ regenerate });
    if (res) {
      setLines(res.lines);
      setGeneratedAt(res.generatedAt);
      if (typeof res.regeneratesLeft === "number") setRegenLeft(res.regeneratesLeft);
    }
  }

  const factItems: { label: string; value: string }[] = [];
  if (facts.doubtsOpen !== undefined) factItems.push({ label: "Open doubts", value: String(facts.doubtsOpen) });
  if (facts.doubtsOldOver24h !== undefined) factItems.push({ label: "Doubts >24 h", value: String(facts.doubtsOldOver24h) });
  if (facts.stuckTeams !== undefined) factItems.push({ label: "Stuck teams", value: String(facts.stuckTeams) });
  if (facts.absentStreakMembers !== undefined) factItems.push({ label: "2+ absent", value: String(facts.absentStreakMembers) });
  if (facts.missedMilestones !== undefined) factItems.push({ label: "Missed checkpoints", value: String(facts.missedMilestones) });
  if (facts.submissionsWaiting !== undefined) factItems.push({ label: "Pending reviews", value: String(facts.submissionsWaiting) });
  if (facts.kitsPartialOrPending !== undefined) factItems.push({ label: "Kits incomplete", value: String(facts.kitsPartialOrPending) });
  if (facts.lowStockParts !== undefined) factItems.push({ label: "Low stock parts", value: String(facts.lowStockParts) });
  if (facts.attendancePresentRate !== undefined) {
    factItems.push({
      label: "Attendance rate",
      value: facts.attendancePresentRate == null ? "Not marked" : `${facts.attendancePresentRate}%`,
    });
  }

  return (
    <Panel className="mt-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-sans text-base font-bold text-fg">Daily briefing</h2>
          <p className="text-xs text-muted">
            Live numbers for {facts.day}. Shown for your role even when AI is off.
          </p>
        </div>
        {aiAvailable ? (
          <div className="flex flex-wrap items-center gap-2">
            {!lines ? (
              <button
                type="button"
                disabled={ai.busy}
                onClick={() => void trigger(false)}
                className="rounded-lg border border-blue/40 bg-blue/10 px-3 py-1.5 text-xs font-bold text-blue-t hover:bg-blue/15 disabled:opacity-50"
              >
                {ai.busy ? "Writing…" : "Generate 5-line summary"}
              </button>
            ) : isLead ? (
              <button
                type="button"
                disabled={ai.busy || regenLeft <= 0}
                onClick={() => void trigger(true)}
                className="rounded-lg border border-line bg-paper-2 px-3 py-1.5 text-xs font-bold text-fg hover:border-blue/40 disabled:opacity-50"
              >
                {ai.busy ? "Updating…" : `Regenerate (${regenLeft} left)`}
              </button>
            ) : null}
          </div>
        ) : null}
      </div>

      <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
        {factItems.map((it) => (
          <div key={it.label} className="rounded-lg border border-line bg-bg2 px-3 py-2">
            <dt className="text-[11px] font-medium text-muted">{it.label}</dt>
            <dd className="mt-0.5 font-sans text-lg font-bold tabular-nums text-fg">{it.value}</dd>
          </div>
        ))}
      </dl>

      {facts.doubtsByTopic && Object.keys(facts.doubtsByTopic).length > 0 ? (
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <span className="text-muted">Open by topic:</span>
          {Object.entries(facts.doubtsByTopic).map(([k, v]) => (
            <Badge key={k}>{k}: {v}</Badge>
          ))}
        </div>
      ) : null}

      {lines && lines.length > 0 ? (
        <div className="space-y-2 border-t border-line pt-3">
          <ul className="list-disc space-y-1 pl-5 text-sm leading-relaxed text-soft">
            {lines.slice(0, 5).map((ln) => (
              <li key={ln}>{ln}</li>
            ))}
          </ul>
          <p className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
            <AiNote />
            {generatedAt ? <span>Generated {new Date(generatedAt).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}</span> : null}
          </p>
        </div>
      ) : ai.message && ai.state !== "off" ? (
        <p className="text-xs text-muted">{ai.message}</p>
      ) : null}
    </Panel>
  );
}
