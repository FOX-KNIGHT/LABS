import { ActionForm, AutoSelect, CopyButton, QuickForm, SubmitButton } from "@/components/forms";
import { Avatar, Badge, Empty, Field, Notice, PageTitle, Panel, SectionTitle, fmtDateTime, type Tone } from "@/components/ui";
import { addHostAction, createHostCodeAction, revokeHostCodeAction, setHostActiveAction, setHostLevelAction } from "@/actions/host-ops";
import { requireHost } from "@/lib/auth/session";
import { db } from "@/lib/store";
import { C, HOST_LEVELS, HOST_LEVEL_HELP, HOST_LEVEL_LABEL, type Host, type HostCode } from "@/lib/types";

export const metadata = { title: "Hosts and codes" };
export const dynamic = "force-dynamic";

const VIA: Record<Host["via"], string> = { bootstrap: "Set up by the app owner", list: "Added by a lead", code: "Joined with a code" };
const pretty = (code: string) => code.replace(/(.{4})(?=.)/g, "$1-");

function codeState(c: HostCode): { label: string; tone: Tone } {
  if (c.revoked) return { label: "Revoked", tone: "red" };
  if (c.expiresAt && new Date(c.expiresAt).getTime() < Date.now()) return { label: "Expired", tone: "neutral" };
  if (c.uses >= c.maxUses) return { label: "Used up", tone: "neutral" };
  return { label: "Active", tone: "green" };
}

export default async function HostsPage() {
  const me = await requireHost("hosts.manage");
  const s = await db();
  const hosts = (await s.list<Host>(C.hosts)).sort((a, b) => Number(b.active) - Number(a.active) || a.name.localeCompare(b.name));
  const codes = (await s.list<HostCode>(C.hostCodes)).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const options = HOST_LEVELS.map((l) => <option key={l} value={l}>{HOST_LEVEL_LABEL[l]}</option>);

  return (
    <>
      <PageTitle eyebrow="Access & Permissions" title="Hosts and codes">Choose who can run the lab and what each person can do.</PageTitle>
      <Panel className="mb-2">
        <ul className="grid gap-3 sm:grid-cols-3">
          {HOST_LEVELS.map((l) => (
            <li key={l} className="rounded-xl border border-line/70 bg-well/70 p-3"><p className="font-bold">{HOST_LEVEL_LABEL[l]}</p><p className="mt-0.5 text-sm text-muted">{HOST_LEVEL_HELP[l]}</p></li>
          ))}
        </ul>
      </Panel>

      <SectionTitle title="Hosts">{hosts.filter((h) => h.active).length} active.</SectionTitle>
      <Panel className="divide-y divide-line !p-0">
        {hosts.map((h) => (
          <div key={h.email} className="flex flex-wrap items-center gap-3 px-4 py-3">
            <Avatar name={h.name} size={40} />
            <div className="min-w-0 flex-1">
              <p className="flex flex-wrap items-center gap-2 font-bold">{h.name}{h.email === me.host.email ? <Badge tone="blue">You</Badge> : null}{!h.active ? <Badge tone="red">Switched off</Badge> : null}</p>
              <p className="truncate text-sm text-muted">{h.email} - {VIA[h.via]}</p>
            </div>
            <ActionForm action={setHostLevelAction} quiet>
              <input type="hidden" name="email" value={h.email} />
              <AutoSelect name="level" defaultValue={h.level} label={`Level for ${h.name}`}>{options}</AutoSelect>
            </ActionForm>
            {h.email === me.host.email ? null : h.active ? (
              <QuickForm action={setHostActiveAction} fields={{ email: h.email }} variant="danger" confirm={`Switch off ${h.name}? They lose access to the host console.`}>Switch off</QuickForm>
            ) : (
              <QuickForm action={setHostActiveAction} fields={{ email: h.email, active: "true" }}>Switch on</QuickForm>
            )}
          </div>
        ))}
      </Panel>

      <SectionTitle title="Add a host">They are recognised as a host the next time they sign in with this email.</SectionTitle>
      <Panel>
        <ActionForm action={addHostAction} resetOnSuccess className="grid items-end gap-4 sm:grid-cols-[1fr_1fr_12rem_auto]">
          <Field label="Email"><input type="email" name="email" required maxLength={120} className="field" placeholder="name@college.edu" /></Field>
          <Field label="Name"><input name="name" maxLength={60} className="field" placeholder="Optional" /></Field>
          <Field label="Level"><select name="level" defaultValue="mentor" className="field">{options}</select></Field>
          <SubmitButton pendingText="Adding">Add host</SubmitButton>
        </ActionForm>
      </Panel>

      <SectionTitle title="Invite codes">Share a code with a helper. They sign in with Google, then enter it on the Join page.</SectionTitle>
      <Panel className="mb-3">
        <ActionForm action={createHostCodeAction} className="grid items-end gap-4 sm:grid-cols-[12rem_7rem_7rem_1fr_auto]">
          <Field label="Level"><select name="level" defaultValue="volunteer" className="field">{options}</select></Field>
          <Field label="People"><input type="number" name="maxUses" min={1} max={50} defaultValue={1} className="field" /></Field>
          <Field label="Valid for (days)"><input type="number" name="days" min={1} max={60} defaultValue={7} className="field" /></Field>
          <Field label="Note"><input name="note" maxLength={80} className="field" placeholder="For example: Saturday helpers" /></Field>
          <SubmitButton pendingText="Creating">Create code</SubmitButton>
        </ActionForm>
      </Panel>
      {codes.length === 0 ? <Empty title="No codes yet">Create one above when you want a helper to join without being added by email.</Empty> : null}
      <div className="space-y-2">
        {codes.map((c) => {
          const st = codeState(c);
          return (
            <Panel key={c.code} className="flex flex-wrap items-center gap-3">
              <code className="rounded-lg border border-line bg-well px-3 py-1.5 font-mono font-bold tracking-wider">{pretty(c.code)}</code>
              <Badge tone={st.tone}>{st.label}</Badge>
              <div className="min-w-0 flex-1 text-sm text-muted">
                {HOST_LEVEL_LABEL[c.level]}, {c.uses} of {c.maxUses} used, {c.expiresAt ? `expires ${fmtDateTime(c.expiresAt)}` : "no expiry"}
                {c.note ? `, ${c.note}` : ""}
              </div>
              <CopyButton text={pretty(c.code)} />
              {st.label === "Active" ? <QuickForm action={revokeHostCodeAction} fields={{ code: c.code }} variant="danger" confirm="Revoke this code? It stops working straight away.">Revoke</QuickForm> : null}
            </Panel>
          );
        })}
      </div>
      <Notice tone="blue" className="mt-6">The lead hosts listed as “Set up by the app owner” come from the app’s settings. Change them there, not here.</Notice>
    </>
  );
}
