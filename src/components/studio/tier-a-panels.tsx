"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, HelpCircle, Lightbulb, ShieldAlert } from "lucide-react";
import type { HintLadder } from "@/content/hints";
import type { QuizQuestion } from "@/content/quizzes";
import type { PowerCheckItem } from "@/content/power-checklist";
import { GUIDE_LOCALES, type GuideLocale } from "@/content/i18n";
import { saveQuizResultAction } from "@/actions/path";
import { Badge, Panel, cn } from "@/components/ui";

const SIMPLE_KEY = "aurix-guide-level";
const LOCALE_KEY = "aurix-guide-locale";

export function useGuideLocale(): [GuideLocale, (v: GuideLocale) => void] {
  const [locale, setLocale] = useState<GuideLocale>("en");
  useEffect(() => {
    try {
      const saved = localStorage.getItem(LOCALE_KEY);
      if (saved === "en" || saved === "hi" || saved === "or") setLocale(saved);
    } catch {
      // ignore storage errors
    }
  }, []);
  const update = (next: GuideLocale) => {
    setLocale(next);
    try {
      localStorage.setItem(LOCALE_KEY, next);
    } catch {
      // ignore
    }
  };
  return [locale, update];
}

export function GuideLocalePicker({ locale, onChange }: { locale: GuideLocale; onChange: (v: GuideLocale) => void }) {
  return (
    <div className="inline-flex rounded-lg border border-line bg-paper-3 p-0.5 text-xs font-medium" role="group" aria-label="Guide language">
      {GUIDE_LOCALES.map((loc) => (
        <button
          key={loc.id}
          type="button"
          lang={loc.id}
          onClick={() => onChange(loc.id)}
          aria-pressed={locale === loc.id}
          className={cn(
            "cursor-pointer rounded-md px-2 py-1 transition-colors",
            locale === loc.id ? "bg-paper text-fg shadow-xs" : "text-muted hover:text-fg",
          )}
        >
          {loc.label}
        </button>
      ))}
    </div>
  );
}

export function useGuideLevel(): ["technical" | "simple", (v: "technical" | "simple") => void] {
  const [level, setLevel] = useState<"technical" | "simple">("technical");
  useEffect(() => {
    try {
      const saved = localStorage.getItem(SIMPLE_KEY);
      if (saved === "simple" || saved === "technical") setLevel(saved);
    } catch {
      // ignore storage errors
    }
  }, []);
  const update = (next: "technical" | "simple") => {
    setLevel(next);
    try {
      localStorage.setItem(SIMPLE_KEY, next);
    } catch {
      // ignore
    }
  };
  return [level, update];
}

export function GuideLevelSwitch({ level, onChange }: { level: "technical" | "simple"; onChange: (v: "technical" | "simple") => void }) {
  return (
    <div className="inline-flex rounded-lg border border-line bg-paper-3 p-0.5 text-xs font-medium" role="group" aria-label="Explanation level">
      <button
        type="button"
        onClick={() => onChange("technical")}
        aria-pressed={level === "technical"}
        className={cn(
          "cursor-pointer rounded-md px-2.5 py-1 transition-colors",
          level === "technical" ? "bg-paper text-fg shadow-xs" : "text-muted hover:text-fg",
        )}
      >
        Technical
      </button>
      <button
        type="button"
        onClick={() => onChange("simple")}
        aria-pressed={level === "simple"}
        className={cn(
          "cursor-pointer rounded-md px-2.5 py-1 transition-colors",
          level === "simple" ? "bg-paper text-fg shadow-xs" : "text-muted hover:text-fg",
        )}
      >
        Simple
      </button>
    </div>
  );
}

const HINT_LABELS = ["Nudge", "Pointer", "Near-answer"] as const;

export function HintLadderButton({ ladder }: { ladder: HintLadder }) {
  const [shown, setShown] = useState(0);
  return (
    <div className="mt-2 space-y-1.5">
      {ladder.hints.slice(0, shown).map((hint, idx) => (
        <div key={idx} className="rounded-lg border border-line bg-paper-3 px-3 py-2 text-xs leading-relaxed text-soft">
          <span className="font-semibold text-blue-t">{HINT_LABELS[idx]}: </span>
          {hint}
        </div>
      ))}
      <div className="flex items-center gap-2">
        {shown < 3 ? (
          <button
            type="button"
            onClick={() => setShown((n) => Math.min(n + 1, 3))}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-line bg-paper-2 px-2.5 py-1 text-xs font-medium text-blue-t transition-colors hover:border-blue/50 hover:bg-paper-3"
          >
            <Lightbulb aria-hidden className="h-3.5 w-3.5" />
            {shown === 0 ? "Show hint" : `Next hint (${shown}/3)`}
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setShown(0)}
            className="cursor-pointer text-xs font-medium text-muted underline-offset-2 hover:text-fg hover:underline"
          >
            Hide hints
          </button>
        )}
      </div>
    </div>
  );
}

