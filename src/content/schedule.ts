export type MilestoneId = "m1" | "m2" | "m3" | "m4";
export const MILESTONE_IDS: readonly MilestoneId[] = ["m1", "m2", "m3", "m4"];

export interface SubmissionField {
  key: string;
  label: string;
  hint: string;
  required: boolean;
  /** only a nudge in the UI. Every field accepts any https link. */
  kind: "repo" | "video" | "drive" | "doc" | "image" | "link";
}

export interface Milestone {
  id: MilestoneId;
  week: 1 | 2 | 3 | 4;
  code: string; // "M1"
  title: string;
  goal: string;
  /** what the checkpoint looks for */
  checks: string[];
  /** the links a team submits for it */
  fields: SubmissionField[];
}

export const MILESTONES: Milestone[] = [
  {
    id: "m1",
    week: 1,
    code: "M1",
    title: "Track picked, parts verified",
    goal: "Your track is chosen and every part in your kit works.",
    checks: ["Your team has picked a track.", "Every part in your kit was checked against the list.", "Each sensor was bench-tested and the readings were logged."],
    fields: [
      { key: "kit-photo", label: "Photo of your kit laid out", hint: "Every part of your kit list visible. A Google Drive or Photos link.", required: true, kind: "image" },
      { key: "bench-log", label: "Sensor bench-test log", hint: "A Sheet, Doc or GitHub file with the readings from each sensor in your kit.", required: true, kind: "doc" },
    ],
  },
  {
    id: "m2",
    week: 2,
    code: "M2",
    title: "Loop running and reporting",
    goal: "A first full sense, decide and act loop is running and reports to a dashboard.",
    checks: ["A sensor is read, a decision is made and an output responds.", "Readings reach a Wi-Fi dashboard (MQTT or HTTP).", "The code is in a repository."],
    fields: [
      { key: "loop-video", label: "Video of the sense-decide-act loop", hint: "A short clip showing the input, the decision and the output. YouTube, Drive or Loom.", required: true, kind: "video" },
      { key: "dashboard", label: "Dashboard link", hint: "The page where your readings show up.", required: true, kind: "link" },
      { key: "repo", label: "Firmware repository", hint: "A GitHub link to your code.", required: true, kind: "repo" },
    ],
  },
  {
    id: "m3",
    week: 3,
    code: "M3",
    title: "Prototype passes mid-review",
    goal: "The prototype is mounted and integrated, and it survives fault tests.",
    checks: ["Hardware is mounted, not loose on the bench.", "A draft circuit diagram with pin numbers exists.", "Fault tests were tried (power cut, sensor unplugged, noisy input)."],
    fields: [
      { key: "mount-photo", label: "Photo of the mounted unit", hint: "Box, strap, stick or door frame. Show the sensor positions.", required: true, kind: "image" },
      { key: "circuit-draft", label: "Circuit diagram (draft, with pin numbers)", hint: "Fritzing or hand-drawn. A photo or PDF link is fine.", required: true, kind: "image" },
      { key: "fault-notes", label: "Fault-test notes", hint: "What you broke on purpose and what the unit did.", required: false, kind: "doc" },
    ],
  },
  {
    id: "m4",
    week: 4,
    code: "M4",
    title: "Demo Day and final submission",
    goal: "A live physical demo for faculty, and the five deliverables handed in.",
    checks: ["Measured trials meet your track's pass criteria.", "All deliverables are complete.", "Every member can explain their own role in the viva."],
    fields: [
      { key: "circuit", label: "Circuit diagram with pin numbers", hint: "The final diagram.", required: true, kind: "image" },
      { key: "photo", label: "Photo of the mounted unit", hint: "The finished unit in place.", required: true, kind: "image" },
      { key: "test-log", label: "Test log with pass or fail trials", hint: "A table of trials with measured values.", required: true, kind: "doc" },
      { key: "dashboard", label: "Live dashboard from the device", hint: "Live data or alerts from the ESP32 over Wi-Fi.", required: true, kind: "link" },
      { key: "demo-video", label: "Two-minute demo of the physical test", hint: "Show the physical test, not only the screen.", required: true, kind: "video" },
      { key: "repo", label: "Firmware repository", hint: "A GitHub link to the final code.", required: true, kind: "repo" },
    ],
  },
];

export const MILESTONE_BY_ID: Record<MilestoneId, Milestone> = Object.fromEntries(MILESTONES.map((m) => [m.id, m])) as Record<MilestoneId, Milestone>;

export function isMilestoneId(v: unknown): v is MilestoneId {
  return typeof v === "string" && (MILESTONE_IDS as readonly string[]).includes(v);
}

export interface SessionDef {
  n: number;
  week: 1 | 2 | 3 | 4;
  kind: "Learn" | "Build" | "Test" | "Demo Day";
  title: string;
}

export const SESSIONS: SessionDef[] = [
  { n: 1, week: 1, kind: "Learn", title: "Safety, ESP32, breadboard, GPIO, first sketch" },
  { n: 2, week: 1, kind: "Build", title: "Read every sensor in your kit; bench-test and log" },
  { n: 3, week: 2, kind: "Learn", title: "Actuators, timers, state machines, power rails" },
  { n: 4, week: 2, kind: "Build", title: "Wi-Fi + MQTT dashboard; first sense-decide-act loop" },
  { n: 5, week: 3, kind: "Learn", title: "Mounting, wiring discipline, fail-safe design" },
  { n: 6, week: 3, kind: "Build", title: "Integrated prototype and mid-review with fault tests" },
  { n: 7, week: 4, kind: "Test", title: "Measured trials, test log, circuit diagram, photos" },
  { n: 8, week: 4, kind: "Demo Day", title: "Live physical demo to faculty and individual viva" },
];

export const WEEKS: { week: 1 | 2 | 3 | 4; name: string }[] = [
  { week: 1, name: "Foundations" },
  { week: 2, name: "Connect & control" },
  { week: 3, name: "Build & integrate" },
  { week: 4, name: "Prove & present" },
];

/** Add whole days to an ISO date (YYYY-MM-DD) and return an ISO date. UTC maths, so no time-zone drift. */
export function addDays(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Default due date of a milestone: the last day of its week, counted from the Week 1 start date. */
export function defaultDue(startDate: string | null | undefined, m: Milestone): string | null {
  if (!startDate) return null;
  return addDays(startDate, (m.week - 1) * 7 + 6);
}

export function fmtDate(iso: string | null | undefined): string {
  if (!iso) return "Date to be announced";
  const d = new Date(`${iso}T00:00:00Z`);
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
}

/** Which week we are in (1 to 4), 0 before the start, 5 after the end, null when no start date is set. */
export function currentWeek(startDate: string | null | undefined, today = new Date()): number | null {
  if (!startDate) return null;
  const t = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
  const s = new Date(`${startDate}T00:00:00Z`).getTime();
  const diff = Math.floor((t - s) / 86400000);
  if (diff < 0) return 0;
  const w = Math.floor(diff / 7) + 1;
  return w > 4 ? 5 : w;
}
