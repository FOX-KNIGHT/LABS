// Pure helpers for scripts/prepare.mjs. Nothing here touches the disk or runs a command, so they can be tested (scripts/lib.test.mjs).

export const DEFAULT_APP_ID = "org.gdgociter.aurix";
export const DEFAULT_APP_NAME = "AURIX";
export const CAMERA_TEXT = "AURIX uses the camera so you can point at a lab part and see what it is.";

const APP_ID = /^[A-Za-z][A-Za-z0-9_]*(\.[A-Za-z][A-Za-z0-9_]*)+$/;

export const xmlEscape = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Reads and checks the settings given as environment variables. Throws a message a person can act on. */
export function readSettings(env) {
  const url = String(env.AURIX_APP_URL ?? "").trim();
  if (!url) throw new Error("AURIX_APP_URL is not set. Set it to the address of your deployed AURIX site, for example https://aurix.example.com");
  let site;
  try {
    site = new URL(url);
  } catch {
    throw new Error(`AURIX_APP_URL is not a valid web address: ${url}`);
  }
  const local = ["localhost", "127.0.0.1", "10.0.2.2"].includes(site.hostname);
  if (site.protocol !== "https:" && !(site.protocol === "http:" && local)) {
    throw new Error("AURIX_APP_URL must start with https:// (plain http:// is only allowed for localhost while testing).");
  }
  const appId = String(env.AURIX_APP_ID ?? "").trim() || DEFAULT_APP_ID;
  if (!APP_ID.test(appId)) throw new Error(`AURIX_APP_ID "${appId}" is not valid. Use letters, digits and dots, like org.yourclub.aurix`);
  const appName = String(env.AURIX_APP_NAME ?? "").trim() || DEFAULT_APP_NAME;
  const versionName = String(env.AURIX_VERSION_NAME ?? "").trim() || "1.0.0";
  if (!/^\d+(\.\d+){0,2}$/.test(versionName)) throw new Error(`AURIX_VERSION_NAME "${versionName}" must look like 1.0.0`);
  const codeRaw = String(env.AURIX_VERSION_CODE ?? "").trim() || "1";
  if (!/^\d+$/.test(codeRaw) || Number(codeRaw) < 1 || Number(codeRaw) > 2100000000) throw new Error(`AURIX_VERSION_CODE "${codeRaw}" must be a whole number from 1 up`);
  return { url: site.origin, appId, appName, versionName, versionCode: Number(codeRaw) };
}

// ───────────── Android ─────────────

/** Camera permission (for the scanner), no cloud backup of the app's data. */
export function patchAndroidManifest(xml) {
  let out = xml.replace('android:allowBackup="true"', 'android:allowBackup="false"');
  if (!out.includes("android.permission.CAMERA")) {
    const anchor = /([ \t]*)<uses-permission android:name="android\.permission\.INTERNET" \/>/;
    if (!anchor.test(out)) throw new Error("AndroidManifest.xml has no INTERNET permission line to anchor the camera permission on.");
    out = out.replace(
      anchor,
      (m, indent) =>
        `${m}\n${indent}<uses-permission android:name="android.permission.CAMERA" />\n${indent}<uses-feature android:name="android.hardware.camera" android:required="false" />\n${indent}<uses-feature android:name="android.hardware.camera.autofocus" android:required="false" />`,
    );
  }
  return out;
}

/** The sign-in plugin only links Google's sign-in libraries when this flag is on. */
export function patchVariablesGradle(text) {
  if (/rgcfaIncludeGoogle\s*=\s*true/.test(text)) return text;
  if (/rgcfaIncludeGoogle/.test(text)) return text.replace(/rgcfaIncludeGoogle\s*=\s*\w+/, "rgcfaIncludeGoogle = true");
  if (!/\}\s*$/.test(text)) throw new Error("variables.gradle does not end with a closing brace.");
  return text.replace(/\}\s*$/, "    rgcfaIncludeGoogle = true\n}\n");
}

