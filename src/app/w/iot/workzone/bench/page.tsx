import Link from "@/components/link";
import { ArrowLeft } from "lucide-react";
import { SystemBench } from "@/components/studio/system-bench";
import { PageTitle } from "@/components/ui";
import { isPartId } from "@/content/part-types";
import { getTrack } from "@/content/tracks";
import { requireMember } from "@/lib/auth/session";
import { autoRouteSystem, createBlankPartInstance, createTrackPreset } from "@/lib/wiring/system";

export const metadata = { title: "Multi-component bench" };
export const dynamic = "force-dynamic";

export default async function SystemBenchPage({ searchParams }: { searchParams: Promise<{ track?: string; add?: string }> }) {
  const { team } = await requireMember();
  const sp = await searchParams;
  const reqTrack = Number(sp.track);
  const trackId = Number.isInteger(reqTrack) && reqTrack >= 1 && reqTrack <= 6 ? reqTrack : (team?.trackId ?? null);
  const track = getTrack(trackId);

  let initialParts = trackId ? createTrackPreset(trackId) : autoRouteSystem([createBlankPartInstance("hcsr04", []), createBlankPartInstance("oled", [])], { wifiOn: true, powerSource: "usb-5v" });
  if (sp.add && isPartId(sp.add)) {
    const extra = createBlankPartInstance(sp.add, initialParts);
    initialParts = autoRouteSystem([...initialParts, extra], { wifiOn: true, powerSource: "usb-5v" });
  }

  return (
    <>
      <Link href="/w/iot/workzone" className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-muted hover:text-fg">
        <ArrowLeft aria-hidden className="h-4 w-4" />
        Workzone
      </Link>

      <PageTitle title="3D multi-component bench">
        Mount multiple sensors and actuators around one 3D ESP32 board, connect jumper wires directly in 3D, and verify GPIO conflicts, Wi-Fi ADC1 rules, and USB 5 V current before powering hardware.
      </PageTitle>

      <SystemBench initialParts={initialParts} initialTrackId={trackId} initialTrackName={track?.name ?? null} />
    </>
  );
}
