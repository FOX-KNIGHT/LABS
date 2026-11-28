#!/usr/bin/env node
// Prepares the Android and iOS projects for AURIX. Safe to run again at any time.
//
//   AURIX_APP_URL=https://your-site.example npm run prepare:native            both platforms
//   AURIX_APP_URL=https://your-site.example npm run prepare:native -- android  one platform
//   npm run reset -- --yes                                                     delete android/ and ios/ (to change the app ID)
//
// It: makes the native projects if they are missing, adds the camera permission and the Google sign-in settings,
// copies your Firebase files from firebase/, then runs `cap sync` so the app points at your site.

import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import * as L from "./lib.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const p = (...parts) => join(root, ...parts);
const args = process.argv.slice(2);
const wants = (name) => !args.some((a) => a === "android" || a === "ios") || args.includes(name);

const notes = [];
const warnings = [];
const say = (m) => console.log(m);
const fail = (m) => {
  console.error(`\nStopped: ${m}\n`);
  process.exit(1);
};

/** Rewrites a file only when the text changes. */
function update(file, fn, label) {
  const before = readFileSync(file, "utf8");
  const after = fn(before);
  if (after !== before) {
    writeFileSync(file, after);
    notes.push(label);
  }
}

if (args.includes("--reset")) {
  const targets = ["android", "ios"].filter((d) => existsSync(p(d)));
  if (!args.includes("--yes")) {
    say(targets.length ? `This deletes ${targets.map((d) => d + "/").join(" and ")} (generated native projects).\nRun again with --yes to confirm:  npm run reset -- --yes` : "There is nothing to reset.");
    process.exit(0);
  }
  for (const d of targets) rmSync(p(d), { recursive: true, force: true });
  say(targets.length ? `Deleted ${targets.map((d) => d + "/").join(" and ")}. Run  npm run prepare:native  to make them again.` : "There was nothing to delete.");
  process.exit(0);
}

let s;
try {
  s = L.readSettings(process.env);
} catch (e) {
  fail(e instanceof Error ? e.message : String(e));
}

const env = { ...process.env, AURIX_APP_URL: s.url, AURIX_APP_ID: s.appId, AURIX_APP_NAME: s.appName, CI: process.env.CI ?? "1" };
function cap(...a) {
  const r = spawnSync("npx", ["cap", ...a], { cwd: root, env, stdio: "inherit", shell: process.platform === "win32" });
  if (r.status !== 0) fail(`"cap ${a.join(" ")}" did not finish. Read the messages above.`);
}

if (!existsSync(p("node_modules", "@capacitor", "cli"))) fail("Packages are not installed. Run  npm install  in the mobile folder first.");

// ───────────── Android ─────────────
if (wants("android")) {
  say("\nAndroid");
  if (!existsSync(p("android"))) {
    cap("add", "android");
    notes.push("created android/");
  }
  const gradle = readFileSync(p("android/app/build.gradle"), "utf8");
  const have = L.androidAppId(gradle);
  if (have && have !== s.appId) fail(`The Android project was made for ${have}, but AURIX_APP_ID is ${s.appId}. To switch, run  npm run reset -- --yes  and then prepare again.`);

  update(p("android/app/src/main/AndroidManifest.xml"), L.patchAndroidManifest, "Android: camera permission, no cloud backup");
  update(p("android/variables.gradle"), L.patchVariablesGradle, "Android: Google sign-in libraries on");
  update(p("android/app/build.gradle"), (t) => L.patchAndroidVersion(t, s.versionCode, s.versionName), `Android: version ${s.versionName} (${s.versionCode})`);
  update(p("android/app/src/main/res/values/strings.xml"), (t) => L.patchAndroidStrings(t, s.appName), "Android: app name");

  const src = p("firebase/google-services.json");
  const dst = p("android/app/google-services.json");
  if (existsSync(src)) {
    const r = L.checkGoogleServicesJson(readFileSync(src, "utf8"), s.appId);
    if (r.problems.length) fail(r.problems.join("\n"));
    warnings.push(...r.warnings.map((w) => `Android: ${w}`));
    if (!existsSync(dst) || readFileSync(dst, "utf8") !== readFileSync(src, "utf8")) {
      copyFileSync(src, dst);
      notes.push("Android: Firebase file copied");
    }
  } else {
    warnings.push("Android: firebase/google-services.json is missing, so Google sign-in will not work in the Android app yet.");
  }
}

// ───────────── iOS ─────────────
if (wants("ios")) {
  say("\niOS");
  if (!existsSync(p("ios"))) {
    cap("add", "ios");
    notes.push("created ios/");
  }
  const pbxPath = p("ios/App/App.xcodeproj/project.pbxproj");
  const have = L.iosBundleId(readFileSync(pbxPath, "utf8"));
  if (have && have !== s.appId) fail(`The iOS project was made for ${have}, but AURIX_APP_ID is ${s.appId}. To switch, run  npm run reset -- --yes  and then prepare again.`);

  const src = p("firebase/GoogleService-Info.plist");
  const dst = p("ios/App/App/GoogleService-Info.plist");
  let reversed = null;
  if (existsSync(src)) {
    const text = readFileSync(src, "utf8");
    const r = L.checkGoogleServiceInfo(text, s.appId);
    if (r.problems.length) fail(r.problems.join("\n"));
    warnings.push(...r.warnings.map((w) => `iOS: ${w}`));
    reversed = r.info.reversedClientId;
    if (!existsSync(dst) || readFileSync(dst, "utf8") !== text) {
      copyFileSync(src, dst);
      notes.push("iOS: Firebase file copied");
    }
    update(pbxPath, L.patchPbxprojForPlist, "iOS: Firebase file added to the Xcode project");
  } else {
    warnings.push("iOS: firebase/GoogleService-Info.plist is missing, so Google sign-in will not work in the iPhone app yet.");
  }
  update(p("ios/App/App/Info.plist"), (t) => L.patchInfoPlist(t, { appName: s.appName, reversedClientId: reversed }), "iOS: camera text, app name, sign-in return address");
  const schemeDir = p("ios/App/App.xcodeproj/xcshareddata/xcschemes");
  const schemeFile = join(schemeDir, "App.xcscheme");
  if (!existsSync(schemeFile)) {
    mkdirSync(schemeDir, { recursive: true });
    writeFileSync(schemeFile, L.sharedSchemeXml(readFileSync(pbxPath, "utf8")));
    notes.push("iOS: build scheme for server builds");
  }
  update(pbxPath, (t) => L.patchIosVersion(t, s.versionCode, s.versionName), `iOS: version ${s.versionName} (${s.versionCode})`);
}

// ───────────── point the apps at the site ─────────────
say("\nSyncing");
// `cap sync` takes one platform, or none for every platform that exists.
const chosen = ["android", "ios"].filter(wants);
cap("sync", ...(chosen.length === 2 ? [] : chosen));

say(`\nDone. The app opens ${s.url} (app ID ${s.appId}).`);
say(notes.length ? `Changed:\n${notes.map((n) => `  - ${n}`).join("\n")}` : "Nothing needed changing.");
if (warnings.length) say(`\nStill to do:\n${warnings.map((w) => `  - ${w}`).join("\n")}`);
