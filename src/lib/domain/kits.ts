import { C, type Actor, type KitDoc, type LedgerEntry, type LedgerType, type StockDoc, type Team } from "@/lib/types";
import { FAMILY_KIT, LAB_STOCK, PART_ORDER, SHARED_ITEMS, isSharedItem, partName, type Qty } from "@/content/kits";
import { getTrack } from "@/content/tracks";
import { isPartId, type PartId } from "@/content/part-types";
import { newId, now } from "@/lib/ids";
import { ok, Rejected, type ActionResult } from "@/lib/result";
import type { Store } from "@/lib/store";
import { logTx } from "./common";

/** What a team must hold: the kit of its track's family. Null until the team has a track. */
export function requiredKit(team: Pick<Team, "trackId">): Qty | null {
  const t = getTrack(team.trackId);
  return t ? FAMILY_KIT[t.family] : null;
}

export interface KitLine {
  partId: PartId;
  required: number;
  held: number;
  status: "pending" | "partial" | "issued";
  /** how many the team's track actually uses */
  uses: number;
}

export function kitLines(team: Pick<Team, "trackId">, kit: Pick<KitDoc, "issued"> | null): KitLine[] | null {
  const req = requiredKit(team);
  if (!req) return null;
  const track = getTrack(team.trackId);
  return PART_ORDER.filter((p) => (req[p] ?? 0) > 0).map((p) => {
    const required = req[p] ?? 0;
    const held = kit?.issued[p] ?? 0;
    return { partId: p, required, held, status: held >= required ? "issued" : held > 0 ? "partial" : "pending", uses: track?.uses[p] ?? 0 } as KitLine;
  });
}

export interface StockRow {
  partId: PartId;
  total: number;
  out: number;
  writtenOff: number;
  available: number;
  holders: { teamId: string; qty: number }[];
}

export async function stockRows(s: Store): Promise<StockRow[]> {
  const [kits, stocks] = await Promise.all([s.list<KitDoc>(C.kits), s.list<StockDoc>(C.stock)]);
  return PART_ORDER.map((partId) => {
    const holders = kits.map((k) => ({ teamId: k.teamId, qty: k.issued[partId] ?? 0 })).filter((h) => h.qty > 0);
    const out = holders.reduce((n, h) => n + h.qty, 0);
    const writtenOff = stocks.find((x) => x.partId === partId)?.writtenOff ?? 0;
    const total = LAB_STOCK[partId];
    return { partId, total, out, writtenOff, available: total - out - writtenOff, holders };
  });
}

export interface Move {
  partId: PartId;
  qty: number;
  type: LedgerType;
}

