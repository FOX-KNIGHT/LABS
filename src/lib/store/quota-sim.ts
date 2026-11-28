import { QuotaError } from "./quota";
import type { Eq, ListOpts, Store, Tx } from "./types";

export type QuotaSimMode = "off" | "reads" | "writes" | "all";
export const QUOTA_SIM_MODES: QuotaSimMode[] = ["off", "reads", "writes", "all"];

/** Where the running simulator can be found. A plain global, because development servers load a module more than once. */
export const quotaSimHandle = (): { mode: QuotaSimMode } | undefined => (globalThis as unknown as { __aurixQuotaSim?: { mode: QuotaSimMode } }).__aurixQuotaSim;

/**
 * Development only: wraps a store and, on demand, answers like the real database does when its daily allowance is used up,
 * so the "resting" page and the calm messages can be tried in a browser. Real deployments never wrap their store.
 */
export class QuotaSimStore implements Store {
  mode: QuotaSimMode = "off";
  constructor(private inner: Store) {
    (globalThis as unknown as { __aurixQuotaSim?: QuotaSimStore }).__aurixQuotaSim = this;
  }

  private stopReads(): void {
    if (this.mode === "reads" || this.mode === "all") throw new QuotaError();
  }
  private stopWrites(): void {
    if (this.mode === "writes" || this.mode === "all") throw new QuotaError();
  }

  async get<T>(col: string, id: string): Promise<T | null> {
    this.stopReads();
    return this.inner.get<T>(col, id);
  }

  async list<T>(col: string, opts?: ListOpts): Promise<T[]> {
    this.stopReads();
    return this.inner.list<T>(col, opts);
  }

  async count(col: string, where?: Eq): Promise<number> {
    this.stopReads();
    return this.inner.count(col, where);
  }

  async set(col: string, id: string, data: object): Promise<void> {
    this.stopWrites();
    return this.inner.set(col, id, data);
  }

  async update(col: string, id: string, patch: Record<string, unknown>): Promise<void> {
    this.stopWrites();
    return this.inner.update(col, id, patch);
  }

  async delete(col: string, id: string): Promise<void> {
    this.stopWrites();
    return this.inner.delete(col, id);
  }

  transaction<R>(fn: (tx: Tx) => Promise<R>): Promise<R> {
    return this.inner.transaction((tx) =>
      fn({
        get: async <T>(col: string, id: string) => {
          this.stopReads();
          return tx.get<T>(col, id);
        },
        list: async <T>(col: string, opts?: ListOpts) => {
          this.stopReads();
          return tx.list<T>(col, opts);
        },
        set: (col, id, data) => {
          this.stopWrites();
          tx.set(col, id, data);
        },
        update: (col, id, patch) => {
          this.stopWrites();
          tx.update(col, id, patch);
        },
        delete: (col, id) => {
          this.stopWrites();
          tx.delete(col, id);
        },
      }),
    );
  }

  clear(cols: string[]): Promise<void> {
    return this.inner.clear(cols);
  }
}
