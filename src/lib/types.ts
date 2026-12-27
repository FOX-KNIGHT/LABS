import type { PartId, TrackId } from "@/content/part-types";
import type { MilestoneId } from "@/content/schedule";

// ───────────── hosts and permissions ─────────────
export type HostLevel = "lead" | "mentor" | "volunteer";
export const HOST_LEVELS: readonly HostLevel[] = ["lead", "mentor", "volunteer"];
export const HOST_LEVEL_LABEL: Record<HostLevel, string> = { lead: "Lead host", mentor: "Mentor", volunteer: "Lab volunteer" };
export const HOST_LEVEL_HELP: Record<HostLevel, string> = {
  lead: "Everything: teams, tracks, scoring, reports and hosts.",
  mentor: "Answers doubts, reviews submissions and marks attendance.",
  volunteer: "Issues and returns parts and marks attendance at the lab desk.",
};

export type Capability =
  | "issue.manage"
  | "stock.view"
  | "teams.view"
  | "teams.manage"
  | "tracks.manage"
  | "doubts.manage"
  | "submissions.review"
  | "announcements.manage"
  | "scoring.manage"
  | "reports.view"
  | "activity.view"
  | "hosts.manage"
  | "attendance.mark";

/** Collection names. */
export const C = {
  settings: "settings",
  hosts: "hosts",
  hostCodes: "hostCodes",
  members: "members",
  teams: "teams",
  slots: "trackSlots",
  kits: "kits",
  ledger: "ledger",
  stock: "stock",
  submissions: "submissions",
  doubts: "doubts",
  announcements: "announcements",
  scores: "scores",
  activity: "activity",
  swaps: "swaps",
  attendance: "attendance",
  pathProgress: "pathProgress",
  /** per-user per-day AI call usage counters */
  aiUsage: "aiUsage",
  /** minimal student feedback (one document per member) */
  feedback: "feedback",
  /** small shared documents, such as the pulse that tells open pages something changed */
  meta: "meta",
} as const;
export const ALL_COLLECTIONS: string[] = Object.values(C);

export type ActorRole = HostLevel | "member" | "system";
export interface Actor {
  email: string;
  name: string;
  role: ActorRole;
}

// ───────────── documents ─────────────
export interface Host {
  email: string; // document id, lower case
  name: string;
  level: HostLevel;
  active: boolean;
  via: "bootstrap" | "list" | "code";
  addedBy: string;
  addedAt: string;
}

export interface HostCode {
  code: string; // document id, upper case, no dashes
  level: HostLevel;
  maxUses: number;
  uses: number;
  usedBy: string[];
  expiresAt: string | null;
  revoked: boolean;
  note: string;
  createdBy: string;
  createdAt: string;
}

export interface Member {
  email: string; // document id, lower case
  name: string;
  regNo: string;
  branch: string;
  teamId: string | null;
  status: "invited" | "active";
  source: "roster" | "self";
  photo?: string;
  createdAt: string;
  lastSeenAt: string | null;
}

export interface Team {
  id: string;
  name: string;
  /** invite code for self-formation */
  code: string;
  memberEmails: string[];
  /** current weekly role of each member (email to role name) */
  roles: Record<string, string>;
  section: "A" | "B" | null;
  trackId: TrackId | null;
  trackPickedAt: string | null;
  source: "host" | "self";
  createdBy: string;
  createdAt: string;
}

/** Cap enforcement lives here: one document per track, listing the teams that hold a seat. */
export interface TrackSlot {
  trackId: TrackId;
  teamIds: string[];
}

export interface MilestoneSetting {
  open: boolean;
  due: string | null;
}

export type PickMode = "closed" | "turns" | "open";

/** How a person who is not on the roster gets into the event. */
export const JOIN_MODES = ["code", "domain", "roster"] as const;
export type JoinMode = (typeof JOIN_MODES)[number];

