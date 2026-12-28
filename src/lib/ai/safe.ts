// Safety helpers for untrusted user text sent to or returned from an AI model.
// Keeps personal details and credentials out of prompts (important on the Gemini free tier).

export interface ScrubResult {
  text: string;
  placeholders: Record<string, string>;
}

const URL_RE = /https?:\/\/[^\s"'`<>()[\]]+/gi;
const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
// Indian phone numbers: +91 / 91 / 0 prefix optional, optional separators, 10-digit mobile starting 6-9.
const PHONE_IN_RE = /(?<!\w)(?:\+?91[\s.-]?|0)?[6-9]\d{4}[\s.-]?\d{5}(?!\w)|(?<!\w)\+91[\s.-]?\d{2,4}[\s.-]?\d{3,4}[\s.-]?\d{3,4}(?!\w)/g;
// Generic long digit runs (registration numbers, Aadhaar-like, account numbers, OTPs).
const LONG_DIGITS_RE = /(?<!\w)\d{7,}(?!\w)/g;
// Common secret/credential patterns in sketches and pasted notes (Wi-Fi passwords, SSIDs, API keys, tokens).
const KEY_PREFIX_RE = /\b(?:AIza[0-9A-Za-z_-]{20,}|sk-[0-9A-Za-z_-]{16,}|gh[pousr]_[0-9A-Za-z_]{16,}|xox[baprs]-[0-9A-Za-z-]{10,}|Bearer\s+[0-9A-Za-z._-]{16,})\b/g;
const ASSIGN_SECRET_RE = /((?:const\s+char\s*\*\s*|char\s+|String\s+|#define\s+)?\b(?:wifi[_-]?pass(?:word)?|ssid|wpa[_-]?pass|pass(?:word|wd|code)?|pwd|api[_-]?key|secret|token|auth[_-]?token|client[_-]?secret|private[_-]?key)\b\s*(?:\[\s*\])?\s*(?:=|:)?\s*)(["'`])([^"'`\r\n]*)\2/gi;
const PLAIN_SECRET_LINE_RE = /((?:wifi|hotspot|password|passwd|api\s*key|secret|token)\s*(?:is|=|:)\s*)([^\s,;]{4,})/gi;

export function clip(text: string, max: number): string {
  const clean = text.replace(/\u0000/g, "");
  if (max <= 0) return "";
  return clean.length > max ? clean.slice(0, max) : clean;
}

/**
 * Replaces emails, phone numbers (including Indian +91 and 10-digit formats),
 * URLs, Wi-Fi/API credentials, and digit runs of 7+ with stable placeholders.
 * Never logs the raw values.
 */
export function scrub(raw: string): ScrubResult {
  const placeholders: Record<string, string> = {};
  const counters: Record<string, number> = {};

  const stash = (kind: "EMAIL" | "PHONE" | "LINK" | "SECRET" | "ID", value: string): string => {
    const idx = (counters[kind] ?? 0) + 1;
    counters[kind] = idx;
    const token = idx === 1 ? `[${kind}]` : `[${kind}_${idx}]`;
    placeholders[token] = value;
    return token;
  };

  // Preserve URLs first so digits/keys inside URLs don't get partially mangled.
  let text = raw.replace(URL_RE, (m) => stash("LINK", m));
  // Emails next.
  text = text.replace(EMAIL_RE, (m) => stash("EMAIL", m));
  // Known API key prefixes anywhere.
  text = text.replace(KEY_PREFIX_RE, (m) => stash("SECRET", m));
  // Quoted credential assignments in Arduino / JS / JSON / YAML code.
  text = text.replace(ASSIGN_SECRET_RE, (_all, prefix: string, quote: string, val: string) => {
    if (!val || val === "[SECRET]" || /^\[SECRET_\d+\]$/.test(val)) return _all;
    return `${prefix}${quote}${stash("SECRET", val)}${quote}`;
  });
  // Unquoted credential prose lines like "password: mysecret".
  text = text.replace(PLAIN_SECRET_LINE_RE, (all, prefix: string, val: string) => {
    if (/^\[[A-Z]+(?:_\d+)?\]$/.test(val) || /^["'`]/.test(val)) return all;
    return `${prefix}${stash("SECRET", val)}`;
  });
  // Phone numbers before generic long digit runs.
  text = text.replace(PHONE_IN_RE, (m) => stash("PHONE", m));
  // Remaining digit runs of 7+ digits (skip hex literals like 0x1234567).
  text = text.replace(LONG_DIGITS_RE, (m, offset: number, full: string) => {
    const prev = full.slice(Math.max(0, offset - 2), offset);
    if (/0x/i.test(prev)) return m;
    return stash("ID", m);
  });

  return { text, placeholders };
}

/**
 * Restores named placeholders (e.g. from a team/member placeholder map) back into
 * server-side text after the model responds. Leaves unknown placeholders untouched.
 */
export function restorePlaceholders(text: string, map: Record<string, string>): string {
  let out = text;
  for (const [token, value] of Object.entries(map)) {
    if (!token) continue;
    out = out.split(token).join(value);
  }
  return out;
}

/**
 * Wraps untrusted user text in clear XML-like delimiters and neutralises
 * any look-alike delimiter tags inside the text so it cannot break out.
 */
export function untrusted(label: string, text: string): string {
  const safeLabel = label.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 40) || "data";
  const neutralized = text
    .replace(/<\/?\s*untrusted(?:_data)?\b[^>]*>/gi, "[tag-removed]")
    .replace(/<\/?\s*system\b[^>]*>/gi, "[tag-removed]")
    .replace(/<\/?\s*assistant\b[^>]*>/gi, "[tag-removed]")
    .replace(/<\/?\s*instructions?\b[^>]*>/gi, "[tag-removed]")
    .replace(/```/g, "'''");
  return `<untrusted_data label="${safeLabel}">\n${neutralized}\n</untrusted_data>`;
}

/** Convenience: clip, scrub, and wrap untrusted text in one call. */
export function safeUserBlock(label: string, raw: string, max: number): { block: string; scrubbed: ScrubResult } {
  const scrubbed = scrub(clip(raw, max));
  return { block: untrusted(label, scrubbed.text), scrubbed };
}
