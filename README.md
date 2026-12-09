# AURIX — Hardware Lab, 3D ESP32 Usability Bench & Workshop Operations Platform

AURIX (repository: **LABS**) is the end-to-end hardware engineering workbench and cohort management platform built for **GDGoC ITER** at **ITER, S'O'A University**. It pairs an interactive 3D ESP32 hardware lab for participants with a live operations console for organizers — backed by one unified Next.js backend, Firestore/demo store, PWA offline cache, and Capacitor mobile shells for Android and iOS.

- **Live Demo Deployment:** [labs-three-roan.vercel.app](https://labs-three-roan.vercel.app) (`bom1` / Mumbai)
- **Full Production Launch Runbook:** [`docs/launch.md`](docs/launch.md)
- **Native Mobile Build Guide:** [`mobile/README.md`](mobile/README.md)

---

## Table of Contents

- [Architecture Overview](#architecture-overview)
- [Tech Stack](#tech-stack)
- [Core Functionality](#core-functionality)
- [Route Map](#route-map)
- [Project Structure](#project-structure)
- [Quick Start (Demo Mode)](#quick-start-demo-mode)
- [Environment Variables](#environment-variables)
- [Mobile Apps (Android & iOS)](#mobile-apps-android--ios)
- [Deployment (Vercel & Docker)](#deployment-vercel--docker)
- [Verification & CI](#verification--ci)
- [Security & Quota Guardrails](#security--quota-guardrails)

---

## Architecture Overview

```text
Browser / Capacitor App (Android & iOS)
  │
  ├──► Next.js 16 App Router (--webpack, Vercel bom1 / Node)
  │      ├── Server Components & Server Actions (src/actions/)
  │      ├── REST / Streaming Endpoints (src/app/api/)
  │      ├── 3D WebGL Workbench (Three.js + React Three Fiber + Drei)
  │      ├── Web Serial & Resistor CAD Utilities (Browser-native, $0 cost)
  │      └── Service Worker Cache (/saved & /saved/bench for offline use)
  │
  ├──► Database & Auth Layer (src/lib/store/, src/lib/auth/)
  │      ├── Production: Firebase Auth + Cloud Firestore (asia-south1 / Mumbai)
  │      └── Demo Mode:  In-memory MemoStore + JSON LocalStore (.data/db.json or /tmp)
  │
  └──► Optical AI Part & Wiring Scanner (src/lib/ai/)
         └── Gemini (free-tier fallback chain) | Anthropic | Mock (Demo)
```

---

## Tech Stack

### Web Framework & UI
- **Framework:** Next.js `16.4.6` (App Router, configured with `--webpack` in `dev` and `build`)
- **UI Runtime:** React `19.3.1`, React DOM `19.3.1`, TypeScript `5.9`
- **Styling & Design System:** Tailwind CSS `4.3.5` (`@tailwindcss/postcss`), custom **Anodized Obsidian** (`#0b0e14`) dark-default theme with full Light mode parity (`src/app/tokens.css`, `src/app/base.css`, `src/app/globals.css`)
- **Typography & Icons:** `Satoshi`, `@fontsource/ibm-plex-sans`, `@fontsource-variable/jetbrains-mono`, `@fontsource/lato`, `@fontsource-variable/source-serif-4`, `lucide-react` `1.73.0`
- **Client Data Sync:** `swr` `2.5.1` (periodic live pulse synchronization via `/api/pulse`)

### 3D Engine & CAD Simulation
- **3D Rendering:** `three` `0.187.0`, `@react-three/fiber` `9.8.2`, `@react-three/drei` `10.7.9`
- **Procedural Hardware Models:** Custom 3D board, sensor, actuator, breadboard, multimeter, and jumper wire geometries in `src/components/three/` (19 hardware kit items + ESP32-WROOM-32 30-pin DevKit V1)
- **Live Signal Visualization:** Animated electrical pulse spheres traveling along active/conflicting 3D jumper wire splines

### Backend, Data & AI
- **Validation & Parsing:** `zod` `4.6.7`, `papaparse` `5.7.1`
- **Database & Auth:** `firebase` `13.3.0`, `firebase-admin` `14.5.1` (lazy-loaded on demand in `src/lib/auth/admin.ts` and `src/lib/store/index.ts`), strict `firestore.rules` denying all direct client reads/writes
- **AI Scanner Providers:** Google Gemini (`gemini-3.1-flash-lite` -> `gemini-3.5-flash` fallback), Anthropic (`claude-sonnet-5-5`), and zero-key `mock` mode for local/public demos with per-minute throttling (`AI_RPM`) and daily scan quotas

### Native Mobile & Offline PWA
- **Native Shell:** Capacitor `8.6.2` (`@capacitor/core`, `@capacitor/android`, `@capacitor/ios`), `@capacitor-firebase/authentication` `8.6.0`, `@capacitor/assets` `4.0.0`
- **Offline Storage & Service Worker:** `public/sw.js` + `src/lib/client/offline.ts` precaching static chunks, 19 offline part guides (`/saved/[partId]`), and the offline 3D Multi-Component Bench (`/saved/bench`)
- **Browser Hardware APIs:** Web Serial API (USB ESP32 monitor), Web Share API (`navigator.share`), Vibration API (`navigator.vibrate`)

### Tooling, Testing & Hosting
- **Testing:** Vitest `3.2.7` (`tests/*.test.ts`), Node native test runner (`mobile/scripts/lib.test.mjs`), Playwright `1.65.1`
- **Hosting & CI:** Vercel (`vercel.json` pinned to Mumbai `bom1`), standalone multi-stage `Dockerfile`, GitHub Actions (`.github/workflows/ci.yml`, `.github/workflows/mobile.yml`)

---

## Core Functionality

### 1. Participant Workspace (`/w/iot/*`)
- **Home Dashboard (`/w/iot`):** Current week build progress, next actionable hardware steps, team roster card, kit issuance summary, and pinned announcements.
- **3D Multi-Component Usability Bench (`/w/iot/workzone/bench`):**
  - Mount multiple sensors, actuators, and displays around a central 3D ESP32-WROOM-32 board.
  - Click pins directly in 3D to route jumper wires and run live electrical/firmware validation:
    - GPIO pin collisions & shared-bus checks (I2C SDA/SCL, SPI SCK/MISO/MOSI)
    - Wi-Fi ADC2 lockouts (`GPIO0, 2, 4, 12–15, 25–27`) & input-only GPIOs (`GPIO34–39`)
    - Boot-strapping hazards (`GPIO0, 2, 12, 15`), flash SPI pins, and 5 V sensor-to-3.3 V GPIO risks
    - 500 mA USB current budget & voltage rail verification (`3V3`, `VIN`, `GND`)
  - **Zero-Cost Engineering Lab Utilities built directly into the bench:**
    - **BOM & Wire Counter:** Live calculation of components, male-to-female / male-to-male jumpers, and passive resistors needed (`estimateHardwareBom` in `src/lib/wiring/system.ts`).
    - **30-Pin GPIO Filter Atlas:** Filter ESP32 pins by capability (`ADC1`, `Wi-Fi Safe`, `PWM`, `I2C`, `SPI`, `Strap`).
    - **Web Serial ESP32 Monitor & Crash Decoder (`src/components/studio/serial-monitor.tsx`):** Connect a physical ESP32 via Chrome/Edge USB Web Serial (`9600` / `115200` baud) with automated pattern diagnostics for Brownout Detector resets, Guru Meditation panics, strapping/flash timeouts, I2C NACKs, and Wi-Fi states (`src/lib/wiring/serial-patterns.ts`).
    - **URL Blueprint Sharing & Local Snapshots (`src/lib/wiring/bench-storage.ts`):** Compact `?bp=` shareable URLs, browser `localStorage` snapshots, tactile mobile haptics, Web Share sheet, and `@media print` printable wiring sheets.
    - **Live Code Sync:** Automatically generates synchronized Arduino C++ sketch pin mappings matching your wired 3D bench.
- **Interactive 3D Part Studio (`/w/iot/workzone/[partId]`):**
  - Guides for all **19 hardware items** (`esp32`, `breadboard`, `jumpers`, `usb-cable`, `hcsr04`, `ir-obstacle`, `sg90`, `buzzer`, `rc522`, `keypad4x4`, `pir`, `dht11`, `ldr`, `mq2`, `relay`, `oled`, `storage-box`, `basic-kit`, `multimeter`).
  - Tabs per part: **3D guide**, **Try it** (interactive circuit simulation), **Pinout and wiring** (pin table, SVG diagram, live wiring validator, breadboard photo review), **Starter code** (copies with your custom pin numbers), **Safety and mistakes** (including intentional wrong-wiring 3D demos), and **Used in tracks**.
- **4-Band Resistor Color-Code & Divider Calculator (`src/components/studio/resistor-tool.tsx`):**
  - Mounted in **Workzone -> Hardware lab tools**, **5 V parts (`hcsr04`, `mq2`)**, and `/saved/bench`. Decodes 4-band resistor stripes via live SVG and checks `5V -> 3.3V` voltage-divider pairs (e.g. `1kΩ + 2kΩ`).
- **Optical Part & Wiring Scanner (`src/components/scanner.tsx`):**
  - Mobile camera viewfinder with auto-capture stability detection, flashlight toggle, front/rear camera switching, and instant redirect to the identified part's 3D studio.
- **Global `⌘K` Command Palette (`src/components/command-palette.tsx`):**
  - Keyboard-driven quick launcher indexing all parts, GPIO pin rules, resistor/serial tools, and role-scoped routes (`src/lib/command-index.ts`).
- **Four-Week Build Path, Team, Submissions, Doubts & Progress:**
  - Shared team checklist across 4 weeks / 4 milestones, team role assignment across 6 tracks (`3` hardware kit families), milestone link submissions, peer-visible mentor Q&A, attendance log, earned team badges, and leaderboard rankings.
- **Offline Lab Cache (`/saved` & `/saved/bench`):**
  - Saves all 19 part guides, interactive sims, resistor calculator, and a full offline 3D Multi-Component Bench into Service Worker storage with zero personal data leakage.

### 2. Host Operations Console (`/host/*`)
Role-gated access for **Lead Hosts**, **Mentors**, and **Lab Volunteers** (`src/lib/permissions.ts`):
- **Roster & Teams (`/host/teams`):** Bulk CSV import (`papaparse`), section/team filtering, team-swap approvals, manual team placement.
- **Parts Desk (`/host/desk`):** Issue and return transactional kit tracking per team with shared equipment borrowing, damaged/lost logging, real-time stock inventory, and append-only ledger.
- **Attendance (`/host/attendance`):** Rapid session check-in across 8 sessions (4 weeks x 2 sessions) with team-wide mark-present and undo bar.
- **Checkpoint Submissions (`/host/submissions`):** Review milestone deliverables, approve or request revisions with feedback notes.
- **Doubts Queue (`/host/doubts`):** Filter by status (`open`, `answered`, `resolved`) and track, post replies pushed to teams via live pulse.
- **Rubric Scoring & Leaderboard (`/host/scores`):** Team rubric scoring + individual viva marks and leaderboard visibility toggle.
- **Tracks, Event Settings & Hosts (`/host/tracks`, `/host/hosts`, `/host/announcements`, `/host/reports`, `/host/activity`, `/api/host/export`):** Event code management, join policy (`event-code`, `college-email`, `roster`), AI scanner test tool, CSV data exports, and paginated host audit log.

---

## Route Map

| Route | Purpose | Access |
| --- | --- | --- |
| `/` | Landing page, 3D ESP32 Hero Stage, 4-week checkpoints, 6 hardware tracks | Public |
| `/signin`, `/join` | Firebase Google auth / demo persona picker & event code team onboarding | Public |
| `/app`, `/privacy`, `/terms`, `/resting` | Mobile app install guide, legal notices, Firestore daily quota fallback | Public |
| `/w/iot` | Participant home (current week, announcements, team summary) | Member |
| `/w/iot/workzone` | Camera scanner, team kit, 19-part library, Resistor Color & Divider Lab | Member |
| `/w/iot/workzone/[partId]` | Interactive 3D Part Studio (guide, sim, pinout/wiring check, code, safety) | Member |
| `/w/iot/workzone/bench` | Full 3D Multi-Component Bench + Web Serial Monitor + BOM + GPIO Atlas | Member |
| `/w/iot/path`, `/submission`, `/team`, `/doubts`, `/progress`, `/about`, `/account` | Build path, milestone submit, kit plan, Q&A, badges/ranks, GDPR self-delete | Member |
| `/saved`, `/saved/[partId]`, `/saved/bench` | Service-worker cached offline part guides + offline 3D Bench twin | Signed-in (cached offline) |
| `/host/*` | Host Overview, Desk, Attendance, Submissions, Doubts, Scores, Teams, Tracks, Announcements, Hosts, Reports, Activity | Host (`lead` / `mentor` / `volunteer`) |
| `/api/*` | `/api/session`, `/api/demo/signin`, `/api/pulse`, `/api/ai/recognize`, `/api/ai/wiring-review`, `/api/host/export`, `/api/dev/*` | Server API |

---

## Project Structure

```text
aurix/
├── src/
│   ├── app/                  # Next.js App Router pages, layouts, CSS tokens (tokens.css, base.css, globals.css)
│   ├── actions/              # Server actions (auth, member, path, attendance, host-work, host-ops)
│   ├── components/
│   │   ├── three/            # Procedural Three.js 3D models, PartViewer, SystemViewer3D, wiring anchors
│   │   ├── studio/           # PartStudio, SystemBench, CodePanel, WiringLab, ResistorTool, SerialMonitor, Sims
│   │   ├── host/             # AttendanceBoard, IssueDesk, RosterImport, Host widgets
│   │   ├── path/             # PathBoard & ThisWeekCard
│   │   └── *.tsx             # Shells, Chrome, Scanner, CommandPalette, HeroStage, PWA/Offline hooks
│   ├── content/              # Static curriculum (19 parts, 6 tracks, 3 kits, pinplans, build path, rubric, schedule)
│   └── lib/                  # Domain logic, wiring & system validators, serial patterns, AI providers, Firestore/LocalStore
├── mobile/                   # Capacitor 8 Android & iOS native wrapper shells, obsidian CAD icons/splashes, prepare scripts
├── public/                   # sw.js Service Worker, offline.html, icons, brand assets
├── tests/                    # 26 Vitest suites covering domain rules, wiring, offline, hygiene, commands, store strictness
├── docs/launch.md            # Production rollout guide (Firebase, Gemini, Vercel, Mobile builds)
├── firestore.rules           # Locked-down Firestore security rules (server-only Admin SDK access)
├── vercel.json               # Vercel deployment config (Next.js + bom1 region)
└── Dockerfile                # Standalone production Node 22 container image
```

---

## Quick Start (Demo Mode)

Run AURIX locally in under two minutes with zero cloud keys or Firebase billing:

1. **Install dependencies** (Node 22+ recommended):
   ```bash
   npm install
   ```

2. **Configure local demo environment:**
   ```bash
   cp .env.example .env.local
   ```
   Open `.env.local` and set:
   ```dotenv
   AURIX_MODE=demo
   ```

3. **Start the development server** (uses `--webpack` cleanly with Three.js / R3F):
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000) (or pass `-p 3001` for port `3001`).

4. **One-click demo personas on `/signin`:**
   - **Hosts:** `lead@demo.aurix.test` (Lead Host), `mentor@demo.aurix.test` (Mentor), `volunteer@demo.aurix.test` (Lab Volunteer)
   - **Members:** `aarav@demo.aurix.test` (Team Nova, Track 1, full kit), `diya@demo.aurix.test`, `kabir@demo.aurix.test`, `meera@demo.aurix.test` (no track yet), `newcomer@demo.aurix.test` (join screen using event code `DEMO2026` / `DEMO-2026`)

---

## Environment Variables

Copy [`.env.example`](.env.example) to `.env.local` locally or set variables in Vercel Project Settings:

| Variable | Purpose |
| --- | --- |
| `AURIX_MODE` | `demo` (sample store & personas) or `production` (Firebase Auth + Firestore) |
| `AURIX_ALLOW_PUBLIC_DEMO` | Set `1` only when intentionally serving Demo Mode on a public internet URL |
| `AURIX_DATA_FILE` | Demo JSON file path (default `.data/db.json`; use `/tmp/aurix-db.json` on Vercel) |
| `AURIX_DEV_PAGES` | `1` enables `/dev/three`, `/dev/thumb`, and `/api/dev/*` inspection endpoints |
| `NEXT_PUBLIC_FIREBASE_API_KEY`, `_AUTH_DOMAIN`, `_PROJECT_ID`, `_APP_ID` | Firebase Web SDK credentials for browser Google sign-in |
| `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY` | Firebase Admin SDK service-account credentials (`\n` preserved in key) |
| `BOOTSTRAP_LEAD_EMAILS` | Comma-separated Google emails promoted to Lead Host on first sign-in |
| `ALLOWED_EMAIL_DOMAINS` | Optional college email domain whitelist when "College email accounts" join mode is active |
| `NEXT_PUBLIC_CONTACT_EMAIL` | Public club support email displayed on `/privacy`, `/terms`, and `/w/iot/about` |
| `AI_PROVIDER`, `GEMINI_API_KEY`, `GEMINI_MODEL`, `GEMINI_MODELS`, `AI_RPM`, `ANTHROPIC_API_KEY`, `ANTHROPIC_MODEL` | Camera scanner AI provider configuration and per-minute rate limit |
| `NEXT_PUBLIC_ANDROID_APK_URL`, `NEXT_PUBLIC_IPHONE_APP_URL` | Optional store / APK / TestFlight links shown on `/app` |
| `NEXT_PUBLIC_EVENT_TZ` | Time zone for midnight daily scan reset (default `Asia/Kolkata`) |
| `AURIX_STANDALONE` | `1` outputs `.next/standalone` (used automatically inside `Dockerfile`) |

---

## Mobile Apps (Android & iOS)

The `mobile/` workspace packages AURIX as a native **Capacitor 8** wrapper with bespoke Anodized Obsidian (`#0b0e14`) microchip CAD adaptive icons, dark splash screens, dark system bars (`MainActivity.java`), iOS `LaunchScreen.storyboard`, native Google Sign-In bridge, and a dark CAD offline fallback screen (`mobile/www/index.html`).

```bash
cd mobile
npm install

# Regenerate obsidian CAD icons and splash screens across Android & iOS
npm run assets

# Sync Capacitor native projects pointing to your deployed HTTPS site (or http://localhost:3001 via adb reverse)
AURIX_APP_URL=https://labs-three-roan.vercel.app npm run prepare:native

# Build Android debug APK locally
cd android && ./gradlew --no-daemon --console=plain assembleDebug
# Output: mobile/android/app/build/outputs/apk/debug/app-debug.apk
```

For testing against a Mac dev server over USB:
```bash
adb reverse tcp:3001 tcp:3001
adb install -r mobile/android/app/build/outputs/apk/debug/app-debug.apk
```

See [`mobile/README.md`](mobile/README.md) for signing keys, `google-services.json` / `GoogleService-Info.plist`, and GitHub Actions iOS/Android cloud builds.

---

## Deployment (Vercel & Docker)

### Vercel (Recommended — Mumbai `bom1`)
[`vercel.json`](vercel.json) pins serverless execution to `bom1`, and [`package.json`](package.json) runs `next build --webpack`:

```bash
npm i -g vercel
vercel login
vercel link --yes --project labs
# Set AURIX_MODE=demo + AURIX_ALLOW_PUBLIC_DEMO=1 (demo) OR Firebase/Gemini vars (production)
vercel deploy --prod --yes
```

For full Firebase + Gemini setup steps, follow [`docs/launch.md`](docs/launch.md).

### Standalone Docker Container (Cloud Run / Self-Hosted)
```bash
docker build -t aurix \
  --build-arg NEXT_PUBLIC_FIREBASE_API_KEY=... \
  --build-arg NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=... \
  --build-arg NEXT_PUBLIC_FIREBASE_PROJECT_ID=... \
  --build-arg NEXT_PUBLIC_FIREBASE_APP_ID=... .

docker run -p 8080:8080 --env-file .env.local aurix
```

---

## Verification & CI

Run all checks locally before pushing:

```bash
npm run lint                  # TypeScript typecheck (tsc --noEmit)
npm test                      # Vitest suite (26 files, 475 tests)
npm run build                 # Production Next.js --webpack build
npm --prefix mobile test      # Capacitor script & native config unit tests (16 tests)
```

GitHub Actions automatically runs `lint`, `test`, `build`, and `mobile` checks on every push and PR via [`.github/workflows/ci.yml`](.github/workflows/ci.yml).

---

## Security & Quota Guardrails

- **Strict Server-Only Firestore:** [`firestore.rules`](firestore.rules) blocks all direct client reads and writes (`allow read, write: if false`). Every mutation executes inside authenticated Server Actions / API handlers via `firebase-admin`.
- **Quota & Cost Protection:** No automatic `<Link prefetch>` preloading on portal links (`tests/hygiene.test.ts`), transactional write locking for race conditions (team joins, track seats, kit issues), daily Firestore quota detection routing cleanly to `/resting` while preserving cached `/saved` & `/saved/bench` access, and per-member daily camera scan caps.
