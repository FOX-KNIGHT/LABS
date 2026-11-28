import { afterEach, describe, expect, it } from "vitest";
import { LocalStore } from "@/lib/store/local";
import { CountingStore } from "@/lib/store/count";
import { StrictStoreError } from "@/lib/store/strict";
import type { Eq } from "@/lib/store/types";
import { pushesDown } from "@/lib/store/util";

// The test database refuses what Firestore refuses (src/lib/store/strict.ts). These tests pin down what it refuses,
// what it lets through, and that the demo database stays easygoing.

const strict = () => new LocalStore(null);

describe("what the strict test database refuses to write", () => {
  it("accepts ordinary documents, null and undefined fields (which Firestore leaves out)", async () => {
    const s = strict();
    await s.set("things", "a", { id: "a", n: 1, tags: ["x", "y"], nested: { ok: true, none: null }, skipped: undefined });
    expect(await s.get("things", "a")).toEqual({ id: "a", n: 1, tags: ["x", "y"], nested: { ok: true, none: null } });
    expect(Object.keys((await s.get<object>("things", "a")) ?? {})).not.toContain("skipped");
  });

  it("refuses a Date, a function, a class instance and an array inside an array", async () => {
    const s = strict();
    class Thing {
      x = 1;
    }
    await expect(s.set("things", "a", { when: new Date() })).rejects.toBeInstanceOf(StrictStoreError);
    await expect(s.set("things", "a", { f: () => 1 })).rejects.toBeInstanceOf(StrictStoreError);
    await expect(s.set("things", "a", { t: new Thing() })).rejects.toThrow(/plain object/);
    await expect(s.set("things", "a", { grid: [[1], [2]] })).rejects.toThrow(/array inside an array/);
    await expect(s.set("things", "a", { list: [1, undefined] })).rejects.toThrow(/undefined inside an array/);
  });

  it("refuses document ids and field names Firestore does not allow", async () => {
    const s = strict();
    for (const id of ["", "a/b", ".", "..", "__name__"]) await expect(s.set("things", id, { id: "x" })).rejects.toBeInstanceOf(StrictStoreError);
    await expect(s.get("things", "")).rejects.toBeInstanceOf(StrictStoreError);
    await expect(s.set("things", "a", { __bad__: 1 })).rejects.toThrow(/field name/);
    await expect(s.set("things", "a", { "": 1 })).rejects.toThrow(/field name/);
    await s.set("things", "ada.lovelace@x.org__2026-11-26", { ok: true }); // an email with dots, and a double underscore inside, is fine
  });

  it("refuses a document that would not fit in Firestore", async () => {
    await expect(strict().set("things", "big", { text: "x".repeat(1_100_000) })).rejects.toThrow(/1 MiB/);
  });

  it("reads an update key as a field path, and skips undefined instead of clearing it", async () => {
    const s = strict();
    await s.set("things", "a", { id: "a", n: 1, note: "keep" });
    await expect(s.update("things", "a", { "n.x": 2 })).rejects.toThrow(/field path/);
    await expect(s.update("things", "a", { note: undefined })).rejects.toThrow(/Use null/);
    await expect(s.update("things", "a", {})).rejects.toThrow(/changes nothing/);
    await expect(s.update("things", "missing", { n: 1 })).rejects.toThrow(/No document/);
    await s.update("things", "a", { note: null, n: 5 });
    expect(await s.get("things", "a")).toEqual({ id: "a", n: 5, note: null });
  });

  it("applies the same rules inside a transaction", async () => {
    const s = strict();
    await expect(s.transaction(async (tx) => tx.set("things", "a", { when: new Date() }))).rejects.toBeInstanceOf(StrictStoreError);
    await s.set("things", "a", { id: "a", n: 1 });
    await expect(s.transaction(async (tx) => tx.update("things", "a", { n: undefined }))).rejects.toBeInstanceOf(StrictStoreError);
    await expect(s.transaction(async (tx) => { for (let i = 0; i < 501; i++) tx.set("things", `d${i}`, { i }); })).rejects.toThrow(/501 writes/);
  });
});

describe("how the strict test database answers a query", () => {
  it("matches a filter only on a field that exists: null matches null, not a missing field", async () => {
    const s = strict();
    await s.set("things", "withNull", { id: "withNull", gone: null });
    await s.set("things", "without", { id: "without" });
    await s.set("things", "set", { id: "set", gone: "x" });
    expect((await s.list<{ id: string }>("things", { where: { gone: null } })).map((r) => r.id)).toEqual(["withNull"]);
    await expect(s.list("things", { where: { gone: undefined as never } })).rejects.toThrow(/undefined/);
    await expect(s.list("things", { where: { "a.b": 1 } })).rejects.toThrow(/plain field name/);
  });

  it("leaves out a document without the ordering field when the order and limit have no filter, as Firestore does", async () => {
    const s = strict();
    await s.set("log", "a", { id: "a", at: "2026-01-02" });
    await s.set("log", "b", { id: "b" });
    await s.set("log", "c", { id: "c", at: "2026-01-01" });
    expect((await s.list<{ id: string }>("log", { orderBy: "at", dir: "desc", limit: 10 })).map((r) => r.id)).toEqual(["a", "c"]);
    // without a limit, or with a filter, the ordering is done afterwards and the document is kept, last
    expect((await s.list<{ id: string }>("log", { orderBy: "at" })).map((r) => r.id)).toEqual(["c", "a", "b"]);
  });
});