export function patchAndroidVersion(gradle, versionCode, versionName) {
  if (!/versionCode\s+\d+/.test(gradle) || !/versionName\s+"[^"]*"/.test(gradle)) throw new Error("app/build.gradle has no versionCode or versionName line.");
  return gradle.replace(/versionCode\s+\d+/, `versionCode ${versionCode}`).replace(/versionName\s+"[^"]*"/, `versionName "${versionName}"`);
}

export const androidAppId = (gradle) => /applicationId\s+"([^"]+)"/.exec(gradle)?.[1] ?? null;

export function patchAndroidStrings(xml, appName) {
  const name = xmlEscape(appName);
  return xml.replace(/(<string name="app_name">)[^<]*(<\/string>)/, `$1${name}$2`).replace(/(<string name="title_activity_main">)[^<]*(<\/string>)/, `$1${name}$2`);
}

/** Checks the file downloaded from Firebase. Returns problems (stop) and warnings (carry on). */
export function checkGoogleServicesJson(text, appId) {
  const problems = [];
  const warnings = [];
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    return { problems: ["google-services.json is not valid JSON. Download it again from Firebase."], warnings, projectId: null };
  }
  const clients = Array.isArray(json.client) ? json.client : [];
  const mine = clients.find((c) => c?.client_info?.android_client_info?.package_name === appId);
  if (!mine) {
    const has = clients.map((c) => c?.client_info?.android_client_info?.package_name).filter(Boolean);
    problems.push(`google-services.json is for ${has.length ? has.join(", ") : "no Android app"}, but the app ID is ${appId}. Add an Android app with exactly this package name in Firebase and download the file again.`);
  } else {
    const oauth = mine.oauth_client ?? [];
    const web = oauth.some((o) => o?.client_type === 3);
    const keyed = oauth.some((o) => o?.client_type === 1);
    if (!keyed) warnings.push("No signing key (SHA-1) is registered for this Android app in Firebase, so Google sign-in will fail on a phone. Add the SHA-1 of the key that signs your app (Firebase > Project settings > your Android app), then download google-services.json again.");
    if (!web) warnings.push("google-services.json has no web client. Turn on Google sign-in in Firebase (Authentication > Sign-in method), add the SHA-1 of your signing key to the Android app, then download the file again.");
  }
  return { problems, warnings, projectId: json?.project_info?.project_id ?? null };
}

// ───────────── iOS ─────────────

const plistString = (plist, key) => new RegExp(`<key>${key}</key>\\s*<string>([^<]*)</string>`).exec(plist)?.[1] ?? null;

export function readGoogleServiceInfo(plist) {
  return { bundleId: plistString(plist, "BUNDLE_ID"), reversedClientId: plistString(plist, "REVERSED_CLIENT_ID"), clientId: plistString(plist, "CLIENT_ID"), projectId: plistString(plist, "PROJECT_ID") };
}

export function checkGoogleServiceInfo(plist, appId) {
  const info = readGoogleServiceInfo(plist);
  const problems = [];
  const warnings = [];
  if (!info.bundleId) problems.push("GoogleService-Info.plist is not a Firebase file (no BUNDLE_ID). Download it again from Firebase.");
  else if (info.bundleId !== appId) problems.push(`GoogleService-Info.plist is for ${info.bundleId}, but the app ID is ${appId}. Add an iOS app with exactly this bundle ID in Firebase and download the file again.`);
  if (info.bundleId && !info.reversedClientId) warnings.push("GoogleService-Info.plist has no REVERSED_CLIENT_ID. Turn on Google sign-in in Firebase (Authentication > Sign-in method), then download the file again.");
  return { problems, warnings, info };
}

