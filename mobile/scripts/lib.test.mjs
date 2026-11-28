import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import * as L from "./lib.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (...parts) => readFileSync(join(root, ...parts), "utf8");
const idempotent = (fn, input) => {
  const once = fn(input);
  assert.equal(fn(once), once, "running the patch twice must change nothing more");
  return once;
};

test("settings: a good address and defaults", () => {
  const s = L.readSettings({ AURIX_APP_URL: " https://aurix.example.com/some/path " });
  assert.equal(s.url, "https://aurix.example.com");
  assert.equal(s.appId, "org.gdgociter.aurix");
  assert.equal(s.appName, "AURIX");
  assert.equal(s.versionName, "1.0.0");
  assert.equal(s.versionCode, 1);
});

test("settings: refuses a missing, odd or insecure address", () => {
  assert.throws(() => L.readSettings({}), /AURIX_APP_URL is not set/);
  assert.throws(() => L.readSettings({ AURIX_APP_URL: "aurix.example.com" }), /not a valid web address/);
  assert.throws(() => L.readSettings({ AURIX_APP_URL: "http://aurix.example.com" }), /must start with https/);
  assert.doesNotThrow(() => L.readSettings({ AURIX_APP_URL: "http://10.0.2.2:3000" }));
});

test("settings: checks the app id and the version", () => {
  const base = { AURIX_APP_URL: "https://a.example.com" };
  assert.throws(() => L.readSettings({ ...base, AURIX_APP_ID: "aurix" }), /not valid/);
  assert.throws(() => L.readSettings({ ...base, AURIX_APP_ID: "org.1club.app" }), /not valid/);
  assert.equal(L.readSettings({ ...base, AURIX_APP_ID: "in.club.aurix" }).appId, "in.club.aurix");
  assert.throws(() => L.readSettings({ ...base, AURIX_VERSION_NAME: "one" }), /1\.0\.0/);
  assert.throws(() => L.readSettings({ ...base, AURIX_VERSION_CODE: "0" }), /whole number/);
  assert.equal(L.readSettings({ ...base, AURIX_VERSION_CODE: "42", AURIX_VERSION_NAME: "2.1" }).versionCode, 42);
});

const MANIFEST = `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android">
    <application android:allowBackup="true" android:label="@string/app_name"></application>

    <!-- Permissions -->

    <uses-permission android:name="android.permission.INTERNET" />
</manifest>
`;

test("android manifest: camera permission added once, backup off", () => {
  const out = idempotent(L.patchAndroidManifest, MANIFEST);
  assert.equal((out.match(/android\.permission\.CAMERA/g) ?? []).length, 1);
  assert.match(out, /android:allowBackup="false"/);
  assert.match(out, /android\.hardware\.camera" android:required="false"/);
  assert.match(out, /INTERNET/);
  assert.throws(() => L.patchAndroidManifest("<manifest></manifest>"), /INTERNET/);
});

test("android variables.gradle: Google flag on, once", () => {
  const src = "ext {\n    minSdkVersion = 24\n    cordovaAndroidVersion = '14.0.1'\n}";
  const out = idempotent(L.patchVariablesGradle, src);
  assert.equal((out.match(/rgcfaIncludeGoogle/g) ?? []).length, 1);
  assert.match(out, /rgcfaIncludeGoogle = true\n\}/);
  assert.equal(L.patchVariablesGradle("ext {\n    rgcfaIncludeGoogle = false\n}"), "ext {\n    rgcfaIncludeGoogle = true\n}");
});

test("android version and name", () => {
  const src = 'defaultConfig {\n        applicationId "org.gdgociter.aurix"\n        versionCode 1\n        versionName "1.0"\n}';
  const out = idempotent((t) => L.patchAndroidVersion(t, 7, "2.0.1"), src);
  assert.match(out, /versionCode 7/);
  assert.match(out, /versionName "2\.0\.1"/);
  assert.equal(L.androidAppId(src), "org.gdgociter.aurix");
  assert.throws(() => L.patchAndroidVersion("nothing", 1, "1.0"), /no versionCode/);
});

test("android strings: the app name is escaped", () => {
  const src = '<resources>\n    <string name="app_name">AURIX</string>\n    <string name="title_activity_main">AURIX</string>\n    <string name="package_name">x.y</string>\n</resources>';
  const out = idempotent((t) => L.patchAndroidStrings(t, 'Lab & "Co"'), src);
  assert.match(out, /<string name="app_name">Lab &amp; &quot;Co&quot;<\/string>/);
  assert.match(out, /<string name="package_name">x\.y<\/string>/);
});

const GOOD_JSON = JSON.stringify({
  project_info: { project_id: "aurix-demo" },
  client: [
    {
      client_info: { android_client_info: { package_name: "org.gdgociter.aurix" } },
      oauth_client: [
        { client_type: 1, android_info: { package_name: "org.gdgociter.aurix", certificate_hash: "abc" } },
        { client_type: 3 },
      ],
    },
  ],
});

