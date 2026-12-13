"use client";

import {
  Activity,
  Boxes,
  ClipboardList,
  Compass,
  FileDown,
  House,
  Info,
  Inbox,
  LoaderCircle,
  LogOut,
  Megaphone,
  MessageCircleQuestion,
  Moon,
  Package,
  Route,
  ScanLine,
  Send,
  ShieldCheck,
  SlidersHorizontal,
  Sun,
  Trophy,
  UserCheck,
  UserRound,
  Users,
  X,
  type LucideIcon,
} from "lucide-react";
import Link from "@/components/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { isNativeApp, nativeGoogleSignOut } from "@/lib/client/native";
import { cn } from "./styles";
import { Avatar } from "./ui";

export function ThemeToggle({ className }: { className?: string }) {
  return (
    <button
      type="button"
      aria-label="Toggle theme"
      title="Switch theme"
      className={cn("inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-lg border border-line bg-paper-2 text-soft transition-colors hover:border-line-strong hover:bg-paper-3 hover:text-fg", className)}
      onClick={switchTheme}
    >
      <Sun aria-hidden className="when-dark h-[18px] w-[18px]" />
      <Moon aria-hidden className="when-light h-[18px] w-[18px]" />
    </button>
  );
}

function switchTheme() {
  const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  document.documentElement.dataset.theme = next;
  try {
    localStorage.setItem("aurix-theme", next);
  } catch {
    /* private browsing still switches theme for this session */
  }
}

async function signOut(): Promise<boolean> {
  try {
    const results = await Promise.all([
      fetch("/api/session", { method: "DELETE", credentials: "same-origin", cache: "no-store" }),
      fetch("/api/demo/signin", { method: "DELETE", credentials: "same-origin", cache: "no-store" }),
    ]);
    if (isNativeApp()) await nativeGoogleSignOut();
    if (results.some((r) => !r.ok)) return false;
    window.location.assign("/signin?signedout=1");
    return true;
  } catch {
    return false;
  }
}

export function SignOutButton({ className, label = "Sign out", collapse = "sm" }: { className?: string; label?: string; collapse?: "sm" | "xl" | "2xl" }) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  return (
    <button
      type="button"
      disabled={busy}
      title={failed ? "Could not sign out, try again" : label}
      aria-label={label}
      className={cn(
        "inline-flex h-10 cursor-pointer items-center gap-2 whitespace-nowrap rounded-lg border bg-paper-2 px-3.5 text-sm font-medium transition-colors hover:bg-paper-3 disabled:opacity-50",
        failed ? "border-red/60 text-red-t" : "border-line text-soft hover:border-line-strong hover:text-fg",
        className,
      )}
      onClick={async () => {
        setBusy(true);
        setFailed(false);
        const ok = await signOut();
        if (!ok) {
          setBusy(false);
          setFailed(true);
        }
      }}
    >
      {busy ? <LoaderCircle aria-hidden className="h-4 w-4 animate-spin" /> : <LogOut aria-hidden className="h-4 w-4" />}
      <span className={collapse === "2xl" ? "max-2xl:sr-only" : collapse === "xl" ? "max-xl:sr-only" : "max-sm:sr-only"}>{busy ? "Signing out" : failed ? "Retry" : label}</span>
    </button>
  );
}

// ───────────── member navigation ─────────────
interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
}

const BASE = "/w/iot";
const HOME: NavItem = { href: BASE, label: "Home", icon: House };
const TEAM: NavItem = { href: `${BASE}/team`, label: "Team", icon: Users };
const PATH: NavItem = { href: `${BASE}/path`, label: "Path", icon: Route };
const WORKZONE: NavItem = { href: `${BASE}/workzone`, label: "Workzone", icon: ScanLine };
const SUBMIT: NavItem = { href: `${BASE}/submission`, label: "Submit", icon: Send };
const DOUBTS: NavItem = { href: `${BASE}/doubts`, label: "Doubts", icon: MessageCircleQuestion };
const PROGRESS: NavItem = { href: `${BASE}/progress`, label: "Progress", icon: Trophy };
const SIH27: NavItem = { href: "/sih-27", label: "SIH'27 plan", icon: Compass };
const ABOUT: NavItem = { href: `${BASE}/about`, label: "About", icon: Info };
const ACCOUNT: NavItem = { href: `${BASE}/account`, label: "Your account", icon: UserRound };

const LAPTOP_ITEMS = [HOME, TEAM, PATH, WORKZONE, SUBMIT, DOUBTS, PROGRESS, SIH27];
const PHONE_ITEMS = [HOME, PATH, WORKZONE, SUBMIT, DOUBTS];
const MENU_ITEMS = [SIH27, TEAM, PROGRESS, ABOUT, ACCOUNT];