/** Camera text (required by iOS), the encryption answer, the app name, and the sign-in return address. */
export function patchInfoPlist(plist, { appName, reversedClientId }) {
  let out = plist.replace(/(<key>CFBundleDisplayName<\/key>\s*<string>)[^<]*(<\/string>)/, `$1${xmlEscape(appName)}$2`);
  const extra = [];
  if (!out.includes("<key>NSCameraUsageDescription</key>")) {
    extra.push(`\t<key>NSCameraUsageDescription</key>\n\t<string>${xmlEscape(CAMERA_TEXT)}</string>`);
  }
  // The app only uses HTTPS, which is exempt from the export-compliance questions App Store Connect asks on every upload.
  if (!out.includes("<key>ITSAppUsesNonExemptEncryption</key>")) {
    extra.push("\t<key>ITSAppUsesNonExemptEncryption</key>\n\t<false/>");
  }
  if (reversedClientId && !out.includes(`<string>${reversedClientId}</string>`)) {
    if (out.includes("<key>CFBundleURLTypes</key>")) {
      throw new Error("Info.plist already has URL types. Add the REVERSED_CLIENT_ID from GoogleService-Info.plist as a URL scheme by hand.");
    }
    extra.push(
      `\t<key>CFBundleURLTypes</key>\n\t<array>\n\t\t<dict>\n\t\t\t<key>CFBundleURLSchemes</key>\n\t\t\t<array>\n\t\t\t\t<string>${xmlEscape(reversedClientId)}</string>\n\t\t\t</array>\n\t\t</dict>\n\t</array>`,
    );
  }
  if (extra.length) {
    if (!/<\/dict>\s*<\/plist>\s*$/.test(out)) throw new Error("Info.plist has an unexpected ending.");
    out = out.replace(/<\/dict>\s*<\/plist>\s*$/, `${extra.join("\n")}\n</dict>\n</plist>\n`);
  }
  return out;
}

export const iosBundleId = (pbxproj) => /PRODUCT_BUNDLE_IDENTIFIER = ([^;]+);/.exec(pbxproj)?.[1]?.trim() ?? null;

export function patchIosVersion(pbxproj, versionCode, versionName) {
  if (!/MARKETING_VERSION = [^;]+;/.test(pbxproj) || !/CURRENT_PROJECT_VERSION = [^;]+;/.test(pbxproj)) throw new Error("The Xcode project has no version settings.");
  return pbxproj.replace(/MARKETING_VERSION = [^;]+;/g, `MARKETING_VERSION = ${versionName};`).replace(/CURRENT_PROJECT_VERSION = [^;]+;/g, `CURRENT_PROJECT_VERSION = ${versionCode};`);
}

const PLIST_REF = "6A0F1C2D3E4F5A6B7C8D9E01";
const PLIST_BUILD = "6A0F1C2D3E4F5A6B7C8D9E02";

/**
 * Puts GoogleService-Info.plist into the Xcode project, so it is copied into the app.
 * Safe to run twice. It finds its places by the names Capacitor's template uses, and stops with a clear message if they are not there.
 */
