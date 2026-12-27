import { SignOutButton } from "@/components/chrome";
import { HostShell, MemberShell, PublicShell } from "@/components/shell";
import { Sih27Workspace } from "@/components/sih27/sih27-workspace";
import { SihPlannerCopilot } from "@/components/sih27/sih-planner-copilot";
import { isSihTab } from "@/lib/sih27";
import { ButtonLink } from "@/components/ui";
import { getIdentity } from "@/lib/auth/session";
import { readAiStatus } from "@/lib/domain/ai-usage";
import { aiProvider } from "@/lib/env";
import { db } from "@/lib/store";

export const metadata = {
  title: "SIH'27 plan",
  description: "SIH 2027 Hardware Projects: Design Plan and Ideas (7 Dec 2026) — shared ESP32-S3/LoRa/Pi 5 platform, 8 builds, GDGoC splits, procurement schedule, and finale drill.",
};

export const dynamic = "force-dynamic";

export default async function Sih27PlanPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const [id, sp] = await Promise.all([getIdentity(), searchParams]);
  const tab = isSihTab(sp.tab) ? sp.tab : "landscape";
  const signedIn = id.kind === "host" || id.kind === "member";
  const envProvider = (() => {
    try {
      return aiProvider();
    } catch {
      return "off";
    }
  })();
  const aiAvailable = signedIn && envProvider !== "off" && (await readAiStatus(await db())).aiOn;

  if (id.kind === "host") {
    return (
      <HostShell name={id.host.name} level={id.host.level} badges={{}}>
        <div className="mb-6">
          <SihPlannerCopilot signedIn={true} aiAvailable={aiAvailable} />
        </div>
        <Sih27Workspace initialTab={tab} />
      </HostShell>
    );
  }

  if (id.kind === "member") {
    return (
      <MemberShell name={id.member.name} teamName={id.team?.name ?? null} doubtBadge={0}>
        <div className="mb-6">
          <SihPlannerCopilot signedIn={true} aiAvailable={aiAvailable} />
        </div>
        <Sih27Workspace initialTab={tab} />
      </MemberShell>
    );
  }

  return (
    <PublicShell
      right={
        id.kind === "unregistered" ? (
          <div className="flex items-center gap-2">
            <ButtonLink href="/join" size="sm">
              Join team
            </ButtonLink>
            <SignOutButton />
          </div>
        ) : (
          <ButtonLink href="/signin" variant="soft" size="sm">
            Sign in
          </ButtonLink>
        )
      }
    >
      <div className="space-y-6 py-8 sm:py-12">
        <SihPlannerCopilot signedIn={false} aiAvailable={false} />
        <Sih27Workspace initialTab={tab} />
      </div>
    </PublicShell>
  );
}
