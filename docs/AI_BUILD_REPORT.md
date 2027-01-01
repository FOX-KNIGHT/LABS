# AURIX AI Features & Light-Only Build Report

Branch: `ai-features-light-only` (branched from `main` at `b05b20a`; merged into `main` via PR #1 `e0a0f2d`, followed by `ac1d82f` on 31 Dec 2026).

## Summary by Phase

- **Phase 1 — Remove AI scanner (`dffd9ee`, `0304e41`):** Deleted scanner API routes, client/image helpers, `scanUsage`/`reserveScan`, `scannerOn`/`scannerLaptop`/`scanLimit`, `recognitionHints`, Android `GeminiVisionClient`/`PartScannerHelper`/CameraX/CAMERA permission, iOS `CameraScannerView`/`GeminiVisionService`/`NSCameraUsageDescription`, and user-supplied Gemini API key inputs (with one-time key cleanup on upgrade). Set `camera=()` in `next.config.ts`.
- **Phase 2 — Light theme only (`dda41f3`):** Locked web, Android, and iPhone strictly to the light palette (`color-scheme: light`, `UIUserInterfaceStyle=Light`, `forceDarkAllowed=false`). Removed `ThemeToggle`, `data-theme`, `values-night/`, dark logos (`gdg-dark.png`/`soa-dark.png`), and dark splash screens, regenerating light CAD-grid splash assets for Android and iOS. Kept `--code-well` and `--term-fg` dark in one block for an easy two-token switch later.
- **Phase 3 — Shared AI foundation (`787616e`):** Built `generateText`, `generateJson` (Zod + grounding + 1 retry), `embedTexts` (`GEMINI_EMBED_MODEL` defaulting to `gemini-embedding-2`), strictly demo/test-guarded mock provider, `claimAiUsage`/`releaseAiUsage` on `meta/ai-control` (`<=2` reads, `<=2` writes proved via `CountingStore`), `aiOn` lead toggle on `/host`, `aiGuard`, `scrub`/`untrusted`/`clip`, `renderSafe`, `<AiNote>`, `useAiCall`, and `meta` cache helpers.
- **Phase 4 — Features (`a86cef6`, `f4edf99`, `80699e9`, `8964e0b`, `a0ee03f`, `e97d0ca`, `929e7d8`, `781d88b`):** Delivered Tier A (pre-made content + rules + native Android & iOS parity with shared JSON fixture tests), Tier B (7 live learning help routes + web-only voice input + `/w/iot/help`), Tier C (doubt enrichment, similar doubts, stripped `aiDraft`, digest, capability-scoped daily briefing, placeholder follow-ups, bands-only scoring assistant, feedback writer, announcement drafter, constrained Ask the data), Tier D (README generator, pitch coach, printable judging sheets, signed-in SIH'27 planner copilot, search by meaning script + fallback, plain-language command picker, aggregate-only event report writer, student feedback form + lead-only themes), Tier E (Hindi & Odia simple-layer translations synced to web, Android, and iOS), and the optional native Bearer Firebase ID token path (`AurixAiClient.{kt,swift}`).
- **Phase 5 — Docs, legal, CI, wording & e2e (`3157a48`, `75a559a`, `24a46bf`, `ac1d82f`):** Updated `README.md`, `docs/launch.md`, `.env.example` (empty values only), `.github/workflows/ci.yml`, `.github/workflows/mobile.yml`, `src/content/legal.ts`, `/privacy`, `/terms`, wording fixes (`USB current limit`, `Keep`, `supply safely`, `extra`), and expanded `e2e/run.mjs` for light-theme, `AI_PROVIDER=off`, `AI_PROVIDER=mock`, judging sheets, and Hindi/Odia end-to-end checks. `ac1d82f` cleaned keyword formatting inside `scripts/build-embeddings.ts`.

## Feature Table

| Feature | Status | Where it lives | Tests | Native parity |
| --- | --- | --- | --- | --- |
| Hint ladder (3 hints × 57 tasks) | `done` | `src/content/hints.ts`, `tier-a-panels.tsx` | `tier-a.test.ts`, Android/iOS tests | Yes (Android & iOS) |
| Concept quizzes (4 MCQs × 19 parts) | `done` | `src/content/quizzes.ts`, `/w/iot/progress` | `tier-a.test.ts`, Android/iOS tests | Yes (local best score) |
| Simple / Technical switch | `done` | `src/content/simple-guides.ts`, `part-studio.tsx` | `tier-a.test.ts`, Android/iOS tests | Yes (Android & iOS) |
| Next-step rules | `done` | `src/lib/domain/next-steps.ts` | `tier-a.test.ts` + `tests/fixtures/next-steps.json` | Yes (Kotlin & Swift) |
| Power-up safety checklist | `done` | `src/content/power-checklist.ts`, `domain/power-checklist.ts` | `tier-a.test.ts`, Android/iOS tests | Yes (Android & iOS) |
| Error patterns (28) & Pin lookups | `done` | `src/content/errors.ts`, `domain/error-match.ts`, `pin-lookup.ts` | `tier-a.test.ts`, Android/iOS tests | Error rules yes |
| Better lexical search | `done` | `src/lib/command-index.ts` | `command-index.test.ts`, `tier-a.test.ts` | Native lexical |
| Error explainer (rules first) | `done` | `/api/ai/error-explainer`, `/w/iot/help` | `tier-b.test.ts`, e2e mock | Rules only |
| Ask the guide | `done` | `/api/ai/ask-guide`, `part-studio.tsx` | `tier-b.test.ts`, e2e mock/off | Web only |
| Code explainer | `done` | `/api/ai/code-explainer`, `/w/iot/help` | `tier-b.test.ts` | Web only |
| Circuit idea helper | `done` | `/api/ai/circuit-idea`, `/w/iot/help` | `tier-b.test.ts` | Web only |
| Debug coach (≤8 turns) | `done` | `/api/ai/debug-coach`, `/w/iot/help` | `tier-b.test.ts` | Web only |
| Pin & wiring Q&A | `done` | `/api/ai/pin-qa`, `part-studio.tsx` | `tier-b.test.ts` | Web only |
| Voice questions (`en-IN`/`hi-IN`) | `done` | `src/components/voice-mic.tsx` (`microphone=(self)`) | Build verified | Web only (per spec) |
| Next-step wording | `done` | `/api/ai/next-step-wording` | Build verified | Web only |
| Doubt auto-tags & `aiDraft` | `done` | `src/lib/ai/doubts-ai.ts`, `/host/doubts`, `/w/iot/doubts` | `tier-c.test.ts` (strip proof) | Web only |
| Similar-doubt finder | `done` | `/api/ai/similar-doubts`, `similar-doubts-form.tsx` | `tier-c.test.ts`, e2e mock | Web only |
| Common-confusions digest | `done` | `/api/ai/doubt-digest`, `/host/doubts` | `tier-c.test.ts`, e2e mock | Web only |
| Daily briefing (scoped, ≤3 regen/day) | `done` | `/api/ai/daily-briefing`, `/host` | `tier-c.test.ts`, e2e mock/off | Web only |
| Follow-up flags & drafts | `done` | `domain/followups.ts`, `/api/ai/followup-draft`, `/host/teams` | `tier-c.test.ts` | Web only |
| Scoring assistant (bands only) | `done` | `/api/ai/scoring-assistant`, `/host/scores` | `tier-c.test.ts` (0 score writes) | Web only |
| Feedback writer | `done` | `/api/ai/feedback-writer`, `/host/submissions` | Build verified | Web only |
| Announcement drafter | `done` | `/api/ai/announcement-drafter`, `/host/announcements` | `tier-c.test.ts` | Web only |
| Ask the data | `done` | `/api/ai/ask-data`, `/host/reports` | `tier-c.test.ts`, e2e mock | Web only |
| README generator | `done` | `/api/ai/readme-generator`, `/w/iot/team` | `tier-d.test.ts` | Web only |
| Pitch coach (+ ≤5-turn practice) | `done` | `/api/ai/pitch-coach`, `/w/iot/team` | `tier-d.test.ts` | Web only |
| Printable judging sheets | `done` | `/api/ai/judging-questions`, `/host/scores/print` | `tier-d.test.ts`, e2e off | Web only |
| SIH'27 planner copilot | `done` | `/api/ai/sih-planner`, `/sih-27` | `tier-d.test.ts`, e2e mock/off | Web only |
| Search by meaning | `done` | `scripts/build-embeddings.ts`, `search-meaning.ts` | `tier-d.test.ts` (fallback) | Web only (per spec) |
| Plain-language commands | `done` | `/api/ai/command-pick`, `command-palette.tsx` | `tier-d.test.ts` | Web only (per spec) |
| Event report writer | `done` | `/api/ai/event-report`, `/host/reports` | `tier-d.test.ts` | Web only |
| Feedback form & lead themes | `done` | `/w/iot/about`, `actions/feedback.ts`, `/api/ai/feedback-themes` | `tier-d.test.ts` | Web only |
| Tier E: Hindi & Odia translations | `done` | `src/content/i18n/`, `part-studio.tsx`, `tokens.css`, Android/iOS | `tier-e.test.ts`, mobile tests, Playwright | Yes (Android & iOS) |
| Native Bearer ID token AI path | `done` | `src/lib/auth/session.ts`, `guard.ts`, `AurixAiClient.{kt,swift}` | `bearer-auth.test.ts`, Android/iOS builds | Yes (live call untested) |

## Verification Results

- **Web `npm run lint` (`tsc --noEmit`):** PASS (0 errors)
- **Web `npm test` (`vitest run` on `main`):** PASS (**35/35 files, 498/498 tests**)
- **GitHub Actions `Check` (`.github/workflows/ci.yml`):** PASS on `24a46bf`, `e0a0f2d`, and `ac1d82f`
- **Web `npm run build` (`next build --webpack`):** PASS (all 22 `/api/ai/*` routes, `/w/iot/help`, `/host/scores/print` built cleanly)
- **Playwright `e2e/run.mjs` (light theme gate, 390px & 1280px, dark scheme + `aurix-theme=dark`):** PASS (all 8 page checks light, no `data-theme`, `color-scheme: light`)
- **Playwright `E2E_ONLY=ai AI_PROVIDER=mock npm run e2e`:** PASS (all 6 AI flows)
- **Playwright `E2E_ONLY=ai AI_PROVIDER=off npm run e2e`:** PASS (fallback rendering across student & host pages; `/api/ai/ask-guide` returns 503)
- **Android `./gradlew testDebugUnitTest assembleDebug` (after Tier A native parity):** PASS (`BUILD SUCCESSFUL in 59s`)
- **iOS `swift test` (`AurixCore`):** PASS (**7/7 tests**, including `tierAContentAndNextStepsMatchSharedFixtures`)
- **iOS `xcodebuild` (Simulator, unsigned):** PASS (`** BUILD SUCCEEDED **`)
- **Phase 1 scanner grep gate:** CLEAN (remaining hits are `SpeechRecognition` in `voice-mic.tsx`, server-side `GEMINI_API_KEY` env var name, `UITapGestureRecognizer` in SceneKit, one-time `gemini_api_key` cleanup in `AurixRepository.kt`, and harmless doc/comment words).

## Decisions Made Without Asking

- Used `gemini-embedding-2` as the default `GEMINI_EMBED_MODEL` (current stable Gemini embedding model supporting 256 dimensions).
- Stored both `aiOn` and daily `siteTotal` on `meta/ai-control` so `aiGuard` plumbing takes exactly `2` reads and `2` writes per live call.
- Stored `daily-briefing` summaries per host level inside one `meta/ai-briefing-<day>` document to preserve strict capability isolation and enforce the lead's 3/day regenerate limit atomically.
- Shipped optional Tier E Hindi/Odia simple-layer translations and optional native Bearer Firebase ID token verification (following commit `3157a48`).
- Kept `--code-well` and `--term-fg` dark in one commented block inside `src/app/tokens.css`.

## Needs the Owner

- Add `GEMINI_API_KEY` in Vercel and `.env.local`, then run `npm run embed:build` once and commit `src/content/embeddings.json`.
- Choose final values for `AI_USER_DAILY_CAP` (default `15`), `AI_HOST_DAILY_CAP` (default `40`), and `AI_SITE_DAILY_CAP` (default `800`) after checking Google AI Studio rate limits.
- Have mentors review every entry in `docs/REVIEW.md` (hints, quizzes, simple rewrites, error patterns, power-up checklists).
- **Legal review required:** Have a person review `src/content/legal.ts`, `/privacy`, and `/terms` (**not lawyer-reviewed**).
- Build and sign the Android release APK and iPhone app (physical iOS installs require an Apple Developer Program membership), then test on real devices.
- Decide whether the dark code/terminal wells (`--code-well`, `--term-fg`) should also switch to light surfaces.
- Decide whether to trim or reword rupee amounts/`budget`/`spares` inside the pasted SIH'27 planning doc (`src/content/sih27.ts` / `/sih-27`).

## Post-Build Flaw Fixes

- Fixed 390 px landing hero horizontal overflow in `src/app/page.tsx` (`overflow-x-clip`, `min-w-0`, responsive `h1` & stacked hero metrics) and added `scrollWidth <= innerWidth` assertions to `e2e/run.mjs`.
- Fixed iOS Programme Guide bug in `ios/Aurix/Sources/UI/MemberViews.swift` where `Text("• \(rule)")` printed a raw struct debug description instead of `rule.title` / `rule.text`, plus removed two redundant `_ =` assignments on Void calls.
- Fixed Android deprecated `Icons.Default.MenuBook` warnings in `MemberScreens.kt` (switched to `Icons.AutoMirrored.Filled.MenuBook`).
- Fixed Xcode orientation warning by adding `UISupportedInterfaceOrientations~ipad` (all 4 orientations) to `ios/Aurix/App/Info.plist`.
- Stabilized `HostDigestCard` `useEffect` dependency (`runDigest`) in `src/components/host/doubts-ai-ui.tsx`.
- Cleaned remaining UI wording (`profile image` in `privacy/page.tsx`, `staged parts cost schedule` in `page.tsx`, `Team hardware cost` / `Chapter shelf` in `sih27-workspace.tsx`).
- Verified `scripts/build-embeddings.ts` bundles cleanly via `esbuild` (906.5 KB in 20 ms) and re-verified Android (`BUILD SUCCESSFUL in 12s`, zero warnings) and iOS (`swift test` 7/7 + `xcodebuild` zero source warnings) after the final content sync.

## Noticed but Not Touched

- `src/content/sih27.ts` / `/sih-27`: preserves the pasted SIH'27 planning document's ₹ figures and planning wording as requested by the owner.

## Untested

- Real Gemini API requests and `npm run embed:build` execution against Gemini (no `GEMINI_API_KEY` configured; esbuild bundling verified).
- Live Firebase ID token round-trip for native `AurixAiClient` (`Authorization: Bearer <Firebase ID token>`); server guard logic is covered with mocked `verifyIdToken` in `tests/bearer-auth.test.ts`.
- Physical Android & iPhone device installs and runtime testing.
- Real-world legal review of `/privacy` and `/terms`.
