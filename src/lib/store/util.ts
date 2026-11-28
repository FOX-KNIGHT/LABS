import type { ListOpts } from "./types";

/**
 * A list with no equality filter but an order and a limit is answered by Firestore itself, which then bills only the
 * documents it returns (the activity log and the parts log depend on this: they grow all event long). Ordering by one
 * field needs no index. A document without that field would be left out, so use it only for fields every document has.
 * With a filter, the order and the limit are applied here, after every match has been read.
 */
export function pushesDown(opts?: ListOpts): opts is ListOpts & { orderBy: string; limit: number } {
  return Boolean(opts?.orderBy && opts.limit && Object.keys(opts.where ?? {}).length === 0);
}

/** Filter, sort and limit rows in memory. Collections here are small (tens to a few hundred documents). */
export function finishList<T extends object>(rows: T[], opts?: ListOpts): T[] {
  let out = rows;
  const where = opts?.where;
  if (where) {
    out = out.filter((r) => Object.entries(where).every(([k, v]) => ((r as Record<string, unknown>)[k] ?? null) === v));
  }
  if (opts?.orderBy) {
    const k = opts.orderBy;
    const dir = opts.dir === "desc" ? -1 : 1;
    out = [...out].sort((a, b) => {
      const x = (a as Record<string, unknown>)[k] as string | number | null | undefined;
      const y = (b as Record<string, unknown>)[k] as string | number | null | undefined;
      if (x === y) return 0;
      if (x == null) return 1;
      if (y == null) return -1;
      return (x < y ? -1 : 1) * dir;
    });
  }
  if (opts?.limit) out = out.slice(0, opts.limit);
  return out;
}
