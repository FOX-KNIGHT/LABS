# Launching AURIX

This is the runbook for putting AURIX on the internet and getting it onto phones. Follow it top to bottom. Allow about two hours for the website. The phone apps are separate (`mobile/README.md`); the iPhone one waits on Apple.

Everything here uses your own accounts. **Never paste a key into a chat or commit it to the code.** Keys go in Vercel's settings (or `.env.local` on your own computer) and nowhere else.

## The checklist

| # | What | Where | Takes |
| --- | --- | --- | --- |
| 1 | Put the code on GitHub | github.com | 5 min |
| 2 | Make the Firebase project: Google sign-in, Firestore in Mumbai, rules, two sets of keys | console.firebase.google.com | 20 min |
| 3 | Get the AI key | aistudio.google.com | 5 min |
| 4 | Deploy on Vercel with the settings below | vercel.com | 15 min |
| 5 | Allow the Vercel address to sign in | Firebase, Authentication | 2 min |
| 6 | First sign-in, then set up the event in the host console | your site | 15 min |
| 7 | Rehearse with a few phones | your site | 30 min |
| 8 | Android app: signing key, Firebase files, GitHub build, upload the APK | `mobile/README.md` | about 1 hour |
| 9 | iPhone app: Apple Developer membership, then the cloud build to TestFlight | `mobile/README.md` | Apple's approval can take a day or two |

## What you are launching

```
Phone app or browser ──► Vercel (Mumbai, bom1) ──► Firebase (Mumbai, asia-south1): Google sign-in + Firestore
                         pages + server code   └──► Google Gemini: reads the scanner photos
```

| Piece | Where it runs | Account | Plan |
| --- | --- | --- | --- |
| Website and server code | Vercel | GitHub + Vercel | Hobby |
| Sign-in and database | Firebase | Google | Spark |
| Scanner AI | Google Gemini | Google AI Studio | free tier |
| Android app build | GitHub Actions | GitHub | free |
| iPhone app build | GitHub Actions (a Mac in the cloud) | GitHub + Apple | **Apple Developer Program is a paid yearly membership**; it is the only thing here that needs a card |

## Your questions, answered plainly

**Is there a backend, and should it be deployed separately?**
Yes. The server code is inside the same project (`src/actions`, `src/app/api`, `src/lib/domain`) and runs on Vercel as small functions. The data is already separate, because it lives in Firebase, so you can redeploy the website at any time without touching a record. The recommendation for your event is to keep it this way: moving the server code to its own host would add a second thing to run and watch, and it would not remove the limits that matter (below). When you want it separate anyway, the `Dockerfile` runs the same code on Google Cloud Run in Mumbai (`README.md`, "Run it somewhere else"). That needs a card and was not built or run here.

**Will keeping everything on Vercel make it fail under load?**
Not in the way you would fear. Vercel does not run one server that fills up; it starts another copy of the function for each burst of requests. What runs out is not the server, it is the daily allowance of the free services behind it. That is the next question.

**Will it handle 500+ people, saving and syncing at the same time?**
It depends on whether you mean *at the same moment* or *in one day*.

- *At the same moment.* 60 people tapping at once is comfortable for the server and the database. Several hundred at once has not been tried on a deployed copy (the next point shows what the speed test did measure). Changes that could clash (joining a full team, taking the last seat on a track, issuing a kit part) run inside database transactions, so when two people press at the same instant one wins and the other is told. Saving is immediate. Pages refresh by themselves every minute or two while they are open (not instantly, and a lead can switch it off).
- *How fast pages are.* A speed test of the demo on a small 2-core computer (not on Vercel, and the test program shared that computer) measured about 10 to 15 milliseconds of server work per page. One server process answered 60 people loading a page every quarter of a second, about 90 pages a second, and none failed. With 500 people each loading a page every 3 seconds, which is far more than real students do, every page was still answered and none failed, but the slowest 5 in 100 took more than 5 seconds, because that test had only one process. Vercel starts many copies side by side, so it should not hit that ceiling, but that has not been measured. Rehearse (step 7) before you rely on it.
- *In one day.* This is the real limit. The free database allows 50,000 reads and 20,000 writes a day, and every page someone opens reads records. Measured on demo data of event size (60 people, 12 teams, about 125 doubts, 120 attendance records), a student page costs 5 to 45 reads: Home 45, Progress 28, Doubts 18, and most of the others 5 to 10. Home is opened most, so plan on **about 22 reads for each page a student views**. Host pages read the roster and cost more: overview 33, parts desk 29 (its log tab 129), teams 78, scores 88, attendance 138, submissions 20, doubts 37 (129 on its All tab), activity log 124 (a search in it reads up to 1,000). With 150 people the pages that read everyone cost about two and a half times as much (attendance 336, teams 186, scores 214), and the lists of open doubts and submissions grow with the number of open items (doubts 82, submissions 38). A tap on the attendance board costs only 4 reads; other saves redraw the page they were made on, so each costs about one more page view. That makes:

