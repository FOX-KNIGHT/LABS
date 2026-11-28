// When the database's daily allowance starts again. It resets at midnight in California (Pacific time), so in India that is
// 1:30 pm in winter and 12:30 pm in summer. Computed from the clock, so it stays right when the clocks change.

const PACIFIC = "America/Los_Angeles";

function pacificClock(d: Date): { y: number; mo: number; d: number; h: number; mi: number } {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: PACIFIC, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric" }).formatToParts(d);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  return { y: get("year"), mo: get("month"), d: get("day"), h: get("hour"), mi: get("minute") };
}

/** The next midnight in Pacific time, strictly after `now`. */
export function nextQuotaReset(now: Date = new Date()): Date {
  const c = pacificClock(now);
  // Pacific midnight is 07:00 UTC in summer time and 08:00 UTC otherwise, on the next calendar day.
  for (const utcHour of [7, 8]) {
    const cand = new Date(Date.UTC(c.y, c.mo - 1, c.d + 1, utcHour));
    const k = pacificClock(cand);
    if (k.h === 0 && k.mi === 0 && cand.getTime() > now.getTime()) return cand;
  }
  return new Date(now.getTime() + 24 * 3600_000); // cannot happen; a day from now is a safe answer
}

export interface ResetLabel {
  /** "1:30 pm" */
  time: string;
  /** "IST" for India, otherwise the zone's own short name */
  zone: string;
  day: "today" | "tomorrow";
  /** "about 1:30 pm IST today" */
  text: string;
}

const dayKey = (d: Date, timeZone: string) => new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);

/** The reset time in words, for a time zone (India by default). */
export function resetLabel(now: Date = new Date(), timeZone = "Asia/Kolkata"): ResetLabel {
  const at = nextQuotaReset(now);
  const time = new Intl.DateTimeFormat("en-US", { timeZone, hour: "numeric", minute: "2-digit", hour12: true })
    .format(at)
    .replace(/\s*([AP])M/i, (_m, x: string) => ` ${x.toLowerCase()}m`);
  const zone = timeZone === "Asia/Kolkata" ? "IST" : new Intl.DateTimeFormat("en-US", { timeZone, timeZoneName: "short" }).formatToParts(at).find((p) => p.type === "timeZoneName")?.value ?? timeZone;
  const day = dayKey(at, timeZone) === dayKey(now, timeZone) ? "today" : "tomorrow";
  return { time, zone, day, text: `about ${time} ${zone} ${day}` };
}

/** The sentence people see when something could not be saved, or the scanner is paused. */
export function quotaMessage(now: Date = new Date()): string {
  return `The platform has reached its daily limit, so this could not be done right now. It starts again by itself at ${resetLabel(now).text}. Everything saved before is safe.`;
}
