import type { ReactNode } from "react";
import { requireMember } from "@/lib/auth/session";
import { db, getSettings } from "@/lib/store";
import { C } from "@/lib/types";
import { MemberShell } from "@/components/shell";

export default async function WorkshopLayout({ children }: { children: ReactNode }) {
  const id = await requireMember();
  const s = await db();
  // the badge on the menu is only a number, so the team's answered doubts are counted, not read
  const [settings, answered] = await Promise.all([getSettings(s), id.team ? s.count(C.doubts, { teamId: id.team.id, status: "answered" }) : Promise.resolve(0)]);
  return (
    <MemberShell name={id.member.name} teamName={id.team?.name ?? null} doubtBadge={answered} laptopScan={settings.scannerLaptop}>
      {children}
    </MemberShell>
  );
}
