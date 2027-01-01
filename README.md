# AURIX — Hardware Lab, 3D ESP32 Usability Bench & Workshop Operations Platform

AURIX (repository: **LABS**) is the hands-on IoT lab platform built for **GDGoC ITER** at **ITER, S'O'A University**. It provides a **light-theme-only** precision workbench across three native codebases:

1. **Website (`src/`):** Next.js 16 App Router, React 19, TypeScript, Tailwind CSS 4, Three.js / React Three Fiber 3D bench, server actions, API routes, and offline Service Worker (`/saved`).
2. **Android app (`android/`):** Native Kotlin, Jetpack Compose, Room, OpenGL ES 3D scenes, offline-first `aurix-content.json` bundle, and Tier A learning helpers.
3. **iPhone app (`ios/`):** Native SwiftUI, SceneKit 3D scenes, `AurixCore` Swift package, offline-first `aurix-content.json` bundle, and Tier A learning helpers.

There is **no Capacitor `mobile/` wrapper**, **no camera part scanner**, and **no AI API key stored on phones**. All live AI calls run exclusively on the server (`src/lib/ai/`) with session auth, capability checks, daily caps, PII scrubbing, Zod validation, and non-AI fallbacks.

---

## Architecture Overview

```text
Web Browser (Next.js PWA)       Android (Kotlin/Compose)       iPhone (SwiftUI/SceneKit)
         │                                 │                               │
         ├── Server Actions & /api/ai/*    └── Offline-first bundle:       └── Offline-first bundle:
         │   (Gemini / Anthropic / mock)       android/.../aurix-content.json  ios/.../aurix-content.json
         │                                     (synced via npm run mobile:sync)
         ├── Firebase Auth + Firestore (asia-south1 / Mumbai)
         │   or Demo Mode (MemoStore + .data/db.json)
         │
         └── Vercel Hosting (bom1 / Mumbai)
```

---

## Tech Stack

- **Web:** Next.js `16.4.6` (`--webpack`), React `19.3.1`, TypeScript `5.9`, Tailwind CSS `4.3.5`, light-only design tokens (`src/app/tokens.css`), `zod` `4.6.7`, `papaparse` `5.7.1`, `swr` `2.5.1`, `lucide-react` `1.73.0`
- **3D Workbench:** `three` `0.187.0`, `@react-three/fiber` `9.8.2`, `@react-three/drei` `10.7.9` (19 part guides + ESP32-WROOM-32 DevKit V1)
- **Database & Auth:** Firebase `13.3.0`, Firebase Admin `14.5.1`, strict `firestore.rules` denying all direct client access
- **Server AI Layer:** Google Gemini (default embedding model `gemini-embedding-2`), optional Anthropic, and strictly guarded `mock` provider (demo/tests only)
- **Android:** Kotlin, Jetpack Compose, Material 3, Room, OpenGL ES (`android/`)
- **iPhone:** SwiftUI, SceneKit, `AurixCore` Swift Package Manager module (`ios/`)
- **Testing:** Vitest (`tests/*.test.ts`, 35 files / 498 tests), Playwright e2e (`e2e/run.mjs`), JUnit (`android/`), Swift Testing (`ios/AurixCore/`), GitHub Actions `Check` (`.github/workflows/ci.yml`)

---

## Features

### Zero-Runtime-AI (Tier A — Web, Android & iPhone)
- **Hint ladder:** 3 progressive hints for every `tryThis` exercise across all 19 part guides (device-local state).
- **Concept quizzes:** 4 MCQs × 19 parts (76 questions); saved once per completed part in `PathProgress.quizzes` on web and locally on native apps.
- **Simple / Technical switch:** Plain-English rewrite + everyday comparison for all 19 parts.
- **Next-step suggestions:** Deterministic rule engine (`src/lib/domain/next-steps.ts`), mirrored in Kotlin & Swift and verified against `tests/fixtures/next-steps.json`.
- **Power-up safety checklist:** Rule-selected checks (voltage, common ground, polarity, LED resistor, current limit, no mains, battery, divider).
- **Error patterns & Pin lookups:** 28 ESP32/Arduino compile, upload, and serial error patterns checked before any AI call, plus pure pin table lookups.
- **Lexical command search:** Synonym-rich `⌘K` palette (`servo twitching`, `led not lighting`, `won't upload`, etc.).

