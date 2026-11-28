# AURIX phone apps (Android and iPhone)

This folder turns the AURIX website into two installable apps:

- **Android**: an `.apk` file students download and install.
- **iPhone**: an app students install through TestFlight (and later the App Store, if you choose).

Each app is a thin native shell that opens your live AURIX site. So:

- Every website update shows up in the apps straight away. You do not rebuild the apps for normal changes.
- The shell adds what a browser tab cannot do inside an app: Google's own sign-in screen (Google refuses sign-in inside embedded browsers), the camera permission for the scanner, the app icon and the launch screen.

> **What has and has not been tested.** The Android and iPhone projects were generated here and every file the scripts change was checked, but this build environment has no Android SDK and no Mac, so **no APK or iPhone build was compiled or run here**. Your first cloud build is the first real build. If a step fails, the log names the step; fix it using the table at the end, or send the log to someone who can read it.

## What you need

| For | You need |
| --- | --- |
| Both | AURIX deployed at an `https://` address (see `../docs/launch.md`) and a Firebase project with Google sign-in turned on |
| Android | A free GitHub account (cloud build), or Android Studio on your own computer |
| iPhone | An Apple Developer Program membership (a yearly paid membership) and either a Mac with Xcode or the cloud build on GitHub, which uses a Mac in the cloud |

The apps are tied to the site address. Use the address you will keep. If it changes later, build the apps again.

## 1. Choose the app ID and name

The default app ID is `org.gdgociter.aurix` and the name is `AURIX`. The ID is how Android, iPhone and Firebase recognise the app, and it **cannot change after you publish**. To use another one, set the `AURIX_APP_ID` and `AURIX_APP_NAME` variables (step 4) before the first build.

## 2. Make the Android signing key (once)

Every Android app is signed with a key. Keep this file and its passwords safe: if you lose them, students have to uninstall the app before they can install an update.

```
keytool -genkeypair -v -keystore aurix-release.jks -alias aurix -keyalg RSA -keysize 2048 -validity 10000
keytool -list -v -keystore aurix-release.jks -alias aurix
```

`keytool` comes with Android Studio (inside its `jbr/bin` folder) and with any Java install. The second command prints the **SHA-1** fingerprint; copy it for step 3. Do not commit the `.jks` file to git.

## 3. Set up Firebase

