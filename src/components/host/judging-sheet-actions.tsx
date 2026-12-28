"use client";

import { useState } from "react";
import { Printer } from "lucide-react";
import { AiNote } from "@/components/ai-note";
import { btn } from "@/components/ui";
import { useAiCall } from "@/components/use-ai-call";

export function PrintButton() {
  return (
    <button type="button" onClick={() => window.print()} className={btn("primary", "sm")}>
      <Printer aria-hidden className="h-4 w-4" />
      Print sheets
    </button>
  );
}

export function JudgingQuestionsBlock({
  teamId,
  initialQuestions,
  aiAvailable,
}: {
  teamId: string;
  initialQuestions: string[] | null;
  aiAvailable: boolean;
}) {
  const [questions, setQuestions] = useState<string[] | null>(initialQuestions);
  const ai = useAiCall<{ teamId: string }, string[]>(
    `judging_${teamId}`,
    "/api/ai/judging-questions",
    (b) => (Array.isArray(b.questions) ? (b.questions as string[]) : undefined),
    "Suggested questions unavailable.",
  );

  // Per spec: if AI is unavailable and no cached questions exist, hide the block cleanly.
  if (!questions && !aiAvailable) return null;

  return (
    <div className="mt-4 rounded-lg border border-line bg-bg2 p-3 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-bold text-fg">Suggested viva questions</p>
        {!questions && aiAvailable ? (
          <button
            type="button"
            disabled={ai.busy}
            onClick={async () => {
              const qs = await ai.run({ teamId });
              if (qs) setQuestions(qs);
            }}
            className="no-print rounded border border-blue/40 bg-blue/10 px-2 py-0.5 text-[11px] font-bold text-blue-t disabled:opacity-50"
          >
            {ai.busy ? "Generating…" : "Generate 3 questions"}
          </button>
        ) : null}
      </div>
      {questions ? (
        <>
          <ol className="mt-2 list-decimal space-y-1 pl-4 text-soft">
            {questions.map((q) => (
              <li key={q}>{q}</li>
            ))}
          </ol>
          <p className="mt-2">
            <AiNote />
          </p>
        </>
      ) : null}
    </div>
  );
}
