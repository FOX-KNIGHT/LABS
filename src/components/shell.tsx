// Page frames. Server components that read signed-in state and render navigation chrome.
import Link from "@/components/link";
import type { ReactNode } from "react";
import { contactEmail, isDemo } from "@/lib/env";
import { HOST_LEVEL_LABEL, type Capability, type HostLevel } from "@/lib/types";
import { can } from "@/lib/permissions";
import { HostNav, MemberBottomNav, MemberTopNav, MoreMenu, SignOutButton, ThemeToggle, type HostNavItem } from "./chrome";
import { CommandPalette } from "./command-palette";
import { OfflineStrip } from "./offline";
import { Avatar, Badge, cn } from "./ui";

function Logo({ which, h = 28 }: { which: "gdg" | "soa"; h?: number }) {
  const w = Math.round(which === "gdg" ? (h * 409) / 198 : (h * 171) / 198);
  const alt = which === "gdg" ? "GDGoC ITER" : "S'O'A University";
  return (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`/brand/${which}-dark.png`} alt={alt} width={w} height={h} className="logo-dark" />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`/brand/${which}-light.png`} alt={alt} width={w} height={h} className="logo-light" />
    </>
  );
}

/** Precision wordmark paired with the four GDGoC calibration bars. */
export function Wordmark({ href = "/", sub }: { href?: string; sub?: string }) {
  return (
    <Link href={href} className="group inline-flex items-center gap-3 whitespace-nowrap" aria-label="AURIX home">
      <span className="font-display text-xl font-bold tracking-[-0.02em] text-fg transition-opacity group-hover:opacity-85">AURIX</span>
      <span aria-hidden className="inline-flex items-center gap-0.5">
        <i className="h-2.5 w-1 bg-blue" />
        <i className="h-2.5 w-1 bg-red" />
        <i className="h-2.5 w-1 bg-yellow" />
        <i className="h-2.5 w-1 bg-green" />
      </span>
      {sub ? <span className="hidden rounded border border-line bg-paper-3 px-2 py-0.5 text-xs font-medium text-muted sm:inline lg:hidden">{sub}</span> : null}
    </Link>
  );
}

function Partners() {
  return (
    <div className="hidden items-center gap-3 md:flex">
      <Logo which="gdg" h={34} />
      <span aria-hidden className="h-6 w-px bg-line" />
      <Logo which="soa" h={34} />
    </div>
  );
}

function Footer({ about = false }: { about?: boolean }) {
  const link = "font-medium text-blue-t underline-offset-4 hover:underline";
  return (
    <footer className="mt-24 border-t border-line py-10 text-sm text-muted">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-6 px-4 sm:px-8">
        <div className="flex items-center gap-5">
          <Logo which="gdg" h={30} />
          <Logo which="soa" h={30} />
        </div>
        <div className="space-y-2 sm:text-right">
          <p>
            AURIX by GDGoC ITER, S&apos;O&apos;A University.
            {contactEmail ? (
              <>
                {" "}
                Questions?{" "}
                <a className={link} href={`mailto:${contactEmail}`}>
                  {contactEmail}
                </a>
              </>
            ) : null}
          </p>
          <p className="flex flex-wrap gap-x-5 gap-y-1 sm:justify-end">
            {about ? (
              <>
                <Link className={link} href="/w/iot/about">
                  About AURIX
                </Link>
                <Link className={link} href="/w/iot/account">
                  Your account
                </Link>
              </>
            ) : null}
            <Link className={link} href="/sih-27">
              SIH&apos;27 plan
            </Link>
            <Link className={link} href="/app">
              Get the app
            </Link>
            <Link className={link} href="/privacy">
              Privacy
            </Link>
            <Link className={link} href="/terms">
              Terms
            </Link>
          </p>
        </div>
      </div>
    </footer>
  );
}

function DemoRibbon() {
  if (!isDemo) return null;
  return (
    <div className="border-b border-yellow/30 bg-yellow/10 px-4 py-1.5 text-center text-xs font-medium text-soft">
      <span className="font-medium text-yellow-t">Demo mode</span>
      <span className="ml-2 text-muted">Sample data only</span>
      <Link href="/signin" className="ml-3 inline-flex items-center whitespace-nowrap rounded border border-line bg-paper-2 px-2 py-0.5 text-xs font-medium text-fg transition-colors hover:border-blue/50 hover:text-blue-t">
        Switch person
      </Link>
    </div>
  );
}

/** Public landing, sign-in, join and legal shell. */
export function PublicShell({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <DemoRibbon />
      <div className="gbar" />
      <header className="bar sticky top-[env(safe-area-inset-top)] z-20 border-b border-line">
        <div className="mx-auto flex h-16 w-full max-w-7xl items-center justify-between gap-2 px-4 sm:gap-4 sm:px-8">
          <Wordmark />
          <div className="flex shrink-0 items-center gap-2 sm:gap-2.5">
            <Partners />
            <Link href="/sih-27" className="hidden h-9 shrink-0 items-center whitespace-nowrap rounded-lg border border-line bg-paper-2 px-3 text-sm font-medium text-fg transition-colors hover:border-blue/50 hover:bg-paper-3 hover:text-blue-t sm:inline-flex">
              SIH&apos;27 plan
            </Link>
            <CommandPalette scope="public" />
            {right}
            <ThemeToggle />
          </div>
        </div>
      </header>
      <main id="main" className="mx-auto w-full max-w-7xl flex-1 px-4 sm:px-8">
        {children}
      </main>
      <Footer />
    </div>
  );
}