function isActive(path: string, href: string): boolean {
  return href === BASE ? path === BASE : path === href || path.startsWith(`${href}/`);
}

const isDoubts = (it: NavItem) => it.href === DOUBTS.href;

/** Top member navigation bar on laptops and desktops. */
export function MemberTopNav({ doubtBadge }: { doubtBadge?: number }) {
  const path = usePathname();
  return (
    <nav aria-label="Workshop" className="plate hidden max-w-full min-w-0 items-center gap-0.5 overflow-x-auto rounded-[10px] border border-line bg-paper-3 p-1 lg:flex">
      {LAPTOP_ITEMS.map((it) => {
        const on = isActive(path, it.href);
        return (
          <Link
            key={it.href}
            href={it.href}
            aria-current={on ? "page" : undefined}
            className={cn(
              "relative flex h-8 shrink-0 items-center gap-1 whitespace-nowrap rounded-md px-1.5 text-xs font-medium transition-colors xl:gap-1.5 xl:px-2.5 xl:text-sm",
              on ? "plate border border-line-strong bg-paper text-fg" : "border border-transparent text-muted hover:bg-paper-2 hover:text-fg",
            )}
          >
            {it.href === WORKZONE.href ? <Boxes aria-hidden className={cn("h-3.5 w-3.5 xl:h-4 xl:w-4", on && "text-blue-t")} /> : <it.icon aria-hidden className={cn("h-3.5 w-3.5 xl:h-4 xl:w-4", on && "text-blue-t")} />}
            {it.href === SIH27.href ? (
              <>
                <span className="xl:hidden">SIH&apos;27</span>
                <span className="hidden xl:inline">{it.label}</span>
              </>
            ) : (
              it.label
            )}
            {isDoubts(it) && doubtBadge ? <span className="rounded bg-yellow px-1.5 text-xs font-bold text-dark-ink tabular-nums">{doubtBadge}</span> : null}
          </Link>
        );
      })}
    </nav>
  );
}

