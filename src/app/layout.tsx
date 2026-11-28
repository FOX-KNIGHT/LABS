import type { Metadata, Viewport } from "next";
import "./fonts/satoshi.css";
import "@fontsource/ibm-plex-sans/400.css";
import "@fontsource/ibm-plex-sans/500.css";
import "@fontsource/ibm-plex-sans/700.css";
import "@fontsource-variable/jetbrains-mono/wght.css";
import "./globals.css";
import { PwaRegister } from "@/components/pwa";

export const metadata: Metadata = {
  title: { default: "AURIX by GDGoC ITER", template: "%s · AURIX" },
  description: "AURIX is the GDGoC ITER initiative that runs hands-on events first inside the club, then with college students. Start with the IoT Workshop.",
  applicationName: "AURIX",
  // installed on an iPhone: full screen, with its own name and icon
  appleWebApp: { capable: true, title: "AURIX", statusBarStyle: "black-translucent" },
  formatDetection: { telephone: false },
  icons: {
    icon: [{ url: "/icons/icon-32.png", sizes: "32x32", type: "image/png" }],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
};

export const viewport: Viewport = { themeColor: "#141824", width: "device-width", initialScale: 1, viewportFit: "cover" };

// Dark anodized workbench is the default. Saved theme applies before first paint so there is no flash.
const themeScript = `try{var t=localStorage.getItem('aurix-theme');if(t==='light'||t==='dark'){document.documentElement.dataset.theme=t}}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-theme="dark" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>
        {children}
        <PwaRegister />
      </body>
    </html>
  );
}
