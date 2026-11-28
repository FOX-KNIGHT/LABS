import { beforeEach, describe, expect, it, vi } from "vitest";
import { FakeFirestore, grpcError } from "./helpers/fake-firestore";
import { QuotaError } from "@/lib/store/quota";

// FirestoreStore normally runs only against a real project. Here it runs against a stand-in that follows Firestore's rules
// (see tests/helpers/fake-firestore.ts), so its queries, transactions and error handling are exercised at least once.
const fake = new FakeFirestore();
vi.mock("firebase-admin/app", () => ({ getApps: () => [{ name: "test" }], initializeApp: () => ({}), cert: () => ({}), applicationDefault: () => ({}) }));
vi.mock("firebase-admin/firestore", () => ({ getFirestore: () => fake }));

import { FirestoreStore } from "@/lib/store/firestore";

interface Row {
  id: string;
  at: string;
  teamId?: string;
  n?: number;
}

const store = new FirestoreStore();
const seed = async (n: number) => {
  for (let i = 0; i < n; i++) await store.set("log", `e${i}`, { id: `e${i}`, at: `2026-11-${String(10 + (i % 15)).padStart(2, "0")}T${String(i % 24).padStart(2, "0")}:00:00Z`, teamId: i % 2 ? "t1" : "t2", n: i });
};

beforeEach(() => fake.reset());

