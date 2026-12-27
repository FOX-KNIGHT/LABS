"use client";

import { useState } from "react";
import Link from "@/components/link";
import { AiNote } from "@/components/ai-note";
import { Badge, Panel, btn } from "@/components/ui";
import { useAiCall } from "@/components/use-ai-call";

interface SihPlanResult {
  summary: string;
  constraints: string[];
  trackFit: { trackId: number | null; reason: string };
  milestones: { week: number; goal: string }[];
  scopeCheck: { item: string; status: "ok" | "tight" | "too-big"; why: string }[];
  weeksLeft?: number;
  portalReminder?: string;
}

export function SihPlannerCopilot({ signedIn, aiAvailable }: { signedIn: boolean; aiAvailable: boolean }) {
  const [statement, setStatement] = useState("");
  const ai = useAiCall<{ statement: string }, SihPlanResult>(
    "sih_planner",
    "/api/ai/sih-planner",
    (b) => (typeof b.summary === "string" ? (b as unknown as SihPlanResult) : undefined),
    "SIH'27 planner copilot is unavailable right now.",
  );

  return (
    <Panel accent="blue" className="no-print space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-sans text-lg font-bold text-fg">SIH&apos;27 planner copilot</h2>
          <p className="text-xs text-muted">
            Paste a problem statement to check scope against workshop kit stock first, then map weekly milestones. Nothing is stored.
          </p>
        </div>
        <Badge tone="blue">Checks LAB_STOCK first</Badge>
      </div>

      {!signedIn ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-bg2 p-4 text-sm">
          <p className="font-medium text-fg">Sign in to use the planner</p>
          <Link href="/signin" className={btn("primary", "sm")}>
            Sign in
          </Link>
        </div>
      ) : !aiAvailable ? (
        <p className="rounded-xl border border-line bg-bg2 p-3 text-xs text-muted">
          Live planner AI is switched off right now. Browse the static SIH&apos;27 plan tabs below.
        </p>
      ) : (
        <div className="space-y-3">
          <textarea
            rows={4}
            maxLength={4000}
            value={statement}
            onChange={(e) => setStatement(e.target.value)}
            placeholder="Paste a hardware problem statement here…"
            className="field text-sm"
            aria-label="SIH problem statement"
          />
          <button
            type="button"
            disabled={ai.busy || statement.trim().length < 10}
            onClick={() => void ai.run({ statement })}
            className={btn("primary", "sm")}
          >
            {ai.busy ? "Checking scope & planning…" : "Analyze problem statement"}
          </button>

          {ai.data ? (
            <div className="space-y-3 border-t border-line pt-3 text-xs">
              <p className="text-sm text-fg">{ai.data.summary}</p>
              {ai.data.portalReminder ? (
                <p className="rounded-lg border border-yellow/40 bg-yellow/10 px-3 py-2 font-medium text-yellow-t">
                  {ai.data.portalReminder}
                </p>
              ) : null}
              <div className="grid gap-3 md:grid-cols-2">
                <div className="rounded-lg border border-line bg-bg2 p-3">
                  <p className="font-bold text-fg">Rule scope check</p>
                  <ul className="mt-1.5 space-y-1">
                    {ai.data.scopeCheck.map((sc) => (
                      <li key={sc.item} className="flex flex-wrap items-start justify-between gap-2">
                        <span className="font-medium text-soft">{sc.item}</span>
                        <Badge tone={sc.status === "ok" ? "green" : sc.status === "tight" ? "yellow" : "red"}>{sc.status}</Badge>
                        <span className="w-full text-muted">{sc.why}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <div className="rounded-lg border border-line bg-bg2 p-3">
                  <p className="font-bold text-fg">Suggested milestones {ai.data.weeksLeft ? `(${ai.data.weeksLeft} weeks window)` : ""}</p>
                  <ul className="mt-1.5 space-y-1 text-soft">
                    {ai.data.milestones.map((m) => (
                      <li key={`${m.week}-${m.goal}`}>
                        <strong>Week {m.week}:</strong> {m.goal}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
              <p className="text-soft">
                <strong>Closest track:</strong> {ai.data.trackFit.trackId ? `Track ${ai.data.trackFit.trackId}` : "None"} — {ai.data.trackFit.reason}
              </p>
              <AiNote />
            </div>
          ) : ai.message && ai.state !== "off" ? (
            <p className="text-xs text-muted">{ai.message}</p>
          ) : null}
        </div>
      )}
    </Panel>
  );
}
