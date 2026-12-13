import Link from "@/components/link";
import { Boxes, Cpu, Search, X } from "lucide-react";
import { requireMember } from "@/lib/auth/session";
import { scansLeft } from "@/lib/domain/scans";
import { aiProvider } from "@/lib/env";
import { db, getSettings } from "@/lib/store";
import { requiredKit } from "@/lib/domain/kits";
import { PARTS, CATEGORY_LABEL, searchParts } from "@/content/parts";
import { tracksUsing } from "@/content/tracks";
import type { PartGuide } from "@/content/part-types";
import { InstallApp } from "@/components/pwa";
import { SaveOffline } from "@/components/offline";
import { TouchOnly } from "@/components/device";
import { Scanner } from "@/components/scanner";
import { Collapsible } from "@/components/collapsible";
import { PartCard } from "@/components/part-thumb";
import { ResistorTool } from "@/components/studio/resistor-tool";
import { Empty, PageTitle, SectionTitle, cn } from "@/components/ui";

export const metadata = { title: "Workzone" };
export const dynamic = "force-dynamic";

/** Your kit on a phone is a row you swipe through; from tablet width it is a grid. */
const KIT_ROW = "-mx-4 flex snap-x scroll-px-4 gap-3 overflow-x-auto px-4 pb-8 sm:mx-0 sm:grid sm:grid-cols-3 sm:overflow-visible sm:px-0 sm:pb-0 lg:grid-cols-4";
const GRID = "grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4";