export function patchPbxprojForPlist(pbx) {
  if (pbx.includes("GoogleService-Info.plist")) return pbx;
  const need = (re, what) => {
    if (!re.test(pbx)) throw new Error(`Could not add GoogleService-Info.plist to the Xcode project (${what} not found). Drag the file into the App folder in Xcode instead, with the App target ticked.`);
  };
  need(/\/\* End PBXBuildFile section \*\//, "build file list");
  need(/\/\* End PBXFileReference section \*\//, "file list");
  need(/^\t+[0-9A-F]{24} \/\* Info\.plist \*\/,\r?$/m, "App group");
  need(/^\t+[0-9A-F]{24} \/\* public in Resources \*\/,\r?$/m, "Resources step");
  let out = pbx;
  out = out.replace(
    "/* End PBXBuildFile section */",
    `\t\t${PLIST_BUILD} /* GoogleService-Info.plist in Resources */ = {isa = PBXBuildFile; fileRef = ${PLIST_REF} /* GoogleService-Info.plist */; };\n/* End PBXBuildFile section */`,
  );
  out = out.replace(
    "/* End PBXFileReference section */",
    `\t\t${PLIST_REF} /* GoogleService-Info.plist */ = {isa = PBXFileReference; lastKnownFileType = text.plist.xml; path = "GoogleService-Info.plist"; sourceTree = "<group>"; };\n/* End PBXFileReference section */`,
  );
  out = out.replace(/^(\t+)([0-9A-F]{24}) \/\* Info\.plist \*\/,\r?$/m, (m, tabs) => `${m}\n${tabs}${PLIST_REF} /* GoogleService-Info.plist */,`);
  out = out.replace(/^(\t+)([0-9A-F]{24}) \/\* public in Resources \*\/,\r?$/m, (m, tabs) => `${m}\n${tabs}${PLIST_BUILD} /* GoogleService-Info.plist in Resources */,`);
  return out;
}

/**
 * A shared Xcode "scheme" tells a command-line build (a server, not Xcode itself) what to build.
 * Xcode makes one on its own when someone opens the project, but a file in the project makes server builds certain.
 */
export function sharedSchemeXml(pbxproj) {
  const id = /^\t+([0-9A-F]{24}) \/\* App \*\/ = \{\r?\n\t+isa = PBXNativeTarget;/m.exec(pbxproj)?.[1];
  if (!id) throw new Error("Could not find the App target in the Xcode project, so no build scheme was written.");
  const ref = (pad) =>
    [
      "<BuildableReference",
      '   BuildableIdentifier = "primary"',
      `   BlueprintIdentifier = "${id}"`,
      '   BuildableName = "App.app"',
      '   BlueprintName = "App"',
      '   ReferencedContainer = "container:App.xcodeproj">',
      "</BuildableReference>",
    ]
      .map((l) => pad + l)
      .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>
<Scheme
   LastUpgradeVersion = "1500"
   version = "1.3">
   <BuildAction
      parallelizeBuildables = "YES"
      buildImplicitDependencies = "YES">
      <BuildActionEntries>
         <BuildActionEntry
            buildForTesting = "YES"
            buildForRunning = "YES"
            buildForProfiling = "YES"
            buildForArchiving = "YES"
            buildForAnalyzing = "YES">
${ref("            ")}
         </BuildActionEntry>
      </BuildActionEntries>
   </BuildAction>
   <TestAction
      buildConfiguration = "Debug"
      selectedDebuggerIdentifier = "Xcode.DebuggerFoundation.Debugger.LLDB"
      selectedLauncherIdentifier = "Xcode.DebuggerFoundation.Launcher.LLDB"
      shouldUseLaunchSchemeArgsEnv = "YES">
      <Testables>
      </Testables>
   </TestAction>
   <LaunchAction
      buildConfiguration = "Debug"
      selectedDebuggerIdentifier = "Xcode.DebuggerFoundation.Debugger.LLDB"
      selectedLauncherIdentifier = "Xcode.DebuggerFoundation.Launcher.LLDB"
      launchStyle = "0"
      useCustomWorkingDirectory = "NO"
      ignoresPersistentStateOnLaunch = "NO"
      debugDocumentVersioning = "YES"
      debugServiceExtension = "internal"
      allowLocationSimulation = "YES">
      <BuildableProductRunnable
         runnableDebuggingMode = "0">
${ref("         ")}
      </BuildableProductRunnable>
   </LaunchAction>
   <ProfileAction
      buildConfiguration = "Release"
      shouldUseLaunchSchemeArgsEnv = "YES"
      savedToolIdentifier = ""
      useCustomWorkingDirectory = "NO"
      debugDocumentVersioning = "YES">
      <BuildableProductRunnable
         runnableDebuggingMode = "0">
${ref("         ")}
      </BuildableProductRunnable>
   </ProfileAction>
   <AnalyzeAction
      buildConfiguration = "Debug">
   </AnalyzeAction>
   <ArchiveAction
      buildConfiguration = "Release"
      revealArchiveInOrganizer = "YES">
   </ArchiveAction>
</Scheme>
`;
}
