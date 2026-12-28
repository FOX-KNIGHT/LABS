// Pure deterministic next-step suggestions (zero AI calls).
// Shared test cases in tests/fixtures/next-steps.json mirror Kotlin & Swift implementations.

export type NextStepReason =
  | "open-doubt"
  | "next-milestone"
  | "missed-session"
  | "next-path-step"
  | "quiz-pending";

export interface NextStepSuggestion {
  reason: NextStepReason;
  title: string;
  detail: string;
  href: string;
}

export interface NextStepsInput {
  /** First unfinished path step, if any. */
  nextStep: { week: number; title: string; href: string } | null;
  /** Next open milestone with due date (ISO YYYY-MM-DD or null). */
  nextMilestone: { code: string; title: string; due: string | null; submitted: boolean } | null;
  /** Count of doubts belonging to this student/team waiting on a reply. */
  openDoubts: number;
  /** Number of sessions marked absent (without follow-up completion). */
  missedSessions: number;
  /** First part id in the team's kit whose quiz has not been taken yet. */
  pendingQuizPart: { id: string; name: string } | null;
  /** Current local date in YYYY-MM-DD format for deterministic milestone checks. */
  todayIso: string;
}

function daysBetweenIso(fromIso: string, toIso: string): number {
  const a = Date.parse(`${fromIso}T00:00:00Z`);
  const b = Date.parse(`${toIso}T00:00:00Z`);
  if (Number.isNaN(a) || Number.isNaN(b)) return 999;
  return Math.round((b - a) / 86_400_000);
}

/**
 * Pure function returning up to 3 prioritized next steps for a student.
 * Priority order: open doubt -> due milestone -> missed session -> next path step -> quiz pending.
 */
export function nextSteps(input: NextStepsInput): NextStepSuggestion[] {
  const out: NextStepSuggestion[] = [];

  if (input.openDoubts > 0) {
    out.push({
      reason: "open-doubt",
      title: input.openDoubts === 1 ? "Check your open doubt" : `Check your ${input.openDoubts} open doubts`,
      detail: "Review replies from mentors or add a clearer pin note.",
      href: "/w/iot/doubts",
    });
  }

  if (input.nextMilestone && !input.nextMilestone.submitted) {
    const due = input.nextMilestone.due;
    const daysLeft = due ? daysBetweenIso(input.todayIso, due) : null;
    const dueText =
      daysLeft === null
        ? "Open for submission."
        : daysLeft < 0
          ? `Was due ${due}. Submit as soon as ready.`
          : daysLeft === 0
            ? "Due today."
            : `Due ${due} (${daysLeft} ${daysLeft === 1 ? "day" : "days"} left).`;
    out.push({
      reason: "next-milestone",
      title: `Submit ${input.nextMilestone.code}: ${input.nextMilestone.title}`,
      detail: dueText,
      href: "/w/iot/submission",
    });
  }

  if (input.missedSessions > 0) {
    out.push({
      reason: "missed-session",
      title: "Catch up on missed session steps",
      detail: `You missed ${input.missedSessions} ${input.missedSessions === 1 ? "session" : "sessions"}. Review the path checklist with your team.`,
      href: "/w/iot/path",
    });
  }

  if (input.nextStep) {
    out.push({
      reason: "next-path-step",
      title: `Week ${input.nextStep.week}: ${input.nextStep.title}`,
      detail: "Continue your team's next unfinished build step.",
      href: input.nextStep.href,
    });
  }

  if (input.pendingQuizPart) {
    out.push({
      reason: "quiz-pending",
      title: `Take the ${input.pendingQuizPart.name} quiz`,
      detail: "Four quick questions to confirm wiring and safety before building.",
      href: `/w/iot/workzone/${input.pendingQuizPart.id}`,
    });
  }

  return out.slice(0, 3);
}
