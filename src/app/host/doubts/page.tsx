import Link from "@/components/link";
import { QuickForm } from "@/components/forms";
import { HostDigestCard, HostDraftReplyBox, HostTagsEditor } from "@/components/host/doubts-ai-ui";
import { Live, liveStart } from "@/components/live";
import { Badge, Empty, PageTitle, Panel, TrackChip, cn, fmtDateTime, timeAgo, type Tone } from "@/components/ui";
import { hostDoubtPublicAction, hostDoubtStatusAction } from "@/actions/host-work";
import { partName } from "@/content/kits";
import { aiCacheKeys, readAiCache } from "@/lib/ai/cache";
import { DOUBT_TOPICS } from "@/lib/ai/prompts/ops";
import { readAiStatus } from "@/lib/domain/ai-usage";
import { eventDay } from "@/lib/domain/day";
import { aiProvider } from "@/lib/env";
import { requireHost } from "@/lib/auth/session";
import { can } from "@/lib/permissions";
import { db } from "@/lib/store";
import type { Eq } from "@/lib/store/types";
import { C, DOUBT_CATEGORIES, type Doubt } from "@/lib/types";
import type { DoubtDigestCache } from "@/app/api/ai/doubt-digest/route";

export const metadata = { title: "Doubts" };
export const dynamic = "force-dynamic";

const STATUS: Record<Doubt["status"], { label: string; tone: Tone }> = {
  open: { label: "Waiting for a reply", tone: "red" },
  answered: { label: "Answered", tone: "blue" },
  resolved: { label: "Resolved", tone: "green" },
};
const FILTERS = [
  { id: "open", label: "Open" },
  { id: "answered", label: "Answered" },
  { id: "resolved", label: "Resolved" },
  { id: "all", label: "All" },
];

