"use client";

import { Search, Undo2, Users } from "lucide-react";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { markAttendanceAction, markTeamAttendanceAction } from "@/actions/attendance";
import { Avatar, timeAgo } from "@/components/ui";
import { cn } from "@/components/styles";
import { marksOf, takeServerMarks } from "@/lib/client/marks";
import { ATTENDANCE_LABEL, ATTENDANCE_STATUSES, type AttendanceStatus } from "@/lib/types";

export interface BoardRow {
  email: string;
  name: string;
  regNo: string;
  teamId: string | null;
  teamName: string;
  status: AttendanceStatus | null;
  by: string;
  at: string;
}
interface Mark {
  status: AttendanceStatus | null;
  by: string;
  at: string;
}

const ON: Record<AttendanceStatus, string> = { present: "bg-green text-white", late: "bg-yellow text-[#202124]", absent: "bg-red text-white", excused: "bg-blue text-white" };
const DOT: Record<AttendanceStatus, string> = { present: "bg-green", late: "bg-yellow", absent: "bg-red", excused: "bg-blue" };

export function AttendanceBoard({ session, rows }: { session: number; rows: BoardRow[] }) {
  const [marks, setMarks] = useState<Record<string, Mark>>(() => marksOf(rows));
  // The server's marks as of the last time the page was drawn, and the people whose own tap is still being saved.
  const serverMarks = useRef<Record<string, Mark> | null>(null);
  const pending = useRef(new Set<string>());
  if (serverMarks.current === null) serverMarks.current = marksOf(rows);
  const [q, setQ] = useState("");
  const [team, setTeam] = useState("all");
  const [error, setError] = useState<string | null>(null);
  const [undo, setUndo] = useState<{ label: string; run: () => void } | null>(null);
  const [, start] = useTransition();

  // When the page is drawn again with fresh data (another host marked someone), take over what changed and keep our own taps.
  useEffect(() => {
    const { server, take } = takeServerMarks(serverMarks.current ?? {}, rows, pending.current);
    serverMarks.current = server;
    if (Object.keys(take).length) setMarks((cur) => ({ ...cur, ...take }));
  }, [rows]);

  const teams = useMemo(() => {
    const m = new Map<string, string>();
    for (const r of rows) m.set(r.teamId ?? "none", r.teamName);
    return [...m.entries()].sort((a, b) => (a[0] === "none" ? 1 : b[0] === "none" ? -1 : a[1].localeCompare(b[1], "en", { numeric: true })));
  }, [rows]);

  const counts = useMemo(() => {
    const c = { present: 0, late: 0, absent: 0, excused: 0, none: 0 };
    for (const r of rows) c[marks[r.email]?.status ?? "none"]++;
    return c;
  }, [rows, marks]);

  const visible = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return rows.filter((r) => (team === "all" || (r.teamId ?? "none") === team) && (!needle || r.name.toLowerCase().includes(needle) || r.regNo.toLowerCase().includes(needle)));
  }, [rows, q, team]);

  function save(r: BoardRow, next: AttendanceStatus | null, offerUndo: boolean) {
    const prev = marks[r.email] ?? { status: null, by: "", at: "" };
    setMarks((m) => ({ ...m, [r.email]: { status: next, by: "you", at: new Date().toISOString() } }));
    setError(null);
    if (offerUndo) setUndo({ label: `${r.name}: ${next ? ATTENDANCE_LABEL[next].toLowerCase() : "mark removed"}`, run: () => save(r, prev.status, false) });
    pending.current.add(r.email);
    start(async () => {
      try {
        const fd = new FormData();
        fd.set("session", String(session));
        fd.set("email", r.email);
        fd.set("status", next ?? "none");
        const res = await markAttendanceAction(null, fd);
        if (!res?.ok) {
          setMarks((m) => ({ ...m, [r.email]: prev }));
          setError(res && !res.ok ? res.error : "Could not save. Check your connection and try again.");
        }
      } finally {
        pending.current.delete(r.email);
      }
    });
  }

  function markTeam(teamId: string, members: BoardRow[]) {
    const before = Object.fromEntries(members.map((r) => [r.email, marks[r.email]]));
    setMarks((m) => {
      const n = { ...m };
      for (const r of members) if (!n[r.email]?.status) n[r.email] = { status: "present", by: "you", at: new Date().toISOString() };
      return n;
    });
    setError(null);
    for (const r of members) pending.current.add(r.email);
    start(async () => {
      try {
        const fd = new FormData();
        fd.set("session", String(session));
        fd.set("teamId", teamId);
        fd.set("status", "present");
        fd.set("onlyUnmarked", "on");
        const res = await markTeamAttendanceAction(null, fd);
        if (!res?.ok) {
          setMarks((m) => ({ ...m, ...(before as Record<string, Mark>) }));
          setError(res && !res.ok ? res.error : "Could not save. Try again.");
        }
      } finally {
        for (const r of members) pending.current.delete(r.email);
      }
    });
  }

  const groups = teams.map(([id, name]) => ({ id, name, members: visible.filter((r) => (r.teamId ?? "none") === id) })).filter((g) => g.members.length);

  return (
    <div>
      <div className="sticky top-16 z-20 -mx-4 border-b border-line bg-paper-2 px-4 py-3 sm:mx-0 sm:rounded-xl sm:border">
        <div className="grid grid-cols-5 gap-2 text-center" aria-live="polite">
          {([["present", "Present"], ["late", "Late"], ["absent", "Absent"], ["excused", "Excused"], ["none", "Not marked"]] as const).map(([k, label]) => (
            <div key={k} className="rounded-lg border border-line bg-paper-3 px-1 py-1.5">
              <p className="font-display text-xl font-bold tabular-nums text-fg">{counts[k]}</p>
              <p className="text-xs font-medium text-muted">{label}</p>
            </div>
          ))}
        </div>
      </div>

      <div className="my-4 grid gap-2 sm:grid-cols-[1fr_14rem]">
        <label className="relative block">
          <span className="sr-only">Search by name or registration number</span>
          <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name or registration number" className="field !pl-9" />
        </label>
        <select value={team} onChange={(e) => setTeam(e.target.value)} aria-label="Team" className="field">
          <option value="all">All teams</option>
          {teams.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
        </select>
      </div>

      {error ? <p role="alert" className="mb-3 rounded-lg bg-red/15 px-3 py-2 text-sm font-bold text-red-t">{error}</p> : null}
      {groups.length === 0 ? <p className="rounded-2xl border border-line p-6 text-center text-muted">Nobody matches. Clear the search or choose another team.</p> : null}

      <div className="space-y-4 pb-24">
        {groups.map((g) => {
          const done = g.members.filter((r) => marks[r.email]?.status).length;
          return (
            <section key={g.id} className="rounded-2xl border border-line bg-panel shadow-card">
              <header className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
                <h3 className="flex items-center gap-2 text-lg"><Users aria-hidden className="h-4 w-4 text-muted" />{g.name} <span className="text-sm font-normal text-muted">{done} of {g.members.length} marked</span></h3>
                {g.id !== "none" && done < g.members.length ? (
                  <button type="button" onClick={() => markTeam(g.id, g.members)} className="inline-flex h-10 items-center rounded-lg bg-green/15 px-3 text-sm font-bold text-green-t hover:bg-green/25">Mark the rest present</button>
                ) : null}
              </header>
              <ul className="divide-y divide-line">
                {g.members.map((r) => {
                  const m = marks[r.email];
                  return (
                    <li key={r.email} className="grid gap-2 px-4 py-3 sm:grid-cols-[1fr_auto] sm:items-center">
                      <div className="flex min-w-0 items-center gap-3">
                        <Avatar name={r.name} size={36} />
                        <div className="min-w-0">
                          <p className="truncate font-bold">{r.name}</p>
                          <p className="truncate text-xs text-muted">{r.regNo}{m?.status && m.at ? ` · ${m.by === "you" ? "marked just now" : `${m.by ? `${m.by.split("@")[0]}, ` : ""}${timeAgo(m.at)}`}` : ""}</p>
                        </div>
                      </div>
                      <div role="group" aria-label={`Attendance for ${r.name}`} className="grid grid-cols-4 gap-1.5 sm:w-80">
                        {ATTENDANCE_STATUSES.map((st) => {
                          const on = m?.status === st;
                          return (
                            <button key={st} type="button" aria-pressed={on} onClick={() => save(r, on ? null : st, true)} className={cn("h-11 rounded-lg border text-sm font-bold transition", on ? cn(ON[st], "border-transparent") : "border-line text-muted hover:bg-fg/5")}>
                              {ATTENDANCE_LABEL[st]}
                            </button>
                          );
                        })}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })}
      </div>

      {undo ? (
        <div role="status" className="fixed inset-x-4 bottom-4 z-30 mx-auto flex max-w-md items-center justify-between gap-3 rounded-2xl border border-blue/40 bg-panel/95 px-4 py-3 shadow-pop backdrop-blur-lg">
          <span className="min-w-0 truncate text-sm font-bold">{undo.label}</span>
          <button type="button" onClick={() => { undo.run(); setUndo(null); }} className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg px-3 text-sm font-bold text-blue-t hover:bg-blue/15"><Undo2 aria-hidden className="h-4 w-4" />Undo</button>
        </div>
      ) : null}
    </div>
  );
}