describe("transactions under the strict test database", () => {
  it("run the callback twice, as Firestore does when another change gets in the way, and apply the writes once", async () => {
    const s = strict();
    await s.set("things", "a", { id: "a", n: 1 });
    let runs = 0;
    await s.transaction(async (tx) => {
      runs++;
      const a = await tx.get<{ n: number }>("things", "a");
      tx.update("things", "a", { n: (a?.n ?? 0) + 1 });
    });
    expect(runs).toBe(2);
    expect(await s.get("things", "a")).toEqual({ id: "a", n: 2 });
  });

  it("show a callback that changes something outside the transaction, because the change happens twice", async () => {
    const s = strict();
    const sent: string[] = [];
    await s.transaction(async () => {
      sent.push("hello"); // a side effect inside a transaction: Firestore may run this more than once
    });
    expect(sent).toEqual(["hello", "hello"]);
  });
});

describe("the demo database", () => {
  const before = process.env.AURIX_STRICT_STORE;
  afterEach(() => {
    process.env.AURIX_STRICT_STORE = before;
  });

  it("stays easygoing: strictness is only switched on for the tests", async () => {
    process.env.AURIX_STRICT_STORE = "0";
    const s = new LocalStore(null);
    await s.set("things", "a/b", { when: new Date(0), grid: [[1]] });
    let runs = 0;
    await s.transaction(async () => {
      runs++;
    });
    expect(runs).toBe(1);
  });
});

describe("reads billed for a list", () => {
  it("bills only the returned documents when there is an order and a limit but no filter", async () => {
    const counted = new CountingStore(strict());
    for (let i = 0; i < 200; i++) await counted.set("log", `e${i}`, { id: `e${i}`, at: String(1000 + i), team: i % 2 ? "t1" : "t2" });
    counted.reads = 0;
    expect(await counted.list("log", { orderBy: "at", dir: "desc", limit: 20 })).toHaveLength(20);
    expect(counted.reads).toBe(20);
    // with a filter the order and the limit come afterwards, so every match is billed
    counted.reads = 0;
    expect(await counted.list("log", { where: { team: "t1" }, orderBy: "at", dir: "desc", limit: 20 })).toHaveLength(20);
    expect(counted.reads).toBe(100);
    // an order without a limit reads everything
    counted.reads = 0;
    await counted.list("log", { orderBy: "at" });
    expect(counted.reads).toBe(200);
  });

  it("knows which lists Firestore can order and limit by itself", () => {
    expect(pushesDown({ orderBy: "at", limit: 10 })).toBe(true);
    expect(pushesDown({ orderBy: "at", dir: "desc", limit: 10, where: {} })).toBe(true);
    expect(pushesDown({ orderBy: "at", limit: 10, where: { team: "t1" } })).toBe(false);
    expect(pushesDown({ orderBy: "at" })).toBe(false);
    expect(pushesDown({ limit: 10 })).toBe(false);
    expect(pushesDown(undefined)).toBe(false);
  });
});

describe("counting documents", () => {
  const seedThings = async (s: LocalStore) => {
    await s.set("things", "a", { id: "a", tag: "x", gone: null });
    await s.set("things", "b", { id: "b", tag: "x" });
    await s.set("things", "c", { id: "c", tag: "y", gone: "here" });
  };

  it("counts every document, the matches of a filter, and zero for a collection that is empty or does not exist", async () => {
    const s = strict();
    await seedThings(s);
    expect(await s.count("things")).toBe(3);
    expect(await s.count("things", { tag: "x" })).toBe(2);
    expect(await s.count("things", { tag: "none" })).toBe(0);
    expect(await s.count("nothing-here")).toBe(0);
  });

  it("matches a filter the way a list does: null matches null, not a missing field", async () => {
    const s = strict();
    await seedThings(s);
    expect(await s.count("things", { gone: null })).toBe(1);
    expect(await s.list("things", { where: { gone: null } })).toHaveLength(1);
  });

  it("refuses a filter Firestore would refuse", async () => {
    const s = strict();
    await seedThings(s);
    await expect(s.count("things", { tag: undefined as never })).rejects.toThrow(/undefined/);
    await expect(s.count("things", { "a.b": 1 })).rejects.toThrow(/plain field name/);
  });

  it("gives the same number as listing with the same filter", async () => {
    const s = strict();
    for (let i = 0; i < 60; i++) await s.set("log", `e${i}`, { id: `e${i}`, team: `t${i % 4}`, state: i % 3 ? "open" : "done" });
    const filters: (Eq | undefined)[] = [undefined, { team: "t1" }, { state: "done" }, { team: "t2", state: "open" }, { team: "none" }];
    for (const where of filters) {
      expect(await s.count("log", where)).toBe((await s.list("log", where ? { where } : undefined)).length);
    }
  });
});

describe("reads billed for a count", () => {
  it("bills one read for a count, and one more for every further 1,000 documents it counts", async () => {
    const counted = new CountingStore(strict());
    for (let i = 0; i < 2500; i++) await counted.set("log", `e${i}`, { id: `e${i}`, team: i % 5 ? "t1" : "t2" });
    counted.reads = 0;
    expect(await counted.count("log")).toBe(2500);
    expect(counted.reads).toBe(3);
    expect(await counted.count("log", { team: "t2" })).toBe(500);
    expect(counted.reads).toBe(4);
    expect(await counted.count("log", { team: "nobody" })).toBe(0); // an empty count is still one read
    expect(counted.reads).toBe(5);
    expect(counted.byCollection.log).toBe(5);
    // listing the same 500 documents would have cost 500 reads
    counted.reads = 0;
    expect(await counted.list("log", { where: { team: "t2" } })).toHaveLength(500);
    expect(counted.reads).toBe(500);
  });
});