| In a day | Reads | Result |
| --- | --- | --- |
| 60 students, 10 pages each, 4 hosts working | about 20,000 | comfortable |
| 60 students, 20 pages each, 4 hosts working | about 35,000 | comfortable |
| 150 students, 10 pages each, 4 hosts working | about 45,000 | fits, with little headroom |
| 150 students, 15 pages each, 4 hosts working | about 60,000 | the allowance runs out part-way through the day |
| 500 students | far over 50,000 | the allowance runs out part-way through the day |

These are estimates worked out from the measured page costs, not measurements of a real crowd. Costs grow with the data (more doubts, attendance records and teams). Open pages that check for news cost reads too: about 500 reads an hour for each running server copy, and a host page re-reads itself when something it shows changes. Firebase console > Firestore > **Usage** shows the real count; use the rehearsal (step 7) to see how your own use compares.

When it runs out, AURIX shows a "resting" page, keeps the saved part guides open, loses nothing, and starts again by itself at midnight Pacific time (about **1:30 pm India time** in winter, 12:30 pm in summer). The scanner has its own allowance too: Google decides it per project and shows it in AI Studio under Rate limits. At 5 scans a person, 500 people would be 2,500 scans a day, which a free key will very likely not allow.

**So what you chose fits in this way: 60 at once is comfortable, and up to about 150 people in a day fits when each opens about ten pages or fewer.** A day on which everyone opens many pages can reach the allowance; if that looks likely, switch off "Update pages by themselves" for the day and ask hosts to close pages they are not using. For 500 or more in a day, change these (none needs new code): move Firestore to Firebase's pay-as-you-go plan (it includes the same free allowance and charges for use beyond it; it needs a card, and you should set a spending alert), lower the scans per person or use an AI key on a paid project, and read "Growing" below.

**Is it ready for the whole world?**
It will work for anyone with a phone and a Google account, from anywhere. The server and database are in Mumbai, which is right for an event at ITER; someone far away gets a slower first page (a fraction of a second more) because every request travels to India. It is in English only. It runs one event at a time: one roster, one set of teams. Running many clubs or events on one site, with their own hosts, would need every record to carry an event id. That is not built, and it is the main thing to add before calling it a product.

## Before you start

- A Google account for Firebase and AI Studio.
- A GitHub account and a Vercel account (sign in to Vercel with GitHub).
- **Vercel's terms say the free Hobby plan is for personal or non-commercial use** (see Vercel's Terms of Service). A student club event fits that. If AURIX turns into something that earns money or serves other organisations, move it to a paid Vercel plan.
- On Hobby, going over a monthly usage limit can lock that feature for up to 30 days. The three to know are 1,000,000 function calls, 1,000,000 CDN requests and 4 hours of Active CPU a month. At 150 people a day the first two should be well inside. For the third, the local speed test measured 10 to 15 milliseconds of server work per page, and a four-week event at 150 people is at most about 100,000 page views, which at that speed is roughly 25 minutes of the 4 hours. A real page does more than the demo (it checks the login and waits on Firestore), so treat that as a floor, not a forecast, and look at Vercel's Usage page after the rehearsal and again after the first real day.
- The final web address. Use a Vercel address like `aurix.vercel.app` or your own domain, but decide before you build the phone apps, because the apps are tied to it.
- A club email address for people to write to (`NEXT_PUBLIC_CONTACT_EMAIL`). It appears in the privacy notice and the terms.
- Git on your computer. Node 22 only if you want to run AURIX locally or build the apps on your own computer.

## 1. Put the code on GitHub

1. Unzip the project. Open a terminal in the `aurix` folder.
2. On github.com make a new repository (private is fine), without a README.
3. Run:
   ```bash
   git init
   git add .
   git commit -m "AURIX"
   git branch -M main
   git remote add origin https://github.com/YOUR-NAME/YOUR-REPO.git
   git push -u origin main
   ```
4. Look at the repository: there must be no `.env.local` and no key file in it. (`.gitignore` already keeps them out.)

## 2. Firebase

