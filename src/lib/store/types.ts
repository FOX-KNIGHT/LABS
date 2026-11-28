/** Equality filters only. This keeps both stores simple and needs no Firestore indexes. */
export type Eq = Record<string, string | number | boolean | null>;

export interface ListOpts {
  where?: Eq;
  orderBy?: string;
  dir?: "asc" | "desc";
  limit?: number;
}

export interface Reader {
  get<T>(col: string, id: string): Promise<T | null>;
  list<T>(col: string, opts?: ListOpts): Promise<T[]>;
}

/**
 * Inside a transaction, reads see the committed state and writes are applied together when the callback returns.
 * Never rely on reading back something you just wrote in the same transaction.
 */
export interface Tx extends Reader {
  set(col: string, id: string, data: object): void;
  update(col: string, id: string, patch: Record<string, unknown>): void;
  delete(col: string, id: string): void;
}

export interface Store extends Reader {
  set(col: string, id: string, data: object): Promise<void>;
  update(col: string, id: string, patch: Record<string, unknown>): Promise<void>;
  delete(col: string, id: string): Promise<void>;
  /**
   * How many documents match an equality filter, without reading them. Firestore bills one read for every 1,000 documents
   * counted (at least one), where list() bills one for every document, so use this whenever only the number is shown.
   */
  count(col: string, where?: Eq): Promise<number>;
  /** The callback may run more than once (Firestore retries on contention), so keep it free of side effects. */
  transaction<R>(fn: (tx: Tx) => Promise<R>): Promise<R>;
  /** Remove every document of the given collections (demo reset). */
  clear(cols: string[]): Promise<void>;
}