export interface Settings {
  id: "main";
  editionName: string;
  startDate: string | null; // Monday of Week 1, ISO date
  seatsPerTrack: number;
  maxTeamSize: number;
  trackPickMode: PickMode;
  /** team ids in the order drawn at kickoff */
  pickOrder: string[];
  /** who may register themselves: with the event code, with an allowed email domain, or not at all (the roster only) */
  joinMode: JoinMode;
  /** the event code, 8 characters, upper case, no dashes. Empty until a lead makes one. Hosts only: never send it to a participant's page. */
  joinCode: string;
  /** members can create teams and join with an invite code */
  selfFormation: boolean;
  /** members can ask hosts to swap or move them */
  swapRequests: boolean;
  showLeaderboard: boolean;
  /** open pages check every minute or two whether doubts, announcements or attendance changed, and refresh themselves */
  liveRefresh: boolean;
  /** lead-only kill switch for all live AI calls (mirrored in meta/ai-control) */
  aiOn: boolean;
  milestones: Record<MilestoneId, MilestoneSetting>;
  updatedAt: string;
  updatedBy: string;
}

/**
 * Counters that go up whenever something a page shows has changed. A page compares the numbers it saw last
 * with the numbers now, so a check costs one tiny read for everyone instead of a full page for each person.
 */
export interface Pulse {
  /** announcements */
  ann: number;
  /** doubts, for the hosts' inbox */
  doubts: number;
  /** submissions, for the hosts' inbox */
  subs: number;
  /** attendance marks */
  att: number;
  /** changes that matter to one team (a host answered a doubt, a submission was reviewed), by team id */
  team: Record<string, number>;
}

export function defaultSettings(): Settings {
  return {
    id: "main",
    editionName: "AURIX IoT Lab",
    startDate: null,
    seatsPerTrack: 2,
    maxTeamSize: 5,
    trackPickMode: "closed",
    pickOrder: [],
    joinMode: "code",
    joinCode: "",
    selfFormation: true,
    swapRequests: true,
    showLeaderboard: false,
    liveRefresh: true,
    aiOn: true,
    milestones: {
      m1: { open: true, due: null },
      m2: { open: true, due: null },
      m3: { open: true, due: null },
      m4: { open: true, due: null },
    },
    updatedAt: new Date(0).toISOString(),
    updatedBy: "system",
  };
}

/** The outstanding parts a team holds right now. */
export interface KitDoc {
  teamId: string;
  issued: Partial<Record<PartId, number>>;
  updatedAt: string;
}

export type LedgerType = "issue" | "return" | "damaged" | "lost";
export interface LedgerEntry {
  id: string;
  at: string;
  teamId: string;
  teamName: string;
  partId: PartId;
  qty: number;
  type: LedgerType;
  by: string;
  byName: string;
  note: string;
}

/** Parts written off for good (damaged or lost), per part. */
export interface StockDoc {
  partId: PartId;
  writtenOff: number;
}

export interface Submission {
  id: string; // `${teamId}__${milestoneId}`
  teamId: string;
  teamName: string;
  milestoneId: MilestoneId;
  /** field key to https link */
  links: Record<string, string>;
  note: string;
  status: "submitted" | "approved" | "changes";
  feedback: string;
  version: number;
  submittedBy: string;
  submittedAt: string;
  updatedAt: string;
  reviewedBy: string | null;
  reviewedAt: string | null;
}

export type DoubtCategory = "hardware" | "wiring" | "code" | "process" | "other";
export const DOUBT_CATEGORIES: { id: DoubtCategory; label: string }[] = [
  { id: "hardware", label: "A part or hardware" },
  { id: "wiring", label: "Wiring" },
  { id: "code", label: "Code" },
  { id: "process", label: "Event or process" },
  { id: "other", label: "Something else" },
];

export interface DoubtReply {
  id: string;
  by: string;
  byName: string;
  side: "member" | "host";
  text: string;
  at: string;
  aiAssisted?: boolean;
}

