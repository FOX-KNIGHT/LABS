import { randomBytes, randomInt, timingSafeEqual } from "node:crypto";

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no 0, O, 1, I

export function newId(prefix = ""): string {
  return prefix + randomBytes(7).toString("hex");
}

export function randomCode(len: number): string {
  let s = "";
  for (let i = 0; i < len; i++) s += ALPHABET[randomInt(ALPHABET.length)];
  return s;
}

/** Team invite code: 6 characters. */
export const newTeamCode = (): string => randomCode(6);
/** Host invite code: 12 characters, stored without dashes. */
export const newHostCode = (): string => randomCode(12);

/** Event code: 8 characters, the one code every participant types to get in. */
export const EVENT_CODE_LENGTH = 8;
export const newEventCode = (): string => randomCode(EVENT_CODE_LENGTH);

/** Groups of four with dashes, for reading aloud and typing: K7M2-QX4P. */
export function formatHostCode(c: string): string {
  return c.replace(/(.{4})(?=.)/g, "$1-");
}
export const formatEventCode = formatHostCode;

/** Compares two codes without leaking, through timing, how much of the guess was right. */
export function sameCode(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export const now = (): string => new Date().toISOString();

export function normEmail(e: string): string {
  return e.trim().toLowerCase();
}

/** Upper-case a typed code and drop spaces and dashes. */
export function normCode(c: string): string {
  return c.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

export function shuffle<T>(arr: readonly T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
