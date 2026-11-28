// Firestore is stricter than the demo database. The demo database keeps whatever it is given, so a mistake that
// Firestore refuses (an undefined in an update, a Date, an array inside an array, a bad document id) passes every test
// and then fails on the real site. This file checks writes the way Firestore would. The test suite switches it on
// (AURIX_STRICT_STORE=1, see vitest.config.ts), and the Firestore stand-in used by the adapter tests calls it too.

export const strictStore = (): boolean => process.env.AURIX_STRICT_STORE === "1";

/** Firestore stops at 1 MiB (1,048,576 bytes) a document. The check stays a little under it. */
export const MAX_DOC_BYTES = 1_000_000;
/** Firestore has limited the writes in one transaction or batch; stay at the old, lower number. */
export const MAX_TX_WRITES = 500;

const MAX_DEPTH = 20;
// names that start and end with two underscores belong to Firestore itself
const DUNDER = /^__.*__$/;
const PLAIN_FIELD = /^[A-Za-z_][A-Za-z0-9_]*$/;
const bytes = (s: string): number => Buffer.byteLength(s, "utf8");

export class StrictStoreError extends Error {
  constructor(message: string) {
    super(`Firestore would refuse this: ${message}`);
    this.name = "StrictStoreError";
  }
}

export function isPlainObject(v: unknown): v is Record<string, unknown> {
  if (v === null || typeof v !== "object") return false;
  const proto = Object.getPrototypeOf(v);
  return proto === Object.prototype || proto === null;
}

/** A collection name and a document id, for a read or a write. */
export function checkId(col: string, id: string): void {
  if (typeof col !== "string" || col === "" || col.includes("/")) throw new StrictStoreError(`"${String(col)}" is not a collection name`);
  if (typeof id !== "string" || id === "" || id.includes("/") || id === "." || id === ".." || DUNDER.test(id) || bytes(id) > 1500) {
    throw new StrictStoreError(`"${String(id)}" is not a valid document id in ${col}`);
  }
}

function checkValue(v: unknown, path: string, depth: number, inArray: boolean): void {
  if (v === undefined) {
    // On an object, Firestore (with ignoreUndefinedProperties) leaves the field out. In an array it is an error.
    if (inArray) throw new StrictStoreError(`${path} is undefined inside an array`);
    return;
  }
  if (v === null) return;
  const t = typeof v;
  if (t === "string" || t === "boolean" || t === "number") return;
  if (t === "bigint" || t === "function" || t === "symbol") throw new StrictStoreError(`${path} is a ${t}`);
  if (depth > MAX_DEPTH) throw new StrictStoreError(`${path} is nested more than ${MAX_DEPTH} levels deep`);
  if (Array.isArray(v)) {
    if (inArray) throw new StrictStoreError(`${path} is an array inside an array`);
    v.forEach((x, i) => checkValue(x, `${path}[${i}]`, depth + 1, true));
    return;
  }
  if (v instanceof Date) throw new StrictStoreError(`${path} is a Date; it comes back as a Timestamp, not text. Store an ISO string`);
  if (!isPlainObject(v)) throw new StrictStoreError(`${path} is a ${(v as object).constructor?.name ?? "custom object"}, not a plain object`);
  for (const [k, x] of Object.entries(v)) {
    if (k === "" || DUNDER.test(k) || bytes(k) > 1500) throw new StrictStoreError(`${path} has the field name "${k}", which Firestore does not allow`);
    checkValue(x, `${path}.${k}`, depth + 1, false);
  }
}

/** Drop the undefined fields, as Firestore does with ignoreUndefinedProperties. */
export function stripUndefined<T>(v: T): T {
  if (Array.isArray(v)) return v.map((x) => stripUndefined(x)) as T;
  if (isPlainObject(v)) {
    const out: Record<string, unknown> = {};
    for (const [k, x] of Object.entries(v)) if (x !== undefined) out[k] = stripUndefined(x);
    return out as T;
  }
  return v;
}

export function checkSize(col: string, id: string, doc: unknown): void {
  const size = bytes(JSON.stringify(doc) ?? "");
  if (size > MAX_DOC_BYTES) throw new StrictStoreError(`${col}/${id} is about ${size} bytes; a document can hold 1 MiB`);
}

/** A whole-document write (set). */
export function checkSet(col: string, id: string, data: unknown): void {
  checkId(col, id);
  if (!isPlainObject(data)) throw new StrictStoreError(`${col}/${id} must be written from a plain object`);
  checkValue(data, `${col}/${id}`, 0, false);
}

/** A partial write (update). Its keys are read as field paths, and undefined is skipped, not cleared. */
export function checkUpdate(col: string, id: string, patch: unknown): void {
  checkId(col, id);
  if (!isPlainObject(patch)) throw new StrictStoreError(`the update of ${col}/${id} must be a plain object`);
  const keys = Object.keys(patch);
  if (keys.length === 0) throw new StrictStoreError(`the update of ${col}/${id} changes nothing`);
  for (const k of keys) {
    if (!PLAIN_FIELD.test(k) || DUNDER.test(k)) {
      throw new StrictStoreError(`the update of ${col}/${id} uses "${k}"; update keys are field paths (a dot means a nested field), so use a plain name`);
    }
    if (patch[k] === undefined) throw new StrictStoreError(`the update of ${col}/${id} sets ${k} to undefined; Firestore skips it instead of clearing it. Use null`);
    checkValue(patch[k], `${col}/${id}.${k}`, 1, false);
  }
}

/** Equality filters. Firestore refuses undefined, and a field that is missing matches nothing, not even null. */
export function checkWhere(col: string, where: Record<string, unknown>): void {
  for (const [k, v] of Object.entries(where)) {
    if (!PLAIN_FIELD.test(k)) throw new StrictStoreError(`a filter on ${col} uses "${k}", which is not a plain field name`);
    if (v === undefined) throw new StrictStoreError(`a filter on ${col}.${k} is undefined; Firestore needs a value (null matches a field that is null)`);
  }
}

export function matchesWhere(row: object, where: Record<string, unknown>): boolean {
  const r = row as Record<string, unknown>;
  return Object.entries(where).every(([k, v]) => Object.prototype.hasOwnProperty.call(r, k) && r[k] === v);
}
