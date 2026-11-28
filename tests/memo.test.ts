import { describe, expect, it } from "vitest";
import { LocalStore } from "@/lib/store/local";
import { CountingStore } from "@/lib/store/count";
import { MemoStore, type MemoScope } from "@/lib/store/memo";

const setup = async () => {
  const counted = new CountingStore(new LocalStore(null));
  await counted.set("things", "a", { id: "a", n: 1, tag: "x" });
  await counted.set("things", "b", { id: "b", n: 2, tag: "x" });
  await counted.set("things", "c", { id: "c", n: 3, tag: "y" });
  counted.reads = 0;
  counted.writes = 0;
  let scope: MemoScope = { gen: -1, reads: new Map() };
  const store = new MemoStore(counted, () => scope);
  return { counted, store, newRequest: () => (scope = { gen: -1, reads: new Map() }) };
};

describe("memoised reads within one request", () => {
  it("reads a document once however often it is asked for", async () => {
    const { counted, store } = await setup();
    for (let i = 0; i < 4; i++) expect(await store.get("things", "a")).toMatchObject({ n: 1 });
    expect(counted.reads).toBe(1);
  });

  it("reads the same list once, and different lists separately", async () => {
    const { counted, store } = await setup();
    await store.list("things");
    await store.list("things");
    expect(counted.reads).toBe(3);
    await store.list("things", { where: { tag: "x" } });
    await store.list("things", { where: { tag: "x" } });
    expect(counted.reads).toBe(5);
  });

  it("remembers that a document is missing", async () => {
    const { counted, store } = await setup();
    expect(await store.get("things", "nope")).toBeNull();
    expect(await store.get("things", "nope")).toBeNull();
    expect(counted.reads).toBe(1);
  });

  it("gives every caller its own copy", async () => {
    const { store } = await setup();
    const first = await store.list<{ id: string; n: number }>("things");
    first[0].n = 99;
    first.pop();
    const second = await store.list<{ id: string; n: number }>("things");
    expect(second).toHaveLength(3);
    expect(second.map((r) => r.n).sort()).toEqual([1, 2, 3]);
    const doc = await store.get<{ n: number }>("things", "a");
    doc!.n = 50;
    expect((await store.get<{ n: number }>("things", "a"))!.n).toBe(1);
  });

  it("starts fresh for the next request", async () => {
    const { counted, store, newRequest } = await setup();
    await store.get("things", "a");
    newRequest();
    await store.get("things", "a");
    expect(counted.reads).toBe(2);
  });

  it("forgets everything after any write, so a page never shows what it just changed", async () => {
    const { counted, store } = await setup();
    await store.get("things", "a");
    await store.list("things");
    await store.update("things", "a", { n: 10 });
    expect(await store.get("things", "a")).toMatchObject({ n: 10 });
    expect((await store.list<{ n: number }>("things")).map((r) => r.n).sort((x, y) => x - y)).toEqual([2, 3, 10]);
    expect(counted.reads).toBe(1 + 3 + 1 + 3);
    await store.set("things", "d", { id: "d", n: 4, tag: "y" });
    expect(await store.list("things")).toHaveLength(4);
    await store.delete("things", "d");
    expect(await store.list("things")).toHaveLength(3);
  });

  it("forgets after a transaction, and never remembers reads made inside one", async () => {
    const { counted, store } = await setup();
    await store.get("things", "a");
    await store.transaction(async (tx) => {
      const a = await tx.get<{ n: number }>("things", "a");
      const again = await tx.get<{ n: number }>("things", "a");
      expect(again).toEqual(a);
      tx.update("things", "a", { n: (a?.n ?? 0) + 1 });
    });
    // the strict test database runs a transaction twice, as Firestore does when it retries, and each run reads twice
    const runs = process.env.AURIX_STRICT_STORE === "1" ? 2 : 1;
    expect(counted.reads).toBe(1 + 2 * runs);
    expect(await store.get("things", "a")).toMatchObject({ n: 2 });
  });

  it("does not keep a failed read", async () => {
    const { store } = await setup();
    let calls = 0;
    const flaky = new MemoStore(
      {
        get: async () => {
          calls++;
          if (calls === 1) throw new Error("boom");
          return { ok: true } as never;
        },
      } as never,
      (() => {
        const sc: MemoScope = { gen: -1, reads: new Map() };
        return () => sc;
      })(),
    );
    await expect(flaky.get("things", "a")).rejects.toThrow("boom");
    await expect(flaky.get("things", "a")).resolves.toEqual({ ok: true });
    expect(store).toBeDefined();
  });

  it("remembers nothing when it is used outside a request", async () => {
    const counted = new CountingStore(new LocalStore(null));
    await counted.set("things", "a", { id: "a" });
    counted.reads = 0;
    const store = new MemoStore(counted);
    await store.get("things", "a");
    await store.get("things", "a");
    expect(counted.reads).toBe(2);
  });

  it("counts once for each filter within a request, apart from the list it counts", async () => {
    const { counted, store } = await setup();
    expect(await store.count("things")).toBe(3);
    expect(await store.count("things")).toBe(3);
    expect(counted.reads).toBe(1);
    expect(await store.count("things", { tag: "x" })).toBe(2);
    expect(await store.count("things", { tag: "x" })).toBe(2);
    expect(counted.reads).toBe(2);
    // a list is a separate read: the count did not stand in for it
    expect(await store.list("things", { where: { tag: "x" } })).toHaveLength(2);
    expect(counted.reads).toBe(4);
  });

  it("forgets a count after any write, and starts a new request without one", async () => {
    const { counted, store, newRequest } = await setup();
    expect(await store.count("things", { tag: "x" })).toBe(2);
    await store.set("things", "d", { id: "d", n: 4, tag: "x" });
    expect(await store.count("things", { tag: "x" })).toBe(3);
    expect(counted.reads).toBe(2);
    newRequest();
    expect(await store.count("things", { tag: "x" })).toBe(3);
    expect(counted.reads).toBe(3);
  });

  it("remembers no count when it is used outside a request", async () => {
    const counted = new CountingStore(new LocalStore(null));
    await counted.set("things", "a", { id: "a" });
    counted.reads = 0;
    const store = new MemoStore(counted);
    await store.count("things");
    await store.count("things");
    expect(counted.reads).toBe(2);
  });
});

describe("the read counter", () => {
  it("bills a lookup as one read and a query as one read per matching document, at least one", async () => {
    const { counted } = await setup();
    await counted.get("things", "a");
    await counted.get("things", "missing");
    expect(counted.reads).toBe(2);
    await counted.list("things", { where: { tag: "x" } });
    expect(counted.reads).toBe(4);
    await counted.list("things", { where: { tag: "none" } });
    expect(counted.reads).toBe(5);
    // a limit does not make a query cheaper: the matching documents are all read first
    await counted.list("things", { limit: 1 });
    expect(counted.reads).toBe(8);
    expect(counted.byCollection.things).toBe(8);
  });
});