export default async function HostDoubtsPage({ searchParams }: { searchParams: Promise<{ status?: string; track?: string; topic?: string; id?: string }> }) {
  const { host } = await requireHost("doubts.manage");
  const isLead = can(host.level, "hosts.manage");
  const live = await liveStart(["doubts"]);
  const q = await searchParams;
  const status = FILTERS.some((f) => f.id === q.status) ? (q.status as string) : "open";
  const track = q.track && /^[1-6]$/.test(q.track) ? Number(q.track) : null;
  const topicFilter = q.topic && (DOUBT_TOPICS as readonly string[]).includes(q.topic) ? q.topic : null;
  // The filter buttons show how many doubts are in each state, so those are counted (one read for every 1,000). Only the doubts
  // in the list on screen are read, not every doubt there has ever been.
  const s = await db();
  const where: Eq = {};
  if (status !== "all") where.status = status;
  if (track != null) where.trackId = track;
  const [nOpen, nAnswered, nResolved, found, digestEntry, aiStatus] = await Promise.all([
    s.count(C.doubts, { status: "open" }),
    s.count(C.doubts, { status: "answered" }),
    s.count(C.doubts, { status: "resolved" }),
    s.list<Doubt>(C.doubts, Object.keys(where).length ? { where } : undefined),
    readAiCache<DoubtDigestCache>(s, aiCacheKeys.digest(eventDay())),
    readAiStatus(s),
  ]);
  const envProvider = (() => {
    try {
      return aiProvider();
    } catch {
      return "off";
    }
  })();
  const aiAvailable = envProvider !== "off" && aiStatus.aiOn;
  const fallbackTopics: Record<string, number> = {};
  const fallbackParts: Record<string, number> = {};
  for (const d of found) {
    for (const t of d.aiTags?.topics ?? [d.category]) fallbackTopics[t] = (fallbackTopics[t] ?? 0) + 1;
    for (const p of d.aiTags?.partIds ?? (d.partId ? [d.partId] : [])) fallbackParts[p] = (fallbackParts[p] ?? 0) + 1;
  }
  const filteredByTopic = topicFilter
    ? found.filter((d) => (d.aiTags?.topics ?? []).includes(topicFilter) || d.category === topicFilter)
    : found;
  const list = filteredByTopic.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const counts: Record<string, number> = { open: nOpen, answered: nAnswered, resolved: nResolved, all: nOpen + nAnswered + nResolved };
  const count = (st: string) => counts[st] ?? 0;
  // A doubt that is open in the panel may no longer match the list (it was answered, say), so it is looked up by itself.
  const wanted = q.id && /^[A-Za-z0-9_-]{1,80}$/.test(q.id) ? q.id : null;
  const open = wanted ? list.find((d) => d.id === wanted) ?? (await s.get<Doubt>(C.doubts, wanted)) : null;
  const href = (o: { status?: string; track?: number | null; topic?: string | null; id?: string | null }) => {
    const p = new URLSearchParams();
    const st = o.status ?? status;
    const tr = o.track === undefined ? track : o.track;
    const tp = o.topic === undefined ? topicFilter : o.topic;
    if (st !== "open") p.set("status", st);
    if (tr) p.set("track", String(tr));
    if (tp) p.set("topic", tp);
    if (o.id) p.set("id", o.id);
    const qs = p.toString();
    return `/host/doubts${qs ? `?${qs}` : ""}`;
  };

  return (
    <>
      <Live live={live} />
      <PageTitle eyebrow="Mentor Queue" title="Doubts">Questions from teams. Reply here and the team sees your answer in its app.</PageTitle>
      <HostDigestCard
        initialDigest={digestEntry?.data ?? null}
        initialGeneratedAt={digestEntry?.generatedAt ?? null}
        fallbackCounts={{ topics: fallbackTopics, parts: fallbackParts }}
        isLead={isLead}
        aiAvailable={aiAvailable}
      />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        {FILTERS.map((f) => (
          <Link key={f.id} href={href({ status: f.id, id: null })} aria-current={f.id === status ? "page" : undefined} className={cn("chip px-3.5 py-1.5 text-sm font-bold transition", f.id === status ? "border-blue/50 bg-blue/14 text-blue-t" : "hover:border-fg/20 hover:text-fg")}>
            {f.label} <span className="tabular-nums opacity-70">{count(f.id)}</span>
          </Link>
        ))}
        <span className="mx-1 hidden h-5 w-px bg-line sm:block" />
        <Link href={href({ track: null, id: null })} className={cn("chip px-3 py-1.5 text-sm font-bold transition", track == null ? "border-blue/50 bg-blue/14 text-blue-t" : "hover:border-fg/20 hover:text-fg")}>All tracks</Link>
        {[1, 2, 3, 4, 5, 6].map((n) => (
          <Link key={n} href={href({ track: n, id: null })} aria-label={`Track ${n}`} className={cn("chip px-3 py-1.5 text-sm font-bold transition", track === n ? "border-blue/50 bg-blue/14 text-blue-t" : "hover:border-fg/20 hover:text-fg")}>T{n}</Link>
        ))}
        <span className="mx-1 hidden h-5 w-px bg-line sm:block" />
        {topicFilter ? (
          <Link href={href({ topic: null, id: null })} className="chip border-purple/50 bg-purple/12 px-3 py-1.5 text-xs font-bold text-purple-t">
            Topic: {topicFilter} ×
          </Link>
        ) : (
          Object.keys(fallbackTopics)
            .slice(0, 4)
            .filter((t) => (DOUBT_TOPICS as readonly string[]).includes(t))
            .map((t) => (
              <Link key={t} href={href({ topic: t, id: null })} className="chip px-2.5 py-1 text-xs font-medium hover:border-blue/40">
                #{t}
              </Link>
            ))
        )}
      </div>

      <div className="grid gap-4 lg:grid-cols-[22rem_1fr]">
        <div className={cn("space-y-2", open ? "hidden lg:block" : "block")}>
          {list.length === 0 ? <Empty title="No doubts here">Nothing matches this filter. New doubts from teams appear in this list.</Empty> : null}
          {list.map((d) => (
            <Link key={d.id} href={href({ id: d.id })} className={cn("bento-bay plate block p-3.5 transition", open?.id === d.id ? "border-blue/60 bg-blue/12 ring-1 ring-inset ring-blue/25" : "hover:border-blue/40 hover:bg-paper-3")}>
              <div className="flex items-center justify-between gap-2">
                <Badge tone={STATUS[d.status].tone}>{STATUS[d.status].label}</Badge>
                <span className="text-xs text-muted">{timeAgo(d.updatedAt)}</span>
              </div>
              <p className="mt-2 line-clamp-2 font-bold leading-snug">{d.title}</p>
              <p className="mt-1 text-sm text-muted">{d.teamName} - {d.replies.length} {d.replies.length === 1 ? "reply" : "replies"}</p>
            </Link>
          ))}
        </div>

        <div className={cn(open ? "block" : "hidden lg:block")}>
          {!open ? (
            <Empty title="Pick a doubt">Choose one from the list to read it and reply.</Empty>
          ) : (
            <Panel>
              <Link href={href({ id: null })} className="mb-3 inline-block text-sm font-bold text-blue-t lg:hidden">Back to the list</Link>
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={STATUS[open.status].tone}>{STATUS[open.status].label}</Badge>
                <Badge>{DOUBT_CATEGORIES.find((c) => c.id === open.category)?.label ?? "Other"}</Badge>
                {open.partId ? <Badge tone="purple">{partName(open.partId)}</Badge> : null}
                {open.isPublic ? <Badge tone="green">Shared with every team</Badge> : null}
              </div>
              <h2 className="mt-3 text-2xl leading-snug">{open.title}</h2>
              <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-muted">
                {open.teamName} {open.trackId ? <TrackChip trackId={open.trackId} full={false} /> : null} asked by {open.askedByName}, {fmtDateTime(open.createdAt)}
              </p>
              <p className="mt-4 whitespace-pre-wrap leading-relaxed">{open.body}</p>

              <div className="mt-6 space-y-3">
                {open.replies.map((r) => (
                  <div key={r.id} className={cn("rounded-xl border p-3", r.side === "host" ? "border-blue/40 bg-blue/10" : "border-line bg-bg2")}>
                    <p className="flex flex-wrap items-center gap-2 text-sm font-bold">
                      <span>{r.byName}</span>
                      <span className="font-normal text-muted">{r.side === "host" ? "Host" : "Team"}, {fmtDateTime(r.at)}</span>
                      {r.aiAssisted ? <Badge tone="purple">AI-assisted</Badge> : null}
                    </p>
                    <p className="mt-1 whitespace-pre-wrap leading-relaxed">{r.text}</p>
                  </div>
                ))}
              </div>

              <HostTagsEditor doubtId={open.id} aiTags={open.aiTags} />

              <HostDraftReplyBox doubtId={open.id} aiDraft={open.aiDraft} />

              <div className="mt-5 flex flex-wrap gap-2 border-t border-line pt-4">
                {open.status === "resolved" ? (
                  <QuickForm action={hostDoubtStatusAction} fields={{ id: open.id, status: "open" }}>Reopen</QuickForm>
                ) : (
                  <QuickForm action={hostDoubtStatusAction} fields={{ id: open.id, status: "resolved" }} variant="soft">Mark resolved</QuickForm>
                )}
                {open.isPublic ? (
                  <QuickForm action={hostDoubtPublicAction} fields={{ id: open.id }}>Stop sharing</QuickForm>
                ) : (
                  <QuickForm action={hostDoubtPublicAction} fields={{ id: open.id, public: "true" }}>Share with every team</QuickForm>
                )}
              </div>
            </Panel>
          )}
        </div>
      </div>
    </>
  );
}
