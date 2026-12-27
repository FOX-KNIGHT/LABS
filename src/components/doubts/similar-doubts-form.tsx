"use client";

import { useEffect, useState } from "react";
import { askDoubtAction } from "@/actions/member";
import { ActionForm, SubmitButton } from "@/components/forms";
import { Badge, Field } from "@/components/ui";
import { PARTS } from "@/content/parts";
import { DOUBT_CATEGORIES } from "@/lib/types";

interface SimilarHit {
  id: string;
  title: string;
  status: string;
  reply: string;
  source: "embedding" | "lexical";
}

export function AskDoubtWithSimilar({ presetPart, presetAsk }: { presetPart: string; presetAsk?: string }) {
  const [title, setTitle] = useState(presetAsk?.slice(0, 120) ?? "");
  const [hits, setHits] = useState<SimilarHit[]>([]);
  const [source, setSource] = useState<"embedding" | "lexical" | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const trimmed = title.trim();
    if (trimmed.length < 12) {
      setHits([]);
      setSource(null);
      setLoading(false);
      return;
    }
    const ctrl = new AbortController();
    const timer = setTimeout(async () => {
      if (typeof navigator !== "undefined" && navigator.onLine === false) return;
      setLoading(true);
      try {
        const res = await fetch("/api/ai/similar-doubts", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ title: trimmed }),
          signal: ctrl.signal,
        });
        if (!res.ok) return;
        const body = (await res.json()) as { ok?: boolean; hits?: SimilarHit[]; source?: "embedding" | "lexical" };
        if (body.ok && Array.isArray(body.hits)) {
          setHits(body.hits.slice(0, 3));
          setSource(body.source ?? "lexical");
        }
      } catch {
        // Silent fallback: student can still post their doubt.
      } finally {
        setLoading(false);
      }
    }, 600);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [title]);

  return (
    <ActionForm action={askDoubtAction} className="mt-3 space-y-4" resetOnSuccess>
      <Field label="Short title" hint="For example: Echo reads 0 on the second sensor.">
        <input
          name="title"
          maxLength={120}
          required
          className="field"
          autoComplete="off"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
      </Field>

      {loading ? <p className="text-xs text-muted">Checking already-answered doubts…</p> : null}

      {hits.length > 0 ? (
        <div className="space-y-2 rounded-xl border border-blue/35 bg-blue/8 p-3" aria-live="polite">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-bold text-blue-t">Already answered doubts that look similar</p>
            <Badge tone="blue">{source === "embedding" ? "Meaning match" : "Title match"}</Badge>
          </div>
          <ul className="space-y-2">
            {hits.map((h) => (
              <li key={h.id} className="rounded-lg border border-line bg-paper p-2.5 text-xs">
                <p className="font-bold text-fg">{h.title}</p>
                {h.reply ? <p className="mt-1 whitespace-pre-line text-soft">{h.reply}</p> : null}
              </li>
            ))}
          </ul>
          <p className="text-[11px] text-muted">If one of these answers your question, you do not need to post again.</p>
        </div>
      ) : null}

      <Field label="What is it about?">
        <select name="category" className="field" defaultValue="wiring" required>
          {DOUBT_CATEGORIES.map((c) => (
            <option key={c.id} value={c.id}>
              {c.label}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Which part? (optional)">
        <select name="partId" className="field" defaultValue={presetPart}>
          <option value="">No particular part</option>
          {PARTS.map((p) => (
            <option key={p.id} value={p.id}>
              {p.short}
            </option>
          ))}
        </select>
      </Field>
      <Field label="What happened?" hint="Say what you expected, what you saw, and which pins you used.">
        <textarea name="body" rows={5} maxLength={2000} required className="field" defaultValue={presetAsk ?? ""} />
      </Field>
      <SubmitButton pendingText="Sending">Send to mentors</SubmitButton>
    </ActionForm>
  );
}