export default async function WorkzonePage({ searchParams }: { searchParams: Promise<{ q?: string; cat?: string }> }) {
  const { team, member } = await requireMember();
  const sp = await searchParams;
  const q = (sp.q ?? "").trim().slice(0, 60);
  const cat = Object.keys(CATEGORY_LABEL).includes(sp.cat ?? "") ? (sp.cat as PartGuide["category"]) : null;
  const settings = await getSettings(await db());
  const provider = aiProvider();
  const scanner = !settings.scannerOn || provider === "off" ? "off" : provider === "mock" ? "demo" : "on";
  const left = scanner === "on" ? await scansLeft(await db(), member.email, settings.scanLimit) : null;

  const kit = team ? requiredKit(team) : null;
  const inKit = (p: PartGuide) => !!kit && (kit[p.id] ?? 0) > 0;
  const found = (q ? searchParts(q) : PARTS).filter((p) => !cat || p.category === cat).sort((a, b) => Number(inKit(b)) - Number(inKit(a)));
  const cats = Array.from(new Set(PARTS.map((p) => p.category)));
  const searching = !!(q || cat);
  const kitParts = searching ? [] : found.filter(inKit);
  const library = searching || kitParts.length === 0 ? found : found.filter((p) => !inKit(p));
  const href = (next: { q?: string; cat?: string | null }) => {
    const u = new URLSearchParams();
    const nq = next.q ?? q;
    const nc = next.cat === undefined ? cat : next.cat;
    if (nq) u.set("q", nq);
    if (nc) u.set("cat", nc);
    const s = u.toString();
    return `/w/iot/workzone${s ? `?${s}` : ""}#library`;
  };
  const card = (p: PartGuide, wrap?: string, badge = true) => {
    const tracks = tracksUsing(p.id);
    return (
      <li key={p.id} className={wrap}>
        <PartCard partId={p.id} name={p.name} tagline={p.tagline} inKit={badge && inKit(p)} note={tracks.length === 6 ? "All six tracks" : tracks.length > 0 ? `Track ${tracks.map((t) => t.id).join(", ")}` : "Shared lab item"} />
      </li>
    );
  };
  const pill = (on: boolean) =>
    cn(
      "plate shrink-0 rounded-full border px-3.5 py-2 text-sm font-medium transition-colors",
      on ? "border-accent bg-accent/15 text-blue-t" : "border-line bg-paper-2 text-muted hover:border-line-strong hover:text-fg",
    );

  return (
    <>
      <PageTitle
        title="Workzone"
        actions={
          <Link href={team?.trackId ? `/w/iot/workzone/bench?track=${team.trackId}` : "/w/iot/workzone/bench"} className="plate inline-flex h-10 items-center gap-2 whitespace-nowrap rounded-lg border border-accent bg-accent px-4 text-sm font-medium text-accent-ink transition-colors hover:bg-accent-hi">
            <Boxes aria-hidden className="h-4 w-4" />
            Open 3D system bench
          </Link>
        }
      >
        <span className="touch-only">Scan a part or connect multiple components on the 3D ESP32 bench to verify pins, bus sharing, and power headroom ({PARTS.length} lab parts).</span>
        <span className="fine-only">Pick a part for its 3D guide, or mount multiple components in 3D to check GPIO usability and power headroom ({PARTS.length} lab parts).</span>
      </PageTitle>

      <TouchOnly>
        <InstallApp variant="banner" />
      </TouchOnly>

      <div className="mb-8">
        <Collapsible title="Part identification scanner & IC matcher" hint={scanner === "on" ? "Camera + offline IC lookup" : "Offline IC lookup & photo upload"}>
          <Scanner state={scanner} left={left} />
        </Collapsible>
      </div>

      <div className="cad-grid plate ticks mb-8 flex flex-wrap items-center justify-between gap-4 rounded-[10px] border border-line border-t-2 border-t-blue p-4 sm:p-5">
        <div className="flex min-w-0 items-start gap-3.5">
          <span className="stage flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-line text-blue-t">
            <Cpu aria-hidden className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <h2 className="font-sans text-base font-bold text-fg">3D multi-component system bench</h2>
            <p className="mt-0.5 max-w-2xl text-sm text-muted">
              Assemble multiple sensors and actuators around a live 3D ESP32 board, click pins in 3D to connect jumper wires, and catch GPIO collisions, Wi-Fi ADC2 clashes, and 500 mA USB limits.
            </p>
          </div>
        </div>
        <Link
          href={team?.trackId ? `/w/iot/workzone/bench?track=${team.trackId}` : "/w/iot/workzone/bench"}
          className="plate inline-flex h-10 shrink-0 items-center gap-2 rounded-lg border border-blue/40 bg-blue/12 px-4 text-sm font-medium text-blue-t transition-colors hover:border-blue/60 hover:bg-blue/18"
        >
          Launch 3D bench
        </Link>
      </div>

      {kitParts.length > 0 ? (
        <section aria-labelledby="kit-title" className="mt-10 first:mt-0">
          <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 id="kit-title" className="text-xl sm:text-2xl">
                Your kit
              </h2>
              <p className="mt-1 text-sm text-muted">The parts your team builds with. Open one for its 3D guide, or test the full kit together.</p>
            </div>
            <Link href={team?.trackId ? `/w/iot/workzone/bench?track=${team.trackId}` : "/w/iot/workzone/bench"} className="text-sm font-medium text-blue-t hover:underline">
              Open kit in usability bench
            </Link>
          </div>
          <ul className={KIT_ROW}>{kitParts.map((p) => card(p, "w-40 shrink-0 snap-start sm:w-auto", false))}</ul>
        </section>
      ) : null}

      <section id="library" aria-labelledby="library-title" className="mt-12 scroll-mt-20">
        <h2 id="library-title" className="sr-only">
          Part library
        </h2>
        <Collapsible title={searching ? "Search results" : kitParts.length > 0 ? "Other parts in the lab" : "All parts"} hint={`${library.length} ${library.length === 1 ? "part" : "parts"}`} forceOpen={searching}>
          <form action="/w/iot/workzone" method="get" className="mb-4 flex gap-2" role="search">
            {cat ? <input type="hidden" name="cat" value={cat} /> : null}
            <label className="sr-only" htmlFor="part-search">Search parts</label>
            <div className="relative flex-1">
              <Search aria-hidden className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
              <input id="part-search" name="q" defaultValue={q} placeholder="Search, for example ultrasonic or servo" className={cn("field rounded-full pl-10", q && "pr-10")} />
              {q ? (
                <Link href={href({ q: "" })} aria-label="Clear search" title="Clear search" className="absolute right-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-muted transition hover:bg-fg/8 hover:text-fg">
                  <X aria-hidden className="h-4 w-4" />
                </Link>
              ) : null}
            </div>
            <button type="submit" className="h-11 cursor-pointer rounded-full bg-blue/12 px-5 font-bold text-blue-t transition hover:bg-blue/20">Search</button>
          </form>
          <div className="-mx-4 mb-5 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 sm:pb-0">
            <Link href={href({ cat: null })} className={pill(!cat)}>All</Link>
            {cats.map((c) => (
              <Link key={c} href={href({ cat: c })} className={pill(cat === c)}>{CATEGORY_LABEL[c]}</Link>
            ))}
          </div>
          {library.length === 0 ? (
            <Empty title="No part matches that" action={<Link href="/w/iot/workzone#library" className="font-bold text-blue-t hover:underline">Show all parts</Link>}>Try a shorter word, such as servo, distance or display.</Empty>
          ) : (
            <ul className={GRID}>{library.map((p) => card(p))}</ul>
          )}
        </Collapsible>
      </section>

      <section id="lab-tools" aria-labelledby="lab-tools-title" className="mt-12 scroll-mt-20">
        <SectionTitle id="lab-tools-title" title="Hardware lab tools">
          Verify 4-band resistor color stripes and check 5 V sensor to 3.3 V ESP32 divider ratios offline.
        </SectionTitle>
        <div className="bento-bay p-4 sm:p-5">
          <ResistorTool />
        </div>
        <div className="bento-bay plate mt-4 flex flex-wrap items-center justify-between gap-3 p-4">
          <div className="min-w-0">
            <p className="text-xs font-medium text-blue-t">SIH&apos;27 plan</p>
            <p className="mt-0.5 text-sm font-medium text-fg">Explore the Tier 0-3 shared platform, ADS1115 bus, battery sleep math, and 8 SIH 2027 hardware projects</p>
          </div>
          <Link href="/sih-27?tab=platform" className="chip hover:border-blue/60 hover:text-blue-t">
            Open SIH&apos;27 plan
          </Link>
        </div>
      </section>

      <section aria-label="Offline" className="mt-12">
        <SaveOffline trackId={team?.trackId ?? null} />
      </section>
    </>
  );
}
