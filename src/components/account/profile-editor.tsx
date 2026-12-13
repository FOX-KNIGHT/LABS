"use client";

import { useState } from "react";
import { ROLES } from "@/content/rubric";
import { updateMyProfileAction } from "@/actions/member";
import { updateMyHostProfileAction } from "@/actions/host-ops";
import { ActionForm, SubmitButton } from "../forms";
import { cn } from "../styles";
import { Field } from "../ui";

const BRANCH_PRESETS = ["CSE", "CSIT", "ECE", "EEE", "ME", "CE"] as const;

export function MemberProfileEditor({
  initialName,
  initialRegNo,
  initialBranch,
  hasTeam,
  initialRole,
}: {
  initialName: string;
  initialRegNo: string;
  initialBranch: string;
  hasTeam: boolean;
  initialRole: string;
}) {
  const [name, setName] = useState(initialName);
  const [regNo, setRegNo] = useState(initialRegNo);
  const [branch, setBranch] = useState(initialBranch);
  const [role, setRole] = useState(initialRole);

  return (
    <ActionForm action={updateMyProfileAction} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Full name" hint="Shown to your teammates, mentors, and organisers.">
          <input
            type="text"
            name="name"
            required
            minLength={2}
            maxLength={60}
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="field"
          />
        </Field>
        <Field label="Registration number" hint="University registration or roll ID.">
          <input
            type="text"
            name="regNo"
            maxLength={30}
            placeholder="e.g. 2441088"
            value={regNo}
            onChange={(e) => setRegNo(e.target.value)}
            className="field font-mono"
          />
        </Field>
      </div>

      <Field label="Branch / department">
        <div className="space-y-2">
          <input
            type="text"
            name="branch"
            maxLength={40}
            placeholder="e.g. CSE"
            value={branch}
            onChange={(e) => setBranch(e.target.value)}
            className="field"
          />
          <div className="flex flex-wrap gap-1.5">
            {BRANCH_PRESETS.map((b) => {
              const active = branch.trim().toUpperCase() === b;
              return (
                <button
                  key={b}
                  type="button"
                  onClick={() => setBranch(b)}
                  className={cn(
                    "cursor-pointer rounded-md border px-2.5 py-1 text-xs font-medium transition-colors",
                    active ? "border-accent bg-accent/15 text-blue-t" : "border-line bg-paper text-muted hover:border-line-strong hover:text-fg",
                  )}
                >
                  {b}
                </button>
              );
            })}
          </div>
        </div>
      </Field>

      {hasTeam ? (
        <Field label="Your team role" hint="Helps judges and teammates know what you lead.">
          <select name="role" value={role} onChange={(e) => setRole(e.target.value)} className="field">
            <option value="">No specific role yet</option>
            {ROLES.map((r) => (
              <option key={r.name} value={r.name}>
                {r.name} — {r.does}
              </option>
            ))}
          </select>
        </Field>
      ) : null}

      <div className="flex flex-wrap items-center gap-3 pt-1">
        <SubmitButton pendingText="Saving profile">Save profile changes</SubmitButton>
      </div>
    </ActionForm>
  );
}

export function HostProfileEditor({ initialName }: { initialName: string }) {
  const [name, setName] = useState(initialName);

  return (
    <ActionForm action={updateMyHostProfileAction} className="space-y-4">
      <Field label="Display name" hint="Shown in doubt replies, submission reviews, and attendance logs.">
        <input
          type="text"
          name="name"
          required
          minLength={2}
          maxLength={60}
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="field max-w-md"
        />
      </Field>
      <SubmitButton pendingText="Updating profile">Update display name</SubmitButton>
    </ActionForm>
  );
}
