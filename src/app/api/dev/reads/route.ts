import { NextResponse } from "next/server";
import { isDemo } from "@/lib/env";
import { db } from "@/lib/store";

// Development helper: how many documents the app has read and written since the last call. 404 unless AURIX_DEV_PAGES=1 in demo mode.
export const dynamic = "force-dynamic";

interface Counter {
  reads: number;
  writes: number;
  byCollection: Record<string, number>;
}

/** Finds the counting layer by what it has, not by its class: a development server can load a module more than once, and then instanceof lies. */
function findCounter(top: unknown): Counter | null {
  let cur = top as { inner?: unknown } & Partial<Counter>;
  for (let i = 0; i < 5 && cur && typeof cur === "object"; i++) {
    if (typeof cur.reads === "number" && typeof cur.writes === "number" && cur.byCollection) return cur as Counter;
    cur = cur.inner as typeof cur;
  }
  return null;
}

export async function GET(req: Request) {
  if (!isDemo || process.env.AURIX_DEV_PAGES !== "1") return new NextResponse("Not found", { status: 404 });
  const s = findCounter(await db());
  if (!s) return NextResponse.json({ ok: false });
  const out = { ok: true, reads: s.reads, writes: s.writes, byCollection: s.byCollection };
  if (new URL(req.url).searchParams.get("keep") !== "1") {
    s.reads = 0;
    s.writes = 0;
    s.byCollection = {};
  }
  return NextResponse.json(out);
}