1. console.firebase.google.com > **Create a project**. Turn Google Analytics off (not needed).
2. **Build > Authentication > Get started > Sign-in method > Google > Enable.** Pick a support email, Save.
3. **Build > Firestore Database > Create database.** Choose the location **`asia-south1` (Mumbai)**. This cannot be changed later. If it asks for an edition, choose Standard. Choose **production mode**.
4. Firestore > **Rules** tab: delete what is there, paste the whole of `firestore.rules` from the project, **Publish**. These rules refuse every request that does not come from your server, which is what you want.
5. **Project settings** (the gear) > General > Your apps > **Web** (`</>`) > register the app > copy `apiKey`, `authDomain`, `projectId`, `appId`.
6. Project settings > **Service accounts** > **Generate new private key**. A JSON file downloads. You need three values from it: `project_id`, `client_email`, `private_key`. Keep the file somewhere private and do not commit it.

## 3. The AI key

1. aistudio.google.com > **Get API key** > create a key. Keep it private.
2. In AI Studio, open the page that shows **Rate limits** for your project and note the per-minute number for the models. You will use it as `AI_RPM`. Google does not publish fixed numbers, so this page is the only reliable source.

AURIX tries `gemini-3.1-flash-lite` first and `gemini-3.5-flash` next, and moves to the next one by itself when a model has used up its allowance. Model names change over time: if "Test the scanner" later says a model was not found, look up the current names in AI Studio and set `GEMINI_MODELS`.

## 4. Vercel

1. vercel.com > **Add New > Project** > import your GitHub repository. The framework is detected as Next.js. `vercel.json` already sets the server region to Mumbai (`bom1`). After the first deploy, check Project Settings > Functions that the region says Mumbai.
2. Before pressing Deploy, open **Environment Variables** and add these (copy the names from `.env.example`):

| Name | Value |
| --- | --- |
| `AURIX_MODE` | `production` |
| `NEXT_PUBLIC_FIREBASE_API_KEY`, `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN`, `NEXT_PUBLIC_FIREBASE_PROJECT_ID`, `NEXT_PUBLIC_FIREBASE_APP_ID` | the four web app values from step 2.5 |
| `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL` | from the JSON file |
| `FIREBASE_PRIVATE_KEY` | the `private_key` value from the JSON file, with its `\n` characters left as they are |
| `BOOTSTRAP_LEAD_EMAILS` | your Google email, and the other lead hosts', separated by commas |
| `NEXT_PUBLIC_CONTACT_EMAIL` | the club email |
| `AI_PROVIDER` | `gemini` |
| `GEMINI_API_KEY` | the key from step 3 |
| `AI_RPM` | the per-minute number you noted in step 3 (the default is 10) |

   Leave `ALLOWED_EMAIL_DOMAINS` empty unless you want people to join with their college email instead of the event code. Do not set `AURIX_MODE=demo` on the real site.
3. **Deploy.** When it finishes, open the address Vercel shows.
4. If the sign-in page shows "This site is not fully set up yet", it names exactly which settings are missing. Add them and redeploy (Deployments > the latest one > Redeploy). Any change to a setting needs a redeploy.

## 5. Allow the address to sign in

