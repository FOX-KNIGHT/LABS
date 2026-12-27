"use client";

import { useState } from "react";
import { Download } from "lucide-react";
import { reviewSubmissionAction } from "@/actions/host-work";
import { AiNote } from "@/components/ai-note";
import { ActionForm, SubmitButton } from "@/components/forms";
import { Badge, Field, Panel, btn } from "@/components/ui";
import { useAiCall } from "@/components/use-ai-call";
import { AI_SCORING_NOTE_TEXT } from "@/lib/ai/schemas";

interface RubricBandItem {
  key: string;
  band: "low" | "medium" | "high";
  rationale: string;
  evidenceMissing: string;
}

export function ScoringAssistantPanel({ teams, aiAvailable }: { teams: { id: string; name: string }[]; aiAvailable: boolean }) {
  const [teamId, setTeamId] = useState(teams[0]?.id ?? "");
  const [hostNotes, setHostNotes] = useState("");
  const [submissionText, setSubmissionText] = useState("");

  const ai = useAiCall<{ teamId: string; hostNotes: string; submissionText: string }, RubricBandItem[]>(
    "scoring_assistant",
    "/api/ai/scoring-assistant",
    (b) => (Array.isArray(b.items) ? (b.items as RubricBandItem[]) : undefined),
    "Scoring assistant is unavailable right now.",
  );

  if (!aiAvailable || teams.length === 0) return null;

  return (
    <Panel className="mb-5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-sans text-base font-bold text-fg">Scoring assistant</h2>
          <p className="text-xs text-muted">
            Suggests qualitative bands (low, medium, high) from text fields and your notes. Never suggests numbers or writes scores.
          </p>
        </div>
        <Badge tone="yellow">{AI_SCORING_NOTE_TEXT}</Badge>
      </div>
      <div className="grid gap-3 md:grid-cols-3">
        <Field label="Team">
          <select value={teamId} onChange={(e) => setTeamId(e.target.value)} className="field">
            {teams.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Submission text snippet (optional)">
          <input value={submissionText} onChange={(e) => setSubmissionText(e.target.value)} maxLength={4000} className="field" placeholder="Paste summary text — no links fetched." />
        </Field>
        <Field label="Your bench notes (optional)">
          <input value={hostNotes} onChange={(e) => setHostNotes(e.target.value)} maxLength={2000} className="field" placeholder="What you observed live" />
        </Field>
      </div>
      <button
        type="button"
        disabled={ai.busy || !teamId}
        onClick={() => void ai.run({ teamId, hostNotes, submissionText })}
        className={btn("soft", "sm")}
      >
        {ai.busy ? "Evaluating…" : "Suggest qualitative bands"}
      </button>

      {ai.data && ai.data.length > 0 ? (
        <div className="space-y-2 border-t border-line pt-3">
          <div className="grid gap-2 md:grid-cols-2">
            {ai.data.map((it) => (
              <div key={it.key} className="rounded-lg border border-line bg-bg2 p-3 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold uppercase tracking-wide text-fg">{it.key}</span>
                  <Badge tone={it.band === "high" ? "green" : it.band === "medium" ? "yellow" : "red"}>{it.band}</Badge>
                </div>
                <p className="mt-1 text-soft">{it.rationale}</p>
                {it.evidenceMissing ? <p className="mt-1 text-muted">Missing: {it.evidenceMissing}</p> : null}
              </div>
            ))}
          </div>
          <AiNote text={AI_SCORING_NOTE_TEXT} />
        </div>
      ) : ai.message && ai.state !== "off" ? (
        <p className="text-xs text-muted">{ai.message}</p>
      ) : null}
    </Panel>
  );
}

export function SubmissionReviewWithWriter({
  id,
  initialFeedback,
  aiAvailable,
}: {
  id: string;
  initialFeedback: string;
  aiAvailable: boolean;
}) {
  const [feedback, setFeedback] = useState(initialFeedback);
  const [bullets, setBullets] = useState("");

  const ai = useAiCall<{ bullets: string }, string>(
    "feedback_writer",
    "/api/ai/feedback-writer",
    (b) => (typeof b.feedback === "string" ? b.feedback : undefined),
    "Feedback writer is unavailable right now.",
  );

  return (
    <div className="space-y-3">
      {aiAvailable ? (
        <details className="rounded-xl border border-line bg-bg2 p-3 text-xs">
          <summary className="cursor-pointer font-bold text-blue-t">Draft feedback from bullets (AI helper)</summary>
          <div className="mt-2 space-y-2">
            <textarea
              rows={2}
              maxLength={1500}
              value={bullets}
              onChange={(e) => setBullets(e.target.value)}
              placeholder="- Working wiring diagram&#10;- Missing error numbers&#10;- Next: log 3 trials"
              className="field text-xs"
            />
            <button
              type="button"
              disabled={ai.busy || bullets.trim().length < 5}
              onClick={async () => {
                const draft = await ai.run({ bullets });
                if (draft) setFeedback(draft);
              }}
              className={btn("soft", "sm")}
            >
              {ai.busy ? "Drafting…" : "Draft 80–120 word feedback"}
            </button>
            {ai.data ? <AiNote /> : ai.message && ai.state !== "off" ? <p className="text-muted">{ai.message}</p> : null}
          </div>
        </details>
      ) : null}

      <ActionForm action={reviewSubmissionAction} className="space-y-3">
        <input type="hidden" name="id" value={id} />
        <label className="block">
          <span className="mb-1.5 block text-sm font-bold text-soft">Feedback for the team</span>
          <textarea
            name="feedback"
            rows={3}
            maxLength={600}
            className="field"
            placeholder="Required when you ask for changes. Optional when you approve."
            value={feedback}
            onChange={(e) => setFeedback(e.target.value)}
          />
        </label>
        <div className="flex flex-wrap gap-2">
          <SubmitButton name="decision" value="approved" pendingText="Approving">
            Approve
          </SubmitButton>
          <SubmitButton name="decision" value="changes" variant="danger" pendingText="Sending">
            Ask for changes
          </SubmitButton>
        </div>
      </ActionForm>
    </div>
  );
}

interface DraftedAnnouncement {
  title: string;
  body: string;
  notification: string;
  unresolved: string[];
}

function HighlightPlaceholders({ text }: { text: string }) {
  const parts = text.split(/(\[DATE\]|\[TIME\]|\[PLACE\])/g);
  return (
    <>
      {parts.map((p, i) =>
        p === "[DATE]" || p === "[TIME]" || p === "[PLACE]" ? (
          <mark key={i} className="rounded bg-yellow/30 px-1 font-bold text-yellow-t">
            {p}
          </mark>
        ) : (
          <span key={i}>{p}</span>
        ),
      )}
    </>
  );
}

export function AnnouncementDrafterBox({ aiAvailable }: { aiAvailable: boolean }) {
  const [bullets, setBullets] = useState("");
  const ai = useAiCall<{ bullets: string }, DraftedAnnouncement>(
    "announcement_drafter",
    "/api/ai/announcement-drafter",
    (b) =>
      typeof b.title === "string" && typeof b.body === "string"
        ? {
            title: b.title,
            body: b.body,
            notification: String(b.notification ?? ""),
            unresolved: Array.isArray(b.unresolved) ? (b.unresolved as string[]) : [],
          }
        : undefined,
    "Announcement drafter is unavailable right now.",
  );

  if (!aiAvailable) return null;

  return (
    <Panel className="mb-5 space-y-3">
      <h2 className="font-sans text-base font-bold text-fg">Announcement drafter</h2>
      <p className="text-xs text-muted">
        Turn bullet points into an announcement and one-line notification. Missing dates, times, or places stay as [DATE], [TIME], or [PLACE] so nothing is invented.
      </p>
      <textarea
        rows={3}
        maxLength={1500}
        value={bullets}
        onChange={(e) => setBullets(e.target.value)}
        placeholder="- Bring charged laptops and team kits&#10;- Kit check starts soon"
        className="field text-sm"
      />
      <button
        type="button"
        disabled={ai.busy || bullets.trim().length < 5}
        onClick={() => void ai.run({ bullets })}
        className={btn("soft", "sm")}
      >
        {ai.busy ? "Drafting…" : "Draft announcement"}
      </button>

      {ai.data ? (
        <div className="space-y-2 rounded-xl border border-line bg-bg2 p-3 text-sm">
          {ai.data.unresolved.length > 0 ? (
            <p className="text-xs font-bold text-yellow-t">
              Fill in before posting: {ai.data.unresolved.join(", ")}
            </p>
          ) : null}
          <p className="font-bold text-fg">
            <HighlightPlaceholders text={ai.data.title} />
          </p>
          <p className="whitespace-pre-wrap text-soft">
            <HighlightPlaceholders text={ai.data.body} />
          </p>
          <p className="border-t border-line pt-2 text-xs text-muted">
            One-line notification: <HighlightPlaceholders text={ai.data.notification} />
          </p>
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <AiNote />
            <button
              type="button"
              onClick={() => {
                const form = document.querySelector<HTMLFormElement>("#announcement-post-form");
                if (!form) return;
                const titleInput = form.querySelector<HTMLInputElement>("input[name='title']");
                const bodyInput = form.querySelector<HTMLTextAreaElement>("textarea[name='body']");
                if (titleInput) titleInput.value = ai.data!.title;
                if (bodyInput) bodyInput.value = ai.data!.body;
                titleInput?.focus();
              }}
              className={btn("soft", "sm")}
            >
              Copy into form below
            </button>
          </div>
        </div>
      ) : ai.message && ai.state !== "off" ? (
        <p className="text-xs text-muted">{ai.message}</p>
      ) : null}
    </Panel>
  );
}

interface AskDataResult {
  reportId: string;
  label?: string;
  summary: string;
  headers: string[];
  rows: string[][];
  totalRows: number;
}

export function AskDataPanel({ aiAvailable }: { aiAvailable: boolean }) {
  const [question, setQuestion] = useState("");
  const ai = useAiCall<{ question: string }, AskDataResult>(
    "ask_data",
    "/api/ai/ask-data",
    (b) =>
      typeof b.reportId === "string"
        ? {
            reportId: b.reportId,
            label: typeof b.label === "string" ? b.label : undefined,
            summary: String(b.summary ?? ""),
            headers: Array.isArray(b.headers) ? (b.headers as string[]) : [],
            rows: Array.isArray(b.rows) ? (b.rows as string[][]) : [],
            totalRows: Number(b.totalRows ?? 0),
          }
        : undefined,
    "Ask the data is unavailable right now.",
  );

  if (!aiAvailable) return null;

  return (
    <Panel className="mb-6 space-y-3">
      <h2 className="font-sans text-base font-bold text-fg">Ask the data</h2>
      <p className="text-xs text-muted">
        Ask in plain English for a permitted report (for example: &ldquo;Which teams hold kits right now?&rdquo;). Unsafe or unrelated requests return no report.
      </p>
      <div className="flex flex-wrap gap-2">
        <input
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          maxLength={300}
          placeholder="Show attendance summary"
          className="field min-w-0 flex-1"
          aria-label="Ask the data question"
        />
        <button
          type="button"
          disabled={ai.busy || question.trim().length < 3}
          onClick={() => void ai.run({ question })}
          className={btn("primary", "md")}
        >
          {ai.busy ? "Looking up…" : "Find report"}
        </button>
      </div>

      {ai.data ? (
        <div className="space-y-3 border-t border-line pt-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <Badge tone={ai.data.reportId === "none" ? "neutral" : "blue"}>
                {ai.data.reportId === "none" ? "No permitted report" : ai.data.label ?? ai.data.reportId}
              </Badge>
              <p className="mt-1 text-sm text-soft">{ai.data.summary}</p>
            </div>
            {ai.data.reportId !== "none" ? (
              <a href={`/api/host/export?kind=${ai.data.reportId}`} download className={btn("soft", "sm")}>
                <Download aria-hidden className="h-4 w-4" />
                Download full CSV
              </a>
            ) : null}
          </div>

          {ai.data.headers.length > 0 ? (
            <div className="overflow-x-auto rounded-lg border border-line">
              <table className="tbl min-w-[36rem] text-xs">
                <thead>
                  <tr>
                    {ai.data.headers.map((h) => (
                      <th key={h}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {ai.data.rows.map((r, i) => (
                    <tr key={i}>
                      {r.map((cell, j) => (
                        <td key={j}>{cell}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
          <AiNote />
        </div>
      ) : ai.message && ai.state !== "off" ? (
        <p className="text-xs text-muted">{ai.message}</p>
      ) : null}
    </Panel>
  );
}
