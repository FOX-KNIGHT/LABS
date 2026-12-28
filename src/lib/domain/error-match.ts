// Rule-based matcher against src/content/errors.ts (zero AI cost when matched).
import { ERROR_PATTERNS, type ErrorPattern } from "@/content/errors";

export function matchErrorPattern(rawText: string): ErrorPattern | null {
  const sample = rawText.trim();
  if (!sample) return null;
  for (const pat of ERROR_PATTERNS) {
    const re = new RegExp(pat.match, "i");
    if (re.test(sample)) return pat;
  }
  return null;
}

export function matchAllErrorPatterns(rawText: string, limit = 3): ErrorPattern[] {
  const sample = rawText.trim();
  if (!sample) return [];
  const hits: ErrorPattern[] = [];
  for (const pat of ERROR_PATTERNS) {
    if (new RegExp(pat.match, "i").test(sample)) {
      hits.push(pat);
      if (hits.length >= limit) break;
    }
  }
  return hits;
}
