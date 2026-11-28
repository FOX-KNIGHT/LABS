import Link from "@/components/link";
import { Live, liveStart } from "@/components/live";
import { requireMember } from "@/lib/auth/session";
import { db } from "@/lib/store";
import { C, DOUBT_CATEGORIES, type Doubt } from "@/lib/types";
import { PARTS, getPart } from "@/content/parts";
import { isPartId } from "@/content/part-types";
import { askDoubtAction, replyMyDoubtAction, setMyDoubtStatusAction } from "@/actions/member";
import { ActionForm, QuickForm, SubmitButton } from "@/components/forms";
import { Badge, ButtonLink, Empty, Field, PageTitle, Panel, Tabs, cn, timeAgo, type Tone } from "@/components/ui";

export const metadata = { title: "Doubts" };
export const dynamic = "force-dynamic";

const STATUS: Record<Doubt["status"], { label: string; tone: Tone }> = {
  open: { label: "Waiting for a mentor", tone: "yellow" },
  answered: { label: "Answered", tone: "blue" },
  resolved: { label: "Resolved", tone: "green" },
};
const catLabel = (id: string) => DOUBT_CATEGORIES.find((c) => c.id === id)?.label ?? id;

function PartLink({ partId }: { partId: Doubt["partId"] }) {
  if (!partId) return null;
  return (
    <Link href={`/w/iot/workzone/${partId}`} className="hover:underline">
      <Badge tone="purple">{getPart(partId).short}</Badge>
    </Link>
  );
}

