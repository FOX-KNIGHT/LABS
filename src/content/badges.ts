import { MILESTONES } from "./schedule";
import type { Accent } from "./tracks";

export type BadgeIcon = "users" | "flag" | "package" | "help" | "check" | "send" | "calendar" | "flame" | "route";

export interface BadgeDef {
  id: string;
  name: string;
  /** shown on a locked badge */
  how: string;
  icon: BadgeIcon;
  tone: Accent;
}

export const BADGES: BadgeDef[] = [
  { id: "team-up", name: "Team up", how: "Join a team.", icon: "users", tone: "blue" },
  { id: "full-crew", name: "Full crew", how: "Your team reaches its full size.", icon: "users", tone: "purple" },
  { id: "track-chosen", name: "Track chosen", how: "Your team picks its track.", icon: "flag", tone: "red" },
  { id: "kit-collected", name: "Kit collected", how: "Your team holds every part of its kit.", icon: "package", tone: "yellow" },
  { id: "first-doubt", name: "Curious mind", how: "Ask your first doubt.", icon: "help", tone: "blue" },
  { id: "unstuck", name: "Unstuck", how: "Get one of your team's doubts marked as resolved.", icon: "check", tone: "green" },
  { id: "first-handin", name: "First hand-in", how: "Your team submits its first checkpoint.", icon: "send", tone: "blue" },
  ...MILESTONES.map((m) => ({ id: `${m.id}-cleared`, name: `${m.code} cleared`, how: `Your ${m.code} checkpoint (${m.title}) is approved.`, icon: "check" as const, tone: "green" as const })),
  { id: "showing-up", name: "Showing up", how: "Be marked present or late at a session.", icon: "calendar", tone: "green" },
  { id: "never-missed", name: "Never missed", how: "Attend every session marked so far, with at least two sessions marked.", icon: "calendar", tone: "yellow" },
  { id: "on-a-roll", name: "On a roll", how: "Attend 3 sessions in a row.", icon: "flame", tone: "red" },
  { id: "on-the-path", name: "On the path", how: "Tick 5 steps on your build path.", icon: "route", tone: "blue" },
  { id: "pathfinder", name: "Pathfinder", how: "Tick 15 steps on your build path.", icon: "route", tone: "purple" },
];
