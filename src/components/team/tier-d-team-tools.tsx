"use client";

import { useState } from "react";
import { AiNote } from "@/components/ai-note";
import { CopyButton } from "@/components/forms";
import { Badge, Field, Panel, btn } from "@/components/ui";
import { useAiCall } from "@/components/use-ai-call";
import { PART_NAMES, type PartId } from "@/content/part-types";

export function ReadmeGeneratorPanel({
  trackId,
  availablePartIds,
  aiAvailable,
}: {
  trackId: number | null;
  availablePartIds: PartId[];
  aiAvailable: boolean;
}) {
  const [projectName, setProjectName] = useState("");
  const [whatItDoes, setWhatItDoes] = useState("");
  const [selectedParts, setSelectedParts] = useState<string[]>(availablePartIds.slice(0, 6));
  const [howToRun, setHowToRun] = useState("");
  const [whatWentWrong, setWhatWentWrong] = useState("");
  const [whatsNext, setWhatsNext] = useState("");

  const ai = useAiCall<
    {
      projectName: string;
      whatItDoes: string;
      partIds: string[];
      howToRun: string;
      whatWentWrong: string;
      whatsNext: string;
      trackId: number | null;
    },
    string
  >(
    "readme_generator",
    "/api/ai/readme-generator",
    (b) => (typeof b.markdown === "string" ? b.markdown : undefined),
    "README generator is unavailable right now.",
  );

  if (!aiAvailable) return null;

  function togglePart(id: string) {
    setSelectedParts((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  return (
    <Panel className="space-y-4">
      <div>
        <h2 className="font-sans text-lg font-bold text-fg">README generator</h2>
        <p className="mt-1 text-xs text-muted">
          Create a clean Markdown README with your wiring table and a [TEAM MEMBERS] placeholder. Do not type personal names. Nothing is saved on the server.
        </p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Project name">
          <input value={projectName} onChange={(e) => setProjectName(e.target.value)} maxLength={100} className="field" placeholder="e.g. Smart Cold Box" />
        </Field>
        <Field label="What it does">
          <input value={whatItDoes} onChange={(e) => setWhatItDoes(e.target.value)} maxLength={600} className="field" placeholder="Monitors temperature and triggers alert" />
        </Field>
        <Field label="How to run it">
          <input value={howToRun} onChange={(e) => setHowToRun(e.target.value)} maxLength={600} className="field" placeholder="Upload sketch, open serial monitor at 115200" />
        </Field>
        <Field label="What went wrong & fixes">
          <input value={whatWentWrong} onChange={(e) => setWhatWentWrong(e.target.value)} maxLength={600} className="field" placeholder="Loose ground caused noisy readings" />
        </Field>
        <Field label="What is next">
          <input value={whatsNext} onChange={(e) => setWhatsNext(e.target.value)} maxLength={600} className="field" placeholder="Add solar charging and enclosure" />
        </Field>
      </div>
      <div>
        <p className="mb-1.5 text-xs font-bold text-soft">Parts used from kit</p>
        <div className="flex flex-wrap gap-1.5">
          {availablePartIds.map((pid) => {
            const on = selectedParts.includes(pid);
            return (
              <button
                key={pid}
                type="button"
                onClick={() => togglePart(pid)}
                className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition ${on ? "border-blue bg-blue/15 text-blue-t" : "border-line bg-paper text-muted"}`}
              >
                {PART_NAMES[pid]}
              </button>
            );
          })}
        </div>
      </div>
      <button
        type="button"
        disabled={ai.busy || projectName.trim().length < 2 || whatItDoes.trim().length < 5}
        onClick={() =>
          void ai.run({
            projectName,
            whatItDoes,
            partIds: selectedParts,
            howToRun,
            whatWentWrong,
            whatsNext,
            trackId,
          })
        }
        className={btn("primary", "sm")}
      >
        {ai.busy ? "Writing README…" : "Generate README"}
      </button>

      {ai.data ? (
        <div className="space-y-2 border-t border-line pt-3">
          <div className="flex items-center justify-between gap-2">
            <AiNote />
            <CopyButton text={ai.data} label="Copy Markdown" />
          </div>
          <pre className="max-h-72 overflow-auto rounded-lg border border-line bg-[var(--code-well)] p-3 font-mono text-xs text-[var(--term-fg)]">
            {ai.data}
          </pre>
        </div>
      ) : ai.message && ai.state !== "off" ? (
        <p className="text-xs text-muted">{ai.message}</p>
      ) : null}
    </Panel>
  );
}

interface PitchReview {
  structure: { section: string; status: "present" | "weak" | "missing"; tip: string }[];
  estimatedMinutes: number;
  whatToCut: string;
  likelyQuestions: string[];
}

interface PracticeReply {
  nextQuestion?: string;
  feedback?: string;
  done: boolean;
}

export function PitchCoachPanel({ aiAvailable }: { aiAvailable: boolean }) {
  const [notes, setNotes] = useState("");
  const [minutes, setMinutes] = useState<3 | 5>(3);
  const [history, setHistory] = useState<{ role: "team" | "judge"; text: string }[]>([]);
  const [answer, setAnswer] = useState("");

  const reviewAi = useAiCall<{ mode: "review"; notes: string; minutes: 3 | 5 }, PitchReview>(
    "pitch_coach",
    "/api/ai/pitch-coach",
    (b) => (Array.isArray(b.structure) ? (b as unknown as PitchReview) : undefined),
    "Pitch coach is unavailable right now.",
  );

  const practiceAi = useAiCall<
    { mode: "practice"; notes: string; history: { role: "team" | "judge"; text: string }[] },
    PracticeReply
  >(
    "pitch_practice",
    "/api/ai/pitch-coach",
    (b) => (typeof b.done === "boolean" ? (b as unknown as PracticeReply) : undefined),
    "Practice mode is unavailable right now.",
  );

  if (!aiAvailable) return null;

  const teamTurns = history.filter((h) => h.role === "team").length;
  const done = practiceAi.data?.done === true || teamTurns >= 5;

  async function sendPracticeTurn(teamMsg?: string) {
    const nextHist = teamMsg ? [...history, { role: "team" as const, text: teamMsg }] : history;
    if (teamMsg) {
      setHistory(nextHist);
      setAnswer("");
    }
    const res = await practiceAi.run({ mode: "practice", notes, history: nextHist });
    if (res?.nextQuestion) {
      setHistory([...nextHist, { role: "judge", text: res.nextQuestion }]);
    }
  }

  return (
    <Panel className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-sans text-lg font-bold text-fg">Pitch coach</h2>
          <p className="text-xs text-muted">
            Check structure, timing, and likely judge questions, or run up to 5 turns of practice Q&amp;A.
          </p>
        </div>
        <div className="flex gap-1.5">
          {([3, 5] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMinutes(m)}
              className={`rounded-lg border px-2.5 py-1 text-xs font-bold ${minutes === m ? "border-blue bg-blue/15 text-blue-t" : "border-line bg-paper text-muted"}`}
            >
              {m} min slot
            </button>
          ))}
        </div>
      </div>

      <Field label="Pitch notes (up to 3,000 characters)">
        <textarea
          rows={4}
          maxLength={3000}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          className="field text-sm"
          placeholder="Outline your problem, hardware build, live demo plan, impact, and ask."
        />
      </Field>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={reviewAi.busy || notes.trim().length < 10}
          onClick={() => void reviewAi.run({ mode: "review", notes, minutes })}
          className={btn("primary", "sm")}
        >
          {reviewAi.busy ? "Reviewing…" : "Review pitch"}
        </button>
        <button
          type="button"
          disabled={practiceAi.busy || notes.trim().length < 10}
          onClick={() => {
            setHistory([]);
            practiceAi.reset();
            void sendPracticeTurn();
          }}
          className={btn("soft", "sm")}
        >
          Start 5-turn judge practice
        </button>
      </div>

      {reviewAi.data ? (
        <div className="space-y-3 border-t border-line pt-3 text-xs">
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
            {reviewAi.data.structure.map((s) => (
              <div key={s.section} className="rounded-lg border border-line bg-bg2 p-2.5">
                <div className="flex items-center justify-between gap-1">
                  <span className="font-bold capitalize text-fg">{s.section}</span>
                  <Badge tone={s.status === "present" ? "green" : s.status === "weak" ? "yellow" : "red"}>{s.status}</Badge>
                </div>
                <p className="mt-1 text-muted">{s.tip}</p>
              </div>
            ))}
          </div>
          <p className="text-soft">
            <strong>Estimated time:</strong> {reviewAi.data.estimatedMinutes} min. <strong>What to cut:</strong> {reviewAi.data.whatToCut}
          </p>
          <div>
            <p className="font-bold text-fg">Likely judge questions</p>
            <ul className="mt-1 list-disc space-y-0.5 pl-4 text-soft">
              {reviewAi.data.likelyQuestions.map((q) => (
                <li key={q}>{q}</li>
              ))}
            </ul>
          </div>
          <AiNote />
        </div>
      ) : null}

      {history.length > 0 || practiceAi.data?.feedback ? (
        <div className="space-y-2 border-t border-line pt-3 text-xs">
          <p className="font-bold text-fg">Practice Q&amp;A ({teamTurns}/5 turns)</p>
          <ul className="space-y-1.5">
            {history.map((h, i) => (
              <li key={i} className={`rounded-lg border px-3 py-2 ${h.role === "judge" ? "border-blue/35 bg-blue/8" : "border-line bg-bg2"}`}>
                <span className="font-bold">{h.role === "judge" ? "Judge:" : "Team:"}</span> {h.text}
              </li>
            ))}
          </ul>
          {practiceAi.data?.feedback ? (
            <p className="rounded-lg border border-green/40 bg-green/10 p-2.5 text-soft">{practiceAi.data.feedback}</p>
          ) : null}
          {!done ? (
            <div className="flex gap-2">
              <input
                value={answer}
                onChange={(e) => setAnswer(e.target.value)}
                maxLength={600}
                placeholder="Type your answer to the judge…"
                className="field min-w-0 flex-1 text-xs"
              />
              <button
                type="button"
                disabled={practiceAi.busy || answer.trim().length < 2}
                onClick={() => void sendPracticeTurn(answer.trim())}
                className={btn("soft", "sm")}
              >
                Reply
              </button>
            </div>
          ) : null}
          <AiNote />
        </div>
      ) : null}
    </Panel>
  );
}
