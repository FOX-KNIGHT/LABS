import Link from "@/components/link";
import { redirect } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { PART_SHORT, type PartId } from "@/content/part-types";
import { heroPart } from "@/content/hero";
import { MILESTONES, WEEKS, currentWeek, fmtDate } from "@/content/schedule";
import { FAMILIES, TRACKS } from "@/content/tracks";
import { getIdentity } from "@/lib/auth/session";
import { db, getSettings } from "@/lib/store";
import { HOST_LEVEL_LABEL } from "@/lib/types";
import { SignOutButton } from "@/components/chrome";
import { HeroStage } from "@/components/hero-stage";
import { PartThumb } from "@/components/part-thumb";
import { PublicShell } from "@/components/shell";
import { Avatar, Badge, ButtonLink, TrackChip, TONE, cn, type Tone } from "@/components/ui";

export const metadata = { title: "AURIX by GDGoC ITER" };

const RAIL_PARTS: PartId[] = ["hcsr04", "ir-obstacle", "sg90", "rc522", "keypad4x4", "pir", "dht11", "mq2", "relay", "oled", "ldr", "buzzer"];

export default async function Home() {
  const id = await getIdentity();
  if (id.kind === "unregistered") redirect("/join");

  if (id.kind === "host") {
    return (
      <PublicShell
        right={
          <div className="flex items-center gap-2">
            <ButtonLink href="/signin" variant="ghost" size="sm" className="hidden sm:inline-flex">
              Switch account
            </ButtonLink>
            <SignOutButton />
          </div>
        }
      >
        <section className="py-12 sm:py-16">
          <div className="flex flex-wrap items-center gap-4 border-b border-line pb-6">
            <Avatar name={id.host.name} size={52} />
            <div>
              <h1 className="text-3xl sm:text-5xl">Welcome back, {id.host.name.split(" ")[0]}</h1>
              <p className="mt-1.5 text-muted">
                Signed in as {HOST_LEVEL_LABEL[id.host.level].toLowerCase()} ({id.host.email}).
              </p>
            </div>
          </div>
          <div className="mt-8 grid max-w-3xl gap-4 sm:grid-cols-2">
            <Link href="/host" className="group rounded-xl border border-accent/45 bg-paper-2 p-6 transition-colors hover:border-accent hover:bg-paper-3">
              <Badge tone="yellow">Host console</Badge>
              <h2 className="mt-3 flex items-center justify-between gap-2 text-2xl">
                IoT Workshop organiser tools
                <ArrowRight aria-hidden className="h-5 w-5 text-blue-t transition-transform group-hover:translate-x-0.5" />
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-muted">Parts desk, attendance, teams, doubts, and viva submissions in one desk.</p>
            </Link>
            <Link href="/signin" className="group rounded-xl border border-line bg-paper-2 p-6 transition-colors hover:border-line-strong hover:bg-paper-3">
              <Badge>Account</Badge>
              <h2 className="mt-3 flex items-center justify-between gap-2 text-2xl">
                Switch account
                <ArrowRight aria-hidden className="h-5 w-5 text-muted transition-transform group-hover:translate-x-0.5" />
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-muted">Sign in as another person or view your active session details.</p>
            </Link>
          </div>
        </section>
      </PublicShell>
    );
  }

  if (id.kind === "member") {
    const s = await db();
    const settings = await getSettings(s);
    const week = currentWeek(settings.startDate);
    return (
      <PublicShell
        right={
          <div className="flex items-center gap-2">
            <ButtonLink href="/signin" variant="ghost" size="sm" className="hidden sm:inline-flex">
              Switch account
            </ButtonLink>
            <SignOutButton />
          </div>
        }
      >
        <section className="py-12 sm:py-16">
          <div className="flex flex-wrap items-center gap-4 border-b border-line pb-6">
            <Avatar name={id.member.name} size={52} />
            <div>
              <h1 className="text-3xl sm:text-5xl">Welcome back, {id.member.name.split(" ")[0]}</h1>
              <p className="mt-1.5 text-muted">Continue your hardware build ({id.member.email}).</p>
            </div>
          </div>
          <div className="mt-8 grid max-w-3xl gap-4 sm:grid-cols-2">
            <Link href="/w/iot" className="group rounded-xl border border-accent/45 bg-paper-2 p-6 transition-colors hover:border-accent hover:bg-paper-3">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="green">Open</Badge>
                {id.team ? <TrackChip trackId={id.team.trackId} full={false} /> : null}
              </div>
              <h2 className="mt-3 flex items-center justify-between gap-2 text-2xl">
                {settings.editionName}
                <ArrowRight aria-hidden className="h-5 w-5 text-blue-t transition-transform group-hover:translate-x-0.5" />
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-muted">
                {id.team ? `${id.team.name}. ` : "You are not in a team yet. "}
                {week && week >= 1 && week <= 4 ? `Week ${week} of 4.` : settings.startDate ? `Starts ${fmtDate(settings.startDate)}.` : "The start date will be announced."}
              </p>
            </Link>
            <Link href="/signin" className="group rounded-xl border border-line bg-paper-2 p-6 transition-colors hover:border-line-strong hover:bg-paper-3">
              <Badge>Account</Badge>
              <h2 className="mt-3 flex items-center justify-between gap-2 text-2xl">
                Switch account
                <ArrowRight aria-hidden className="h-5 w-5 text-muted transition-transform group-hover:translate-x-0.5" />
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-muted">Sign in as another person or manage your current session.</p>
            </Link>
          </div>
        </section>
      </PublicShell>
    );
  }

  return (
    <PublicShell right={<ButtonLink href="/signin" variant="soft" size="sm">Sign in</ButtonLink>}>
      {/* Hero stage */}
      <section className="cad-grid -mx-4 grid items-center gap-10 rounded-xl border border-line/70 px-4 pb-16 pt-8 sm:mx-0 sm:px-6 sm:pb-24 sm:pt-14 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-14 lg:px-8">
        <div>
          <h1 className="max-w-[16ch] text-[2.65rem] leading-[1.01] sm:text-[3.75rem] xl:text-[4.25rem]">
            Build a working IoT device in four weeks.
          </h1>
          <p className="mt-5 max-w-[48ch] text-lg leading-relaxed text-soft">
            AURIX is the GDGoC ITER hardware lab at S&apos;O&apos;A University. Pick a track, collect a kit, verify wiring, and demo to faculty.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <ButtonLink href="/signin" size="lg">
              Sign in to start
            </ButtonLink>
            <ButtonLink href="#tracks" variant="ghost" size="lg">
              See the six tracks
            </ButtonLink>
          </div>
          <dl className="mt-10 grid grid-cols-3 border-t border-line pt-6">
            <div className="pr-4">
              <dt className="text-sm font-medium text-muted">Controller</dt>
              <dd className="mt-1 text-base font-bold text-fg">ESP32-WROOM</dd>
            </div>
            <div className="border-l border-line px-4">
              <dt className="text-sm font-medium text-muted">3D library</dt>
              <dd className="mt-1 text-base font-bold tabular-nums text-fg">19 components</dd>
            </div>
            <div className="border-l border-line pl-4">
              <dt className="text-sm font-medium text-muted">Tracks</dt>
              <dd className="mt-1 text-base font-bold tabular-nums text-fg">6 tracks, 3 kits</dd>
            </div>
          </dl>
        </div>
        <div>
          <HeroStage />
        </div>
      </section>

      {/* Four-week checkpoints as hairline-ruled steps */}
      <section className="border-t border-line py-20 sm:py-24">
        <div className="grid gap-8 lg:grid-cols-[minmax(0,4fr)_minmax(0,8fr)] lg:items-end">
          <h2 className="text-3xl sm:text-[2.5rem]">Four weeks, four checkpoints</h2>
          <p className="text-base leading-relaxed text-muted">Every cohort moves from first pin check to a working bench demo over four structured weeks.</p>
        </div>
        <ol className="mt-12 grid gap-8 border-t border-line pt-8 md:grid-cols-4 md:gap-0 md:divide-x md:divide-line">
          {WEEKS.map((w, i) => {
            const m = MILESTONES.find((x) => x.week === w.week)!;
            const tone = (["blue", "red", "yellow", "green"] as Tone[])[i];
            return (
              <li key={w.week} className={cn("md:px-6 md:first:pl-0 md:last:pr-0", i > 0 && "border-t border-line pt-6 md:border-t-0 md:pt-0")}>
                <span className={cn("block h-0.5 w-8", TONE[tone].solid)} aria-hidden />
                <p className="font-mono mt-4 text-sm font-medium tabular-nums text-muted">0{w.week}</p>
                <h3 className="mt-1 text-xl">{w.name}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted">{m.goal}</p>
              </li>
            );
          })}
        </ol>
      </section>

      {/* Six hardware tracks as un-nested family columns & ruled items */}
      <section id="tracks" className="scroll-mt-20 border-t border-line py-20 sm:py-24">
        <div className="max-w-2xl">
          <h2 className="text-3xl sm:text-[2.5rem]">Six tracks, three kits</h2>
          <p className="mt-3 text-base leading-relaxed text-muted">Two teams share each track. Every team in a family gets the same kit, so hardware is ready at the desk.</p>
        </div>
        <div className="mt-12 grid gap-10 lg:grid-cols-3 lg:gap-8">
          {FAMILIES.map((f) => (
            <div key={f.id} className={cn("border-t-2 pt-5", TONE[f.accent].border)}>
              <h3 className={cn("text-xl", TONE[f.accent].text)}>{f.name}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-muted">{f.blurb}</p>
              <ul className="mt-5 divide-y divide-line border-t border-line">
                {TRACKS.filter((t) => t.family === f.id).map((t) => (
                  <li key={t.id} className="flex items-center gap-4 py-4">
                    <span className="stage block h-14 w-14 shrink-0 overflow-hidden rounded-lg border border-line p-1.5">
                      <PartThumb partId={heroPart(t.id)} />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-xs font-medium text-muted">Track {t.id}</span>
                      <span className="block font-medium text-fg">{t.name}</span>
                      <span className="mt-0.5 block text-sm leading-snug text-muted">{t.tagline}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>

      {/* Edge-bleeding interactive 3D part rail */}
      <section className="border-t border-line py-20 sm:py-24">
        <div className="max-w-2xl">
          <h2 className="text-3xl sm:text-[2.5rem]">Every part, in 3D</h2>
          <p className="mt-3 text-base leading-relaxed text-muted">Turn a component, tap its pins, read starter code, and test connections before touching a real jumper wire.</p>
        </div>
        <ul tabIndex={0} aria-label="Component preview gallery" className="-mx-4 mt-10 flex snap-x scroll-px-4 gap-4 overflow-x-auto px-4 pb-4 sm:-mx-8 sm:scroll-px-8 sm:px-8">
          {RAIL_PARTS.map((p) => (
            <li key={p} className="w-40 shrink-0 snap-start overflow-hidden rounded-xl border border-line bg-paper-2 transition-colors hover:border-line-strong sm:w-48">
              <span className="stage block aspect-square p-3">
                <PartThumb partId={p} />
              </span>
              <span className="block border-t border-line px-3.5 py-2.5 text-sm font-medium text-fg">{PART_SHORT[p]}</span>
            </li>
          ))}
        </ul>
      </section>

      {/* Split capabilities ledger */}
      <section className="border-t border-line py-20 sm:py-24">
        <div className="grid gap-10 lg:grid-cols-[minmax(0,4fr)_minmax(0,8fr)] lg:gap-14">
          <div>
            <h2 className="text-3xl sm:text-[2.5rem]">Built for the hardware bench</h2>
            <p className="mt-3 text-base leading-relaxed text-muted">From scanning an unknown sensor on a phone camera to validating whole-kit GPIO usability before plugging USB in.</p>
          </div>
          <dl className="divide-y divide-line border-y border-line">
            <div className="touch-only grid gap-2 py-5 sm:grid-cols-[minmax(0,13rem)_minmax(0,1fr)] sm:items-baseline">
              <dt className="text-base font-medium text-fg">Scan a part</dt>
              <dd className="text-[15px] leading-relaxed text-muted">Take a photo of any component. The scanner identifies it and opens its 3D guide, pinout, and starter code.</dd>
            </div>
            <div className="fine-only grid gap-2 py-5 sm:grid-cols-[minmax(0,13rem)_minmax(0,1fr)] sm:items-baseline">
              <dt className="text-base font-medium text-fg">Inspect every part in 3D</dt>
              <dd className="text-[15px] leading-relaxed text-muted">Orbit the 3D board, tap annotated hardware pins, and run live simulations before touching physical wires.</dd>
            </div>
            <div className="grid gap-2 py-5 sm:grid-cols-[minmax(0,13rem)_minmax(0,1fr)] sm:items-baseline">
              <dt className="text-base font-medium text-fg">3D multi-component bench</dt>
              <dd className="text-[15px] leading-relaxed text-muted">Mount multiple sensors and actuators around one 3D ESP32, route jumper wires directly on the boards, and check GPIO conflicts, Wi-Fi ADC2 rules, and USB power margins live.</dd>
            </div>
            <div className="grid gap-2 py-5 sm:grid-cols-[minmax(0,13rem)_minmax(0,1fr)] sm:items-baseline">
              <dt className="text-base font-medium text-fg">Check single-pin wiring</dt>
              <dd className="text-[15px] leading-relaxed text-muted">Pick where each wire lands on the DevKit and spot missing voltage dividers or 3.3 V hazards on the 3D model.</dd>
            </div>
            <div className="grid gap-2 py-5 sm:grid-cols-[minmax(0,13rem)_minmax(0,1fr)] sm:items-baseline">
              <dt className="text-base font-medium text-fg">Web Serial and resistor lab</dt>
              <dd className="text-[15px] leading-relaxed text-muted">Decode live ESP32 USB serial logs for brownouts and panics, verify 4-band resistor values and 5 V dividers, and print lab wiring sheets right in your browser.</dd>
            </div>
            <div className="grid gap-2 py-5 sm:grid-cols-[minmax(0,13rem)_minmax(0,1fr)] sm:items-baseline">
              <dt className="text-base font-medium text-fg">Track kit issue and viva</dt>
              <dd className="text-[15px] leading-relaxed text-muted">See what the lab desk has issued to your team, tick weekly build steps, submit checkpoints, and ask mentors.</dd>
            </div>
          </dl>
        </div>
      </section>

      {/* SIH'27 hardware roadmap band */}
      <section className="mb-12 rounded-xl border border-line bg-paper-2 px-6 py-8 sm:flex sm:items-center sm:justify-between sm:gap-8 sm:px-10">
        <div className="max-w-xl">
          <p className="text-xs font-medium text-blue-t">SIH&apos;27 plan</p>
          <h2 className="mt-1 text-2xl sm:text-3xl">From 4-week workshop kits to SIH 2027 builds</h2>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            Full 156-problem SIH hardware analysis, 4-tier shared ESP32-S3 / Heltec LoRa / Pi 5 platform specs, 8 ranked project ideas, ITER &amp; GDGoC workshop pair allocations, staged ₹ procurement schedule, and 36-hour hackathon drill.
          </p>
        </div>
        <div className="mt-5 shrink-0 sm:mt-0">
          <ButtonLink href="/sih-27" variant="soft" size="lg">
            Open SIH&apos;27 plan
            <ArrowRight aria-hidden className="h-4 w-4" />
          </ButtonLink>
        </div>
      </section>

      {/* Closing band */}
      <section className="bento-bay ticks px-6 py-12 sm:flex sm:items-center sm:justify-between sm:gap-8 sm:px-10">
        <div className="max-w-lg">
          <h2 className="text-2xl sm:text-3xl">Ready for kickoff?</h2>
          <p className="mt-2 text-base text-muted">Sign in with your college email. Your team, kit, and checkpoints are waiting.</p>
        </div>
        <div className="mt-6 shrink-0 sm:mt-0">
          <ButtonLink href="/signin" size="lg">
            Sign in to start
          </ButtonLink>
        </div>
      </section>
    </PublicShell>
  );
}
