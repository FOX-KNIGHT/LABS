// Offline-capable 3D multi-component workbench and resistor lab cached via Save for offline (/saved/bench).
import { ArrowLeft } from "lucide-react";
import { ResistorTool } from "@/components/studio/resistor-tool";
import { SystemBench } from "@/components/studio/system-bench";
import { PageTitle, SectionTitle } from "@/components/ui";
import { autoRouteSystem, createBlankPartInstance } from "@/lib/wiring/system";

export const metadata = { title: "Offline 3D Bench" };

export default function SavedBenchPage() {
  const initialParts = autoRouteSystem(
    [createBlankPartInstance("hcsr04", []), createBlankPartInstance("oled", [])],
    { wifiOn: true, powerSource: "usb-5v" },
  );

  return (
    <>
      <a href="/saved" className="no-print mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-blue-t hover:underline">
        <ArrowLeft aria-hidden className="h-4 w-4" />
        Saved offline guides
      </a>

      <PageTitle title="Offline 3D multi-component bench">
        Full 3D ESP32 multi-module workbench, GPIO conflict checker, and BOM estimator cached locally for offline lab use.
      </PageTitle>

      <SystemBench initialParts={initialParts} initialTrackId={null} initialTrackName={null} offlineMode />

      <section className="no-print mt-12">
        <SectionTitle title="Resistor &amp; level-shifter calculator">
          Verify voltage dividers and resistor color codes without internet access.
        </SectionTitle>
        <ResistorTool />
      </section>
    </>
  );
}
