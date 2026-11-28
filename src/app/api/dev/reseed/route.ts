import { NextResponse } from "next/server";
import { isDemo } from "@/lib/env";
import { db } from "@/lib/store";
import { ALL_COLLECTIONS } from "@/lib/types";

// Development helper: wipes the demo database and loads the sample data again.
// It answers 404 unless the app runs in demo mode with AURIX_DEV_PAGES=1, so it can never run on a real event.
export const dynamic = "force-dynamic";

async function reseed() {
  if (!isDemo || process.env.AURIX_DEV_PAGES !== "1") return new NextResponse("Not found", { status: 404 });
  const s = await db();
  await s.clear(ALL_COLLECTIONS);
  const { seedDemo } = await import("@/lib/demo/seed");
  await seedDemo(s);
  return NextResponse.json({ ok: true });
}

export const GET = reseed;
export const POST = reseed;
