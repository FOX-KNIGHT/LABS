import { beforeEach, describe, expect, it } from "vitest";
import { CountingStore } from "@/lib/store/count";
import { LocalStore } from "@/lib/store/local";
import { MAX_PINNED, postAnnouncement, togglePin } from "@/lib/domain/work";
import { Rejected } from "@/lib/result";
import { C, type Actor, type Announcement } from "@/lib/types";

const lead: Actor = { email: "lead@test.dev", name: "Lead", role: "lead" };
let s: LocalStore;

const post = (title: string, pinned: boolean) => postAnnouncement(s, lead, { title, body: "A message for everyone.", pinned, trackId: null });
const all = () => s.list<Announcement>(C.announcements);

beforeEach(() => {
  s = new LocalStore(null);
});

describe("pinned announcements", () => {
  it("lets five be pinned, because Home shows five", async () => {
    expect(MAX_PINNED).toBe(5);
    for (let i = 1; i <= MAX_PINNED; i++) await post(`Pinned ${i}`, true);
    expect((await all()).filter((a) => a.pinned)).toHaveLength(5);
  });

  it("refuses a sixth pinned announcement when it is posted, and says what to do", async () => {
    for (let i = 1; i <= MAX_PINNED; i++) await post(`Pinned ${i}`, true);
    await expect(post("One too many", true)).rejects.toThrow(/Unpin one first/);
    await expect(post("One too many", true)).rejects.toBeInstanceOf(Rejected);
    expect(await all()).toHaveLength(5);
  });

  it("still lets an announcement be posted without a pin when five are pinned", async () => {
    for (let i = 1; i <= MAX_PINNED; i++) await post(`Pinned ${i}`, true);
    await post("Plain news", false);
    expect(await all()).toHaveLength(6);
  });

  it("refuses to pin a sixth one later, and allows it after one is unpinned", async () => {
    for (let i = 1; i <= MAX_PINNED; i++) await post(`Pinned ${i}`, true);
    await post("Plain news", false);
    const rows = await all();
    const plain = rows.find((a) => !a.pinned)!;
    const first = rows.find((a) => a.pinned)!;
    await expect(togglePin(s, plain.id)).rejects.toThrow(/Unpin one first/);
    expect((await s.get<Announcement>(C.announcements, plain.id))?.pinned).toBe(false);
    const un = await togglePin(s, first.id);
    expect(un.ok && un.message).toBe("Unpinned.");
    const pin = await togglePin(s, plain.id);
    expect(pin.ok && pin.message).toBe("Pinned.");
    expect((await all()).filter((a) => a.pinned)).toHaveLength(5);
  });

  it("checks the number of pinned ones with a count, which costs one read however many are posted", async () => {
    const counted = new CountingStore(s);
    for (let i = 0; i < 40; i++) await postAnnouncement(counted, lead, { title: `News ${i}`, body: "A message for everyone.", pinned: false, trackId: null });
    counted.reads = 0;
    await postAnnouncement(counted, lead, { title: "Pinned", body: "A message for everyone.", pinned: true, trackId: null });
    expect(counted.reads).toBe(1);
  });
});
