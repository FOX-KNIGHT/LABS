# AURIX by GDGoC ITER

AURIX is the hands-on IoT lab platform for the GDGoC ITER workshop at ITER, S'O'A University. It has two parts that share one database:

- **The member app** for students: team, build path, a scanner and 3D guide for every kit part, submissions, doubts, progress. It works as a website, installs on Android and iPhone like an app, and the project includes Android and iPhone app shells you can build (see "Phone apps").
- **The host console** for organisers: roster, teams, tracks, kit issue and return, attendance, submissions, doubts, scores, announcements, reports. Members never see it.

The event it runs: 60 students, 12 teams of 5, 6 hardware tracks (2 teams each), 4 weeks, 8 sessions (2 a week), 4 milestones. The college provides the kits.

| I want to | Go to |
| --- | --- |
| Try it on my computer, no accounts | "Try it in two minutes" below |
| Put it on the internet for the real event | `docs/launch.md`, the step-by-step runbook |
| Make the Android and iPhone apps | `mobile/README.md` |

## How it is put together

```
Phone app or browser ──► Vercel (Mumbai): the pages and the server code ──► Firebase (Mumbai): sign-in and the database
                                                                        └──► Gemini: reads the scanner photos
```

**Is there a separate backend?** The server code is part of this project: server actions in `src/actions`, a few API routes in `src/app/api`, and the rules in `src/lib/domain`. On Vercel it runs as small functions inside the same project, so there is one thing to deploy and nothing to keep awake. The data is not on Vercel at all: it lives in Firebase, so the website can be redeployed or rolled back at any moment without touching a single record.

Putting the server code next to the pages does not make the site heavier. Each request runs as its own short function and Vercel starts more of them as more people arrive. What limits a launch is not the server, it is the daily allowances of the services behind it (database reads and writes, and the AI service). The numbers are in "How many people it can serve".

The same code also runs as an ordinary Node server in a container, for the day you want the server somewhere other than Vercel (see "Run it somewhere else").

## Try it in two minutes (no accounts, no keys)

```bash
npm install
cp .env.example .env.local      # then change AURIX_MODE=production to AURIX_MODE=demo
npm run dev                     # open http://localhost:3000
```

Use Node 22. Demo mode uses sample data and shows one-click sample people on the sign-in page:

| Person | What you see |
| --- | --- |
| Lead host | the whole host console |
| Mentor | doubts, submissions, teams, attendance |
| Lab volunteer | issue and return, stock, teams, attendance |
| Aarav, Diya | team Nova and team Pulse (Track 1) |
| Kabir | team Vector (Track 3) |
| Meera | a team that has not picked a track yet |
| Newcomer | a student who has not joined a team |

Demo data lives in `.data/db.json` and in memory. It is for trying the app only. Demo mode refuses to run on the public internet unless `AURIX_ALLOW_PUBLIC_DEMO=1`.

## What students get

- **Home** with this week's plan, the next step and the latest announcement.
- **Workzone**: tap Scan on a phone, take a photo of a part, and see what it is, how to use it, why it is in the kit and what to do next. Every part also has a guide you can open from the library:
  - a 3D model you can turn, with tap-to-explain parts and a wrong-wiring check,
  - pinout and wiring diagrams, and starter code you can copy,
  - safety notes and common mistakes, and which tracks use the part,
  - **Try it**: a small simulation of the part (servo angle, ultrasonic echo, DHT11 data, relay, keypad, RFID and more).
- **Build path**: 4 weeks of steps for the team's track, ticked by any teammate.
- **Team**, **Submit** (links only), **Doubts** (ask a mentor, answers help every team), **Progress** (attendance, badges, rankings when hosts publish them), **About**.
- **Your account**: who they are signed in as, and a button that deletes their account (see "Privacy, terms and deleting an account").
- **Offline guides**: save every guide on the phone before going to the lab (see below).
- **Get the app** (`/app`): download buttons and install steps for the Android and iPhone apps, and the add-to-home-screen steps for everyone else.