### Live AI Help (Server-Only, Web)
All live routes live under `/api/ai/*`, require sign-in, enforce `can()` capabilities, scrub PII (`scrub()`), wrap untrusted text (`untrusted()`), label output (`AI-generated. Check it before you rely on it.`), and degrade cleanly when AI is off or capped:
- **Learning help (Tier B, `/w/iot/help` & part guides):** Error explainer (rules first), Ask the guide (grounded, hint-first), Code explainer, Circuit idea helper (`LAB_STOCK` + wiring warnings), Debug coach (`<=8` turns), Pin & wiring Q&A, Web voice input (`en-IN`/`hi-IN`, user-confirmed), Next-step wording (cached per team/day).
- **Doubts & Host tools (Tier C):** Doubt auto-tags (`after()`), Similar-doubt finder (int8 256-dim vector shard + lexical fallback), Host-only `aiDraft` (`aiAssisted: true` on edit/post; stripped from all student reads), Common-confusions digest (`meta/ai-digest-<day>`), Capability-scoped Daily briefing (`meta/ai-briefing-<day>`, lead regenerate <=3/day), Stuck-team/absence follow-ups (placeholder-only drafts), Scoring assistant (bands only, never writes scores), Feedback writer (80–120 words), Announcement drafter (preserves `[DATE]`/`[TIME]`/`[PLACE]`), Ask the data (constrained report IDs + 60 s cache + refusal guard).
- **Teams, Demo Day, Search & Reports (Tier D):** README generator (wiring table + `[TEAM MEMBERS]`), Pitch coach (3/5 min + `<=5`-turn judge practice), Printable judging sheets (`/host/scores/print`, `meta/ai-judging-<teamId>`), SIH'27 planner copilot (`/sih-27` public; copilot signed-in only), Search by meaning (`npm run embed:build` -> `src/content/embeddings.json`, lexical fallback), Plain-language command picker (`top-8` role-filtered), Event report writer (aggregate-only + number verification + `.md` export), Student feedback form (`/w/iot/about`) + Lead-only Feedback themes (verbatim quote & count checks).
- **Hindi & Odia simple guides (Tier E — Web, Android & iOS):** Machine-assisted Hindi (`hi`) and Odia (`or`) simple-layer translations (`src/content/i18n/`, `reviewed: false`) with Devanagari & Odia fallback font stacks in `src/app/tokens.css`, exported via `npm run mobile:sync`, and paired with persistent language pickers in web, Android, and iOS.
- **Optional native Bearer AI path (`AurixAiClient.{kt,swift}`):** Opt-in `Authorization: Bearer <Firebase ID token>` verification in `aiGuard` so signed-in native apps can invoke Ask the guide and Error explainer on a deployed HTTPS host without embedding any AI API key on device.

---

## Quick Start (Demo Mode)

```bash
npm ci
AURIX_MODE=demo AI_PROVIDER=mock npm run dev
```

Open `http://localhost:3000`. Use `/signin` for one-click demo participant/mentor/lead accounts.

### Build & Test Commands

**Website:**
```bash
npm run lint          # tsc --noEmit
npm test              # Vitest unit & integration tests
npm run build         # Next.js production build (--webpack)
npm run e2e           # Playwright smoke + AI flow checks
npm run mobile:sync   # Export web content + Tier A data to Android & iOS
npm run embed:build   # Generate src/content/embeddings.json (needs GEMINI_API_KEY)
```

**Android (`android/`):**
```bash
cd android
./gradlew testDebugUnitTest assembleDebug
```

**iPhone (`ios/`):**
```bash
cd ios/AurixCore && swift test
cd .. && xcodebuild -project Aurix.xcodeproj -scheme Aurix -destination 'generic/platform=iOS Simulator' -configuration Debug build CODE_SIGNING_ALLOWED=NO
```

---

## AI Controls & Environment Variables

See `.env.example` for every key name (left blank in git). Key controls:

| Variable | Default | Purpose |
| --- | --- | --- |
| `AI_PROVIDER` | `off` (if unset) | `gemini`, `anthropic`, `mock` (demo/test only), or `off` |
| `GEMINI_API_KEY` | — | Server-side Gemini API key (never put in native apps) |
| `GEMINI_EMBED_MODEL` | `gemini-embedding-2` | Model used for runtime embeddings & `npm run embed:build` |
| `AI_RPM` | `10` | Site-wide requests-per-minute throttle |
| `AI_USER_DAILY_CAP` | `15` | Daily live AI call limit per student |
| `AI_HOST_DAILY_CAP` | `40` | Daily live AI call limit per host |
| `AI_SITE_DAILY_CAP` | `800` | Daily live AI call limit across the entire site |
| `AI_FEATURE_CAPS` | — | Optional JSON map of per-feature daily limits |
| `NEXT_PUBLIC_EVENT_TZ` | `Asia/Kolkata` | Time zone whose midnight resets daily counters |

**Kill switches:**
1. Hard server stop: set `AI_PROVIDER=off` in Vercel/environment.
2. Lead host toggle: switch **Live AI help** off on `/host` (`meta/ai-control`).

When switched off, every page continues to render and falls back to rules, pre-made content, or resting notices.
