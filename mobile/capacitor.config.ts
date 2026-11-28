import type { CapacitorConfig } from "@capacitor/cli";

// The app is a native shell that opens the deployed AURIX website.
// AURIX is server-rendered (sign-in, database, scanner all run on the server), so the pages cannot be packed into the app.
// Set AURIX_APP_URL to the address of your deployed site, for example https://aurix.example.com
// Always start through `npm run prepare:native`, which checks these values first.

const rawUrl = (process.env.AURIX_APP_URL ?? "").trim();
if (!rawUrl) {
  throw new Error("AURIX_APP_URL is not set. Set it to the address of your deployed AURIX site, for example https://aurix.example.com");
}
let site: URL;
try {
  site = new URL(rawUrl);
} catch {
  throw new Error(`AURIX_APP_URL is not a valid web address: ${rawUrl}`);
}
const local = ["localhost", "127.0.0.1", "10.0.2.2"].includes(site.hostname);
if (site.protocol !== "https:" && !(site.protocol === "http:" && local)) {
  throw new Error("AURIX_APP_URL must start with https:// (plain http:// is only allowed for localhost while testing).");
}

const config: CapacitorConfig = {
  // Fixed when the native projects are made. To change it later run `npm run reset` first.
  appId: process.env.AURIX_APP_ID?.trim() || "org.gdgociter.aurix",
  appName: process.env.AURIX_APP_NAME?.trim() || "AURIX",
  // Only holds a small "cannot reach the server" page. The real app is loaded from server.url.
  webDir: "www",
  backgroundColor: "#0a0f1f",
  server: {
    url: site.origin,
    cleartext: site.protocol === "http:",
    // Links to other sites (a team's GitHub, for example) open in the phone's own browser.
    allowNavigation: [site.hostname],
    errorPath: "index.html",
  },
  android: {
    // Release builds cannot be inspected from a computer.
    webContentsDebuggingEnabled: false,
    allowMixedContent: false,
  },
  ios: {
    // The site already keeps clear of the notch and the home bar with its own padding.
    contentInset: "never",
    backgroundColor: "#0a0f1f",
  },
  plugins: {
    // Google blocks sign-in inside an embedded web view, so the app signs in with the phone's own Google dialog
    // and hands the result to the website. "skipNativeAuth" lets the website's own Firebase code finish the sign-in.
    FirebaseAuthentication: {
      skipNativeAuth: true,
      providers: ["google.com"],
    },
    SystemBars: {
      insetsHandling: "native",
      initialViewportFitValueHint: "cover",
      style: "DARK",
    },
  },
  experimental: {
    ios: {
      spm: {
        swiftToolsVersion: "6.1",
        // keep only the Google part of the sign-in plugin (the Facebook part is not used)
        packageTraits: { "@capacitor-firebase/authentication": ["Google"] },
        packageOptions: { "@capacitor-firebase/authentication": { symlink: true } },
      },
    },
  },
};

export default config;