## Set up for the real event

`docs/launch.md` is the full runbook: every click, in order, with what to check after each step. In short:

1. **Firebase project** (the free Spark plan is enough): turn on Google sign-in, create Firestore in `asia-south1` (Mumbai), publish `firestore.rules`, copy the web app values and a service-account key.
2. **An AI key** for the scanner and wiring review: a Gemini key from https://aistudio.google.com/apikey, or an Anthropic key. `AI_PROVIDER=off` hides the scanner and everything else still works.
3. **Vercel**: push this folder to GitHub, import it on https://vercel.com, add the variables from `.env.example`. `vercel.json` already pins the functions to Mumbai (`bom1`). Camera scanning and installing need HTTPS, which Vercel gives you.
4. **Authorise the site**: Firebase > Authentication > Settings > Authorized domains > add your Vercel domain.
5. **Set who is who**: `BOOTSTRAP_LEAD_EMAILS` lists the lead hosts.
6. **First run, in the host console**: copy the event code under Tracks and event > Joining, test the scanner, set the dates, import the roster (optional), post the first announcement.

Keep every key out of chat and out of the code: keys go in Vercel settings or `.env.local` only.

### Settings reference

After changing a variable on Vercel, redeploy so it takes effect.

| Variable | Needed | What it does |
| --- | --- | --- |
| `AURIX_MODE` | yes | `demo` for sample data, anything else for Firebase |
| `NEXT_PUBLIC_FIREBASE_*` (4) | real event | Google sign-in in the browser |
| `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY` | real event | the server's database access |
| `BOOTSTRAP_LEAD_EMAILS` | real event | who the first lead hosts are |
| `ALLOWED_EMAIL_DOMAINS` | optional | the college domain, used only when the event is set to "College email accounts" (see "How people join") |
| `NEXT_PUBLIC_CONTACT_EMAIL` | strongly recommended | the address shown in the privacy notice, the terms and About, for people who want to reach the club |
| `AI_PROVIDER`, `GEMINI_API_KEY` or `ANTHROPIC_API_KEY` | for the scanner | which AI reads the part photos |
| `GEMINI_MODELS`, `GEMINI_MODEL`, `ANTHROPIC_MODEL` | optional | the models to use. Gemini models are tried in order; if one has run out for the day the next one answers. Defaults are in `.env.example` |
| `AI_RPM` | optional | how many requests a minute this site sends to the AI service (default 10). Set it to the per-minute limit AI Studio shows for your model |
| `NEXT_PUBLIC_EVENT_TZ` | optional | the time zone whose midnight gives everyone a fresh set of daily scans (default `Asia/Kolkata`) |
| `NEXT_PUBLIC_ANDROID_APK_URL`, `NEXT_PUBLIC_IPHONE_APP_URL` | after you build the apps | the download buttons on the Get the app page. Only `https://` links are used |
| `AURIX_STANDALONE` | container only | `1` makes the self-contained server build the Dockerfile uses |
| `AURIX_ALLOW_PUBLIC_DEMO`, `AURIX_DATA_FILE`, `AURIX_DEV_PAGES` | demo and development only | see `.env.example` |

Settings that are not variables, because organisers change them while the event runs, are in the host console under **Tracks and event**: how people join, the event code, track picking, dates, scans per person per day, and the switches (scanner on, laptop scanning, leaderboard, automatic refresh).

## How people join

A lead host chooses this under **Tracks and event > Joining**:

| Choice | What a student does |
| --- | --- |
| **Anyone with the event code** (the default) | Signs in with Google, types the event code (it looks like `K7M2-QX4P`), then finds or starts a team. Best for most events. |
| **College email accounts** | Signs in with an address that ends in one of the domains in `ALLOWED_EMAIL_DOMAINS` and is in at once, no code. If no domain is set the choice is greyed out, because "no domains" must never mean "everyone". |
| **Only people you add** | Cannot join alone. You import a roster or add people to teams. |

