import type { ReactNode } from "react";
import { Download, Smartphone } from "lucide-react";
import { PublicShell } from "@/components/shell";
import { InstallApp } from "@/components/pwa";
import { ButtonLink, Notice, Panel } from "@/components/ui";
import { androidApkUrl, iphoneAppUrl } from "@/lib/env";

export const metadata = { title: "Get the app" };

function Steps({ children }: { children: ReactNode }) {
  return <ol className="mt-4 list-decimal space-y-2.5 pl-5 text-sm leading-relaxed text-soft marker:font-medium marker:text-blue-t">{children}</ol>;
}

export default function GetTheAppPage() {
  const testFlight = !!iphoneAppUrl && /(^|\.)testflight\.apple\.com$/i.test(new URL(iphoneAppUrl).hostname);
  return (
    <PublicShell>
      <div className="cad-grid mx-auto max-w-3xl rounded-xl border border-line/70 px-4 py-10 sm:px-6 sm:py-16">
        <h1 className="text-4xl sm:text-5xl">Get the app</h1>
        <p className="mt-3 max-w-xl text-lg leading-relaxed text-soft">Open the same AURIX workspace on your phone so your team, scans, and wiring plans stay in sync.</p>

        <div className="mt-10 grid gap-5">
          <Panel accent="green">
            <h2 className="flex items-center gap-2.5 font-sans text-xl font-bold text-fg">
              <Smartphone aria-hidden className="h-5 w-5 text-green-t" />
              Android
            </h2>
            {androidApkUrl ? (
              <>
                <div className="mt-4">
                  <ButtonLink href={androidApkUrl} rel="noopener noreferrer">
                    <Download aria-hidden className="h-4 w-4" />
                    Download for Android
                  </ButtonLink>
                </div>
                <Steps>
                  <li>Tap Download. Android may warn about unknown apps. Choose Download anyway because this build comes straight from GDGoC ITER.</li>
                  <li>Open the APK once downloaded, permit browser installation if asked, and complete the install.</li>
                  <li>Open AURIX and sign in with Google.</li>
                </Steps>
                <p className="mt-4 text-sm leading-relaxed text-muted">Workshop updates load inside the app automatically. Only re-download when organisers announce a new build.</p>
              </>
            ) : (
              <Notice tone="blue" title="The Android build is not published yet" className="mt-4">
                Until organisers post the link, add AURIX to your home screen from the browser steps below.
              </Notice>
            )}
          </Panel>

          <Panel accent="blue">
            <h2 className="flex items-center gap-2.5 font-sans text-xl font-bold text-fg">
              <Smartphone aria-hidden className="h-5 w-5 text-blue-t" />
              iPhone
            </h2>
            {iphoneAppUrl ? (
              <>
                <div className="mt-4">
                  <ButtonLink href={iphoneAppUrl} rel="noopener noreferrer">
                    <Download aria-hidden className="h-4 w-4" />
                    {testFlight ? "Open in TestFlight" : "Open in the App Store"}
                  </ButtonLink>
                </div>
                {testFlight ? (
                  <Steps>
                    <li>Install TestFlight from the App Store first.</li>
                    <li>Return here on your iPhone, tap Open in TestFlight, and accept the invite.</li>
                    <li>Install AURIX and sign in with your college Google account.</li>
                  </Steps>
                ) : (
                  <Steps>
                    <li>Open the store link above on your iPhone.</li>
                    <li>Install the app and sign in with Google.</li>
                  </Steps>
                )}
              </>
            ) : (
              <Notice tone="blue" title="The iPhone build is not published yet" className="mt-4">
                Until organisers share the link, open AURIX in Safari and add it to your home screen below.
              </Notice>
            )}
          </Panel>

          <Panel>
            <h2 className="font-sans text-xl font-bold text-fg">Add to your home screen directly</h2>
            <p className="mt-1 text-sm leading-relaxed text-muted">Works on any phone browser and keeps saved 3D component guides available offline.</p>
            <div className="mt-4">
              <InstallApp />
            </div>
          </Panel>
        </div>
      </div>
    </PublicShell>
  );
}
