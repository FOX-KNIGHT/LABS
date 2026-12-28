import type { NextConfig } from "next";

const config: NextConfig = {
  // A separate dist dir lets two dev servers run side by side (NEXT_DIST_DIR=.next-alt next dev -p 3001).
  distDir: process.env.NEXT_DIST_DIR || ".next",
  reactStrictMode: true,
  // Only the Docker image (see Dockerfile) needs the self-contained server build. Vercel builds without it.
  ...(process.env.AURIX_STANDALONE === "1" ? { output: "standalone" as const } : {}),
  serverExternalPackages: ["firebase-admin"],
  images: { unoptimized: true },
  devIndicators: false,
  poweredByHeader: false,
  // tells the saved guides which version of the app they were saved from
  env: { NEXT_PUBLIC_BUILD_ID: (process.env.VERCEL_GIT_COMMIT_SHA ?? new Date().toISOString().slice(0, 16)).slice(0, 16) },
  async headers() {
    return [
      {
        // The service worker must never be served from a cache, or an old copy would keep running on phones.
        source: "/sw.js",
        headers: [
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
          { key: "Service-Worker-Allowed", value: "/" },
        ],
      },
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          // No camera permission is needed after removing photo scanning; microphone allowed same-origin for optional web voice input.
          { key: "Permissions-Policy", value: "camera=(), microphone=(self), geolocation=(), payment=(), usb=()" },
        ],
      },
    ];
  },
};

export default config;