/** Issue, return, or write off parts for one team, all in one transaction. */
export async function moveParts(s: Store, actor: Actor, teamId: string, moves: Move[], note = ""): Promise<ActionResult> {
  if (moves.length === 0) throw new Rejected("Nothing to do.");
  for (const m of moves) {
    if (!isPartId(m.partId) || !Number.isInteger(m.qty) || m.qty < 1 || m.qty > 50) throw new Rejected("Check the part and quantity.");
  }
  return s.transaction(async (tx) => {
    const team = await tx.get<Team>(C.teams, teamId);
    if (!team) throw new Rejected("Team not found.");
    const kits = await tx.list<KitDoc>(C.kits);
    const stocks = await tx.list<StockDoc>(C.stock);
    const mine: KitDoc = structuredClone(kits.find((k) => k.teamId === teamId) ?? { teamId, issued: {}, updatedAt: now() });
    const required = requiredKit(team);
    const out = new Map<PartId, number>();
    for (const k of kits) for (const [p, n] of Object.entries(k.issued)) out.set(p as PartId, (out.get(p as PartId) ?? 0) + (n ?? 0));
    const wo = new Map(stocks.map((x) => [x.partId, x.writtenOff]));
    const woChanged = new Set<PartId>();
    const entries: LedgerEntry[] = [];
    for (const mv of moves) {
      const have = mine.issued[mv.partId] ?? 0;
      const name = partName(mv.partId);
      if (mv.type === "issue") {
        if (isSharedItem(mv.partId)) {
          if (have + mv.qty > 1) throw new Rejected(`${name}: a team can borrow only 1 at a time.`);
        } else {
          if (!required) throw new Rejected(`${team.name} has not picked a track yet.`);
          const need = required[mv.partId] ?? 0;
          if (have + mv.qty > need) throw new Rejected(`${name}: ${team.name} needs ${need} and already holds ${have}.`);
        }
        const avail = LAB_STOCK[mv.partId] - (out.get(mv.partId) ?? 0) - (wo.get(mv.partId) ?? 0);
        if (mv.qty > avail) throw new Rejected(`${name}: only ${Math.max(avail, 0)} in stock.`);
        mine.issued[mv.partId] = have + mv.qty;
        out.set(mv.partId, (out.get(mv.partId) ?? 0) + mv.qty);
      } else {
        if (mv.qty > have) throw new Rejected(`${name}: ${team.name} holds ${have}.`);
        if (have - mv.qty === 0) delete mine.issued[mv.partId];
        else mine.issued[mv.partId] = have - mv.qty;
        out.set(mv.partId, (out.get(mv.partId) ?? 0) - mv.qty);
        if (mv.type !== "return") {
          wo.set(mv.partId, (wo.get(mv.partId) ?? 0) + mv.qty);
          woChanged.add(mv.partId);
        }
      }
      entries.push({ id: newId("l"), at: now(), teamId, teamName: team.name, partId: mv.partId, qty: mv.qty, type: mv.type, by: actor.email, byName: actor.name, note: note.trim().slice(0, 200) });
    }
    tx.set(C.kits, teamId, { ...mine, updatedAt: now() });
    woChanged.forEach((p) => tx.set(C.stock, p, { partId: p, writtenOff: wo.get(p) ?? 0 }));
    entries.forEach((e) => tx.set(C.ledger, e.id, e));
    const count = (t: LedgerType) => entries.filter((e) => e.type === t).reduce((n, e) => n + e.qty, 0);
    const bits = (["issue", "return", "damaged", "lost"] as LedgerType[]).filter((t) => count(t)).map((t) => `${count(t)} ${t === "issue" ? "issued" : t === "return" ? "returned" : t}`);
    logTx(tx, actor, "kit.move", `${team.name}: ${bits.join(", ")}`, teamId);
    return ok(`${team.name}: ${bits.join(", ")}.`);
  });
}

/** Issue every missing part of the team's kit that is in stock. */
export async function issueFullKit(s: Store, actor: Actor, teamId: string): Promise<ActionResult> {
  const team = await s.get<Team>(C.teams, teamId);
  if (!team) throw new Rejected("Team not found.");
  const req = requiredKit(team);
  if (!req) throw new Rejected(`${team.name} has not picked a track yet.`);
  const [kit, rows] = await Promise.all([s.get<KitDoc>(C.kits, teamId), stockRows(s)]);
  const moves: Move[] = [];
  const short: string[] = [];
  for (const p of PART_ORDER) {
    const need = (req[p] ?? 0) - (kit?.issued[p] ?? 0);
    if (need <= 0) continue;
    const avail = rows.find((r) => r.partId === p)?.available ?? 0;
    const give = Math.min(need, Math.max(avail, 0));
    if (give > 0) moves.push({ partId: p, qty: give, type: "issue" });
    if (give < need) short.push(`${partName(p)} x${need - give}`);
  }
  if (moves.length === 0) throw new Rejected(short.length ? `Out of stock: ${short.join(", ")}.` : "The kit is already complete.");
  const r = await moveParts(s, actor, teamId, moves, "Full kit");
  return r.ok && short.length ? ok(`${r.message ?? ""} Short: ${short.join(", ")}.`) : r;
}

/** Take back everything a team holds, in good condition. */
export async function returnAll(s: Store, actor: Actor, teamId: string): Promise<ActionResult> {
  const kit = await s.get<KitDoc>(C.kits, teamId);
  const moves: Move[] = Object.entries(kit?.issued ?? {})
    .filter(([, n]) => (n ?? 0) > 0)
    .map(([p, n]) => ({ partId: p as PartId, qty: n as number, type: "return" as const }));
  if (moves.length === 0) throw new Rejected("This team holds nothing.");
  return moveParts(s, actor, teamId, moves, "Returned all");
}

export const SHARED: readonly PartId[] = SHARED_ITEMS;

export async function ledgerFor(s: Store, teamId: string, limit = 60): Promise<LedgerEntry[]> {
  return s.list<LedgerEntry>(C.ledger, { where: { teamId }, orderBy: "at", dir: "desc", limit });
}