An event code is made for you the first time the site is used with your database, so one is already waiting under Tracks and event > Joining, with a Copy button. **Make a new code** replaces it; people who have already joined stay in, and only people who have not joined yet need the new code. People on an imported roster are members from their first sign-in in every mode. Hosts are separate (see "Host levels").

## Host levels

| Level | Can do |
| --- | --- |
| Lead | everything, including hosts and codes, settings, reports and scores |
| Mentor | answer doubts, review submissions, view teams, mark attendance |
| Lab volunteer | issue and return kit parts, view stock and teams, mark attendance |

Hosts are recognised by their email in the host list (the lead emails to begin with) or by a secret 12-character invite code that a lead makes. Students never see the host console.

## The scanner and its daily limit

- Each person gets **5 scans a day** by default. The part scanner and the wiring photo check share the count. A lead host can set it from 0 (no limit) to 50 under Tracks and event > Event settings. Hosts are never limited, and the demo scanner is never limited.
- The day rolls over at midnight in `NEXT_PUBLIC_EVENT_TZ` (India time by default).
- A scan that fails because the AI service had a problem is given back. A photo the AI refuses to look at is not.
- The site also keeps itself under the AI service's per-minute limit (`AI_RPM`). When 60 students scan together and the service is momentarily full, the phone waits a few seconds and tries again by itself instead of showing an error.
- The daily limit per person keeps the **daily** use of the AI service in check (150 people a day is at most 750 scans). It does not make a per-minute limit go away, which is what `AI_RPM` and the automatic retry are for.
- Google does not publish fixed numbers for the Gemini free tier. Read yours in Google AI Studio under Rate limits, per model, and set `AI_RPM` to match. If a model has used up its day, the next model in `GEMINI_MODELS` answers; when all of them have, students see "daily limit".
- Host console > Tracks and event > **Test the scanner** checks that the key and model really answer, before the first session.

## How many people it can serve

Everything runs on the free plans of Vercel and Firebase. The limit that matters first is the database's daily allowance of **50,000 reads and 20,000 writes**, which starts again at midnight Pacific time (about 1:30 pm India time in winter).

Every page someone opens reads records from the database. Measured on demo data of event size (60 people, 12 teams, about 125 doubts and 120 attendance records), a page a student opens costs 5 to 45 reads: Home 45, Progress 28, Doubts 18, and most of the others 5 to 10. Home is opened most, so plan on about **22 reads for each page a student views**. Host pages read the roster and cost more: overview 33, parts desk 29, teams 78, scores 88, attendance 138, submissions 20, doubts 37 (129 on its All tab), and the activity log 124 (a search in it reads up to 1,000). With 150 people the pages that read everyone cost about two and a half times as much (attendance 336, teams 186, scores 214), and the lists of open doubts and submissions grow with the number of open items (doubts 82, submissions 38). A tap on the attendance board costs only 4 reads; other saves redraw the page they were made on, so each costs about one more page view.

| Use in a day | Reads | What happens |
| --- | --- | --- |
| 60 students, 10 pages each, 4 hosts working | about 20,000 | comfortable |
| 60 students, 20 pages each, 4 hosts working | about 35,000 | comfortable |
| 150 students, 10 pages each, 4 hosts working | about 45,000 | fits, with little headroom |
| 150 students, 15 pages each, 4 hosts working | about 60,000 | the daily allowance runs out part-way through the day |
| 500 students | far over 50,000 | the daily allowance runs out part-way through the day |

These are estimates worked out from the measured page costs, not measurements of a real crowd. Page costs grow with the data (more doubts, attendance records and teams), and open pages that check for news cost reads too: about 500 reads an hour for each running server copy, plus a host page re-reading itself when something it shows changes. On a heavy day a lead can switch off "Update pages by themselves", and hosts can close pages they are not using. The Usage tab of Firestore in the Firebase console shows the real count, so rehearse once (`docs/launch.md`, step 7) and compare.

