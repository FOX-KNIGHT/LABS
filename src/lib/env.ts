// Server-side configuration. Never import this from a Client Component.

export type AppMode = "demo" | "live";
export const mode: AppMode = process.env.AURIX_MODE === "demo" ? "demo" : "live";
export const isDemo = mode === "demo";

/** Demo mode lets anyone sign in as a sample person, so it must not run on the public internet by accident. */
export function demoBlocked(): boolean {
  return isDemo && process.env.NODE_ENV === "production" && process.env.AURIX_ALLOW_PUBLIC_DEMO !== "1";
}

function list(v: string | undefined): string[] {
  return (v ?? "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
}

export const bootstrapLeadEmails: string[] = list(process.env.BOOTSTRAP_LEAD_EMAILS);
/** College email domains. Only used when the event is set to "College email accounts"; with the event code they play no part. */
export const allowedEmailDomains: string[] = list(process.env.ALLOWED_EMAIL_DOMAINS).map((d) => d.replace(/^@/, ""));

export const contactEmail: string | null = process.env.NEXT_PUBLIC_CONTACT_EMAIL || null;

/** Only an https address is ever used as a link target. Anything else in these settings is ignored. */
export const httpsUrl = (v: string | undefined): string | null => (v && /^https:\/\/[^\s"'<>]+$/i.test(v.trim()) ? v.trim() : null);
/** Where students download the Android app file. Set NEXT_PUBLIC_ANDROID_APK_URL. */
export const androidApkUrl: string | null = httpsUrl(process.env.NEXT_PUBLIC_ANDROID_APK_URL);
/** The iPhone app: a TestFlight or App Store link. Set NEXT_PUBLIC_IPHONE_APP_URL. */
export const iphoneAppUrl: string | null = httpsUrl(process.env.NEXT_PUBLIC_IPHONE_APP_URL);

export type AiProviderName = "gemini" | "anthropic" | "mock" | "off";

export function isTestEnv(): boolean {
  return process.env.VITEST === "true" || process.env.NODE_ENV === "test";
}

/**
 * Resolves the active AI provider.
 * The mock provider is strictly limited to demo mode or automated tests and
 * refuses to run in production mode without AURIX_MODE=demo.
 */
export function aiProvider(): AiProviderName {
  const p = (process.env.AI_PROVIDER ?? "gemini").toLowerCase();
  if (p === "off") return "off";
  if (p === "mock") {
    if (isDemo || isTestEnv()) return "mock";
    throw new Error("AI_PROVIDER=mock is only allowed in demo mode or tests.");
  }
  if (p === "anthropic") return process.env.ANTHROPIC_API_KEY ? "anthropic" : isDemo ? "mock" : "off";
  return process.env.GEMINI_API_KEY ? "gemini" : isDemo ? "mock" : "off";
}

export function geminiEmbedModel(env: Record<string, string | undefined> = process.env): string {
  return env.GEMINI_EMBED_MODEL?.trim() || "gemini-embedding-2";
}

function posInt(raw: string | undefined, fallback: number, max: number): number {
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 ? Math.min(Math.floor(n), max) : fallback;
}

export function aiUserDailyCap(env: Record<string, string | undefined> = process.env): number {
  return posInt(env.AI_USER_DAILY_CAP, 15, 500);
}

export function aiHostDailyCap(env: Record<string, string | undefined> = process.env): number {
  return posInt(env.AI_HOST_DAILY_CAP, 40, 1000);
}

export function aiSiteDailyCap(env: Record<string, string | undefined> = process.env): number {
  return posInt(env.AI_SITE_DAILY_CAP, 800, 50_000);
}

export function aiFeatureCaps(env: Record<string, string | undefined> = process.env): Record<string, number> {
  const raw = env.AI_FEATURE_CAPS?.trim();
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    const out: Record<string, number> = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (typeof v === "number" && Number.isFinite(v) && v >= 0) out[k] = Math.floor(v);
    }
    return out;
  } catch {
    return {};
  }
}

export interface FirebaseWebConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  appId: string;
}

/** Read at request time on the server and passed to the sign-in component as props. */
export function firebaseWebConfig(): FirebaseWebConfig | null {
  const apiKey = process.env.NEXT_PUBLIC_FIREBASE_API_KEY;
  const authDomain = process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN;
  const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  const appId = process.env.NEXT_PUBLIC_FIREBASE_APP_ID;
  if (!apiKey || !authDomain || !projectId || !appId) return null;
  return { apiKey, authDomain, projectId, appId };
}

/** Names of the settings a live deployment still needs. Empty when ready. */
export function missingLiveConfig(): string[] {
  if (isDemo) return [];
  const miss: string[] = [];
  for (const k of ["NEXT_PUBLIC_FIREBASE_API_KEY", "NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN", "NEXT_PUBLIC_FIREBASE_PROJECT_ID", "NEXT_PUBLIC_FIREBASE_APP_ID"]) {
    if (!process.env[k]) miss.push(k);
  }
  const hasAdminKey = process.env.FIREBASE_PROJECT_ID && process.env.FIREBASE_CLIENT_EMAIL && process.env.FIREBASE_PRIVATE_KEY;
  const hasAdc = process.env.GOOGLE_APPLICATION_CREDENTIALS || process.env.K_SERVICE || process.env.FUNCTION_TARGET;
  if (!hasAdminKey && !hasAdc) miss.push("FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, FIREBASE_PRIVATE_KEY");
  if (bootstrapLeadEmails.length === 0) miss.push("BOOTSTRAP_LEAD_EMAILS");
  return miss;
}
