import type { MetadataRoute } from "next";

// Makes the site installable: "Install app" on Android (Chrome) and "Add to Home Screen" on iPhone (Safari).
// The app opens on the Workzone scanner, because that is what people use it for.
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "AURIX by GDGoC ITER",
    short_name: "AURIX",
    description: "Scan a lab part to see what it is, how to use it, why we use it and what to build with it. Teams, kits, submissions and mentors in one app.",
    start_url: "/w/iot/workzone?source=app",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#f4f7fd",
    theme_color: "#0a0f1f",
    lang: "en-IN",
    categories: ["education", "productivity"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Scan a part", short_name: "Scan", url: "/w/iot/workzone?source=shortcut", icons: [{ src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" }] },
      { name: "My team and kit", short_name: "Team", url: "/w/iot/team?tab=track&source=shortcut", icons: [{ src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" }] },
      { name: "Ask a mentor", short_name: "Doubts", url: "/w/iot/doubts?source=shortcut", icons: [{ src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" }] },
    ],
  };
}
