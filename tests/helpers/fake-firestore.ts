// A small stand-in for the part of Firestore that src/lib/store/firestore.ts uses (collection, doc, where, orderBy, limit,
// get, set, update, delete, batch, runTransaction), with Firestore's own rules for what it accepts and refuses.
// It lets the tests run FirestoreStore, which otherwise never runs without a real project. It is not Firestore:
// it knows nothing about locks, indexes beyond the one rule below, or timing.

import { MAX_TX_WRITES, checkSet, checkUpdate, checkWhere, matchesWhere, stripUndefined } from "@/lib/store/strict";

type Doc = Record<string, unknown>;

/** What Firestore's client throws when a call fails: an Error whose `code` is the gRPC status number. */
export function grpcError(code: number, name: string, message: string): Error & { code: number } {
  return Object.assign(new Error(`${code} ${name}: ${message}`), { code });
}

export class Snap {
  constructor(
    readonly ref: Ref,
    private doc: Doc | undefined,
  ) {}
  get exists(): boolean {
    return this.doc !== undefined;
  }
  get id(): string {
    return this.ref.id;
  }
  data(): Doc | undefined {
    return this.doc === undefined ? undefined : structuredClone(this.doc);
  }
}

export class Ref {
  constructor(
    readonly fs: FakeFirestore,
    readonly col: string,
    readonly id: string,
  ) {}
  async get(): Promise<Snap> {
    this.fs.call(`get ${this.col}/${this.id}`);
    this.fs.docsRead += 1;
    return new Snap(this, this.fs.peek(this.col, this.id));
  }
  async set(data: object): Promise<void> {
    this.fs.call(`set ${this.col}/${this.id}`);
    this.fs.applySet(this.col, this.id, data);
  }
  async update(patch: Record<string, unknown>): Promise<void> {
    this.fs.call(`update ${this.col}/${this.id}`);
    this.fs.applyUpdate(this.col, this.id, patch);
  }
  async delete(): Promise<void> {
    this.fs.call(`delete ${this.col}/${this.id}`);
    this.fs.applyDelete(this.col, this.id);
  }
}

export interface QuerySnap {
  docs: Snap[];
  size: number;
  empty: boolean;
}

export class Query {
  constructor(
    readonly fs: FakeFirestore,
    readonly col: string,
    readonly filters: [string, unknown][] = [],
    readonly order: { field: string; dir: "asc" | "desc" } | null = null,
    readonly max: number | null = null,
  ) {}

  where(field: string, op: string, value: unknown): Query {
    if (op !== "==") throw new Error(`this stand-in only knows "==", not "${op}"`);
    checkWhere(this.col, { [field]: value });
    return new Query(this.fs, this.col, [...this.filters, [field, value]], this.order, this.max);
  }
  orderBy(field: string, dir: "asc" | "desc" = "asc"): Query {
    return new Query(this.fs, this.col, this.filters, { field, dir }, this.max);
  }
  limit(n: number): Query {
    return new Query(this.fs, this.col, this.filters, this.order, n);
  }

  run(): QuerySnap {
    // Firestore needs a composite index for an equality filter on one field with an order on another
    if (this.filters.length > 0 && this.order && !this.filters.some(([k]) => k === this.order?.field)) {
      throw grpcError(9, "FAILED_PRECONDITION", "The query requires an index.");
    }
    let rows = [...(this.fs.cols.get(this.col)?.entries() ?? [])].filter(([, d]) => this.filters.every(([k, v]) => matchesWhere(d, { [k]: v })));
    if (this.order) {
      const { field, dir } = this.order;
      rows = rows.filter(([, d]) => d[field] !== undefined); // a document without the field is left out
      rows.sort(([, a], [, b]) => {
        const x = a[field] as string | number;
        const y = b[field] as string | number;
        return x === y ? 0 : (x < y ? -1 : 1) * (dir === "desc" ? -1 : 1);
      });
    }
    if (this.max !== null) rows = rows.slice(0, this.max);
    const docs = rows.map(([id, d]) => new Snap(new Ref(this.fs, this.col, id), d));
    this.fs.queries.push({ col: this.col, filters: this.filters.map(([k]) => k), orderBy: this.order?.field ?? null, limit: this.max, returned: docs.length });
    this.fs.docsRead += Math.max(1, docs.length); // billed for every document returned, at least one
    return { docs, size: docs.length, empty: docs.length === 0 };
  }

  async get(): Promise<QuerySnap> {
    this.fs.call(`query ${this.col}`);
    return this.run();
  }

  /** An aggregation: the number of matches, billed one read for every 1,000 documents counted (at least one). */
  count(): { get(): Promise<{ data(): { count: number } }> } {
    return {
      get: async () => {
        this.fs.call(`count ${this.col}`);
        const n = this.matches();
        this.fs.counts.push({ col: this.col, filters: this.filters.map(([k]) => k), counted: n });
        this.fs.docsRead += Math.max(1, Math.ceil(n / 1000));
        return { data: () => ({ count: n }) };
      },
    };
  }

  private matches(): number {
    return [...(this.fs.cols.get(this.col)?.values() ?? [])].filter((d) => this.filters.every(([k, v]) => matchesWhere(d, { [k]: v }))).length;
  }
}

