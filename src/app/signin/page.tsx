import Link from "@/components/link";
import { ArrowRight } from "lucide-react";
import { SignOutButton } from "@/components/chrome";
import { PartThumb } from "@/components/part-thumb";
import { PublicShell } from "@/components/shell";
import { SignInPanel } from "@/components/signin";
import { Avatar, Badge, ButtonLink, Notice, Panel } from "@/components/ui";
import { getIdentity } from "@/lib/auth/session";
import { PERSONAS } from "@/lib/demo/personas";
import { demoBlocked, firebaseWebConfig, isDemo, missingLiveConfig } from "@/lib/env";
import { HOST_LEVEL_LABEL } from "@/lib/types";

export const metadata = { title: "Sign in" };
export const dynamic = "force-dynamic";

export default async function SignInPage({ searchParams }: { searchParams: Promise<{ deleted?: string; signedout?: string }> }) {
  const { deleted, signedout } = await searchParams;
  const id = await getIdentity();
  const missing = missingLiveConfig();
  const blocked = demoBlocked();

  const current =
    id.kind === "host"
      ? { name: id.host.name, email: id.host.email, sub: HOST_LEVEL_LABEL[id.host.level], href: "/host", cta: "Open host console" }
      : id.kind === "member"
        ? { name: id.member.name, email: id.member.email, sub: id.team ? id.team.name : "No team yet", href: id.team ? "/w/iot" : "/join", cta: id.team ? "Open workshop" : "Find your team" }
        : id.kind === "unregistered"
          ? { name: id.session.name, email: id.session.email, sub: "Not in the event yet", href: "/join", cta: "Continue to join" }
          : null;

  return (
    <PublicShell right={current ? <SignOutButton /> : undefined}>
      <div className="cad-grid -mx-4 grid items-center gap-12 rounded-xl border border-line/70 px-4 py-10 sm:mx-0 sm:px-6 sm:py-16 lg:grid-cols-[minmax(0,34rem)_minmax(0,1fr)] lg:px-8">
        <div>
          <h1 className="text-4xl sm:text-5xl">{current ? "Switch account" : "Sign in"}</h1>
          <p className="mt-3 text-muted">
            {current ? "Continue where you left off, or sign out to use another account." : "One button for everyone at GDGoC ITER. Participants and organisers are routed automatically."}
          </p>
          {deleted === "1" ? (
            <Notice tone="green" title="Your account was deleted" className="mt-6">
              You were signed out. To take part again, sign in and join with the event code.
            </Notice>
          ) : signedout === "1" && !current ? (
            <Notice tone="blue" title="You are signed out" className="mt-6">
              Sign in below whenever you are ready.
            </Notice>
          ) : null}

          {current ? (
            <Panel className="mt-8" accent="blue">
              <div className="flex flex-wrap items-center gap-3.5">
                <Avatar name={current.name} size={46} />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="truncate font-medium text-fg">{current.name}</p>
                    <Badge tone="green">Signed in</Badge>
                  </div>
                  <p className="truncate text-sm text-muted">
                    {current.sub}, {current.email}
                  </p>
                </div>
              </div>
              <div className="mt-5 flex flex-wrap items-center gap-3">
                <ButtonLink href={current.href} size="md">
                  {current.cta}
                  <ArrowRight aria-hidden className="h-4 w-4" />
                </ButtonLink>
                <SignOutButton label="Sign out" collapse="sm" />
              </div>
            </Panel>
          ) : null}

          {!current || (isDemo && !blocked) ? (
            <Panel className={current ? "mt-5" : "mt-8"}>
              {blocked ? (
                <Notice tone="red" title="Demo sign-in is switched off">
                  This copy is running in demo mode on the public internet. Set AURIX_MODE to production, or AURIX_ALLOW_PUBLIC_DEMO=1 for a trial.
                </Notice>
              ) : missing.length > 0 ? (
                <Notice tone="yellow" title="This site is not fully set up yet">
                  Missing settings: <span className="font-mono text-xs">{missing.join(", ")}</span>. The README lists where to find each one.
                </Notice>
              ) : (
                <SignInPanel demo={isDemo} personas={PERSONAS} firebase={isDemo ? null : firebaseWebConfig()} currentEmail={current?.email ?? null} />
              )}
            </Panel>
          ) : null}

          <p className="mt-4 text-sm leading-relaxed text-muted">
            By signing in you agree to the{" "}
            <Link className="font-medium text-blue-t underline-offset-4 hover:underline" href="/terms">
              terms of use
            </Link>{" "}
            and the{" "}
            <Link className="font-medium text-blue-t underline-offset-4 hover:underline" href="/privacy">
              privacy notice
            </Link>
            .
          </p>
        </div>

        <figure className="hidden justify-self-center lg:block">
          <div className="stage ticks plate relative aspect-[5/4] w-[480px] overflow-hidden rounded-[10px] border border-line p-10">
            <PartThumb partId="esp32" priority />
          </div>
          <figcaption className="mt-3 flex items-center justify-between text-sm text-muted">
            <span>ESP32-WROOM-32 workshop core board</span>
            <span className="font-mono text-xs tabular-nums">3.3 V logic</span>
          </figcaption>
        </figure>
      </div>
    </PublicShell>
  );
}
