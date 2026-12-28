// Event calendar day helpers used for daily limits and cached daily summaries.

/** The time zone whose midnight starts a new day for daily limits. India unless the event says otherwise. */
export function eventTimeZone(): string {
  const tz = process.env.NEXT_PUBLIC_EVENT_TZ?.trim();
  if (!tz) return "Asia/Kolkata";
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return tz;
  } catch {
    return "Asia/Kolkata";
  }
}

/** The local calendar date, like "2026-11-24". */
export function eventDay(now: Date = new Date(), timeZone: string = eventTimeZone()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

/** When daily allowances reset: the next local midnight. */
export function midnightNote(): string {
  return "Your daily AI help count resets at midnight.";
}