export class Col extends Query {
  doc(id: string): Ref {
    return new Ref(this.fs, this.col, id);
  }
}

class Tx {
  private writes: (() => void)[] = [];
  private wrote = false;
  constructor(private fs: FakeFirestore) {}

  async get(target: Ref | Query): Promise<Snap | QuerySnap> {
    if (this.wrote) throw new Error("Firestore transactions require all reads to be executed before all writes.");
    this.fs.call("transaction read");
    if (target instanceof Ref) {
      this.fs.docsRead += 1;
      return new Snap(target, this.fs.peek(target.col, target.id));
    }
    return target.run();
  }
  set(ref: Ref, data: object): this {
    checkSet(ref.col, ref.id, data); // Firestore checks the data when the call is made
    this.wrote = true;
    this.writes.push(() => this.fs.applySet(ref.col, ref.id, data));
    return this;
  }
  update(ref: Ref, patch: Record<string, unknown>): this {
    checkUpdate(ref.col, ref.id, patch);
    this.wrote = true;
    this.writes.push(() => this.fs.applyUpdate(ref.col, ref.id, patch));
    return this;
  }
  delete(ref: Ref): this {
    this.wrote = true;
    this.writes.push(() => this.fs.applyDelete(ref.col, ref.id));
    return this;
  }
  commit(): void {
    if (this.writes.length > MAX_TX_WRITES) throw grpcError(3, "INVALID_ARGUMENT", "too many writes in one transaction");
    for (const w of this.writes) w();
  }
}

class Batch {
  private ops: Ref[] = [];
  constructor(private fs: FakeFirestore) {}
  delete(ref: Ref): this {
    this.ops.push(ref);
    return this;
  }
  async commit(): Promise<void> {
    this.fs.call("batch commit");
    if (this.ops.length > MAX_TX_WRITES) throw grpcError(3, "INVALID_ARGUMENT", "too many writes in one batch");
    this.fs.batchSizes.push(this.ops.length);
    for (const r of this.ops) this.fs.applyDelete(r.col, r.id);
  }
}

export class FakeFirestore {
  cols = new Map<string, Map<string, Doc>>();
  /** Documents billed so far: one per lookup, one per document a query returns (at least one per query). */
  docsRead = 0;
  writes = 0;
  attempts = 0;
  calls: string[] = [];
  queries: { col: string; filters: string[]; orderBy: string | null; limit: number | null; returned: number }[] = [];
  batchSizes: number[] = [];
  counts: { col: string; filters: string[]; counted: number }[] = [];
  settingsApplied: { ignoreUndefinedProperties?: boolean } | null = null;
  /** Errors to throw from the next calls, one each. */
  failNext: unknown[] = [];
  /** Abort this many transaction attempts, as Firestore does when another change gets in the way. */
  abortNext = 0;
  private used = false;

  reset(): void {
    this.cols.clear();
    this.docsRead = 0;
    this.writes = 0;
    this.attempts = 0;
    this.calls = [];
    this.queries = [];
    this.batchSizes = [];
    this.counts = [];
    this.failNext = [];
    this.abortNext = 0;
  }

  settings(s: { ignoreUndefinedProperties?: boolean }): void {
    if (this.used || this.settingsApplied) {
      throw new Error("Firestore has already been initialized. You can only call settings() once, and only before calling any other methods on a Firestore object.");
    }
    this.settingsApplied = s;
  }

  call(what: string): void {
    this.used = true;
    this.calls.push(what);
    const e = this.failNext.shift();
    if (e) throw e;
  }

  collection(name: string): Col {
    return new Col(this, name);
  }

  batch(): Batch {
    return new Batch(this);
  }

  async runTransaction<T>(cb: (t: Tx) => Promise<T>): Promise<T> {
    this.call("runTransaction");
    for (let attempt = 1; ; attempt++) {
      this.attempts++;
      const t = new Tx(this);
      const result = await cb(t);
      if (this.abortNext > 0 && attempt < 5) {
        this.abortNext--;
        continue; // the writes of an aborted attempt are thrown away
      }
      t.commit();
      return result;
    }
  }

  peek(col: string, id: string): Doc | undefined {
    return this.cols.get(col)?.get(id);
  }

  applySet(col: string, id: string, data: object): void {
    checkSet(col, id, data);
    if (!this.settingsApplied?.ignoreUndefinedProperties && JSON.stringify(data) !== JSON.stringify(stripUndefined(data))) {
      throw new Error('Value for argument "data" is not a valid Firestore document. Cannot use "undefined" as a Firestore value.');
    }
    this.writes++;
    let c = this.cols.get(col);
    if (!c) this.cols.set(col, (c = new Map()));
    c.set(id, structuredClone(stripUndefined(data)) as Doc);
  }

  applyUpdate(col: string, id: string, patch: Record<string, unknown>): void {
    checkUpdate(col, id, patch);
    const cur = this.peek(col, id);
    if (!cur) throw grpcError(5, "NOT_FOUND", `No document to update: projects/test/databases/(default)/documents/${col}/${id}`);
    this.writes++;
    this.cols.get(col)?.set(id, { ...cur, ...(structuredClone(stripUndefined(patch)) as Doc) });
  }

  applyDelete(col: string, id: string): void {
    this.writes++;
    this.cols.get(col)?.delete(id);
  }
}