1. Authentication, Sign-in method: Google must be on (it already is if the website's sign-in works).
2. Project settings, Your apps, Add app, **Android**: package name = your app ID, SHA-1 = the one from step 2.
3. Project settings, Your apps, Add app, **iOS**: bundle ID = your app ID.
4. Download `google-services.json` and `GoogleService-Info.plist` and put both in `mobile/firebase/`. Download them again whenever you add or change a key; the Android file must be newer than the SHA-1 you added.

`npm run prepare:native` checks both files (right app ID, Google sign-in on, signing key present) and tells you what is missing.

## 4. Build the Android app in the cloud

Put this folder's repository on GitHub (private is fine). In **Settings, Secrets and variables, Actions** add:

**Variables**

| Name | Value |
| --- | --- |
| `AURIX_APP_URL` | Your site address, like `https://aurix.example.com` (required) |
| `AURIX_APP_ID` | Only if you chose another app ID |
| `AURIX_APP_NAME` | Only if you chose another name |
| `AURIX_VERSION_NAME` | Only to change the shown version (default `1.0.0`) |

**Secrets (Android)**

| Name | Value |
| --- | --- |
| `ANDROID_KEYSTORE_B64` | The `.jks` file as text (commands below) |
| `ANDROID_KEYSTORE_PASSWORD` | The keystore password from step 2 |
| `ANDROID_KEY_ALIAS` | `aurix` (or the alias you used) |
| `ANDROID_KEY_PASSWORD` | The key password from step 2 |
| `GOOGLE_SERVICES_JSON_B64` | `google-services.json` as text |

To turn a file into text for a secret:

- macOS: `base64 -i FILE | pbcopy`
- Linux: `base64 -w0 FILE`
- Windows (PowerShell): `[Convert]::ToBase64String([IO.File]::ReadAllBytes("FILE")) | Set-Clipboard`

Then open **Actions, Phone apps, Run workflow**, choose `android`. About ten minutes later the run page has a download called `aurix-android`: the signed `.apk` (and a `.aab`, only needed for Google Play). The run summary also prints the key's SHA-1, so you can confirm it matches Firebase.

### Or build on your own computer

```
cd mobile
npm install
AURIX_APP_URL=https://aurix.example.com npm run prepare:native -- android
npm run open:android
```

In Android Studio use **Build, Generate Signed App Bundle / APK**. (On Windows PowerShell set the address with `$env:AURIX_APP_URL="https://..."` first.)

## 5. Hand out the Android app

Students need a link that downloads the `.apk` without signing in to anything. The most reliable way is to serve it from the website itself:

1. In Vercel, set `NEXT_PUBLIC_ANDROID_APK_URL` to `https://YOUR-SITE/aurix.apk` (your own address).
2. Copy the downloaded `.apk` into the project's `public/` folder and name it `aurix.apk`. Commit and push. Vercel deploys again, and the new deploy has both the file and the setting.
3. The **Get the app** page now shows the download button and the steps for allowing installs from the browser. To release a new version, replace the file and push again.

Two common choices that do not work well: a GitHub release on a **private** repository (students cannot open it, only people with access to the repository can), and a Google Drive share link (it opens a viewer page instead of downloading the file). A release on a **public** repository does work, if you prefer it.

## 6. The iPhone app

Apple requires a paid developer membership for every route onto a real iPhone. The cloud build handles the rest.

1. Join the Apple Developer Program with the club's Apple ID.
2. In App Store Connect, **Apps, New app**: bundle ID = your app ID, name = AURIX.
3. In App Store Connect, **Users and Access, Integrations, App Store Connect API**, make a key with the **Admin** role. Download the `.p8` file (Apple shows it once) and note the **Key ID** and **Issuer ID**.
4. Add these GitHub secrets:

| Name | Value |
| --- | --- |
| `APPLE_TEAM_ID` | Your Team ID (developer.apple.com, Membership details) |
| `APP_STORE_CONNECT_KEY_ID` | The Key ID |
| `APP_STORE_CONNECT_ISSUER_ID` | The Issuer ID |
| `APP_STORE_CONNECT_KEY_B64` | The `.p8` file as text |
| `GOOGLE_SERVICE_INFO_PLIST_B64` | `GoogleService-Info.plist` as text |

5. **Actions, Phone apps, Run workflow**: platform `ios`, tick **testflight**. The workflow first compiles the app for the simulator (a check that needs no secrets), then signs it and uploads it to TestFlight.
6. In App Store Connect, **TestFlight**: add testers. Up to 100 people on your App Store Connect team can test straight away. For a whole workshop, make an **external group with a public link** (up to 10,000 people); the first build waits for a short Beta App Review from Apple. Students install **TestFlight** from the App Store, then open your link. TestFlight builds stop working after 90 days, so upload a new build before then.
7. Put the TestFlight link in the website setting `NEXT_PUBLIC_IPHONE_APP_URL`.

**On a Mac instead:** `npm install`, then `AURIX_APP_URL=https://... npm run prepare:native -- ios`, `npm run open:ios`, pick your team under Signing & Capabilities, then **Product, Archive** and **Distribute App**.

**App Store release.** TestFlight is the safe route for an event. A public App Store release goes through full App Review, and Apple can reject an app that is mostly a website (guideline 4.2). AURIX has its own sign-in and uses the camera, which helps, but Apple decides. Plan for a question or two from the reviewer.

## 7. Updating

- **Website changes**: deploy the site as usual. The apps pick them up the next time they open.
- **New app build**: only when you change the icon, name, camera or sign-in settings, or want to publish a new version. Run the workflow again. The build number goes up by itself on every run; raise `AURIX_VERSION_NAME` for a visible new version.

## Icons and launch screen

The artwork is in `resources/`. After changing it, run `npm run assets` to rebuild every icon and launch image, then `npm run prepare:native`.

## If something goes wrong

| What you see | Why, and what to do |
| --- | --- |
| "This app is not set up for Google sign-in yet" | The Android file in Firebase has no SHA-1 for the key that signed this APK, or `google-services.json` is older than the SHA-1. Add the SHA-1 (the run summary prints it), download the file again, update the secret, rebuild. If you use Google Play's app signing, add Play's SHA-1 as well. |
| "No Google account was found on this phone" | The phone has no Google account. Add one in the phone's settings. |
| Build stops with "was made for ... but AURIX_APP_ID is ..." | The generated project uses another app ID. Run `npm run reset -- --yes` in `mobile/`, then prepare again. |
| "AURIX_APP_URL must start with https://" | Fix the variable. Plain `http://` is only accepted for localhost while testing. |
| The app shows "Cannot reach AURIX" | The phone is offline or the site address is wrong. The page has a Try again button. |
| The scanner cannot see the camera | The camera permission was refused. Allow it in the phone's settings for AURIX. |
| iPhone build fails on signing | Check the five Apple secrets, that the app exists in App Store Connect with the same bundle ID, and that the API key has the Admin role. |
| Saved offline guides do not open in the iPhone app | Offline pages depend on a browser feature that iPhone apps restrict. Students can open the site in Safari and use **Add to Home Screen** for offline guides. |

## Files

| Path | What it is |
| --- | --- |
| `capacitor.config.ts` | Points the app at your site and sets the sign-in and layout options |
| `scripts/prepare.mjs` | Makes and updates the Android and iPhone projects (safe to run again) |
| `scripts/lib.mjs`, `scripts/lib.test.mjs` | The changes it makes, and their tests (`npm test`) |
| `android/`, `ios/` | The generated native projects |
| `firebase/` | Where you put your two Firebase files (not kept in git) |
| `www/` | The page shown when the site cannot be reached |
| `resources/` | Icon and launch screen artwork |