export default async function DoubtsPage({ searchParams }: { searchParams: Promise<{ tab?: string; part?: string; ask?: string }> }) {
  const { team, member } = await requireMember();
  const live = team ? await liveStart([`t:${team.id}`]) : null;
  const sp = await searchParams;
  const tab = sp.tab === "shared" ? "shared" : "mine";
  const s = await db();

  if (!team) {
    return (
      <>
        <PageTitle title="Doubts" />
        <Empty title="Join a team first" action={<ButtonLink href="/join">Find a team</ButtonLink>}>
          Doubts are asked on behalf of a team, so a mentor knows which track and kit to look at.
        </Empty>
      </>
    );
  }

  // The shared answers of other teams can be many, and only the "Answered for everyone" tab lists them. On the other tab the
  // tab label only needs their number, so they are counted (one read for every 1,000) instead of read.
  const onShared = tab === "shared";
  const [mine, shared, publicAll, publicOwn] = await Promise.all([
    s.list<Doubt>(C.doubts, { where: { teamId: team.id } }),
    onShared ? s.list<Doubt>(C.doubts, { where: { isPublic: true } }) : Promise.resolve([] as Doubt[]),
    onShared ? Promise.resolve(0) : s.count(C.doubts, { isPublic: true }),
    onShared ? Promise.resolve(0) : s.count(C.doubts, { isPublic: true, teamId: team.id }),
  ]);
  mine.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const sharedOthers = shared.filter((d) => d.teamId !== team.id).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const sharedCount = onShared ? sharedOthers.length : publicAll - publicOwn;
  const waiting = mine.filter((d) => d.status === "answered").length;
  const presetPart = sp.part && isPartId(sp.part) ? sp.part : "";

  return (
    <>
      <Live live={live} />
      <PageTitle eyebrow="Mentor Q&A" title="Doubts">Stuck on a part, a wire or the code? Ask here. A mentor replies in this page, and the answers that help everyone are shared with all teams.</PageTitle>

      <Tabs
        base="/w/iot/doubts"
        current={tab}
        tabs={[
          { id: "mine", label: "Your doubts", count: waiting },
          { id: "shared", label: "Answered for everyone", count: sharedCount },
        ]}
      />

      {tab === "mine" ? (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)] lg:items-start">
          <section aria-label="Your doubts" className="order-2 space-y-4 lg:order-1">
            {mine.length === 0 ? (
              <Empty title="No doubts yet">When something does not work, write it down on the right. A short, clear question gets the fastest answer.</Empty>
            ) : (
              mine.map((d) => {
                const st = STATUS[d.status];
                return (
                  <Panel key={d.id} className={cn(d.status === "answered" && "border-blue/50")}>
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <h2 className="min-w-0 font-sans text-lg font-bold leading-snug">{d.title}</h2>
                      <Badge tone={st.tone}>{st.label}</Badge>
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted">
                      <Badge>{catLabel(d.category)}</Badge>
                      <PartLink partId={d.partId} />
                      <span>
                        {d.askedByName === member.name ? "You" : d.askedByName} asked {timeAgo(d.createdAt)}
                      </span>
                      {d.isPublic ? <Badge tone="green">Shared with every team</Badge> : null}
                    </div>
                    <p className="mt-3 whitespace-pre-line leading-relaxed text-soft">{d.body}</p>

                    {d.replies.length > 0 ? (
                      <ul className="mt-4 space-y-3">
                        {d.replies.map((r) => (
                          <li key={r.id} className={cn("rounded-xl border p-3.5", r.side === "host" ? "border-blue/40 bg-blue/10" : "border-line bg-fg/5")}>
                            <p className="flex flex-wrap items-center gap-2 text-sm">
                              <span className="font-bold">{r.byName}</span>
                              {r.side === "host" ? <Badge tone="blue">Mentor</Badge> : null}
                              <span className="text-xs text-muted">{timeAgo(r.at)}</span>
                            </p>
                            <p className="mt-1.5 whitespace-pre-line leading-relaxed text-soft">{r.text}</p>
                          </li>
                        ))}
                      </ul>
                    ) : null}

                    {d.status !== "resolved" ? (
                      <ActionForm action={replyMyDoubtAction} className="mt-4 space-y-3" resetOnSuccess>
                        <input type="hidden" name="id" value={d.id} />
                        <Field label={d.replies.length > 0 ? "Reply" : "Add more detail"}>
                          <textarea name="text" rows={2} maxLength={2000} required className="field" />
                        </Field>
                        <div className="flex flex-wrap items-center gap-3">
                          <SubmitButton size="sm" pendingText="Sending">
                            Send reply
                          </SubmitButton>
                        </div>
                      </ActionForm>
                    ) : null}
                    <div className="mt-3">
                      {d.status === "resolved" ? (
                        <QuickForm action={setMyDoubtStatusAction} fields={{ id: d.id, status: "open" }}>
                          Reopen
                        </QuickForm>
                      ) : d.replies.some((r) => r.side === "host") ? (
                        <QuickForm action={setMyDoubtStatusAction} fields={{ id: d.id, status: "resolved" }} variant="soft">
                          This solved it
                        </QuickForm>
                      ) : null}
                    </div>
                  </Panel>
                );
              })
            )}
          </section>

          <aside className="order-1 lg:sticky lg:top-20 lg:order-2">
            <Panel accent="blue">
              <h2 className="font-sans text-lg font-bold">Ask a mentor</h2>
              <ActionForm action={askDoubtAction} className="mt-3 space-y-4" resetOnSuccess>
                <Field label="Short title" hint="For example: Echo reads 0 on the second sensor.">
                  <input name="title" maxLength={120} required className="field" autoComplete="off" />
                </Field>
                <Field label="What is it about?">
                  <select name="category" className="field" defaultValue="wiring" required>
                    {DOUBT_CATEGORIES.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Which part? (optional)">
                  <select name="partId" className="field" defaultValue={presetPart}>
                    <option value="">No particular part</option>
                    {PARTS.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.short}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="What happened?" hint="Say what you expected, what you saw, and which pins you used. A link to a photo of your wiring helps a lot.">
                  <textarea name="body" rows={5} maxLength={2000} required className="field" />
                </Field>
                <SubmitButton pendingText="Sending">Send to mentors</SubmitButton>
              </ActionForm>
            </Panel>
          </aside>
        </div>
      ) : (
        <section aria-label="Answered for everyone" className="space-y-4">
          {sharedOthers.length === 0 ? (
            <Empty title="Nothing shared yet">When a mentor answers a doubt that other teams are likely to have, it appears here.</Empty>
          ) : (
            sharedOthers.map((d) => (
              <Panel key={d.id}>
                <h2 className="font-sans text-lg font-bold leading-snug">{d.title}</h2>
                <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted">
                  <Badge>{catLabel(d.category)}</Badge>
                  <PartLink partId={d.partId} />
                </div>
                <p className="mt-3 whitespace-pre-line leading-relaxed text-soft">{d.body}</p>
                <ul className="mt-4 space-y-3">
                  {d.replies
                    .filter((r) => r.side === "host")
                    .map((r) => (
                      <li key={r.id} className="rounded-xl border border-blue/40 bg-blue/10 p-3.5">
                        <p className="flex flex-wrap items-center gap-2 text-sm">
                          <Badge tone="blue">Mentor</Badge>
                          <span className="text-xs text-muted">{timeAgo(r.at)}</span>
                        </p>
                        <p className="mt-1.5 whitespace-pre-line leading-relaxed text-soft">{r.text}</p>
                      </li>
                    ))}
                </ul>
              </Panel>
            ))
          )}
        </section>
      )}
    </>
  );
}
