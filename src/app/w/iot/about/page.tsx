import Link from "@/components/link";
import { Mail } from "lucide-react";
import { requireMember } from "@/lib/auth/session";
import { db, getSettings } from "@/lib/store";
import { contactEmail } from "@/lib/env";
import { FAMILIES, GLOBAL_RULES, TRACKS } from "@/content/tracks";
import { MILESTONES, SESSIONS, WEEKS, currentWeek, defaultDue, fmtDate } from "@/content/schedule";
import { ASSESSMENT_BLURB, RUBRIC } from "@/content/rubric";
import { saveFeedbackAction } from "@/actions/feedback";
import { ActionForm, SubmitButton } from "@/components/forms";
import { InstallApp } from "@/components/pwa";
import { SaveOffline } from "@/components/offline";
import { Badge, ButtonLink, Field, PageTitle, Panel, SectionTitle, TONE, cn } from "@/components/ui";

export const metadata = { title: "About" };
export const dynamic = "force-dynamic";

const KIND_TONE = { Learn: "blue", Build: "green", Test: "yellow", "Demo Day": "red" } as const;

export default async function AboutPage() {
  const { team } = await requireMember();
  const settings = await getSettings(await db());
  const week = currentWeek(settings.startDate);

  return (
    <>
      <PageTitle eyebrow="Programme Guide" title={`About ${settings.editionName}`}>
        AURIX is the hands-on IoT lab from GDGoC ITER, with ITER, S&apos;O&apos;A University. In four weeks, each team builds a working device that senses something, decides, acts, and reports over Wi-Fi.
      </PageTitle>

      <div className="grid gap-4 sm:grid-cols-3">
        {[
          ["12 teams of 5", "Sixty students. Every member has a role and is accountable for it."],
          ["6 tracks, 2 teams each", "Each track is a real problem. Two teams build on the same one, and compare."],
          ["One kit per team", "The lab desk issues your kit and records what you borrow and return."],
        ].map(([t, d]) => (
          <Panel key={t}>
            <h2 className="font-sans text-lg font-bold">{t}</h2>
            <p className="mt-1 text-sm leading-relaxed text-muted">{d}</p>
          </Panel>
        ))}
      </div>

      <SectionTitle title="The four weeks">{settings.startDate ? `Week 1 starts on ${fmtDate(settings.startDate)}.` : "The start date will be announced."}</SectionTitle>
      <ol className="grid gap-4 md:grid-cols-2">
        {WEEKS.map((w) => {
          const m = MILESTONES.find((x) => x.week === w.week)!;
          const due = settings.milestones[m.id]?.due ?? defaultDue(settings.startDate, m);
          return (
            <li key={w.week}>
              <Panel accent={week === w.week ? "blue" : undefined} className="h-full">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-sans text-lg font-bold">
                    Week {w.week}: {w.name}
                  </h3>
                  {week === w.week ? <Badge tone="blue">This week</Badge> : null}
                </div>
                <ul className="mt-3 space-y-2">
                  {SESSIONS.filter((s) => s.week === w.week).map((s) => (
                    <li key={s.n} className="flex gap-3 text-sm leading-relaxed">
                      <Badge tone={KIND_TONE[s.kind]} className="mt-0.5 h-fit">
                        {s.kind}
                      </Badge>
                      <span className="text-soft">{s.title}</span>
                    </li>
                  ))}
                </ul>
                <p className="mt-4 border-t border-line pt-3 text-sm leading-relaxed">
                  <span className="font-bold">{m.code}: </span>
                  <span className="text-soft">{m.title}</span>
                  {due ? <span className="text-muted">, due {fmtDate(due)}</span> : null}
                </p>
              </Panel>
            </li>
          );
        })}
      </ol>

      <SectionTitle title="The six tracks">Two teams share each track, and every track in a family uses the same kit.</SectionTitle>
      <div className="grid gap-4 lg:grid-cols-3">
        {FAMILIES.map((f) => (
          <Panel key={f.id} accent={f.accent}>
            <h3 className={cn("font-sans text-lg font-bold", TONE[f.accent].text)}>{f.name}</h3>
            <p className="mt-1 text-sm leading-relaxed text-muted">{f.blurb}</p>
            <ul className="mt-3 divide-y divide-line">
              {TRACKS.filter((t) => t.family === f.id).map((t) => (
                <li key={t.id} className="py-3">
                  <p className="font-bold">
                    Track {t.id}: {t.name}
                  </p>
                  <p className="text-sm leading-relaxed text-muted">{t.tagline}</p>
                </li>
              ))}
            </ul>
          </Panel>
        ))}
      </div>
      <p className="mt-3 text-sm text-muted">
        The full brief for your own track is on the <Link href="/w/iot/team?tab=track" className="font-bold text-blue-t hover:underline">Track tab</Link> once you have picked it.
      </p>

      <SectionTitle title="How you are assessed">{RUBRIC.total} marks in all. Your team earns {RUBRIC.total - RUBRIC.viva.max} of them together and each member earns {RUBRIC.viva.max} on their own.</SectionTitle>
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {ASSESSMENT_BLURB.map((a) => (
          <li key={a.label} className="bento-bay p-4">
            <p className="font-display text-3xl font-bold tabular-nums">{a.marks}</p>
            <p className="mt-1 font-bold">{a.label}</p>
            <p className="mt-1 text-sm leading-relaxed text-muted">{a.text}</p>
          </li>
        ))}
      </ul>

      <SectionTitle title="Rules every build follows">These make a device that still works when it is taken to another country, climate or market.</SectionTitle>
      <dl className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
        {GLOBAL_RULES.map((r) => (
          <div key={r.title}>
            <dt className="font-bold">{r.title}</dt>
            <dd className="mt-0.5 leading-relaxed text-muted">{r.text}</dd>
          </div>
        ))}
      </dl>

      <SectionTitle title="Use it as an app">The same account and the same data, on Android and iPhone.</SectionTitle>
      <InstallApp />

      <SectionTitle title="Use it in the lab">Save the guides on your phone before you go, in case the Wi-Fi is weak.</SectionTitle>
      <SaveOffline trackId={team?.trackId ?? null} />

      <SectionTitle title="Share feedback">Tell organisers what worked and what felt unclear. One response per person, editable anytime. Leave out personal details.</SectionTitle>
      <Panel>
        <ActionForm action={saveFeedbackAction} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Guide clarity (1–5)">
              <select name="clarity" defaultValue="4" className="field">
                {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n}</option>)}
              </select>
            </Field>
            <Field label="Workshop pacing (1–5)">
              <select name="pace" defaultValue="4" className="field">
                {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n}</option>)}
              </select>
            </Field>
            <Field label="Mentor support (1–5)">
              <select name="support" defaultValue="4" className="field">
                {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n}</option>)}
              </select>
            </Field>
          </div>
          <Field label="One thing to keep or improve">
            <textarea name="comment" rows={3} maxLength={1000} className="field" placeholder="What helped most, or where did your team get stuck?" />
          </Field>
          <SubmitButton pendingText="Saving">Save feedback</SubmitButton>
        </ActionForm>
      </Panel>

      <SectionTitle title="Who to ask" />
      <Panel className="flex flex-wrap items-center justify-between gap-4">
        <p className="max-w-xl leading-relaxed text-soft">Ask a doubt in the app and a mentor replies there. For anything about the event itself, such as team changes or the lab desk, write to the organisers.</p>
        <div className="flex flex-wrap gap-2">
          <ButtonLink href="/w/iot/doubts">Ask a doubt</ButtonLink>
          {contactEmail ? (
            <ButtonLink href={`mailto:${contactEmail}`} variant="ghost">
              <Mail aria-hidden className="h-4 w-4" />
              {contactEmail}
            </ButtonLink>
          ) : null}
        </div>
      </Panel>
    </>
  );
}
