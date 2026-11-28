/** Assessment, out of 100 marks (from the deck). The checkpoint split between M1 to M3 is a default that fits the 20 marks. */
export const RUBRIC = {
  total: 100,
  /** marks given to the team as a whole: 80 */
  team: [
    { key: "m1", label: "M1 checkpoint", note: "Track picked, parts verified", max: 6, group: "Milestone checkpoints" },
    { key: "m2", label: "M2 checkpoint", note: "Loop running and reporting", max: 7, group: "Milestone checkpoints" },
    { key: "m3", label: "M3 checkpoint", note: "Prototype passes mid-review", max: 7, group: "Milestone checkpoints" },
    { key: "prototype", label: "Working prototype", note: "Demo Day, live physical demo", max: 40, group: "Working prototype" },
    { key: "documentation", label: "Documentation", note: "Circuit diagram, test log, photos, demo video", max: 20, group: "Documentation" },
  ],
  /** marks given to each member on their own: 20 */
  viva: { key: "viva", label: "Individual viva", note: "Every member explains their own role", max: 20 },
} as const;

export type TeamScoreKey = (typeof RUBRIC.team)[number]["key"];
export const TEAM_SCORE_KEYS: readonly TeamScoreKey[] = RUBRIC.team.map((t) => t.key);

export const TEAM_MAX = RUBRIC.team.reduce((n, t) => n + t.max, 0); // 80
export const VIVA_MAX = RUBRIC.viva.max; // 20

export const ASSESSMENT_BLURB = [
  { label: "Milestone checkpoints", marks: 20, text: "Weeks 1 to 3. One checkpoint at the end of each week." },
  { label: "Working prototype", marks: 40, text: "Demo Day. Judged by physical tests, not by code alone." },
  { label: "Documentation", marks: 20, text: "Circuit diagram, test log, photos and a two-minute demo video." },
  { label: "Individual viva", marks: 20, text: "So that every member is accountable for their own role." },
];

export const ROLES = [
  { name: "Hardware lead", does: "Wiring, power and connection tests" },
  { name: "Firmware lead", does: "Code, sensor and output logic" },
  { name: "Cloud and data lead", does: "Wi-Fi link and dashboard" },
  { name: "Documentation lead", does: "Diagrams, reports and demo video" },
  { name: "Integrator", does: "Packaging and helping where blocked" },
];
