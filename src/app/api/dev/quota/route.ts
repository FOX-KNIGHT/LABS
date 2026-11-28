import { NextResponse } from "next/server";
import { isDemo } from "@/lib/env";
import { db } from "@/lib/store";
import { QUOTA_SIM_MODES, quotaSimHandle, type QuotaSimMode } from "@/lib/store/quota-sim";

// Development helper: pretend the database's daily allowance is used up (?mode=reads, writes or all) or back (?mode=off).
// 404 unless AURIX_DEV_PAGES=1 in demo mode.
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  if (!isDemo || process.env.AURIX_DEV_PAGES !== "1") return new NextResponse("Not found", { status: 404 });
  await db(); // makes sure the store, and so the simulator, exists
  const sim = quotaSimHandle();
  if (!sim) return NextResponse.json({ ok: false, error: "The simulator is not running." }, { status: 500 });
  const mode = new URL(req.url).searchParams.get("mode");
  if (mode !== null) {
    if (!QUOTA_SIM_MODES.includes(mode as QuotaSimMode)) return NextResponse.json({ ok: false, error: `mode must be one of ${QUOTA_SIM_MODES.join(", ")}` }, { status: 400 });
    sim.mode = mode as QuotaSimMode;
  }
  return NextResponse.json({ ok: true, mode: sim.mode });
}