When an allowance runs out, nothing is lost and nothing crashes. Visitors see a page that says AURIX is resting until the reset time, the saved part guides still open, anything saved earlier is safe, and everything starts again by itself. Signed-out visitors and the front page are not affected.

So the free setup fits **60 students at once and a normal day of up to about 150 people, if each opens about ten pages or fewer**. A day on which everyone opens many pages can reach the allowance. For 500 or more people a day, the database moves to Firebase's pay-as-you-go plan, which includes the same free allowance and charges only for use beyond it; it needs a card and no code changes. `docs/launch.md` lists everything that changes when you grow.

Two changes at the same moment cannot clash: joining a full team, taking the last seat on a track, issuing a kit part and similar actions run inside database transactions, so one of two simultaneous presses wins and the other is told. Pages stay fresh by checking for news every minute or two while they are open and visible (a lead can switch this off), not by a live connection.

A speed test of the demo on a small 2-core computer (not on Vercel) measured about 10 to 15 milliseconds of server work per page. One server process answered every page when 500 virtual people each loaded one every 3 seconds, but the slowest 5 in 100 took more than 5 seconds. Vercel runs many copies side by side, so it should not hit that ceiling, though that has not been measured. Rehearse before relying on it (`docs/launch.md`, step 7).

## Phone apps

There are three ways onto a phone. All of them open the same AURIX, so a team sees the same data in any of them.

| Way | What a student does | What you need |
| --- | --- | --- |
| **Home screen (PWA)** | Android Chrome: **Install app**. iPhone Safari: Share > **Add to Home Screen** (it must be Safari). | nothing; works as soon as the site is live |
| **Android app** (`.apk`) | Opens the Get the app page, taps Download, installs the file. | build it with `mobile/README.md` (GitHub Actions or Android Studio), upload the `.apk`, set `NEXT_PUBLIC_ANDROID_APK_URL` |
| **iPhone app** (TestFlight, later the App Store) | Installs TestFlight, opens your link, taps Install. | an Apple Developer Program membership (yearly, paid), the cloud build in `mobile/README.md`, `NEXT_PUBLIC_IPHONE_APP_URL` |

The apps are thin native shells (Capacitor) around your live site. They add Google's own sign-in screen (Google refuses sign-in inside embedded browsers), the camera permission and the app icon. Website changes reach the apps at once; you only rebuild an app to change its icon, name or sign-in settings.

**Honest status:** the Android and iPhone projects and the build workflows were written and their scripts tested here, but this environment has no Android SDK and no Mac, so **no APK or iPhone build was compiled or run**. Your first cloud build is the first real build. `mobile/README.md` has a table of what to do if a step fails. Decide the final web address first: the apps are tied to it.

Offline saved guides depend on a browser feature that iPhone apps restrict. On iPhone, students who want the saved guides offline should use the Safari home-screen version.

## Offline in the lab

On the About page or at the bottom of Workzone, students tap **Save for offline**. That stores every part guide on the phone (about 3 MB): the 3D models, pinouts, wiring checks, starter code and Try it simulations. With no connection:

- the live guide opens its saved copy automatically, and every other page opens the saved library,
- a bar tells the student that the connection is gone.

Saved copies hold nothing personal, only the same guides for everyone, so a shared lab phone never shows the last person's team. Scanning, team, doubts and submissions need a connection. On iPhone, Safari can clear saved files if the app is not opened for about a week; opening it once online keeps them. Offline mode works only in the production build (`npm run build && npm start`), not in `npm run dev`.

## Scanning on laptops

Scanning needs a camera held over a part, so laptops do not show scan buttons: the laptop Workzone is a visual gallery of 3D parts instead. A lead host can allow laptop webcams in **Tracks and event** > "Also allow scanning with a laptop webcam".

## Privacy, terms and deleting an account

