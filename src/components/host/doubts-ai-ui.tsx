"use client";

import { useEffect, useState } from "react";
import { hostDoubtTagsAction, hostReplyDoubtAction } from "@/actions/host-work";
import { AiNote } from "@/components/ai-note";
import { ActionForm, SubmitButton } from "@/components/forms";
import { Badge, Panel } from "@/components/ui";
import { useAiCall } from "@/components/use-ai-call";
import type { DoubtAiDraft, DoubtAiTags } from "@/lib/types";

interface DigestData {
  confusions: { topic: string; summary: string; miniLecture: string[] }[];
  fallbackCounts: { topics: Record<string, number>; parts: Record<string, number> };
}

export function HostDigestCard({
  initialDigest,
  initialGeneratedAt,
  fallbackCounts,
  isLead,
  aiAvailable,
}: {
  initialDigest: DigestData | null;
  initialGeneratedAt: string | null;
  fallbackCounts: { topics: Record<string, number>; parts: Record<string, number> };
  isLead: boolean;
  aiAvailable: boolean;
}) {
  const [digest, setDigest] = useState<DigestData | null>(initialDigest);
  const [generatedAt, setGeneratedAt] = useState<string | null>(initialGeneratedAt);
  const [autoTried, setAutoTried] = useState(false);

  const ai = useAiCall<{ force?: boolean }, { digest: DigestData; generatedAt: string }>(
    "doubt_digest",
    "/api/ai/doubt-digest",
    (b) => (b.digest ? { digest: b.digest as DigestData, generatedAt: String(b.generatedAt ?? "") } : undefined),
    "Common-confusions digest is unavailable right now.",
  );

  // First host visit of the day populates meta/ai-digest-<day> if absent.
  const runDigest = ai.run;
  useEffect(() => {
    if (digest || !aiAvailable || autoTried) return;
    setAutoTried(true);
    void runDigest({}).then((res) => {
      if (res) {
        setDigest(res.digest);
        setGeneratedAt(res.generatedAt);
      }
    });
  }, [digest, aiAvailable, autoTried, runDigest]);

  const counts = digest?.fallbackCounts ?? fallbackCounts;
  const topTopics = Object.entries(counts.topics).sort((a, b) => b[1] - a[1]).slice(0, 6);
  const topParts = Object.entries(counts.parts).sort((a, b) => b[1] - a[1]).slice(0, 6);

  return (
    <Panel className="mb-5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-sans text-base font-bold text-fg">Common confusions today</h2>
          <p className="text-xs text-muted">
            {generatedAt ? `Updated ${new Date(generatedAt).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}` : "Tag and part counts from the last 24 hours."}
          </p>
        </div>
        {isLead && aiAvailable ? (
          <button
            type="button"
            disabled={ai.busy}
            onClick={() => {
              void ai.run({ force: true }).then((res) => {
                if (res) {
                  setDigest(res.digest);
                  setGeneratedAt(res.generatedAt);
                }
              });
            }}
            className="rounded-lg border border-line bg-paper-2 px-3 py-1.5 text-xs font-bold text-fg hover:border-blue/40 disabled:opacity-50"
          >
            {ai.busy ? "Updating…" : digest ? "Regenerate digest" : "Generate digest"}
          </button>
        ) : null}
      </div>

      {topTopics.length > 0 || topParts.length > 0 ? (
        <div className="flex flex-wrap gap-1.5">
          {topTopics.map(([topic, n]) => (
            <Badge key={`t-${topic}`} tone="blue">
              {topic}: {n}
            </Badge>
          ))}
          {topParts.map(([part, n]) => (
            <Badge key={`p-${part}`} tone="purple">
              {part}: {n}
            </Badge>
          ))}
        </div>
      ) : (
        <p className="text-xs text-muted">No recent doubts recorded yet.</p>
      )}

      {digest && digest.confusions.length > 0 ? (
        <div className="space-y-2 border-t border-line pt-3">
          <div className="grid gap-3 md:grid-cols-3">
            {digest.confusions.map((c) => (
              <div key={c.topic} className="rounded-xl border border-line bg-bg2 p-3 text-xs">
                <p className="font-bold text-fg">{c.topic}</p>
                <p className="mt-1 text-soft">{c.summary}</p>
                <ul className="mt-2 list-disc space-y-0.5 pl-4 text-muted">
                  {c.miniLecture.map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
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

export function HostDraftReplyBox({ doubtId, aiDraft }: { doubtId: string; aiDraft?: DoubtAiDraft }) {
  const [text, setText] = useState("");
  const [aiAssisted, setAiAssisted] = useState(false);

  return (
    <div className="mt-5 space-y-3">
      {aiDraft ? (
        <div className="rounded-xl border border-yellow/40 bg-yellow/8 p-3.5 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-bold text-yellow-t">AI draft: edit and post</p>
            <button
              type="button"
              onClick={() => {
                setText(aiDraft.text);
                setAiAssisted(true);
              }}
              className="rounded-lg border border-yellow/50 bg-paper px-2.5 py-1 text-xs font-bold text-fg hover:bg-paper-2"
            >
              Use draft in reply box
            </button>
          </div>
          <p className="mt-1.5 whitespace-pre-wrap text-xs leading-relaxed text-soft">{aiDraft.text}</p>
          <p className="mt-2">
            <AiNote />
          </p>
        </div>
      ) : null}

      <ActionForm action={hostReplyDoubtAction} resetOnSuccess className="space-y-3">
        <input type="hidden" name="id" value={doubtId} />
        <input type="hidden" name="aiAssisted" value={aiAssisted ? "on" : ""} />
        <label className="block">
          <span className="mb-1.5 block text-sm font-bold text-soft">
            Your reply {aiAssisted ? <span className="text-xs font-normal text-muted">(AI-assisted draft loaded — review before posting)</span> : null}
          </span>
          <textarea
            name="text"
            required
            minLength={2}
            maxLength={2000}
            rows={4}
            className="field"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Explain what to try, and why."
          />
        </label>
        <SubmitButton pendingText="Sending">Send reply</SubmitButton>
      </ActionForm>
    </div>
  );
}

export function HostTagsEditor({ doubtId, aiTags }: { doubtId: string; aiTags?: DoubtAiTags }) {
  return (
    <details className="mt-4 rounded-xl border border-line bg-bg2 p-3 text-xs">
      <summary className="cursor-pointer font-bold text-soft">Edit tags (topics &amp; parts)</summary>
      <ActionForm action={hostDoubtTagsAction} className="mt-3 grid gap-2 sm:grid-cols-4">
        <input type="hidden" name="id" value={doubtId} />
        <input
          name="trackId"
          defaultValue={aiTags?.trackId ?? ""}
          placeholder="Track (1-6)"
          aria-label="Track ID"
          className="field !h-9 text-xs"
        />
        <input
          name="partIds"
          defaultValue={(aiTags?.partIds ?? []).join(", ")}
          placeholder="Part IDs (comma separated)"
          aria-label="Part IDs"
          className="field !h-9 text-xs sm:col-span-1"
        />
        <input
          name="topics"
          defaultValue={(aiTags?.topics ?? []).join(", ")}
          placeholder="Topics (e.g. wiring, i2c)"
          aria-label="Topics"
          className="field !h-9 text-xs"
        />
        <SubmitButton size="sm" variant="soft" pendingText="Saving">
          Save tags
        </SubmitButton>
      </ActionForm>
    </details>
  );
}