describe("FirestoreStore against a stand-in for Firestore", () => {
  it("asks Firestore to leave out undefined fields, once, before its first use", async () => {
    await store.set("things", "a", { id: "a" });
    expect(fake.settingsApplied).toEqual({ ignoreUndefinedProperties: true });
  });

  it("stores, reads, updates and deletes a document", async () => {
    await store.set("things", "a", { id: "a", n: 1, keep: "x" });
    expect(await store.get("things", "a")).toEqual({ id: "a", n: 1, keep: "x" });
    await store.update("things", "a", { n: 2 });
    expect(await store.get("things", "a")).toEqual({ id: "a", n: 2, keep: "x" });
    await store.delete("things", "a");
    expect(await store.get("things", "a")).toBeNull();
  });

  it("leaves an undefined field out instead of failing", async () => {
    await store.set("things", "a", { id: "a", note: undefined, n: 1 });
    expect(await store.get("things", "a")).toEqual({ id: "a", n: 1 });
  });

  it("fails, like Firestore, when it is asked to update a document that does not exist", async () => {
    await expect(store.update("things", "ghost", { n: 1 })).rejects.toMatchObject({ code: 5 });
  });

  it("answers an equality filter, then orders and limits what matched", async () => {
    await seed(40);
    const rows = await store.list<Row>("log", { where: { teamId: "t1" }, orderBy: "at", dir: "desc", limit: 3 });
    expect(rows).toHaveLength(3);
    expect(rows.every((r) => r.teamId === "t1")).toBe(true);
    expect([...rows].sort((a, b) => b.at.localeCompare(a.at))).toEqual(rows);
    // the filter went to Firestore, the order and limit did not (that would need an index), and all 20 matches were billed
    expect(fake.queries.at(-1)).toMatchObject({ filters: ["teamId"], orderBy: null, limit: null, returned: 20 });
  });

  it("hands the order and the limit of an unfiltered list to Firestore, so a growing log is read only as far as it is shown", async () => {
    await seed(300);
    fake.docsRead = 0;
    const rows = await store.list<Row>("log", { orderBy: "at", dir: "desc", limit: 5 });
    expect(rows).toHaveLength(5);
    expect([...rows].sort((a, b) => b.at.localeCompare(a.at))).toEqual(rows);
    expect(fake.queries.at(-1)).toMatchObject({ filters: [], orderBy: "at", limit: 5, returned: 5 });
    expect(fake.docsRead).toBe(5);
  });

  it("still reads the whole collection when there is an order but no limit", async () => {
    await seed(30);
    fake.docsRead = 0;
    const rows = await store.list<Row>("log", { orderBy: "at" });
    expect(rows).toHaveLength(30);
    expect(fake.docsRead).toBe(30);
  });

  it("counts with an aggregation, billed one read for every 1,000 documents instead of one for each", async () => {
    await seed(3000);
    fake.docsRead = 0;
    expect(await store.count("log")).toBe(3000);
    expect(fake.docsRead).toBe(3);
    expect(await store.count("log", { teamId: "t1" })).toBe(1500);
    expect(fake.counts.at(-1)).toMatchObject({ col: "log", filters: ["teamId"], counted: 1500 });
    expect(fake.docsRead).toBe(5);
    expect(await store.count("log", { teamId: "nobody" })).toBe(0); // an empty count is still one read
    expect(fake.docsRead).toBe(6);
    // no document was fetched to get these numbers
    expect(fake.queries).toEqual([]);
  });

  it("refuses a count filter that Firestore would refuse, and turns a used-up allowance into a QuotaError", async () => {
    await seed(5);
    await expect(store.count("log", { teamId: undefined as never })).rejects.toThrow(/undefined/);
    fake.failNext.push(grpcError(8, "RESOURCE_EXHAUSTED", "Quota exceeded."));
    await expect(store.count("log")).rejects.toBeInstanceOf(QuotaError);
    expect(await store.count("log")).toBe(5);
  });

  it("never sends a filter and an order together, which Firestore would refuse without an index", async () => {
    await seed(10);
    await expect(store.list<Row>("log", { where: { teamId: "t1" }, orderBy: "at", limit: 2 })).resolves.toHaveLength(2);
    await expect(store.transaction((tx) => tx.list<Row>("log", { where: { teamId: "t1" }, orderBy: "at", limit: 2 }))).resolves.toHaveLength(2);
  });

  it("does reads before writes in a transaction, even when the code writes first, and a read sees what was committed", async () => {
    await store.set("things", "a", { id: "a", n: 1 });
    const seen = await store.transaction(async (tx) => {
      tx.update("things", "a", { n: 2 });
      tx.set("things", "b", { id: "b", n: 9 });
      return tx.get<{ n: number }>("things", "a"); // still the committed value: writes wait until the callback returns
    });
    expect(seen).toEqual({ id: "a", n: 1 });
    expect(await store.get("things", "a")).toEqual({ id: "a", n: 2 });
    expect(await store.get("things", "b")).toEqual({ id: "b", n: 9 });
  });

  it("applies the writes of a retried transaction once", async () => {
    await store.set("things", "a", { id: "a", n: 1 });
    fake.abortNext = 2;
    let runs = 0;
    await store.transaction(async (tx) => {
      runs++;
      const a = await tx.get<{ n: number }>("things", "a");
      tx.update("things", "a", { n: (a?.n ?? 0) + 1 });
    });
    expect(runs).toBe(3);
    expect(await store.get("things", "a")).toEqual({ id: "a", n: 2 });
  });

  it("turns a used-up daily allowance into a QuotaError, outside and inside a transaction", async () => {
    fake.failNext.push(grpcError(8, "RESOURCE_EXHAUSTED", "Quota exceeded."));
    await expect(store.get("things", "a")).rejects.toBeInstanceOf(QuotaError);
    fake.failNext.push(grpcError(8, "RESOURCE_EXHAUSTED", "Quota exceeded."));
    await expect(store.transaction(async () => 1)).rejects.toBeInstanceOf(QuotaError);
    fake.failNext.push(grpcError(14, "UNAVAILABLE", "try again"));
    await expect(store.get("things", "a")).rejects.toMatchObject({ code: 14 });
  });

  it("clears a collection in batches of at most 400", async () => {
    await seed(950);
    fake.batchSizes = [];
    await store.clear(["log"]);
    expect(fake.cols.get("log")?.size).toBe(0);
    expect(fake.batchSizes).toEqual([400, 400, 150]);
  });

  it("refuses what Firestore refuses, such as a Date, an array inside an array or a dotted update key", async () => {
    await expect(store.set("things", "a", { when: new Date() })).rejects.toThrow(/Date/);
    await expect(store.set("things", "a", { grid: [[1, 2]] })).rejects.toThrow(/array inside an array/);
    await store.set("things", "a", { id: "a" });
    await expect(store.update("things", "a", { "a.b": 1 })).rejects.toThrow(/field path/);
    await expect(store.update("things", "a", { gone: undefined })).rejects.toThrow(/undefined/);
  });
});