/** Bottom member navigation bar on phones. */
export function MemberBottomNav({ doubtBadge }: { doubtBadge?: number }) {
  const path = usePathname();
  return (
    <nav aria-label="Workshop" className="bar fixed inset-x-0 bottom-0 z-30 border-t border-line pb-[env(safe-area-inset-bottom)] lg:hidden">
      <ul className="mx-auto grid max-w-lg grid-cols-5 items-end px-1">
        {PHONE_ITEMS.map((it) => {
          const active = isActive(path, it.href);
          const centre = it.href === WORKZONE.href;
          return (
            <li key={it.href}>
              <Link href={it.href} aria-current={active ? "page" : undefined} className="flex min-h-16 flex-col items-center justify-end gap-1 pb-2 text-[11px] font-medium">
                {centre ? (
                  <span className={cn("-mt-6 flex h-12 w-12 items-center justify-center rounded-xl border border-accent-hi bg-accent text-accent-ink ring-4 ring-paper transition-colors")}>
                    <ScanLine aria-hidden className="touch-only h-6 w-6" />
                    <Boxes aria-hidden className="fine-only h-6 w-6" />
                  </span>
                ) : (
                  <it.icon aria-hidden className={cn("h-[20px] w-[20px] transition-colors", active ? "text-blue-t" : "text-muted")} />
                )}
                <span className={cn("relative flex items-center gap-1 whitespace-nowrap", active ? "text-fg" : "text-muted")}>
                  {it.label}
                  {isDoubts(it) && doubtBadge ? <span className="absolute -right-3 -top-4 rounded bg-yellow px-1.5 text-[10px] font-bold text-dark-ink tabular-nums">{doubtBadge}</span> : null}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** Mobile overflow menu sheet for secondary routes and theme switch. */
export function MoreMenu({ name, teamName }: { name: string; teamName: string | null }) {
  const ref = useRef<HTMLDialogElement>(null);
  const path = usePathname();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (ref.current?.open) ref.current.close();
  }, [path]);
  const row = "flex min-h-12 w-full cursor-pointer items-center gap-3.5 whitespace-nowrap rounded-lg px-3 text-left text-[15px] font-medium transition-colors hover:bg-paper-3 active:bg-paper-3";
  return (
    <div className="lg:hidden">
      <button type="button" aria-haspopup="dialog" aria-label="Open menu" onClick={() => ref.current?.showModal()} className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-full">
        <Avatar name={name} size={36} />
      </button>
      <dialog
        ref={ref}
        className="sheet"
        aria-label="Menu"
        onClick={(e) => {
          if (e.target === e.currentTarget) e.currentTarget.close();
        }}
      >
        <div className="rounded-t-2xl border border-b-0 border-line bg-paper-2 px-4 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-3 shadow-pop">
          <div aria-hidden className="mx-auto mb-3 h-1 w-10 rounded-full bg-rule-2" />
          <div className="flex items-center gap-3 px-1 pb-3">
            <Avatar name={name} size={42} />
            <p className="min-w-0 flex-1 leading-tight">
              <span className="block truncate text-base font-medium text-fg">{name}</span>
              <span className="block truncate text-sm text-muted">{teamName ?? "No team yet"}</span>
            </p>
            <button type="button" aria-label="Close menu" onClick={() => ref.current?.close()} className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-lg text-muted hover:bg-paper-3 hover:text-fg">
              <X aria-hidden className="h-5 w-5" />
            </button>
          </div>
          <ul className="space-y-0.5 border-t border-line pt-2">
            {MENU_ITEMS.map((it) => {
              const on = isActive(path, it.href);
              return (
                <li key={it.href}>
                  <Link href={it.href} aria-current={on ? "page" : undefined} className={cn(row, on && "bg-accent/15 text-blue-t")}>
                    <it.icon aria-hidden className="h-5 w-5 text-blue-t" />
                    {it.label}
                  </Link>
                </li>
              );
            })}
            <li>
              <button type="button" className={row} onClick={switchTheme}>
                <Sun aria-hidden className="when-dark h-5 w-5 text-blue-t" />
                <Moon aria-hidden className="when-light h-5 w-5 text-blue-t" />
                <span className="when-dark whitespace-nowrap">Light theme</span>
                <span className="when-light whitespace-nowrap">Dark theme</span>
              </button>
            </li>
            <li>
              <button
                type="button"
                disabled={busy}
                className={cn(row, "text-red-t disabled:opacity-50")}
                onClick={async () => {
                  setBusy(true);
                  setFailed(false);
                  if (!(await signOut())) {
                    setBusy(false);
                    setFailed(true);
                  }
                }}
              >
                {busy ? <LoaderCircle aria-hidden className="h-5 w-5 animate-spin" /> : <LogOut aria-hidden className="h-5 w-5" />}
                {busy ? "Signing out" : failed ? "Retry sign out" : "Sign out"}
              </button>
            </li>
          </ul>
          <p className="mt-3 px-3 text-xs text-muted">AURIX by GDGoC ITER, S&apos;O&apos;A University</p>
        </div>
      </dialog>
    </div>
  );
}

// ───────────── host navigation ─────────────
export interface HostNavItem {
  href: string;
  label: string;
  icon: string;
  group?: string;
  badge?: number;
}

const HOST_ICONS: Record<string, LucideIcon> = {
  overview: House,
  desk: Package,
  attendance: UserCheck,
  teams: Users,
  tracks: SlidersHorizontal,
  doubts: Inbox,
  submissions: ClipboardList,
  announcements: Megaphone,
  scores: Trophy,
  reports: FileDown,
  activity: Activity,
  hosts: ShieldCheck,
  account: UserRound,
  sih27: Compass,
};

export function HostNav({ items }: { items: HostNavItem[] }) {
  const path = usePathname();
  const link = (it: HostNavItem) => {
    const Icon = HOST_ICONS[it.icon] ?? House;
    const active = it.href === "/host" ? path === "/host" : path === it.href || path.startsWith(`${it.href}/`);
    return (
      <Link
        key={it.href}
        href={it.href}
        aria-current={active ? "page" : undefined}
        className={cn(
          "flex h-9 shrink-0 items-center gap-2.5 whitespace-nowrap rounded-lg px-3 text-sm font-medium transition-colors",
          active ? "plate border border-line-strong bg-paper-2 text-fg" : "border border-transparent text-muted hover:bg-paper-2/70 hover:text-fg",
        )}
      >
        <Icon aria-hidden className={cn("h-4 w-4", active && "text-blue-t")} />
        <span className="whitespace-nowrap">{it.label}</span>
        {it.badge ? <span className="ml-auto rounded bg-yellow px-1.5 text-xs font-bold tabular-nums text-dark-ink">{it.badge}</span> : null}
      </Link>
    );
  };
  const groups = Array.from(new Set(items.map((i) => i.group ?? "")));
  return (
    <nav aria-label="Host console">
      <div className="flex gap-1 overflow-x-auto pb-1 lg:hidden">{items.map(link)}</div>
      <div className="hidden space-y-5 lg:block">
        {groups.map((g) => (
          <div key={g || "all"}>
            {g ? <p className="mb-1.5 px-3 text-xs font-medium text-muted">{g}</p> : null}
            <div className="space-y-0.5">{items.filter((i) => (i.group ?? "") === g).map(link)}</div>
          </div>
        ))}
      </div>
    </nav>
  );
}