/** Authenticated member workspace shell. */
export function MemberShell({ children, name, teamName, doubtBadge, laptopScan = false }: { children: ReactNode; name: string; teamName: string | null; doubtBadge: number; laptopScan?: boolean }) {
  return (
    <div className="flex min-h-dvh flex-col" data-laptop-scan={laptopScan ? "1" : undefined}>
      <DemoRibbon />
      <div className="gbar" />
      <header className="bar sticky top-[env(safe-area-inset-top)] z-20 border-b border-line">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-2 px-4 sm:gap-3 sm:px-6 xl:px-8">
          <div className="flex min-w-0 flex-1 items-center gap-2.5 xl:gap-4">
            <Wordmark href="/w/iot" sub="IoT Lab" />
            <MemberTopNav doubtBadge={doubtBadge} />
          </div>
          <div className="flex shrink-0 items-center gap-1.5 xl:gap-2">
            <CommandPalette scope="member" />
            <Link href="/w/iot/account" className="hidden shrink-0 items-center gap-2 rounded-lg p-1 text-right text-sm leading-tight transition-colors hover:bg-paper-3 lg:inline-flex" title={`${name}${teamName ? ` (${teamName})` : ""} — Your account`} aria-label="Your account">
              <Avatar name={name} size={32} />
            </Link>
            <ThemeToggle className="max-lg:hidden shrink-0" />
            <SignOutButton className="max-lg:hidden shrink-0" collapse="2xl" />
            <MoreMenu name={name} teamName={teamName} />
          </div>
        </div>
      </header>
      <OfflineStrip />
      <main id="main" className="pb-nav mx-auto w-full max-w-7xl flex-1 px-4 pt-6 sm:px-8 sm:pt-10 lg:pb-0">
        {children}
      </main>
      <div className="hidden lg:block">
        <Footer about />
      </div>
      <MemberBottomNav doubtBadge={doubtBadge} />
    </div>
  );
}

const HOST_PAGES: { href: string; label: string; icon: string; group: "Live lab" | "Review & scoring" | "Event & admin"; caps: Capability[] }[] = [
  { href: "/host", label: "Overview", icon: "overview", group: "Live lab", caps: [] },
  { href: "/host/desk", label: "Parts desk", icon: "desk", group: "Live lab", caps: ["issue.manage", "stock.view"] },
  { href: "/host/attendance", label: "Attendance", icon: "attendance", group: "Live lab", caps: ["attendance.mark"] },
  { href: "/host/teams", label: "Teams", icon: "teams", group: "Live lab", caps: ["teams.view"] },
  { href: "/host/doubts", label: "Doubts", icon: "doubts", group: "Review & scoring", caps: ["doubts.manage"] },
  { href: "/host/submissions", label: "Submissions", icon: "submissions", group: "Review & scoring", caps: ["submissions.review"] },
  { href: "/host/scores", label: "Scoring", icon: "scores", group: "Review & scoring", caps: ["scoring.manage"] },
  { href: "/host/announcements", label: "Announcements", icon: "announcements", group: "Review & scoring", caps: ["announcements.manage"] },
  { href: "/host/tracks", label: "Tracks and event", icon: "tracks", group: "Event & admin", caps: ["tracks.manage"] },
  { href: "/host/reports", label: "Reports", icon: "reports", group: "Event & admin", caps: ["reports.view"] },
  { href: "/host/activity", label: "Activity log", icon: "activity", group: "Event & admin", caps: ["activity.view"] },
  { href: "/host/hosts", label: "Hosts and codes", icon: "hosts", group: "Event & admin", caps: ["hosts.manage"] },
  { href: "/host/account", label: "My profile", icon: "account", group: "Event & admin", caps: [] },
  { href: "/sih-27", label: "SIH'27 plan", icon: "sih27", group: "Event & admin", caps: [] },
];

export function hostNavItems(level: HostLevel, badges: Record<string, number> = {}): HostNavItem[] {
  return HOST_PAGES.filter((p) => p.caps.length === 0 || p.caps.some((c) => can(level, c))).map((p) => ({ href: p.href, label: p.label, icon: p.icon, group: p.group, badge: badges[p.icon] }));
}

export function HostShell({ children, name, level, badges }: { children: ReactNode; name: string; level: HostLevel; badges: Record<string, number> }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <DemoRibbon />
      <div className="gbar" />
      <header className="bar sticky top-[env(safe-area-inset-top)] z-20 border-b border-line">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-2.5 px-4 sm:px-8">
          <div className="flex min-w-0 items-center gap-4">
            <Wordmark href="/host" />
            <Badge tone="yellow" className="hidden shrink-0 sm:inline-flex">
              Host console
            </Badge>
          </div>
          <div className="flex shrink-0 items-center gap-2 sm:gap-2.5">
            <CommandPalette scope="host" />
            <Link href="/host/account" className="hidden items-center gap-2.5 rounded-lg p-1 transition-colors hover:bg-paper-3 sm:inline-flex" title="Edit host profile">
              <Avatar name={name} size={34} />
              <span className="text-right text-sm leading-tight">
                <span className="block font-medium text-fg">{name}</span>
                <span className="block text-xs text-muted">{HOST_LEVEL_LABEL[level]}</span>
              </span>
            </Link>
            <ThemeToggle />
            <SignOutButton />
          </div>
        </div>
      </header>
      <div className={cn("mx-auto grid w-full max-w-7xl flex-1 grid-cols-[minmax(0,1fr)] gap-6 px-4 py-6 sm:px-8", "lg:grid-cols-[220px_minmax(0,1fr)]")}>
        <aside className="min-w-0 lg:sticky lg:top-6 lg:self-start">
          <HostNav items={hostNavItems(level, badges)} />
        </aside>
        <main id="main" className="min-w-0 pb-10">
          {children}
        </main>
      </div>
    </div>
  );
}
