import type { ReactNode } from "react";
import { requireHost } from "@/lib/auth/session";
import { can } from "@/lib/permissions";
import { db } from "@/lib/store";
import { C } from "@/lib/types";
import { HostShell } from "@/components/shell";

// The host console is never indexed, and everyone who is not a host gets a plain 404 from requireHost().
export const metadata = { title: { default: "Host console", template: "%s · AURIX host" }, robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function HostLayout({ children }: { children: ReactNode }) {
  const id = await requireHost();
  const level = id.host.level;
  const s = await db();
  const badges: Record<string, number> = {};
  // These are only numbers on the menu, and they are asked for on every host page, so they are counted rather than read.
  if (can(level, "doubts.manage")) badges.doubts = await s.count(C.doubts, { status: "open" });
  if (can(level, "submissions.review")) badges.submissions = await s.count(C.submissions, { status: "submitted" });
  if (can(level, "teams.manage")) badges.teams = await s.count(C.swaps, { status: "pending" });
  return (
    <HostShell name={id.host.name} level={level} badges={badges}>
      {children}
    </HostShell>
  );
}
