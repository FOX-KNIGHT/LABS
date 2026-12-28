"use client";

import { useState } from "react";
import { AiNote } from "@/components/ai-note";
import { CopyButton } from "@/components/forms";
import { Badge, Panel } from "@/components/ui";
import { useAiCall } from "@/components/use-ai-call";
import type { AbsentMemberFlag, MissedMilestoneFlag, StuckTeamFlag } from "@/lib/domain/followups";

export function FollowupsPanel({
  stuckTeams,
  absentMembers,
  missedMilestones,
  canDraft,
  aiAvailable,
}: {
  stuckTeams: StuckTeamFlag[];
  absentMembers: AbsentMemberFlag[];
  missedMilestones: MissedMilestoneFlag[];
  canDraft: boolean;
  aiAvailable: boolean;
}) {
  const [drafted, setDrafted] = useState<{ kind: string; text: string } | null>(null);
  const ai = useAiCall<{ kind: "stuck-team" | "absent-member" | "missed-milestone"; days?: number }, string>(
    "followup_draft",
    "/api/ai/followup-draft",
    (b) => (typeof b.message === "string" ? b.message : undefined),
    "Message drafting is unavailable right now.",
  );

  if (stuckTeams.length === 0 && absentMembers.length === 0 && missedMilestones.length === 0) {
    return null;
  }

  async function draft(kind: "stuck-team" | "absent-member" | "missed-milestone", days?: number) {
    const msg = await ai.run({ kind, days });
    if (msg) setDrafted({ kind, text: msg });
  }

  return (
    <Panel className="mb-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-sans text-base font-bold text-fg">Follow-ups to check</h2>
          <p className="text-xs text-muted">
            Detected by rules. Draft buttons send placeholders only ([TEAM], [MEMBER], [DAYS]) — the platform never sends messages.
          </p>
        </div>
      </div>

      <div className="grid gap-3 md:grid-cols-3">
        <div className="rounded-xl border border-line bg-bg2 p-3 text-xs">
          <div className="flex items-center justify-between gap-2">
            <p className="font-bold text-fg">No recent progress ({stuckTeams.length})</p>
            {canDraft && aiAvailable && stuckTeams.length > 0 ? (
              <button
                type="button"
                disabled={ai.busy}
                onClick={() => void draft("stuck-team", stuckTeams[0].daysSinceUpdate)}
                className="rounded border border-blue/40 bg-blue/10 px-2 py-0.5 text-[11px] font-bold text-blue-t disabled:opacity-50"
              >
                Draft message
              </button>
            ) : null}
          </div>
          {stuckTeams.length === 0 ? (
            <p className="mt-1 text-muted">None right now.</p>
          ) : (
            <ul className="mt-2 space-y-1 text-soft">
              {stuckTeams.slice(0, 6).map((t) => (
                <li key={t.teamId} className="flex justify-between gap-2">
                  <span className="truncate">{t.teamName}</span>
                  <Badge tone="yellow">{t.daysSinceUpdate} d</Badge>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="rounded-xl border border-line bg-bg2 p-3 text-xs">
          <div className="flex items-center justify-between gap-2">
            <p className="font-bold text-fg">Absent 2+ sessions ({absentMembers.length})</p>
            {canDraft && aiAvailable && absentMembers.length > 0 ? (
              <button
                type="button"
                disabled={ai.busy}
                onClick={() => void draft("absent-member")}
                className="rounded border border-blue/40 bg-blue/10 px-2 py-0.5 text-[11px] font-bold text-blue-t disabled:opacity-50"
              >
                Draft message
              </button>
            ) : null}
          </div>
          {absentMembers.length === 0 ? (
            <p className="mt-1 text-muted">None right now.</p>
          ) : (
            <ul className="mt-2 space-y-1 text-soft">
              {absentMembers.slice(0, 6).map((m) => (
                <li key={m.email} className="flex justify-between gap-2">
                  <span className="truncate">{m.name}</span>
                  <Badge tone="red">{m.consecutiveAbsent} missed</Badge>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="rounded-xl border border-line bg-bg2 p-3 text-xs">
          <div className="flex items-center justify-between gap-2">
            <p className="font-bold text-fg">Missed checkpoints ({missedMilestones.length})</p>
            {canDraft && aiAvailable && missedMilestones.length > 0 ? (
              <button
                type="button"
                disabled={ai.busy}
                onClick={() => void draft("missed-milestone")}
                className="rounded border border-blue/40 bg-blue/10 px-2 py-0.5 text-[11px] font-bold text-blue-t disabled:opacity-50"
              >
                Draft message
              </button>
            ) : null}
          </div>
          {missedMilestones.length === 0 ? (
            <p className="mt-1 text-muted">None right now.</p>
          ) : (
            <ul className="mt-2 space-y-1 text-soft">
              {missedMilestones.slice(0, 6).map((m) => (
                <li key={`${m.teamId}-${m.milestoneCode}`} className="flex justify-between gap-2">
                  <span className="truncate">{m.teamName}</span>
                  <Badge>{m.milestoneCode}</Badge>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {drafted ? (
        <div className="space-y-2 rounded-xl border border-blue/35 bg-blue/8 p-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-bold text-blue-t">Placeholder template ({drafted.kind})</p>
            <CopyButton text={drafted.text} label="Copy" />
          </div>
          <p className="whitespace-pre-wrap text-sm text-fg">{drafted.text}</p>
          <AiNote />
        </div>
      ) : ai.message && ai.state !== "off" ? (
        <p className="text-xs text-muted">{ai.message}</p>
      ) : null}
    </Panel>
  );
}
