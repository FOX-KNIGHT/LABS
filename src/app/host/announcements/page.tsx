import { ActionForm, QuickForm, SubmitButton } from "@/components/forms";
import { AnnouncementDrafterBox } from "@/components/host/tier-c-widgets";
import { Badge, Check, Empty, Field, PageTitle, Panel, SectionTitle, TrackChip, fmtDateTime } from "@/components/ui";
import { deleteAnnouncementAction, postAnnouncementAction, togglePinAction } from "@/actions/host-work";
import { TRACKS } from "@/content/tracks";
import { Live, liveStart } from "@/components/live";
import { requireHost } from "@/lib/auth/session";
import { readAiStatus } from "@/lib/domain/ai-usage";
import { aiProvider } from "@/lib/env";
import { db } from "@/lib/store";
import { C, type Announcement } from "@/lib/types";

export const metadata = { title: "Announcements" };
export const dynamic = "force-dynamic";

export default async function AnnouncementsPage() {
  await requireHost("announcements.manage");
  const live = await liveStart(["ann"]);
  const s = await db();
  const [rawList, aiStatus] = await Promise.all([s.list<Announcement>(C.announcements), readAiStatus(s)]);
  const list = rawList.sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.createdAt.localeCompare(a.createdAt));
  const envProvider = (() => {
    try {
      return aiProvider();
    } catch {
      return "off";
    }
  })();
  const aiAvailable = envProvider !== "off" && aiStatus.aiOn;
  return (
    <>
      <Live live={live} />
      <PageTitle title="Announcements">Post news to every team, or to one track. Pinned posts stay at the top of the members’ Home, and up to five can be pinned.</PageTitle>
      <AnnouncementDrafterBox aiAvailable={aiAvailable} />
      <Panel accent="blue">
        <div id="announcement-post-form">
        <ActionForm action={postAnnouncementAction} resetOnSuccess className="space-y-4">
          <Field label="Title"><input name="title" required maxLength={120} minLength={3} className="field" placeholder="For example: Kit desk hours" /></Field>
          <Field label="Message"><textarea name="body" required maxLength={2000} minLength={3} rows={4} className="field" placeholder="What should teams know or do?" /></Field>
          <div className="grid items-end gap-4 sm:grid-cols-2">
            <Field label="Who sees it">
              <select name="trackId" defaultValue="all" className="field">
                <option value="all">Every team</option>
                {TRACKS.map((t) => <option key={t.id} value={t.id}>Track {t.id}: {t.name}</option>)}
              </select>
            </Field>
            <Check name="pinned" label="Pin to the top" />
          </div>
          <SubmitButton pendingText="Posting">Post announcement</SubmitButton>
        </ActionForm>
        </div>
      </Panel>

      <SectionTitle title="Posted">{list.length} {list.length === 1 ? "announcement" : "announcements"}.</SectionTitle>
      {list.length === 0 ? <Empty title="Nothing posted yet">Your first announcement will appear here and on every member’s Home.</Empty> : null}
      <div className="space-y-3">
        {list.map((a) => (
          <Panel key={a.id} tone={a.pinned ? "yellow" : undefined}>
            <div className="flex flex-wrap items-center gap-2">
              {a.pinned ? <Badge tone="yellow">Pinned</Badge> : null}
              {a.trackId ? <TrackChip trackId={a.trackId} full={false} /> : <Badge>Every team</Badge>}
              <span className="text-sm text-muted">{a.createdByName}, {fmtDateTime(a.createdAt)}</span>
            </div>
            <h3 className="mt-2 text-lg">{a.title}</h3>
            <p className="mt-1 whitespace-pre-wrap leading-relaxed text-soft">{a.body}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <QuickForm action={togglePinAction} fields={{ id: a.id }}>{a.pinned ? "Unpin" : "Pin to the top"}</QuickForm>
              <QuickForm action={deleteAnnouncementAction} fields={{ id: a.id }} variant="danger" confirm={`Delete "${a.title}"? Teams will no longer see it.`}>Delete</QuickForm>
            </div>
          </Panel>
        ))}
      </div>
    </>
  );
}
