import { redirect } from "next/navigation";
import { createOwnTeamAction, joinWithCodeAction } from "@/actions/auth";
import { SignOutButton } from "@/components/chrome";
import { ActionForm, SubmitButton } from "@/components/forms";
import { PublicShell } from "@/components/shell";
import { Field, Notice, Panel } from "@/components/ui";
import { getIdentity } from "@/lib/auth/session";
import { joinRequirement } from "@/lib/domain/join";
import { allowedEmailDomains } from "@/lib/env";
import { db, getSettings } from "@/lib/store";

export const metadata = { title: "Join" };
export const dynamic = "force-dynamic";

export default async function JoinPage() {
  const id = await getIdentity();
  if (id.kind === "anon") redirect("/signin");
  if (id.kind === "host") redirect("/host");
  if (id.kind === "member" && id.member.teamId) redirect("/w/iot");
  const person = id.kind === "member" ? { name: id.member.name, email: id.member.email } : { name: id.session.name, email: id.session.email };
  const settings = await getSettings(await db());
  const need = id.kind === "member" ? "none" : joinRequirement(settings.joinMode, person.email, allowedEmailDomains);
  const canForm = need === "none";

  return (
    <PublicShell right={<SignOutButton />}>
      <div className="cad-grid mx-auto max-w-2xl rounded-xl border border-line/70 px-4 py-10 sm:px-6 sm:py-16">
        <h1 className="text-4xl">{need === "event-code" ? `Hi ${person.name.split(" ")[0]}, join the event` : `Hi ${person.name.split(" ")[0]}, find your team`}</h1>
        <p className="mt-3 text-muted">
          Signed in as <span className="font-medium text-fg">{person.email}</span>.
        </p>

        {need === "college-email" ? (
          <Notice tone="yellow" title="Use your college email" className="mt-8">
            This event is open to {allowedEmailDomains.map((d) => `@${d}`).join(" or ")} accounts. Sign out and sign in again with your college email. Organisers with a host invite code can still use it below.
          </Notice>
        ) : null}

        {need === "roster" ? (
          <Notice tone="blue" title="The organisers will place you in a team" className="mt-8">
            This event is by invitation. Make sure the organisers have your email ({person.email}); your team will appear here as soon as they add you.
          </Notice>
        ) : null}

        {canForm && !settings.selfFormation ? (
          <Notice tone="blue" title="The organisers will place you in a team" className="mt-8">
            Team creation is closed. Make sure the organisers have your email ({person.email}); your team will appear here as soon as they add you.
          </Notice>
        ) : null}

        <div className="mt-8 grid gap-5">
          <Panel accent="blue">
            <h2 className="text-xl">{need === "event-code" ? "Event code" : canForm ? "I have a code" : "Organiser invite"}</h2>
            <p className="mt-1 text-sm leading-relaxed text-muted">
              {need === "event-code" ? "Type the 8-character event code the organisers shared, like K7M2-QX4P. Organisers: paste your 12-character host invite code here instead." : null}
              {canForm ? `${settings.selfFormation ? "Type the 6-character code a teammate shared. " : ""}Organisers: paste your 12-character host invite code here.` : null}
              {!canForm && need !== "event-code" ? "Organisers: paste your 12-character host invite code here." : null}
            </p>
            <ActionForm action={joinWithCodeAction} className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-start">
              <div className="flex-1">
                <label className="sr-only" htmlFor="code">Code</label>
                <input id="code" name="code" required autoComplete="off" autoCapitalize="characters" spellCheck={false} placeholder={need === "event-code" ? "For example K7M2-QX4P" : "For example K7M2QX"} className="field font-mono" />
              </div>
              <SubmitButton pendingText="Checking">{need === "event-code" ? "Continue" : "Join"}</SubmitButton>
            </ActionForm>
          </Panel>

          {canForm && settings.selfFormation ? (
            <Panel>
              <h2 className="text-xl">Start a new team</h2>
              <p className="mt-1 text-sm leading-relaxed text-muted">You get a code to share with up to {settings.maxTeamSize - 1} teammates.</p>
              <ActionForm action={createOwnTeamAction} className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-start">
                <div className="flex-1">
                  <Field label="Team name">
                    <input name="name" required minLength={2} maxLength={40} placeholder="For example Team Nova" className="field" />
                  </Field>
                </div>
                <SubmitButton className="sm:mt-[1.65rem]" pendingText="Creating">
                  Create team
                </SubmitButton>
              </ActionForm>
            </Panel>
          ) : null}
        </div>
      </div>
    </PublicShell>
  );
}
