"use client";

import { Minus, Plus } from "lucide-react";
import { useState } from "react";
import { deskAction } from "@/actions/host-ops";
import type { PartId } from "@/content/part-types";
import { ActionForm, SubmitButton } from "../forms";
import { cn } from "../styles";
import { Badge, Pips } from "../ui";

export interface DeskLine {
  partId: PartId;
  name: string;
  /** what the team's track needs. 0 for the shared lab items, which a team borrows one at a time. */
  required: number;
  held: number;
  /** in the lab and not issued */
  available: number;
  shared: boolean;
}

type Back = "return" | "damaged" | "lost";

function Stepper({ value, max, onChange, label }: { value: number; max: number; onChange: (n: number) => void; label: string }) {
  const btnCls = "flex h-11 w-11 items-center justify-center text-soft transition hover:bg-fg/8 disabled:pointer-events-none disabled:opacity-30";
  return (
    <div role="group" aria-label={label} className="inline-flex items-center overflow-hidden rounded-lg border border-line bg-paper-3">
      <button type="button" className={btnCls} disabled={value <= 0} aria-label={`${label}: one less`} onClick={() => onChange(value - 1)}>
        <Minus aria-hidden className="h-4 w-4" />
      </button>
      <output aria-live="polite" className={cn("w-9 text-center text-lg font-bold tabular-nums", value > 0 ? "text-blue-t" : "text-muted")}>
        {value}
      </output>
      <button type="button" className={btnCls} disabled={value >= max} aria-label={`${label}: one more`} onClick={() => onChange(value + 1)}>
        <Plus aria-hidden className="h-4 w-4" />
      </button>
    </div>
  );
}

/**
 * The desk for one team. Set how many of each part to give and take back, then save once.
 * Everything runs through one form, so the result of the last action is the one message on screen.
 * The steppers start again whenever the team's kit changes, so the numbers always match what the team holds.
 */
export function IssueDesk({ teamId, teamName, lines, canMove, hasTrack }: { teamId: string; teamName: string; lines: DeskLine[]; canMove: boolean; hasTrack: boolean }) {
  const signature = lines.map((l) => `${l.partId}:${l.held}:${l.available}`).join("|");
  const holding = lines.reduce((n, l) => n + l.held, 0);
  return (
    <ActionForm key={teamId} action={deskAction}>
      <input type="hidden" name="teamId" value={teamId} />
      {canMove && hasTrack ? (
        <div className="mb-4 flex flex-wrap gap-2">
          <SubmitButton name="intent" value="full-kit" variant="soft" pendingText="Issuing">
            Issue the full kit
          </SubmitButton>
          {holding > 0 ? (
            <SubmitButton name="intent" value="return-all" variant="ghost" pendingText="Taking back" confirm={`Take back everything ${teamName} holds, all in good condition?`}>
              Take everything back
            </SubmitButton>
          ) : null}
        </div>
      ) : null}
      <DeskFields key={signature} teamName={teamName} lines={lines} canMove={canMove} />
    </ActionForm>
  );
}

function DeskFields({ teamName, lines, canMove }: { teamName: string; lines: DeskLine[]; canMove: boolean }) {
  const [give, setGive] = useState<Record<string, number>>({});
  const [back, setBack] = useState<Record<string, number>>({});
  const [how, setHow] = useState<Record<string, Back>>({});
  const [note, setNote] = useState("");

  const moves = lines.flatMap((l) => {
    const out: { partId: PartId; qty: number; type: "issue" | Back }[] = [];
    if ((give[l.partId] ?? 0) > 0) out.push({ partId: l.partId, qty: give[l.partId], type: "issue" });
    if ((back[l.partId] ?? 0) > 0) out.push({ partId: l.partId, qty: back[l.partId], type: how[l.partId] ?? "return" });
    return out;
  });
  const giving = moves.filter((m) => m.type === "issue").reduce((n, m) => n + m.qty, 0);
  const taking = moves.filter((m) => m.type !== "issue").reduce((n, m) => n + m.qty, 0);

  return (
    <>
      <input type="hidden" name="moves" value={JSON.stringify(moves)} />
      <ul className="divide-y divide-line rounded-2xl border border-line bg-panel/80">
        {lines.map((l) => {
          const maxGive = Math.max(0, Math.min(l.shared ? 1 - l.held : l.required - l.held, l.available));
          return (
            <li key={l.partId} className="grid gap-3 p-4 sm:grid-cols-[1fr_auto_auto] sm:items-center sm:gap-6">
              <div className="min-w-0">
                <p className="font-bold leading-snug">{l.name}</p>
                <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1.5">
                  {l.shared ? <Badge tone={l.held > 0 ? "blue" : "neutral"}>{l.held > 0 ? "Borrowed" : "Shared item"}</Badge> : <Pips have={l.held} need={l.required} />}
                  <Badge tone={l.available <= 0 ? "red" : l.available <= 2 ? "yellow" : "neutral"}>{l.available <= 0 ? "None in stock" : `${l.available} in stock`}</Badge>
                </div>
              </div>
              {canMove ? (
                <>
                  <div className="flex items-center justify-between gap-3 sm:block">
                    <span className="text-sm font-bold text-muted sm:mb-1 sm:block">Give</span>
                    <Stepper label={`Give ${l.name}`} value={give[l.partId] ?? 0} max={maxGive} onChange={(n) => setGive({ ...give, [l.partId]: n })} />
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-3 sm:block">
                    <span className="text-sm font-bold text-muted sm:mb-1 sm:block">Take back</span>
                    <div className="flex items-center gap-2">
                      <Stepper label={`Take back ${l.name}`} value={back[l.partId] ?? 0} max={l.held} onChange={(n) => setBack({ ...back, [l.partId]: n })} />
                      {(back[l.partId] ?? 0) > 0 ? (
                        <select aria-label={`Condition of ${l.name}`} className="field h-11 w-auto min-w-0" value={how[l.partId] ?? "return"} onChange={(e) => setHow({ ...how, [l.partId]: e.target.value as Back })}>
                          <option value="return">Good</option>
                          <option value="damaged">Damaged</option>
                          <option value="lost">Lost</option>
                        </select>
                      ) : null}
                    </div>
                  </div>
                </>
              ) : null}
            </li>
          );
        })}
      </ul>

      {canMove ? (
        // the bar stays in view only while there is something to save, so it never hides the first rows
        <div className={cn("mt-4 rounded-2xl border border-line bg-bg/95 p-4 backdrop-blur", moves.length > 0 && "sticky bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-10 shadow-xl shadow-black/30 sm:bottom-4")}>
          <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
            <label className="block">
              <span className="mb-1.5 block text-sm font-bold text-soft">Note (optional)</span>
              <input name="note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} placeholder="For example: one jumper wire bent" className="field" />
            </label>
            <SubmitButton name="intent" value="save" size="lg" pendingText="Saving" disabled={moves.length === 0} className="w-full sm:w-auto">
              {moves.length === 0 ? `Nothing to save for ${teamName}` : `Save: give ${giving}, take back ${taking}`}
            </SubmitButton>
          </div>
        </div>
      ) : null}
    </>
  );
}
