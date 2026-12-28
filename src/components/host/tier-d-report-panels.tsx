"use client";

import { useState } from "react";
import { Download } from "lucide-react";
import { AiNote } from "@/components/ai-note";
import { Badge, Panel, btn } from "@/components/ui";
import { useAiCall } from "@/components/use-ai-call";

interface ReportPayload {
  report: { markdown: string; aggregates: Record<string, unknown> };
  fallback?: boolean;
  note?: string;
}

export function EventReportWriterPanel({
  initialMarkdown,
  initialAggregates,
  aiAvailable,
}: {
  initialMarkdown: string | null;
  initialAggregates: Record<string, unknown> | null;
  aiAvailable: boolean;
}) {
  const [markdown, setMarkdown] = useState(initialMarkdown ?? "");
  const [aggregates, setAggregates] = useState<Record<string, unknown> | null>(initialAggregates);
  const [note, setNote] = useState<string | null>(null);

  const ai = useAiCall<{ force?: boolean }, ReportPayload>(
    "event_report",
    "/api/ai/event-report",
    (b) => (b.report ? (b as unknown as ReportPayload) : undefined),
    "Event report writer is unavailable right now.",
  );

  function downloadMd() {
    const content = markdown || `# Workshop Aggregates\n\n\`\`\`json\n${JSON.stringify(aggregates ?? {}, null, 2)}\n\`\`\`\n`;
    const blob = new Blob([content], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "aurix-event-report.md";
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <Panel className="mt-6 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-sans text-base font-bold text-fg">Event report writer</h2>
          <p className="text-xs text-muted">
            Uses anonymous aggregates only (zero names or emails). Verifies every number against the aggregates before showing.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {aiAvailable ? (
            <button
              type="button"
              disabled={ai.busy}
              onClick={async () => {
                const res = await ai.run({ force: Boolean(markdown) });
                if (res) {
                  setMarkdown(res.report.markdown);
                  setAggregates(res.report.aggregates);
                  setNote(res.note ?? null);
                }
              }}
              className={btn("soft", "sm")}
            >
              {ai.busy ? "Writing…" : markdown ? "Regenerate report" : "Generate college report"}
            </button>
          ) : null}
          {markdown || aggregates ? (
            <button type="button" onClick={downloadMd} className={btn("primary", "sm")}>
              <Download aria-hidden className="h-4 w-4" />
              Download .md
            </button>
          ) : null}
        </div>
      </div>

      {note ? <p className="text-xs font-medium text-yellow-t">{note}</p> : null}

      {markdown ? (
        <div className="space-y-2">
          <textarea
            rows={10}
            value={markdown}
            onChange={(e) => setMarkdown(e.target.value)}
            className="field font-mono text-xs"
            aria-label="Editable event report markdown"
          />
          <AiNote />
        </div>
      ) : aggregates ? (
        <pre className="max-h-60 overflow-auto rounded-lg border border-line bg-bg2 p-3 font-mono text-xs text-soft">
          {JSON.stringify(aggregates, null, 2)}
        </pre>
      ) : ai.message && ai.state !== "off" ? (
        <p className="text-xs text-muted">{ai.message}</p>
      ) : null}
    </Panel>
  );
}

interface FeedbackThemesData {
  responseCount: number;
  themes: { theme: string; count: number; sampleQuotes: string[] }[];
}

export function FeedbackThemesPanel({
  initialData,
  responseCount,
  aiAvailable,
}: {
  initialData: FeedbackThemesData | null;
  responseCount: number;
  aiAvailable: boolean;
}) {
  const [data, setData] = useState<FeedbackThemesData | null>(initialData);
  const ai = useAiCall<{ force?: boolean }, FeedbackThemesData>(
    "feedback_themes",
    "/api/ai/feedback-themes",
    (b) => (Array.isArray(b.themes) ? { responseCount: Number(b.responseCount ?? 0), themes: b.themes as FeedbackThemesData["themes"] } : undefined),
    "Feedback theme grouping is unavailable right now.",
  );

  return (
    <Panel className="mt-6 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-sans text-base font-bold text-fg">Student feedback themes (lead only)</h2>
          <p className="text-xs text-muted">
            {responseCount} feedback response{responseCount === 1 ? "" : "s"} collected. Groups comments into up to 6 themes with verbatim quote checks.
          </p>
        </div>
        {aiAvailable && responseCount > 0 ? (
          <button
            type="button"
            disabled={ai.busy}
            onClick={async () => {
              const res = await ai.run({ force: Boolean(data) });
              if (res) setData(res);
            }}
            className={btn("soft", "sm")}
          >
            {ai.busy ? "Grouping…" : data ? "Refresh themes" : "Group into themes"}
          </button>
        ) : null}
      </div>

      {data && data.themes.length > 0 ? (
        <div className="space-y-3 border-t border-line pt-3">
          <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
            {data.themes.map((t) => (
              <div key={t.theme} className="rounded-lg border border-line bg-bg2 p-3 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-fg">{t.theme}</span>
                  <Badge tone="blue">{t.count}</Badge>
                </div>
                {t.sampleQuotes.length > 0 ? (
                  <ul className="mt-2 space-y-1 text-muted">
                    {t.sampleQuotes.map((q) => (
                      <li key={q} className="italic">&ldquo;{q}&rdquo;</li>
                    ))}
                  </ul>
                ) : null}
              </div>
            ))}
          </div>
          <AiNote />
        </div>
      ) : ai.message && ai.state !== "off" ? (
        <p className="text-xs text-muted">{ai.message}</p>
      ) : null}
    </Panel>
  );
}