Firebase > **Authentication > Settings > Authorized domains > Add domain**: your production address, for example `aurix.vercel.app`, and your own domain if you use one. Without this, the Google sign-in window opens and then refuses. (Vercel's preview addresses are separate; only the production address matters for the event.)

## 6. First sign-in and the event setup

1. Open the site on your laptop and sign in with a lead email from `BOOTSTRAP_LEAD_EMAILS`. You land in the host console.
2. **Tracks and event > Joining.** The event code is already there, because the site makes one the first time it is used with your database. It looks like `K7M2-QX4P`. Press **Copy code**. Press **Make a new code** only if you want a different one: people already in stay in, and everyone else needs the new code. Leave "Anyone with the event code" selected and press **Save how people join**.
3. Same page, **Event settings**: the event name, the date of the Monday of Week 1, scans per person per day (default 5), and the switches. Press **Save settings**.
4. Same page, **Scanner check > Test the scanner.** It must answer. If it does not, see "If something goes wrong".
5. **Hosts and codes**: add the mentors and lab volunteers by email and level, or make invite codes for them.
6. **Teams > Add people**: use **Import a roster** if you have one (name, email, registration number, branch, team, section). People on it are members from their first sign-in. Without a roster, students join with the event code.
7. **Announcements**: post a welcome.

## 7. Rehearse before the real day

Do this with two or three people on their own phones, on mobile data (not your Wi-Fi), a day before.

1. Each signs in with Google, types the event code, makes or joins a team, picks a track.
2. On a phone: Workzone > **Scan**, photograph a real kit part. It should name the part and show how many scans are left today.
3. Ask a doubt. As host, answer it. Check the phone shows the answer within about two minutes without reloading.
4. As host: **Parts desk** (issue and return one part), **Attendance**, and download one file from **Reports**.
5. Open Firebase > Firestore > **Usage** and note how many reads and writes the rehearsal used. This is the real number for your own use; compare it with 50,000 and 20,000.
6. When you are done, each test person opens **Your account** and deletes their account. If their team holds a track seat or issued parts, first take the team off its track (Tracks and event > Set a team's track) and return the parts at the Parts desk, so the empty team can go too.

This rehearsal is also the first time AURIX talks to a real Firebase project. That connection could not be run where the code was written, so if something is wrong with the keys, the rules or the region, you will see it here, with the error named on screen or in Vercel's logs (Vercel > your project > Logs).

## The day itself

**Morning.** Open Firebase > Firestore > Usage, Vercel > Usage and AI Studio > Usage, so you know where the day starts. Post the event code on the projector and in the participants' group chat only: anyone who has the code can join.

**Tell students**, in this order:
1. Open the link in **Chrome or Safari**, not inside Instagram, Facebook, WhatsApp or another app's built-in browser. Google refuses sign-in in many of those.
2. Sign in with Google.
3. Type the event code.
4. Find your team. On a phone, use Scan in Workzone for any part.

**Watching.** Reads are what run out first. If the day is heavy, a lead can switch off "Update pages by themselves" under Tracks and event > Event settings to cut the polling. Hosts' pages cost the most reads, so close host pages you are not using.

**If a limit is reached:**

| What ran out | What people see | When it ends | What you can do |
| --- | --- | --- | --- |
| Database reads or writes for the day | "AURIX is resting for now." The saved part guides still open. Actions say the daily limit was reached | midnight Pacific, about 1:30 pm India time in winter | wait; or move Firestore to pay-as-you-go, which lifts it at once |
| The AI service, per minute | The scanner waits a few seconds and tries again by itself | seconds | lower `AI_RPM` if it keeps happening |
| The AI service, per day | The scanner says the daily limit was reached. Everything else works, and every part has a guide in the Workzone library | midnight Pacific | use the library; raise the limits in AI Studio |
| One person's scans | They see how many they used and when it resets | midnight India time | raise "Scans per person per day" (0 means no limit) |
| Vercel's monthly limits | Vercel may lock the feature for up to 30 days | up to 30 days | look at Vercel's Usage page; move to a paid plan before you reach it |

## The phone apps

Read `mobile/README.md` start to finish before you begin. In short:

- **Android**: make a signing key once, add your Firebase Android app and the `google-services.json` file, add the GitHub secrets, run **Actions > Phone apps > Run workflow > android**, download the `.apk` from the run, and put it where students can reach it without signing in. The simplest way is the site itself: set `NEXT_PUBLIC_ANDROID_APK_URL` in Vercel to `https://YOUR-SITE/aurix.apk`, copy the file into the project's `public/` folder as `aurix.apk`, then commit and push. (A GitHub release works only on a public repository, and a Drive share link opens a viewer instead of the file.) The Get the app page shows the button after that deploy.
- **iPhone**: join the Apple Developer Program, make the app in App Store Connect, add the Apple and Firebase secrets listed in `mobile/README.md`, run the workflow with `ios` and `testflight`, add testers or a public link in TestFlight, and set `NEXT_PUBLIC_IPHONE_APP_URL` in Vercel, then redeploy. A public App Store release is a separate Apple review, and Apple can reject an app that is mostly a website, so TestFlight is the sensible route for an event.
- Students find both on the site's **Get the app** page. Anyone without an app can add the site to the home screen.
- **No APK or iPhone build could be compiled where this was written** (no Android SDK, no Mac), so the first cloud build is the first real build. Expect to fix something small, and use the troubleshooting table in `mobile/README.md`.

## Growing

| You want | What to change |
| --- | --- |
| More than about 150 people a day | Firestore to pay-as-you-go (Firebase console > Upgrade), and a spending alert in Google Cloud. No code change |
| More scans a day | Put the Gemini key on a paid project, or lower the scans per person. Then re-read the privacy notice's paragraph about scanner photos, because the terms differ for paid projects |
| Charge for it, or serve other organisations | A paid Vercel plan (see Vercel's terms), and the multi-event work below |
| The server next to the database, off Vercel | Cloud Run in Mumbai from the `Dockerfile` |
| Users in many countries | A second server region needs a paid Vercel plan. The database location was fixed in step 2, so a different location means a new database |
| Many clubs or events on one site | Not built. Every record needs an event id, and hosts need to belong to an event |
| A public App Store or Play Store listing | Each store has its own review and a developer account |

## After the event

1. Download the files from **Reports** (roster, attendance, doubts, submissions, activity) and keep them on your own device.
2. Make a new event code, or set joining to "Only people you add", so new people cannot join.
3. Revoke host invite codes (Hosts and codes).
4. The privacy notice says records are kept for up to 12 months after the event ends (`src/content/legal.ts`). Put a reminder in your calendar to delete or archive them.
5. In Google Cloud (IAM > Service accounts), delete the service account key you made in step 2.6 if you will not run another event soon, and in AI Studio delete the AI key.

## What was tested, and what was not

Tested where the code was written:

- More than 450 automated tests: the rules for teams, tracks, kit issue and return, attendance, joining, scan limits and refunds, account deletion, and the daily-limit behaviour (using a database that pretends to be out of reads and writes).
- The tests run on a strict test database that refuses what Firestore refuses (a date object, a list inside a list, a dotted field name, an `undefined` value, a transaction of more than 500 writes) and that runs every transaction twice, the way Firestore does when two changes collide. That is how mistakes that would only show up on Firestore were looked for.
- The code that talks to Firestore (`src/lib/store/firestore.ts`) was run against a stand-in that follows Firestore's rules: which queries it accepts, reads before writes in a transaction, a retried transaction, counting, batches of at most 400 deletes, and the daily-limit error. The stand-in is not Firestore.
- Walk-throughs in a real browser (Chromium): member and host screens at phone and laptop size, the resting page, scanning, deleting an account, the privacy, terms and Get the app pages.
- A production build, and the standalone server build used for containers, which started and answered.
- Reads per page, measured on demo data of event size and of 150 people, on the production build (the figures above). The day totals are estimates from those numbers, not measurements of a real crowd.
- Speed of a page, measured on the demo on a small 2-core computer: about 10 to 15 milliseconds of server work, and every page answered with 500 virtual people on one process (slowly). The demo makes no network calls to a database, so it says nothing about Vercel or Firestore.
- The AI scanner's logic (daily limit, retries, switching models) against a local stand-in for Gemini.

**Not tested, because it needs your accounts or machines:**

- A real Firebase project: sign-in, the real Firestore connection, your rules. The Firestore code was only run against the stand-in described above, so treat step 7 as its first real test.
- Real Gemini answers. How well the scanner recognises your kit parts is unknown until you try it: use **Test the scanner** and photograph the actual parts.
- A real crowd. Nobody has loaded a deployed copy with hundreds of people.
- The Android and iPhone builds, the Docker image, and the GitHub workflows. The two workflow files were checked against GitHub's workflow schema and the action versions in them were checked to exist, but no workflow has run on GitHub.
- The privacy notice and terms are written in plain language, not by a lawyer. Ask the college to read them before you launch.

## If something goes wrong

| What you see | What to check |
| --- | --- |
| The sign-in page says "This site is not fully set up yet" | Add the settings it names in Vercel and redeploy |
| Google sign-in opens, then says the domain is not allowed | Step 5: add the address under Authorized domains |
| Google refuses sign-in ("browser not secure") | The link was opened inside another app. Open it in Chrome or Safari |
| You sign in but do not get the host console | Your exact Google email must be in `BOOTSTRAP_LEAD_EMAILS` (no spaces, comma separated). Redeploy after changing it |
| Students type the event code and it is refused | Check the code on Tracks and event. A new code replaces the old one, and "Joining" must be set to the event code |
| The page says it could not reach the database | `FIREBASE_PRIVATE_KEY` is pasted wrongly (keep the `\n` characters), or the project id does not match. Vercel's Logs name the error |
| "Test the scanner" says a model was not found | Open AI Studio for the current model names and set `GEMINI_MODELS` |
| "Test the scanner" says the key was refused or is missing | `GEMINI_API_KEY` is missing or wrong. Redeploy after fixing it |
| The scanner says busy again and again | Lower `AI_RPM` to the per-minute limit AI Studio shows for your model |
| The camera does not open on a phone | The site must be on `https://`, and the camera permission must be allowed for the browser or the app |
| Everything says "resting" | The database's daily allowance ran out. It starts again by itself (see the table above) |
| The allowance runs out far sooner than the numbers above | The event code may have reached people outside your event. Anyone with it can join and open pages, and every page costs reads. Make a new code (Tracks and event > Joining), then use **Delete** beside anyone you do not know on Teams. For a closed event, set joining to "Only people you add" and import your roster. Vercel's firewall settings may also let you rate-limit a site: check what your plan allows |
