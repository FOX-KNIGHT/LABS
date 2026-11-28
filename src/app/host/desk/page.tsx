import Link from "@/components/link";
import { PART_ORDER, partName } from "@/content/kits";
import { IssueDesk, type DeskLine } from "@/components/host/issue-desk";
import { Badge, Empty, Notice, PageTitle, Panel, SectionTitle, Tabs, TrackChip, cn, fmtDateTime, type Tone } from "@/components/ui";
import { requireHost } from "@/lib/auth/session";
import { SHARED, kitLines, ledgerFor, stockRows } from "@/lib/domain/kits";
import { can } from "@/lib/permissions";
import { db } from "@/lib/store";
import { C, type KitDoc, type LedgerEntry, type LedgerType, type Team } from "@/lib/types";

export const metadata = { title: "Parts desk" };
export const dynamic = "force-dynamic";

const MOVE: Record<LedgerType, { label: string; tone: Tone }> = {
  issue: { label: "Issued", tone: "blue" },
  return: { label: "Returned", tone: "green" },
  damaged: { label: "Damaged", tone: "yellow" },
  lost: { label: "Lost", tone: "red" },
};

const byName = (a: Team, b: Team) => a.name.localeCompare(b.name, "en", { numeric: true });

function kitProgress(team: Team, kit: KitDoc | undefined): { have: number; need: number } | null {
  const lines = kitLines(team, kit ?? null);
  if (!lines) return null;
  return { have: lines.reduce((n, l) => n + Math.min(l.held, l.required), 0), need: lines.reduce((n, l) => n + l.required, 0) };
}

export default async function DeskPage({ searchParams }: { searchParams: Promise<{ tab?: string; team?: string }> }) {
  const { host } = await requireHost("stock.view");
  const canMove = can(host.level, "issue.manage");
  const q = await searchParams;
  const tab = q.tab === "stock" || q.tab === "log" || (q.tab === "issue" && canMove) ? q.tab : canMove ? "issue" : "stock";
  const s = await db();
  const [teamsRaw, kits, stock] = await Promise.all([s.list<Team>(C.teams), s.list<KitDoc>(C.kits), stockRows(s)]);
  const teams = [...teamsRaw].sort(byName);
  const kitOf = new Map(kits.map((k) => [k.teamId, k]));
  const teamName = new Map(teams.map((t) => [t.id, t.name]));
  const avail = new Map(stock.map((r) => [r.partId, r.available]));

  const tabs = [...(canMove ? [{ id: "issue", label: "Issue and return" }] : []), { id: "stock", label: "Stock" }, { id: "log", label: "Log" }];

  return (
    <>
      <PageTitle eyebrow="Inventory & Issue Desk" title="Parts desk">{canMove ? "Give parts to a team and take them back. Every change is written to the log with your name." : "See what is in stock and who holds what."}</PageTitle>
      <Tabs tabs={tabs} current={tab} base="/host/desk" />

      {tab === "issue" ? <IssueTab teams={teams} kitOf={kitOf} avail={avail} selected={q.team} s={s} /> : null}
      {tab === "stock" ? <StockTab stock={stock} teamName={teamName} /> : null}
      {tab === "log" ? <LogTab s={s} teamFilter={q.team} teams={teams} /> : null}
    </>
  );
}

