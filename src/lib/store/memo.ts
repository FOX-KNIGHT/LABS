import { cache } from "react";
import type { Eq, ListOpts, Store, Tx } from "./types";

export interface MemoScope {
  /** the write generation these remembered reads belong to */
  gen: number;
  reads: Map<string, Promise<unknown>>;
}

const fresh = (): MemoScope => ({ gen: -1, reads: new Map() });

/**
 * One scope per page request. React's cache() gives every request its own object; outside a request
 * (tests, scripts) there is no such thing, so each call gets an empty scope and nothing is remembered.
 */
const requestScope: () => MemoScope = typeof cache === "function" ? cache(fresh) : fresh;

// Counts every write this server has made. A read remembered before a write is thrown away.
let generation = 0;

/**
 * Remembers reads for the length of one request. A page and its layout often ask for the same document
 * (the settings, the team list), and Firestore bills each ask. Nothing outlives the request, and any write
 * clears what was remembered, so a page never shows data older than its own request.
 * Reads inside a transaction are never remembered: they must be current.
 */
export class MemoStore implements Store {
  constructor(
    readonly inner: Store,
    private scope: () => MemoScope = requestScope,
  ) {}

  private remember<T>(key: string, read: () => Promise<T>): Promise<T> {
    const sc = this.scope();
    if (sc.gen !== generation) {
      sc.reads.clear();
      sc.gen = generation;
    }
    let p = sc.reads.get(key) as Promise<T> | undefined;
    if (!p) {
      p = read();
      sc.reads.set(key, p);
      // a failed read is not worth remembering
      p.catch(() => sc.reads.delete(key));
    }
    // callers may change what they get back, so each one gets its own copy
    return p.then((v) => structuredClone(v));
  }

  get<T>(col: string, id: string): Promise<T | null> {
    return this.remember(`get:${col}/${id}`, () => this.inner.get<T>(col, id));
  }

  list<T>(col: string, opts?: ListOpts): Promise<T[]> {
    return this.remember(`list:${col}:${JSON.stringify(opts ?? {})}`, () => this.inner.list<T>(col, opts));
  }

  count(col: string, where?: Eq): Promise<number> {
    return this.remember(`count:${col}:${JSON.stringify(where ?? {})}`, () => this.inner.count(col, where));
  }

  private async write<R>(op: () => Promise<R>): Promise<R> {
    generation++;
    try {
      return await op();
    } finally {
      generation++;
    }
  }

  set(col: string, id: string, data: object): Promise<void> {
    return this.write(() => this.inner.set(col, id, data));
  }

  update(col: string, id: string, patch: Record<string, unknown>): Promise<void> {
    return this.write(() => this.inner.update(col, id, patch));
  }

  delete(col: string, id: string): Promise<void> {
    return this.write(() => this.inner.delete(col, id));
  }

  transaction<R>(fn: (tx: Tx) => Promise<R>): Promise<R> {
    return this.write(() => this.inner.transaction(fn));
  }

  clear(cols: string[]): Promise<void> {
    return this.write(() => this.inner.clear(cols));
  }
}
