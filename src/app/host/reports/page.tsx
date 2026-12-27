import { Download } from "lucide-react";
import { AskDataPanel } from "@/components/host/tier-c-widgets";
import { Notice, PageTitle, Panel, btn } from "@/components/ui";
import { requireHost } from "@/lib/auth/session";
import { readAiStatus } from "@/lib/domain/ai-usage";
import { EXPORT_HELP, EXPORT_KINDS, EXPORT_LABEL } from "@/lib/domain/reports";
import { aiProvider } from "@/lib/env";
import { db } from "@/lib/store";

export const metadata = { title: "Reports" };
export const dynamic = "force-dynamic";

export default async function ReportsPage() {
  await requireHost("reports.view");
  const aiStatus = await readAiStatus(await db());
  const envProvider = (() => {
    try {
      return aiProvider();
    } catch {
      return "off";
    }
  })();
  const aiAvailable = envProvider !== "off" && aiStatus.aiOn;
  return (
    <>
      <PageTitle eyebrow="CSV Exports" title="Reports">Download any list as a CSV file. It opens in Excel, Google Sheets or Numbers. Each download is written to the activity log.</PageTitle>
      <AskDataPanel aiAvailable={aiAvailable} />
      <div className="grid gap-3 sm:grid-cols-2">
        {EXPORT_KINDS.map((k) => (
          <Panel key={k} className="flex flex-col justify-between gap-4 transition hover:border-blue/40">
            <div>
              <h2 className="text-lg">{EXPORT_LABEL[k]}</h2>
              <p className="mt-1 text-sm leading-relaxed text-muted">{EXPORT_HELP[k]}</p>
            </div>
            <a href={`/api/host/export?kind=${k}`} download className={btn("soft", "md", "self-start")}>
              <Download aria-hidden className="h-4 w-4" />
              {k === "json" ? "Download JSON" : "Download CSV"}
            </a>
          </Panel>
        ))}
      </div>
      <Notice tone="yellow" title="Handle with care" className="mt-6">Reports contain names, emails and registration numbers. Keep downloaded files on your own device and delete them when the event ends.</Notice>
    </>
  );
}
