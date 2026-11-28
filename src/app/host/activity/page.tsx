import Link from "@/components/link";
import { Avatar, Badge, Empty, PageTitle, Panel, btn, fmtDateTime, type Tone } from "@/components/ui";
import { requireHost } from "@/lib/auth/session";
import { db } from "@/lib/store";
import { C, type ActivityEntry } from "@/lib/types";

export const metadata = { title: "Activity log" };
export const dynamic = "force-dynamic";

const ROLE: Record<string, { label: string; tone: Tone }> = {
  lead: { label: "Lead host", tone: "purple" },
  mentor: { label: "Mentor", tone: "blue" },
  volunteer: { label: "Volunteer", tone: "green" },
  member: { label: "Member", tone: "neutral" },
  system: { label: "System", tone: "neutral" },
};
const STEP = 60;

export default async function ActivityPage({ searchParams }: { searchParams: Promise<{ q?: string; who?: string; n?: string }> }) {
  await requireHost("activity.view");
  const sp = await searchParams;
  const n = Math.min(600, Math.max(STEP, Number(sp.n) || STEP));
  const q = (sp.q ?? "").trim().slice(0, 60);
  const who = (sp.who ?? "").slice(0, 120);
  const filtering = Boolean(q || who);
  // The log grows all event long and every entry read counts against the day's allowance. A plain view reads just past
  // what it shows; a search or a person filter looks back through the latest 1,000 entries.
  const all = await (await db()).list<ActivityEntry>(C.activity, { orderBy: "at", dir: "desc", limit: filtering ? 1000 : n + STEP });
  const people = [...new Map(all.map((e) => [e.actor, e.actorName])).entries()].sort((a, b) => a[1].localeCompare(b[1]));
  const needle = q.toLowerCase();
  const matched = all.filter((e) => (!who || e.actor === who) && (!needle || `${e.summary} ${e.action} ${e.actorName}`.toLowerCase().includes(needle)));
  const shown = matched.slice(0, n);
  const more = new URLSearchParams({ ...(q ? { q } : {}), ...(who ? { who } : {}), n: String(n + STEP) }).toString();

  return (
    <>
      <PageTitle eyebrow="Audit Trail" title="Activity log">Who changed what, and when. The newest entries are first. A search or a person filter looks through the latest 1,000 entries.</PageTitle>
      <form method="get" className="mb-5 grid gap-2 sm:grid-cols-[1fr_14rem_auto]">
        <input name="q" defaultValue={q} placeholder="Search the log" aria-label="Search the log" className="field" />
        <select name="who" defaultValue={who} aria-label="Person" className="field">
          <option value="">Everyone</option>
          {people.map(([email, name]) => <option key={email} value={email}>{name}</option>)}
        </select>
        <button type="submit" className={btn("primary")}>Filter</button>
      </form>

      {shown.length === 0 ? <Empty title="No entries">Nothing in the log matches. Clear the search or choose another person.</Empty> : null}
      <Panel className="divide-y divide-line !p-0">
        {shown.map((e) => {
          const r = ROLE[e.actorRole] ?? ROLE.system;
          return (
            <div key={e.id} className="flex flex-wrap items-start gap-3 px-4 py-3">
              <Avatar name={e.actorName} size={32} />
              <div className="min-w-0 flex-1">
                <p className="leading-snug">{e.summary}</p>
                <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-sm text-muted">{e.actorName} <Badge tone={r.tone}>{r.label}</Badge> <span>{fmtDateTime(e.at)}</span></p>
              </div>
              <code className="hidden rounded-lg border border-line/70 bg-well px-2.5 py-0.5 font-mono text-xs text-muted sm:block">{e.action}</code>
            </div>
          );
        })}
      </Panel>
      {matched.length > shown.length ? (
        <div className="mt-4 text-center">
          <Link href={`/host/activity?${more}`} className={btn("ghost")}>{filtering ? `Load more (${matched.length - shown.length} left)` : "Load more"}</Link>
        </div>
      ) : null}
    </>
  );
}
