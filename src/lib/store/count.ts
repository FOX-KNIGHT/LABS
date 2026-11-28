import type { Eq, ListOpts, Reader, Store, Tx } from "./types";
import { finishList, pushesDown } from "./util";

/**
 * Wraps a store and counts the documents it reads and writes, the way Firestore bills them
 * (a lookup is one read, a query is one read per document it matches, at least one).
 * Used by tests and by the development read counter; real deployments never wrap their store.
 */
export class CountingStore implements Store {
  reads = 0;
  writes = 0;
  /** Reads per collection, to see which lists a page is paying for. */
  byCollection: Record<string, number> = {};
  constructor(private inner: Store) {}

  /**
   * A query is billed for every document that matches the equality filter, before any ordering or limit is applied.
   * With no filter, an order and a limit are answered by Firestore itself (see pushesDown), so only the returned documents are billed.
   */
  private async billedList<T>(from: Reader, col: string, opts?: ListOpts): Promise<T[]> {
    const matched = await from.list<T>(col, opts?.where ? { where: opts.where } : undefined);
    this.bill(col, Math.max(1, pushesDown(opts) ? Math.min(matched.length, opts.limit) : matched.length));
    return finishList(matched as object[], { orderBy: opts?.orderBy, dir: opts?.dir, limit: opts?.limit }) as T[];
  }

  private bill(col: string, n: number): void {
    this.reads += n;
    this.byCollection[col] = (this.byCollection[col] ?? 0) + n;
  }

  async get<T>(col: string, id: string): Promise<T | null> {
    this.bill(col, 1);
    return this.inner.get<T>(col, id);
  }

  /** A count is billed one read for every 1,000 documents it counts, at least one. */
  async count(col: string, where?: Eq): Promise<number> {
    const n = await this.inner.count(col, where);
    this.bill(col, Math.max(1, Math.ceil(n / 1000)));
    return n;
  }

  list<T>(col: string, opts?: ListOpts): Promise<T[]> {
    return this.billedList<T>(this.inner, col, opts);
  }

  async set(col: string, id: string, data: object): Promise<void> {
    this.writes++;
    return this.inner.set(col, id, data);
  }

  async update(col: string, id: string, patch: Record<string, unknown>): Promise<void> {
    this.writes++;
    return this.inner.update(col, id, patch);
  }

  async delete(col: string, id: string): Promise<void> {
    this.writes++;
    return this.inner.delete(col, id);
  }

  transaction<R>(fn: (tx: Tx) => Promise<R>): Promise<R> {
    return this.inner.transaction((tx) =>
      fn({
        get: async <T>(col: string, id: string) => {
          this.bill(col, 1);
          return tx.get<T>(col, id);
        },
        list: <T>(col: string, opts?: ListOpts) => this.billedList<T>(tx, col, opts),
        set: (col, id, data) => {
          this.writes++;
          tx.set(col, id, data);
        },
        update: (col, id, patch) => {
          this.writes++;
          tx.update(col, id, patch);
        },
        delete: (col, id) => {
          this.writes++;
          tx.delete(col, id);
        },
      }),
    );
  }

  clear(cols: string[]): Promise<void> {
    return this.inner.clear(cols);
  }
}