// ───────────── issue and return ─────────────
async function IssueTab({ teams, kitOf, avail, selected, s }: { teams: Team[]; kitOf: Map<string, KitDoc>; avail: Map<string, number>; selected: string | undefined; s: Awaited<ReturnType<typeof db>> }) {
  if (teams.length === 0) return <Empty title="No teams yet">Add or import teams first. They show up here when they exist.</Empty>;
  const team = teams.find((t) => t.id === selected) ?? null;
  const kit = team ? kitOf.get(team.id) : undefined;
  const lines = team ? kitLines(team, kit ?? null) : null;
  const desk: DeskLine[] = team
    ? [
        ...(lines ?? []).map((l) => ({ partId: l.partId, name: partName(l.partId), required: l.required, held: l.held, available: avail.get(l.partId) ?? 0, shared: false })),
        ...SHARED.map((p) => ({ partId: p, name: partName(p), required: 0, held: kit?.issued[p] ?? 0, available: avail.get(p) ?? 0, shared: true })),
      ]
    : [];
  const log = team ? await ledgerFor(s, team.id, 10) : [];

  return (
    <>
      <SectionTitle title="Pick a team" />
      <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
        {teams.map((t) => {
          const p = kitProgress(t, kitOf.get(t.id));
          const here = t.id === team?.id;
          const status = !p ? "No track yet" : p.have >= p.need && p.need > 0 ? "Kit complete" : `${p.have} of ${p.need} parts`;
          return (
            <li key={t.id}>
              <Link
                href={`/host/desk?tab=issue&team=${t.id}`}
                scroll={false}
                aria-current={here ? "page" : undefined}
                className={cn(
                  "block h-full rounded-xl border p-3 shadow-card transition",
                  here ? "border-blue/60 bg-blue/14 ring-1 ring-inset ring-blue/25" : "border-line bg-panel hover:border-blue/40 hover:bg-panel2/60",
                )}
              >
                <span className="block font-bold leading-tight">{t.name}</span>
                <span className="mt-1 flex items-center gap-1.5 text-xs text-muted">
                  <span aria-hidden className={cn("h-2 w-2 rounded-full", !p ? "bg-muted/50" : p.have >= p.need && p.need > 0 ? "bg-green" : p.have > 0 ? "bg-blue" : "bg-yellow")} />
                  {status}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>

      {team ? (
        <>
          <SectionTitle
            title={team.name}
            actions={
              <div className="flex flex-wrap items-center gap-2">
                <TrackChip trackId={team.trackId} />
                <Badge>{team.memberEmails.length} members</Badge>
              </div>
            }
          >
            Set how many to give and how many to take back for each part, then save once.
          </SectionTitle>
          {!lines ? (
            <Notice tone="yellow" title="No track yet" className="mb-4">
              {team.name} has not picked a track, so there is no kit to issue. Shared items can still be borrowed. Set the track under Tracks and event.
            </Notice>
          ) : null}
          <IssueDesk teamId={team.id} teamName={team.name} lines={desk} canMove hasTrack={lines !== null} />

          <SectionTitle title="Recent changes for this team" />
          <LedgerTable rows={log} showTeam={false} />
        </>
      ) : (
        <Notice tone="blue" title="Choose a team above">
          You see what the team should hold, what it holds now and what is in stock. Then you give or take back parts.
        </Notice>
      )}
    </>
  );
}

// ───────────── stock ─────────────
function StockTab({ stock, teamName }: { stock: Awaited<ReturnType<typeof stockRows>>; teamName: Map<string, string> }) {
  const order = new Map(PART_ORDER.map((p, i) => [p, i]));
  const rows = [...stock].sort((a, b) => (order.get(a.partId) ?? 0) - (order.get(b.partId) ?? 0));
  const none = rows.filter((r) => r.available <= 0);
  return (
    <>
      {none.length > 0 ? (
        <Notice tone="red" title={none.length === 1 ? "One item is out of stock" : `${none.length} items are out of stock`} className="mb-5">
          {none.map((r) => partName(r.partId)).join(", ")}
        </Notice>
      ) : null}
      <div className="overflow-x-auto rounded-2xl border border-line bg-panel/80">
        <table className="tbl min-w-[40rem]">
          <thead>
            <tr>
              <th>Part</th>
              <th className="text-right">In the lab</th>
              <th className="text-right">With teams</th>
              <th className="text-right">Written off</th>
              <th className="text-right">In stock</th>
              <th>Held by</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const names = r.holders.map((h) => teamName.get(h.teamId) ?? h.teamId);
              return (
                <tr key={r.partId}>
                  <td className="font-bold">{partName(r.partId)}</td>
                  <td className="text-right tabular-nums">{r.total}</td>
                  <td className="text-right tabular-nums">{r.out}</td>
                  <td className="text-right tabular-nums text-muted">{r.writtenOff}</td>
                  <td className="text-right">
                    <Badge tone={r.available <= 0 ? "red" : r.available <= 2 ? "yellow" : "green"} className="tabular-nums">
                      {r.available}
                    </Badge>
                  </td>
                  <td className="text-soft">{names.length === 0 ? <span className="text-muted">Nobody</span> : names.length <= 3 ? names.join(", ") : `${names.length} teams`}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-sm text-muted">In stock is what the lab holds minus what teams hold and what is written off as damaged or lost.</p>
    </>
  );
}

// ───────────── log ─────────────
async function LogTab({ s, teamFilter, teams }: { s: Awaited<ReturnType<typeof db>>; teamFilter: string | undefined; teams: Team[] }) {
  const rows = teamFilter ? await ledgerFor(s, teamFilter, 100) : await s.list<LedgerEntry>(C.ledger, { orderBy: "at", dir: "desc", limit: 100 });
  return (
    <>
      <form method="get" action="/host/desk" className="mb-4 flex flex-wrap items-end gap-3">
        <input type="hidden" name="tab" value="log" />
        <label className="block min-w-48">
          <span className="mb-1.5 block text-sm font-bold text-soft">Team</span>
          <select name="team" defaultValue={teamFilter ?? ""} className="field">
            <option value="">All teams</option>
            {teams.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" className="inline-flex h-11 items-center rounded-lg border border-line px-4 text-[15px] font-bold text-soft transition hover:bg-fg/5">
          Show
        </button>
      </form>
      <LedgerTable rows={rows} showTeam />
    </>
  );
}

function LedgerTable({ rows, showTeam }: { rows: LedgerEntry[]; showTeam: boolean }) {
  if (rows.length === 0) return <Empty title="Nothing logged yet">Issuing and taking back parts shows up here.</Empty>;
  return (
    <>
      {/* phones: one card per change */}
      <ul className="space-y-2 sm:hidden">
        {rows.map((e) => (
          <li key={e.id} className="rounded-xl border border-line bg-panel/80 p-3">
            <div className="flex items-center justify-between gap-3">
              <p className="min-w-0 font-bold leading-snug">{partName(e.partId)}</p>
              <Badge tone={MOVE[e.type].tone}>
                {MOVE[e.type].label} {e.qty}
              </Badge>
            </div>
            <p className="mt-1 text-sm text-soft">{showTeam ? `${e.teamName}, ${e.byName}` : e.byName}</p>
            <p className="mt-0.5 text-xs text-muted">
              {fmtDateTime(e.at)}
              {e.note ? `. ${e.note}` : ""}
            </p>
          </li>
        ))}
      </ul>
      {/* larger screens: a table */}
      <Panel className="hidden p-0 sm:block sm:p-0">
        <div className="overflow-x-auto">
          <table className="tbl min-w-[36rem]">
            <thead>
              <tr>
                <th>When</th>
                {showTeam ? <th>Team</th> : null}
                <th>Part</th>
                <th>What</th>
                <th>By</th>
                <th>Note</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((e) => (
                <tr key={e.id}>
                  <td className="whitespace-nowrap text-muted">{fmtDateTime(e.at)}</td>
                  {showTeam ? <td className="font-bold">{e.teamName}</td> : null}
                  <td>{partName(e.partId)}</td>
                  <td className="whitespace-nowrap">
                    <Badge tone={MOVE[e.type].tone}>
                      {MOVE[e.type].label} {e.qty}
                    </Badge>
                  </td>
                  <td className="text-soft">{e.byName}</td>
                  <td className="text-muted">{e.note || "None"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </>
  );
}