test("google-services.json: accepts the right file", () => {
  const r = L.checkGoogleServicesJson(GOOD_JSON, "org.gdgociter.aurix");
  assert.deepEqual(r.problems, []);
  assert.deepEqual(r.warnings, []);
  assert.equal(r.projectId, "aurix-demo");
});

test("google-services.json: wrong package, missing web client, missing signing key, broken file", () => {
  assert.match(L.checkGoogleServicesJson(GOOD_JSON, "in.other.app").problems[0], /is for org\.gdgociter\.aurix, but the app ID is in\.other\.app/);
  const noWeb = JSON.stringify({ client: [{ client_info: { android_client_info: { package_name: "a.b" } }, oauth_client: [{ client_type: 1 }] }] });
  assert.match(L.checkGoogleServicesJson(noWeb, "a.b").warnings.join(" "), /no web client/);
  const noKey = JSON.stringify({ client: [{ client_info: { android_client_info: { package_name: "a.b" } }, oauth_client: [{ client_type: 3 }] }] });
  assert.match(L.checkGoogleServicesJson(noKey, "a.b").warnings.join(" "), /SHA-1/);
  assert.match(L.checkGoogleServicesJson("{ nope", "a.b").problems[0], /not valid JSON/);
});

const PLIST = `<?xml version="1.0" encoding="UTF-8"?>
<plist version="1.0">
<dict>
	<key>CLIENT_ID</key>
	<string>123-abc.apps.googleusercontent.com</string>
	<key>REVERSED_CLIENT_ID</key>
	<string>com.googleusercontent.apps.123-abc</string>
	<key>BUNDLE_ID</key>
	<string>org.gdgociter.aurix</string>
	<key>PROJECT_ID</key>
	<string>aurix-demo</string>
</dict>
</plist>`;

test("GoogleService-Info.plist: reads and checks", () => {
  const ok = L.checkGoogleServiceInfo(PLIST, "org.gdgociter.aurix");
  assert.deepEqual(ok.problems, []);
  assert.equal(ok.info.reversedClientId, "com.googleusercontent.apps.123-abc");
  assert.match(L.checkGoogleServiceInfo(PLIST, "in.other.app").problems[0], /bundle ID|app ID/);
  assert.match(L.checkGoogleServiceInfo("<plist><dict></dict></plist>", "a.b").problems[0], /not a Firebase file/);
  const noRev = PLIST.replace(/<key>REVERSED_CLIENT_ID<\/key>\s*<string>[^<]*<\/string>/, "");
  assert.match(L.checkGoogleServiceInfo(noRev, "org.gdgociter.aurix").warnings[0], /REVERSED_CLIENT_ID/);
});

const INFO = `<?xml version="1.0" encoding="UTF-8"?>
<plist version="1.0">
<dict>
	<key>CFBundleDisplayName</key>
        <string>AURIX</string>
	<key>UIViewControllerBasedStatusBarAppearance</key>
	<true/>
</dict>
</plist>
`;

test("Info.plist: camera text and sign-in return address, once", () => {
  const out = idempotent((t) => L.patchInfoPlist(t, { appName: "AURIX Lab", reversedClientId: "com.googleusercontent.apps.123-abc" }), INFO);
  assert.equal((out.match(/NSCameraUsageDescription/g) ?? []).length, 1);
  assert.equal((out.match(/ITSAppUsesNonExemptEncryption/g) ?? []).length, 1);
  assert.equal((out.match(/com\.googleusercontent\.apps\.123-abc/g) ?? []).length, 1);
  assert.match(out, /<key>CFBundleURLSchemes<\/key>/);
  assert.match(out, /<string>AURIX Lab<\/string>/);
  assert.match(out, /<\/dict>\n<\/plist>\n$/);
  const noRev = L.patchInfoPlist(INFO, { appName: "AURIX", reversedClientId: null });
  assert.ok(!noRev.includes("CFBundleURLTypes"));
  assert.throws(() => L.patchInfoPlist("<plist><dict></dict></plist> x", { appName: "A", reversedClientId: null }), /unexpected ending/);
});

const PBX_WITH_TARGET = [
  "/* Begin PBXNativeTarget section */",
  "\t\t504EC3031FED79650016851F /* App */ = {",
  "\t\t\tisa = PBXNativeTarget;",
  '\t\t\tname = App;',
  "\t\t};",
  "/* End PBXNativeTarget section */",
  "",
].join("\n");