export function PartQuizCard({
  partId,
  questions,
  teamId,
  savedScore,
}: {
  partId: string;
  questions: readonly QuizQuestion[];
  teamId?: string | null;
  savedScore?: { score: number; total: number } | null;
}) {
  const [picks, setPicks] = useState<Record<number, number>>({});
  const [submitted, setSubmitted] = useState(false);
  const [saveMsg, setSaveMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const answeredCount = Object.keys(picks).length;
  const allAnswered = answeredCount === questions.length;
  const score = questions.reduce((acc, q, idx) => acc + (picks[idx] === q.answer ? 1 : 0), 0);

  async function finishQuiz() {
    if (!allAnswered) return;
    setSubmitted(true);
    if (!teamId) {
      setSaveMsg("Scored on this device. Join a team to save your quiz status.");
      return;
    }
    setSaving(true);
    setSaveMsg(null);
    const fd = new FormData();
    fd.set("partId", partId);
    fd.set("score", String(score));
    fd.set("total", String(questions.length));
    const res = await saveQuizResultAction(null, fd);
    setSaving(false);
    setSaveMsg(res ? (res.ok ? res.message ?? `Saved ${score}/${questions.length}.` : res.error) : "Could not save right now.");
  }

  function resetQuiz() {
    setPicks({});
    setSubmitted(false);
    setSaveMsg(null);
  }

  return (
    <Panel className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <HelpCircle aria-hidden className="h-4 w-4 text-blue-t" />
          <h3 className="text-base font-bold text-fg">Quick concept check</h3>
        </div>
        {savedScore ? (
          <Badge tone={savedScore.score === savedScore.total ? "green" : "blue"}>
            Saved: {savedScore.score}/{savedScore.total}
          </Badge>
        ) : (
          <Badge tone="neutral">{questions.length} questions</Badge>
        )}
      </div>

      <ol className="space-y-4">
        {questions.map((q, qi) => {
          const pick = picks[qi];
          return (
            <li key={qi} className="space-y-2 rounded-lg border border-line bg-paper-3/60 p-3">
              <p className="text-sm font-medium text-fg">
                {qi + 1}. {q.q}
              </p>
              <div className="grid gap-1.5 sm:grid-cols-2">
                {q.options.map((opt, oi) => {
                  const chosen = pick === oi;
                  const right = submitted && oi === q.answer;
                  const wrong = submitted && chosen && oi !== q.answer;
                  return (
                    <button
                      key={oi}
                      type="button"
                      disabled={submitted}
                      onClick={() => setPicks((prev) => ({ ...prev, [qi]: oi }))}
                      className={cn(
                        "cursor-pointer rounded-md border px-2.5 py-2 text-left text-xs transition-colors disabled:cursor-default",
                        right
                          ? "border-green bg-green/15 font-medium text-green-t"
                          : wrong
                            ? "border-red bg-red/12 text-red-t"
                            : chosen
                              ? "border-blue bg-blue/12 font-medium text-fg"
                              : "border-line bg-paper text-soft hover:border-line-strong hover:text-fg",
                      )}
                    >
                      {opt}
                    </button>
                  );
                })}
              </div>
              {submitted ? (
                <p className={cn("text-xs", pick === q.answer ? "text-green-t" : "text-muted")}>
                  {pick === q.answer ? "Correct: " : "Note: "}
                  {q.explain}
                </p>
              ) : null}
            </li>
          );
        })}
      </ol>

      <div className="flex flex-wrap items-center gap-3">
        {!submitted ? (
          <button
            type="button"
            disabled={!allAnswered || saving}
            onClick={finishQuiz}
            className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-accent px-4 text-sm font-medium text-accent-ink transition-colors hover:bg-accent-hi disabled:cursor-not-allowed disabled:opacity-50"
          >
            Check answers ({answeredCount}/{questions.length})
          </button>
        ) : (
          <>
            <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-fg">
              <CheckCircle2 aria-hidden className="h-4 w-4 text-green-t" />
              Score: {score}/{questions.length}
            </span>
            <button
              type="button"
              onClick={resetQuiz}
              className="cursor-pointer rounded-lg border border-line bg-paper-2 px-3 py-1.5 text-xs font-medium text-soft hover:border-line-strong hover:text-fg"
            >
              Try again
            </button>
          </>
        )}
        {saveMsg ? <span className="text-xs text-muted">{saveMsg}</span> : null}
      </div>
    </Panel>
  );
}

export function PowerUpChecklist({ items }: { items: PowerCheckItem[] }) {
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  const allDone = items.length > 0 && items.every((i) => checked[i.id]);
  return (
    <Panel className="space-y-3 border-yellow/40 bg-yellow/5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ShieldAlert aria-hidden className="h-4 w-4 text-yellow-t" />
          <h3 className="text-sm font-bold text-fg">Before first power-on</h3>
        </div>
        <Badge tone={allDone ? "green" : "yellow"}>{allDone ? "Ready to power on" : `${items.filter((i) => checked[i.id]).length}/${items.length} checked`}</Badge>
      </div>
      <ul className="space-y-2">
        {items.map((it) => (
          <li key={it.id}>
            <label className="flex cursor-pointer items-start gap-2.5 text-xs">
              <input
                type="checkbox"
                className="check mt-0.5"
                checked={!!checked[it.id]}
                onChange={(e) => setChecked((prev) => ({ ...prev, [it.id]: e.target.checked }))}
              />
              <span>
                <span className="block font-semibold text-fg">{it.title}</span>
                <span className="block text-muted">{it.detail}</span>
              </span>
            </label>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