export interface DoubtAiTags {
  trackId: TrackId | null;
  partIds: PartId[];
  topics: string[];
  taggedAt: string;
}

export interface DoubtAiDraft {
  text: string;
  usedSections: string[];
  answerable: boolean;
  generatedAt: string;
}

export interface Doubt {
  id: string;
  teamId: string;
  teamName: string;
  trackId: TrackId | null;
  askedBy: string;
  askedByName: string;
  title: string;
  body: string;
  category: DoubtCategory;
  partId: PartId | null;
  status: "open" | "answered" | "resolved";
  /** a host can share an answered doubt with every team */
  isPublic: boolean;
  createdAt: string;
  updatedAt: string;
  replies: DoubtReply[];
  aiTags?: DoubtAiTags;
  /** Host-only draft reply. Never send to student-facing reads. */
  aiDraft?: DoubtAiDraft;
}

export interface Announcement {
  id: string;
  title: string;
  body: string;
  pinned: boolean;
  /** null means every team */
  trackId: TrackId | null;
  createdBy: string;
  createdByName: string;
  createdAt: string;
}

export interface TeamScore {
  teamId: string;
  m1: number | null;
  m2: number | null;
  m3: number | null;
  prototype: number | null;
  documentation: number | null;
  /** viva mark per member email */
  viva: Record<string, number>;
  notes: string;
  updatedBy: string;
  updatedAt: string;
}

export interface ActivityEntry {
  id: string;
  at: string;
  actor: string;
  actorName: string;
  actorRole: ActorRole;
  action: string;
  summary: string;
  target: string;
}

export interface SwapRequest {
  id: string;
  requester: string;
  requesterName: string;
  teamId: string;
  teamName: string;
  kind: "swap" | "move";
  /** swap: the member to exchange places with */
  withEmail: string | null;
  withName: string | null;
  /** move: the team to move to */
  toTeamId: string | null;
  toTeamName: string | null;
  reason: string;
  status: "pending" | "approved" | "rejected" | "cancelled";
  createdAt: string;
  decidedBy: string | null;
  decidedAt: string | null;
  decisionNote: string;
}

// ───────────── attendance ─────────────
export type AttendanceStatus = "present" | "late" | "absent" | "excused";
export const ATTENDANCE_STATUSES: readonly AttendanceStatus[] = ["present", "late", "absent", "excused"];
export const ATTENDANCE_LABEL: Record<AttendanceStatus, string> = { present: "Present", late: "Late", absent: "Absent", excused: "Excused" };

/** One person at one session. Document id: `${session}__${email}`. `session` is the session number (1 to 8) from SESSIONS. */
export interface AttendanceRecord {
  id: string;
  session: number;
  email: string;
  name: string;
  teamId: string | null;
  status: AttendanceStatus;
  note: string;
  markedBy: string;
  markedByName: string;
  markedAt: string;
}

// ───────────── guided build path ─────────────
/** Which build-path steps a team has ticked. Document id: the team id. `done` maps a step id to who ticked it and when. */
export interface QuizProgressEntry {
  score: number;
  total: number;
  at: string;
}

export interface PathProgress {
  teamId: string;
  done: Record<string, { by: string; byName: string; at: string }>;
  quizzes?: Partial<Record<PartId, QuizProgressEntry>>;
  updatedAt: string;
}

// ───────────── AI usage, control & feedback ─────────────
export interface AiUsageDoc {
  id: string; // `${email}__${day}`
  email: string;
  day: string;
  total: number;
  features: Record<string, number>;
  updatedAt: string;
}

export interface AiControlDoc {
  id: "ai-control";
  aiOn: boolean;
  day: string;
  siteTotal: number;
  updatedAt: string;
}

export interface StudentFeedback {
  id: string; // member email
  email: string;
  clarity: number; // 1..5
  pace: number; // 1..5
  support: number; // 1..5
  comment: string;
  updatedAt: string;
}