- `/privacy` and `/terms` are plain-language pages that anyone can open without signing in. They name GDGoC ITER as the owner, say what is kept and why, who sees it, which services help run it (Firebase, Vercel, Google Gemini), and how to reach the club (`NEXT_PUBLIC_CONTACT_EMAIL`). The sign-in page links to both.
- Scanner photos are not saved by AURIX. The notice tells students that, under the terms of the AI service, Google may use what is sent to it, so they should keep faces and ID cards out of the frame. If you later move the AI key to a project with billing turned on, check what Google's terms say for that project and update the paragraph.
- A few facts can be changed without touching the page code: `src/content/legal.ts` holds the update date, how long records are kept (12 months after the event) and the reply time for requests (30 days).
- **Your account** (members only, `/w/iot/account`) deletes a person's account after they type DELETE. It removes their profile, team spot, scan counts, attendance, viva mark and their Firebase sign-in record. What they wrote in shared team items stays with the team as "Former member". Lines the organisers wrote about them in their own log may keep the name until they ask the club to remove it; the notice says so.
- These pages were written to be clear and honest, not by a lawyer. Ask the college to read them before you launch.

## Run it somewhere else

Vercel is the default and needs nothing extra. The same code also builds as a self-contained Node server, packaged by the `Dockerfile`:

```bash
docker build -t aurix \
  --build-arg NEXT_PUBLIC_FIREBASE_API_KEY=... --build-arg NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=... \
  --build-arg NEXT_PUBLIC_FIREBASE_PROJECT_ID=... --build-arg NEXT_PUBLIC_FIREBASE_APP_ID=... .
docker run -p 8080:8080 --env-file .env.local aurix
```

`NEXT_PUBLIC_*` values are written into the pages while they are built, so they are build arguments; every other value is read when the server starts. This is the route to Google Cloud Run in Mumbai, next to the database, if you ever want the server separate from the website host. The standalone server build behind it was run and works; the Docker image itself was **not built here** (no Docker in this environment).

## Check the project

```bash
npm test          # unit tests (domain rules, scan limits, quota behaviour, content, simulations, offline helpers)
npm run lint      # type check
npm run build     # production build
cd mobile && npm test    # the phone-app scripts
```

GitHub Actions runs the first three on every push to `main` and on every pull request (`.github/workflows/ci.yml`), and builds the phone apps when you start it by hand (`.github/workflows/mobile.yml`).

## Project map

```
src/app            pages: / (landing), /signin, /join, /w/iot/* (members), /host/* (hosts), /saved/* (offline guides),
                   /app (get the app), /privacy, /terms, /resting (daily limit reached), /api/* (session, AI, exports, pulse)
src/actions        server actions (every change goes through one of these)
src/lib/domain     the rules: teams, tracks, kits, attendance, path, badges, reports, joining, scans, account deletion
src/lib/store      database layer: Firestore, and a file store for demo mode
src/lib/ai         the scanner: providers (Gemini, Anthropic), the per-minute guard, photo handling
src/lib/sim.ts     the calculations behind the Try it simulations
src/content        parts, tracks, kits, wiring plans, build path, badges, schedule, privacy settings (legal.ts)
src/components     screens; three/ holds the 3D viewer and the 19 part models; studio/ the part guide
public/sw.js       service worker (installable app, offline guides)
mobile/            Android and iPhone app shells (Capacitor) and their build scripts
docs/launch.md     the launch runbook
Dockerfile         the container image (optional)
vercel.json        pins the server functions to Mumbai
tests              vitest tests
```

## Good to know

- Photos for the scanner are sent to the AI provider you choose and are not stored by AURIX. The Gemini free tier has per-minute and per-day limits that Google shows only in AI Studio; AURIX handles them (daily scan limit per person, automatic retry, next model in line), but a very large crowd can still reach them. The message students see then says the daily limit has been reached.
- The Firestore rules refuse every direct browser request on purpose. All reads and writes go through the server.
- Links never preload pages in the background, on purpose: a personal page that is preloaded costs a database read nobody asked for.
- 3D scenes need WebGL. Very old phones fall back to a message and the rest of the guide still works.
- This release runs one event (one set of teams, one roster). Running several clubs or events at once on the same site is not built; it would need every record to carry an event id.
