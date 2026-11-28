"use client";

import { FileUp, LoaderCircle } from "lucide-react";
import { startTransition, useActionState, useRef, useState } from "react";
import { importRosterAction } from "@/actions/host-ops";
import type { ImportSummary } from "@/lib/domain/teams";
import { btn } from "../styles";
import { Status } from "../forms";

const EXAMPLE = `Name, Email, Reg no, Branch, Team, Section
Aarav Nanda, aarav@soa.ac.in, 2441001, CSE, Team Nova, A
Diya Mishra, diya@soa.ac.in, 2441002, ECE, Team Nova, A
Kabir Das, kabir@soa.ac.in, 2441003, CSE, Team Vector, B`;

/** Paste a roster or choose a CSV file. People are added or updated, and placed in the team named on their row. */
export function RosterImport() {
  const [state, dispatch, pending] = useActionState(importRosterAction, null);
  const [text, setText] = useState("");
  const [fileError, setFileError] = useState<string | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const summary = state?.ok ? (state.data as ImportSummary | undefined) : undefined;

  async function onFile(f: File | undefined) {
    setFileError(null);
    if (!f) return;
    if (f.size > 400_000) {
      setFileError("That file is too big. Split it into smaller files.");
      return;
    }
    try {
      setText(await f.text());
    } catch {
      setFileError("That file could not be read.");
    }
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        startTransition(() => dispatch(fd));
      }}
    >
      <label className="block">
        <span className="mb-1.5 block text-sm font-bold text-soft">Roster</span>
        <textarea name="csv" value={text} onChange={(e) => setText(e.target.value)} rows={8} spellCheck={false} placeholder={EXAMPLE} className="field font-mono text-[13px] leading-relaxed" />
        <span className="mt-1.5 block text-xs leading-relaxed text-muted">
          One person per line: name, email, registration number, branch, team, section. The team and section are optional, and a first row with column names is fine. In Google Sheets use File, Download, Comma-separated values.
        </span>
      </label>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <input ref={file} type="file" accept=".csv,.tsv,.txt,text/csv,text/plain" className="sr-only" tabIndex={-1} onChange={(e) => { void onFile(e.target.files?.[0]); e.target.value = ""; }} />
        <button type="button" className={btn("ghost", "md")} onClick={() => file.current?.click()}>
          <FileUp aria-hidden className="h-4 w-4" />
          Choose a file
        </button>
        <button type="button" className={btn("ghost", "md")} onClick={() => setText(EXAMPLE)}>
          Fill with an example
        </button>
        <button type="submit" disabled={pending || text.trim() === ""} className={btn("primary", "md")}>
          {pending ? <LoaderCircle aria-hidden className="h-4 w-4 animate-spin" /> : null}
          {pending ? "Importing" : "Import people"}
        </button>
      </div>
      {fileError ? (
        <p role="alert" className="mt-3 rounded-lg bg-red/15 px-3 py-2 text-sm font-bold text-red-t">
          {fileError}
        </p>
      ) : null}
      <Status state={state} />
      {summary ? (
        <div className="mt-4 rounded-2xl border border-line bg-bg2 p-4">
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              ["New people", summary.created],
              ["Updated", summary.updated],
              ["Teams created", summary.teamsCreated],
              ["Placed in a team", summary.assigned],
            ].map(([k, v]) => (
              <div key={k as string}>
                <dt className="text-xs text-muted">{k}</dt>
                <dd className="font-display text-2xl font-bold tabular-nums">{v}</dd>
              </div>
            ))}
          </dl>
          {summary.skipped.length > 0 ? (
            <div className="mt-4">
              <p className="text-sm font-bold text-yellow-t">
                {summary.skipped.length} {summary.skipped.length === 1 ? "row was" : "rows were"} skipped
              </p>
              <ul className="mt-2 space-y-1 text-sm text-soft">
                {summary.skipped.slice(0, 20).map((r) => (
                  <li key={`${r.row}-${r.reason}`}>
                    Line {r.row}: {r.reason}
                  </li>
                ))}
                {summary.skipped.length > 20 ? <li className="text-muted">and {summary.skipped.length - 20} more</li> : null}
              </ul>
            </div>
          ) : null}
        </div>
      ) : null}
    </form>
  );
}
