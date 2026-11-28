import { NextResponse } from "next/server";
import { db } from "@/lib/store";
import { pulseSnapshot } from "@/lib/domain/pulse";

// The same small answer for everyone: counters only, nothing about any person. The hosting network keeps it for 20 seconds,
// so a room full of open pages costs one check, not one per page. The browser is told to ask again every time, so it never
// shows a copy it kept itself. (Vercel-CDN-Cache-Control is read by Vercel's network only and is not passed on to the browser.)
export const dynamic = "force-dynamic";

const SHARED = { "Cache-Control": "public, max-age=0, must-revalidate", "Vercel-CDN-Cache-Control": "max-age=20" };

export async function GET() {
  try {
    const snap = await pulseSnapshot(await db());
    return NextResponse.json({ ok: true, ...snap }, { headers: SHARED });
  } catch {
    return NextResponse.json({ ok: false }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