const PBX = [
  "// !$*UTF8*$!",
  "{",
  "\tobjects = {",
  "",
  "/* Begin PBXBuildFile section */",
  "\t\t50B271D11FEDC1A000F3C39B /* public in Resources */ = {isa = PBXBuildFile; fileRef = 50B271D01FEDC1A000F3C39B /* public */; };",
  "/* End PBXBuildFile section */",
  "",
  "/* Begin PBXFileReference section */",
  '\t\t504EC3131FED79650016851F /* Info.plist */ = {isa = PBXFileReference; lastKnownFileType = text.plist.xml; path = Info.plist; sourceTree = "<group>"; };',
  "/* End PBXFileReference section */",
  "",
  "/* Begin PBXGroup section */",
  "\t\t504EC3061FED79650016851F /* App */ = {",
  "\t\t\tisa = PBXGroup;",
  "\t\t\tchildren = (",
  "\t\t\t\t504EC3131FED79650016851F /* Info.plist */,",
  "\t\t\t\t50B271D01FEDC1A000F3C39B /* public */,",
  "\t\t\t);",
  "\t\t};",
  "/* End PBXGroup section */",
  "",
  "/* Begin PBXResourcesBuildPhase section */",
  "\t\t504EC3021FED79650016851F /* Resources */ = {",
  "\t\t\tisa = PBXResourcesBuildPhase;",
  "\t\t\tfiles = (",
  "\t\t\t\t50B271D11FEDC1A000F3C39B /* public in Resources */,",
  "\t\t\t);",
  "\t\t};",
  "/* End PBXResourcesBuildPhase section */",
  "\t\t\t\tMARKETING_VERSION = 1.0;",
  "\t\t\t\tCURRENT_PROJECT_VERSION = 1;",
  "\t\t\t\tPRODUCT_BUNDLE_IDENTIFIER = org.gdgociter.aurix;",
  "\t};",
  "}",
  "",
].join("\n");

const balanced = (t) => {
  let d = 0;
  for (const ch of t) {
    if (ch === "{" || ch === "(") d++;
    if (ch === "}" || ch === ")") d--;
    assert.ok(d >= 0, "closing bracket without an opening one");
  }
  return d === 0;
};

test("Xcode project: the Firebase file is added in all four places, once", () => {
  const out = idempotent(L.patchPbxprojForPlist, PBX);
  assert.equal((out.match(/GoogleService-Info\.plist/g) ?? []).length, 6, "2 in the new lines of the lists, 2 in the build line, 1 in the group, 1 in the Resources step");
  assert.ok(balanced(out));
  const ids = [...out.matchAll(/^\t+([0-9A-F]{24}) \//gm)].map((m) => m[1]);
  assert.ok(ids.includes("6A0F1C2D3E4F5A6B7C8D9E01") && ids.includes("6A0F1C2D3E4F5A6B7C8D9E02"));
  assert.match(out, /files = \(\n\t+50B271D11FEDC1A000F3C39B \/\* public in Resources \*\/,\n\t+6A0F1C2D3E4F5A6B7C8D9E02 \/\* GoogleService-Info\.plist in Resources \*\/,/);
});

test("Xcode project: works with Windows line endings and refuses an unknown layout", () => {
  const crlf = PBX.replace(/\n/g, "\r\n");
  const out = L.patchPbxprojForPlist(crlf);
  assert.match(out, /GoogleService-Info\.plist in Resources \*\/,/);
  assert.throws(() => L.patchPbxprojForPlist("{ objects = { }; }"), /Drag the file into the App folder/);
});

test("Xcode project: version and bundle id", () => {
  const out = idempotent((t) => L.patchIosVersion(t, 9, "3.1.0"), PBX);
  assert.match(out, /MARKETING_VERSION = 3\.1\.0;/);
  assert.match(out, /CURRENT_PROJECT_VERSION = 9;/);
  assert.equal(L.iosBundleId(PBX), "org.gdgociter.aurix");
});

// The real generated projects, when they are there: running the patches again must change nothing.
test("the generated projects are already patched and stay put", { skip: !existsSync(join(root, "android")) || !existsSync(join(root, "ios")) }, () => {
  const manifest = read("android/app/src/main/AndroidManifest.xml");
  assert.equal(L.patchAndroidManifest(manifest), manifest);
  const vars = read("android/variables.gradle");
  assert.equal(L.patchVariablesGradle(vars), vars);
  const info = read("ios/App/App/Info.plist");
  assert.match(info, /NSCameraUsageDescription/);
  const pbx = read("ios/App/App.xcodeproj/project.pbxproj");
  assert.ok(balanced(pbx));
  assert.equal(L.androidAppId(read("android/app/build.gradle")), L.iosBundleId(pbx));
});

test("scheme: points at the App target and keeps the three actions a server build needs", () => {
  const xml = L.sharedSchemeXml(PBX_WITH_TARGET);
  assert.ok(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>'));
  assert.equal((xml.match(/BlueprintIdentifier = "504EC3031FED79650016851F"/g) ?? []).length, 3);
  for (const tag of ["BuildAction", "LaunchAction", "ArchiveAction"]) assert.ok(xml.includes(`<${tag}`) && xml.includes(`</${tag}>`), tag);
  assert.ok(xml.includes('ReferencedContainer = "container:App.xcodeproj"'));
  assert.throws(() => L.sharedSchemeXml("nothing here"), /App target/);
  assert.equal(L.sharedSchemeXml(PBX_WITH_TARGET.replace(/\n/g, "\r\n")), xml);
});
