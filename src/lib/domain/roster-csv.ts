import Papa from "papaparse";
import type { RosterRow } from "./teams";

const ALIASES: Record<keyof RosterRow, string[]> = {
  name: ["name", "fullname", "studentname", "participant", "participantname"],
  email: ["email", "emailid", "emailaddress", "mail", "collegeemail", "gmail"],
  regNo: ["regno", "registrationno", "registrationnumber", "registration", "rollno", "roll", "reg"],
  branch: ["branch", "department", "dept", "stream", "course"],
  team: ["team", "teamname", "group", "groupname"],
  section: ["section", "sec", "batch"],
};

const norm = (h: string): string => h.toLowerCase().replace(/[^a-z0-9]/g, "");

function columnFor(header: string): keyof RosterRow | null {
  const n = norm(header);
  for (const key of Object.keys(ALIASES) as (keyof RosterRow)[]) if (ALIASES[key].includes(n)) return key;
  return null;
}

export const MAX_ROSTER_ROWS = 300;

/**
 * Reads pasted or uploaded roster text (comma, semicolon or tab separated, as exported from Sheets or Excel).
 * The first row may be a header. Without one the columns are: name, email, reg no, branch, team, section.
 */
export function parseRosterCsv(text: string): { rows: RosterRow[]; error?: string } {
  const clean = text.replace(/^﻿/, "").trim();
  if (!clean) return { rows: [], error: "Paste the roster or choose a file first." };
  if (clean.length > 400_000) return { rows: [], error: "That file is too big. Split it into smaller files." };
  const parsed = Papa.parse<string[]>(clean, { skipEmptyLines: "greedy" });
  const data = parsed.data.filter((r) => Array.isArray(r) && r.some((c) => String(c ?? "").trim()));
  if (data.length === 0) return { rows: [], error: "No rows found." };

  const first = data[0].map((c) => String(c ?? ""));
  const mapped = first.map(columnFor);
  const hasHeader = mapped.includes("email") || mapped.includes("name");
  const order: (keyof RosterRow | null)[] = hasHeader ? mapped : ["name", "email", "regNo", "branch", "team", "section"];
  const body = hasHeader ? data.slice(1) : data;
  if (hasHeader && !mapped.includes("email")) return { rows: [], error: "The first row needs an Email column." };
  if (body.length === 0) return { rows: [], error: "No people found under the header." };
  if (body.length > MAX_ROSTER_ROWS) return { rows: [], error: `Import at most ${MAX_ROSTER_ROWS} people at a time.` };

  const rows: RosterRow[] = body.map((cells) => {
    const r: RosterRow = { name: "", email: "" };
    order.forEach((key, i) => {
      if (!key) return;
      const v = String(cells[i] ?? "").trim();
      if (v) r[key] = v;
    });
    return r;
  });
  return { rows };
}
