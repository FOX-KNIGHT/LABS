"use client";

import { useState } from "react";
import Link from "@/components/link";
import { AlertTriangle, BookOpen, Cpu, MessageSquare, Sparkles, Terminal } from "lucide-react";
import { AiNote } from "@/components/ai-note";
import { useAiCall } from "@/components/use-ai-call";
import { VoiceMicButton } from "@/components/voice-mic";
import { Badge, Notice, Panel, cn } from "@/components/ui";
import { PART_SHORT, isPartId } from "@/content/part-types";
import { matchErrorPattern } from "@/lib/domain/error-match";
import { selectPowerChecklist } from "@/lib/domain/power-checklist";

// ───────────── 1. Error Explainer (Rules first) ─────────────
interface ErrorResult {
  likelyCause: string;
  whatToTry: string[];
  relatedPartIds: string[];
  confidence: string;
  title?: string;
}

export function ErrorExplainerPanel() {
  const [text, setText] = useState("");
  const [localMatch, setLocalMatch] = useState<ReturnType<typeof matchErrorPattern>>(null);
  const [source, setSource] = useState<"rules" | "ai" | null>(null);
  const ai = useAiCall<{ errorText: string; simpler?: boolean }, { source: "rules" | "ai"; result: ErrorResult }>(
    "error_explainer",
    "/api/ai/error-explainer",
    (body) => (body.result ? { source: (body.source as "rules" | "ai") ?? "ai", result: body.result as ErrorResult } : undefined),
    "Could not explain that error right now.",
  );

  async function explain(simpler = false) {
    if (text.trim().length < 3) return;
    if (!simpler) {
      const hit = matchErrorPattern(text);
      if (hit) {
        setLocalMatch(hit);
        setSource("rules");
        ai.reset();
        return;
      }
    }
    setLocalMatch(null);
    const res = await ai.run({ errorText: text.trim().slice(0, 4000), simpler });
    if (res) setSource(res.source);
  }

  const display: ErrorResult | null = localMatch
    ? {
        title: localMatch.title,
        likelyCause: localMatch.cause,
        whatToTry: [...localMatch.fixes],
        relatedPartIds: [...localMatch.partIds],
        confidence: "high",
      }
    : ai.data?.result ?? null;

  return (
    <Panel className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Terminal aria-hidden className="h-4 w-4 text-blue-t" />
          <h2 className="text-lg font-bold text-fg">Error explainer</h2>
        </div>
        <Badge tone="neutral">Rules first</Badge>
      </div>
      <p className="text-sm text-muted">Paste an Arduino compile, upload, or Serial Monitor error. Common errors are answered immediately without calling AI.</p>
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        maxLength={4000}
        rows={4}
        placeholder="e.g. Brownout detector was triggered, or paste a compiler error..."
        className="field font-mono text-xs"
      />
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={ai.busy || text.trim().length < 3}
          onClick={() => explain(false)}
          className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-accent px-4 text-sm font-medium text-accent-ink hover:bg-accent-hi disabled:opacity-50"
        >
          {ai.busy ? "Checking..." : "Explain error"}
        </button>
        {display ? (
          <button
            type="button"
            disabled={ai.busy}
            onClick={() => explain(true)}
            className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-line bg-paper-2 px-3 text-xs font-medium text-soft hover:border-blue/50 hover:text-fg"
          >
            <Sparkles aria-hidden className="h-3.5 w-3.5" />
            Explain in simpler words
          </button>
        ) : null}
        <VoiceMicButton onTranscript={(t) => setText((prev) => (prev ? `${prev} ${t}` : t))} />
      </div>

      {ai.message ? (
        <Notice tone="yellow" title="Fallback: check the part library">
          {ai.message}{" "}
          <Link href="/w/iot/workzone" className="font-semibold text-blue-t underline">
            Browse part guides
          </Link>
        </Notice>
      ) : null}

      {display ? (
        <div className="space-y-2 rounded-lg border border-line bg-paper-3 p-4">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={source === "rules" ? "green" : "blue"}>
              {source === "rules" ? "Matched local rule (no AI call)" : `Confidence: ${display.confidence}`}
            </Badge>
            {display.title ? <span className="text-sm font-bold text-fg">{display.title}</span> : null}
          </div>
          <p className="text-sm text-soft">
            <span className="font-semibold text-fg">Likely cause: </span>
            {display.likelyCause}
          </p>
          <ol className="list-decimal space-y-1 pl-5 text-sm text-soft">
            {display.whatToTry.map((step, i) => (
              <li key={i}>{step}</li>
            ))}
          </ol>
          {display.relatedPartIds.length > 0 ? (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {display.relatedPartIds.filter(isPartId).map((pid) => (
                <Link key={pid} href={`/w/iot/workzone/${pid}`} className="rounded border border-line bg-paper px-2 py-0.5 text-xs font-medium text-blue-t hover:underline">
                  {PART_SHORT[pid]} guide
                </Link>
              ))}
            </div>
          ) : null}
          {source === "ai" ? <AiNote /> : null}
        </div>
      ) : null}
    </Panel>
  );
}

// ───────────── 2. Code Explainer ─────────────
interface CodeExplainResult {
  summary: string;
  lines: { range: string; explanation: string }[];
  watchOut: string[];
}

export function CodeExplainerPanel() {
  const [code, setCode] = useState("");
  const ai = useAiCall<{ code: string }, CodeExplainResult>(
    "code_explainer",
    "/api/ai/code-explainer",
    (b) => b.result as CodeExplainResult | undefined,
    "Code explanation is unavailable right now.",
  );

  return (
    <Panel className="space-y-4">
      <div className="flex items-center gap-2">
        <BookOpen aria-hidden className="h-4 w-4 text-blue-t" />
        <h2 className="text-lg font-bold text-fg">Code explainer</h2>
      </div>
      <p className="text-sm text-muted">Paste an Arduino/ESP32 sketch (up to 6,000 characters). Wi-Fi names, passwords, and API keys are stripped before sending.</p>
      <textarea
        value={code}
        onChange={(e) => setCode(e.target.value)}
        maxLength={6000}
        rows={6}
        placeholder="void setup() { pinMode(2, OUTPUT); }"
        className="field font-mono text-xs"
      />
      <button
        type="button"
        disabled={ai.busy || code.trim().length < 5}
        onClick={() => ai.run({ code: code.trim().slice(0, 6000) })}
        className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-accent px-4 text-sm font-medium text-accent-ink hover:bg-accent-hi disabled:opacity-50"
      >
        {ai.busy ? "Explaining..." : "Explain code"}
      </button>
      {ai.message ? <Notice tone="neutral">{ai.message}</Notice> : null}
      {ai.data ? (
        <div className="space-y-3 rounded-lg border border-line bg-paper-3 p-4 text-sm">
          <p className="text-soft">
            <span className="font-semibold text-fg">Summary: </span>
            {ai.data.summary}
          </p>
          <ul className="space-y-1.5">
            {ai.data.lines.map((l, i) => (
              <li key={i} className="text-soft">
                <code className="mr-2 rounded bg-paper px-1.5 py-0.5 font-mono text-xs text-fg">Lines {l.range}</code>
                {l.explanation}
              </li>
            ))}
          </ul>
          {ai.data.watchOut.length > 0 ? (
            <div className="rounded-md border border-yellow/40 bg-yellow/10 p-3 text-xs text-soft">
              <p className="mb-1 font-semibold text-fg">Watch out for:</p>
              <ul className="list-disc space-y-1 pl-4">
                {ai.data.watchOut.map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
              </ul>
            </div>
          ) : null}
          <AiNote />
        </div>
      ) : null}
    </Panel>
  );
}

// ───────────── 3. Circuit Idea Helper (grounded in LAB_STOCK) ─────────────
interface CircuitIdea {
  title: string;
  partIds: string[];
  steps: string[];
  pinPlan: { partId: string; pin: string; esp32Pin: string }[];
  warnings: string[];
}

export function CircuitIdeaPanel({ trackId }: { trackId: number | null }) {
  const [idea, setIdea] = useState("");
  const ai = useAiCall<{ idea: string; trackId: number | null }, CircuitIdea[]>(
    "circuit_idea",
    "/api/ai/circuit-idea",
    (b) => (Array.isArray(b.ideas) ? (b.ideas as CircuitIdea[]) : undefined),
    "Circuit suggestions are unavailable right now.",
  );

  return (
    <Panel className="space-y-4">
      <div className="flex items-center gap-2">
        <Cpu aria-hidden className="h-4 w-4 text-blue-t" />
        <h2 className="text-lg font-bold text-fg">Circuit idea helper</h2>
      </div>
      <p className="text-sm text-muted">Describe what you want to build. Ideas are limited to parts in one team kit and checked by our rule-based wiring engine.</p>
      <textarea
        value={idea}
        onChange={(e) => setIdea(e.target.value)}
        maxLength={500}
        rows={2}
        placeholder="e.g. Beep faster when someone walks close to the box"
        className="field text-sm"
      />
      <button
        type="button"
        disabled={ai.busy || idea.trim().length < 5}
        onClick={() => ai.run({ idea: idea.trim().slice(0, 500), trackId })}
        className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-accent px-4 text-sm font-medium text-accent-ink hover:bg-accent-hi disabled:opacity-50"
      >
        {ai.busy ? "Checking kit..." : "Suggest circuit"}
      </button>
      {ai.message ? (
        <Notice tone="neutral">
          {ai.message}{" "}
          <Link href="/w/iot/workzone" className="font-semibold text-blue-t underline">
            Open part library
          </Link>
        </Notice>
      ) : null}
      {ai.data ? (
        <div className="space-y-3">
          {ai.data.map((item, idx) => (
            <div key={idx} className="space-y-2 rounded-lg border border-line bg-paper-3 p-4 text-sm">
              <p className="font-bold text-fg">{item.title}</p>
              <div className="flex flex-wrap gap-1.5">
                {item.partIds.filter(isPartId).map((pid) => (
                  <Badge key={pid} tone="blue">{PART_SHORT[pid]}</Badge>
                ))}
              </div>
              <ol className="list-decimal space-y-1 pl-5 text-soft">
                {item.steps.map((s, i) => (
                  <li key={i}>{s}</li>
                ))}
              </ol>
              {item.pinPlan.length > 0 ? (
                <div className="overflow-x-auto rounded border border-line bg-paper">
                  <table className="tbl text-xs">
                    <thead>
                      <tr>
                        <th>Part</th>
                        <th>Pin</th>
                        <th>ESP32</th>
                      </tr>
                    </thead>
                    <tbody>
                      {item.pinPlan.map((row, ri) => (
                        <tr key={ri}>
                          <td>{isPartId(row.partId) ? PART_SHORT[row.partId] : row.partId}</td>
                          <td className="font-mono">{row.pin}</td>
                          <td className="font-mono">{row.esp32Pin}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : null}
              {item.warnings.length > 0 ? (
                <div className="rounded-md border border-yellow/40 bg-yellow/10 p-2.5 text-xs text-soft">
                  <p className="flex items-center gap-1.5 font-semibold text-yellow-t">
                    <AlertTriangle aria-hidden className="h-3.5 w-3.5" />
                    Wiring engine notes
                  </p>
                  <ul className="mt-1 list-disc pl-4">
                    {item.warnings.map((w, wi) => (
                      <li key={wi}>{w}</li>
                    ))}
                  </ul>
                </div>
              ) : null}
              <AiNote />
            </div>
          ))}
        </div>
      ) : null}
    </Panel>
  );
}

// ───────────── 4. Debug Coach (up to 8 turns, client-held history) ─────────────
interface CoachTurn {
  role: "student" | "coach";
  text: string;
}

interface CoachResult {
  nextQuestion?: string;
  options?: string[];
  hypothesis?: string;
  done: boolean;
  suggestedFix?: string;
}

export function DebugCoachPanel() {
  const [turns, setTurns] = useState<CoachTurn[]>([]);
  const [draft, setDraft] = useState("");
  const [result, setResult] = useState<CoachResult | null>(null);
  const ai = useAiCall<{ history: CoachTurn[] }, CoachResult>(
    "debug_coach",
    "/api/ai/debug-coach",
    (b) => b.result as CoachResult | undefined,
    "Debug coach is unavailable. Run the power-up checklist below instead.",
  );

  const studentCount = turns.filter((t) => t.role === "student").length;
  const fallbackChecklist = selectPowerChecklist(["esp32", "basic-kit"]);

  async function sendTurn(textToSend: string) {
    const clean = textToSend.trim();
    if (!clean || result?.done || studentCount >= 8) return;
    const nextHistory: CoachTurn[] = [...turns, { role: "student", text: clean }];
    setTurns(nextHistory);
    setDraft("");
    const res = await ai.run({ history: nextHistory });
    if (res) {
      setResult(res);
      const replyText = res.done
        ? `${res.hypothesis ? `${res.hypothesis} ` : ""}${res.suggestedFix ?? ""}`.trim()
        : res.nextQuestion ?? "";
      if (replyText) setTurns([...nextHistory, { role: "coach", text: replyText }]);
    }
  }

  return (
    <Panel className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <MessageSquare aria-hidden className="h-4 w-4 text-blue-t" />
          <h2 className="text-lg font-bold text-fg">Debug coach</h2>
        </div>
        <Badge tone="neutral">Turn {studentCount}/8</Badge>
      </div>
      <p className="text-sm text-muted">One question at a time to narrow down a bench issue. Nothing is saved on the server.</p>

      {turns.length > 0 ? (
        <ul className="space-y-2 rounded-lg border border-line bg-paper-3 p-3 text-sm">
          {turns.map((t, i) => (
            <li key={i} className={cn("rounded-md px-3 py-2", t.role === "student" ? "ml-6 bg-paper text-fg" : "mr-6 bg-blue/10 text-soft")}>
              <span className="mr-1.5 text-xs font-semibold text-muted">{t.role === "student" ? "You:" : "Coach:"}</span>
              {t.text}
            </li>
          ))}
        </ul>
      ) : null}

      {result?.options && !result.done ? (
        <div className="flex flex-wrap gap-2">
          {result.options.map((opt) => (
            <button
              key={opt}
              type="button"
              disabled={ai.busy}
              onClick={() => sendTurn(opt)}
              className="cursor-pointer rounded-md border border-line bg-paper-2 px-3 py-1.5 text-xs font-medium text-fg hover:border-blue/50"
            >
              {opt}
            </button>
          ))}
        </div>
      ) : null}

      {!result?.done && studentCount < 8 ? (
        <div className="space-y-2">
          <textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            maxLength={600}
            rows={2}
            placeholder={turns.length === 0 ? "Describe what is not working..." : "Type your answer..."}
            className="field text-sm"
          />
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={ai.busy || !draft.trim()}
              onClick={() => sendTurn(draft)}
              className="inline-flex h-9 cursor-pointer items-center rounded-lg bg-accent px-4 text-sm font-medium text-accent-ink hover:bg-accent-hi disabled:opacity-50"
            >
              {ai.busy ? "Thinking..." : turns.length === 0 ? "Start debug check" : "Send reply"}
            </button>
            <VoiceMicButton onTranscript={(t) => setDraft((prev) => (prev ? `${prev} ${t}` : t))} />
            {turns.length > 0 ? (
              <button
                type="button"
                onClick={() => {
                  setTurns([]);
                  setResult(null);
                  ai.reset();
                }}
                className="cursor-pointer text-xs font-medium text-muted hover:text-fg"
              >
                Reset
              </button>
            ) : null}
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => {
            setTurns([]);
            setResult(null);
            ai.reset();
          }}
          className="cursor-pointer rounded-lg border border-line bg-paper-2 px-3 py-1.5 text-xs font-medium text-soft hover:text-fg"
        >
          Start a new debug check
        </button>
      )}

      {ai.message ? (
        <Notice tone="yellow" title="Fallback checklist">
          <p>{ai.message}</p>
          <ul className="mt-2 list-disc pl-4 text-xs">
            {fallbackChecklist.slice(0, 4).map((c) => (
              <li key={c.id}>{c.title}</li>
            ))}
          </ul>
        </Notice>
      ) : null}
      {result ? <AiNote /> : null}
    </Panel>
  );
}

// ───────────── 5. Ask the Guide (mounted on part guide pages) ─────────────
interface AskGuideResult {
  hint: string;
  answer: string;
  usedSections: string[];
  answerable: boolean;
}

export function AskGuidePanel({ partId, partShort }: { partId: string; partShort: string }) {
  const [question, setQuestion] = useState("");
  const [revealAnswer, setRevealAnswer] = useState(false);
  const ai = useAiCall<{ partId: string; question: string }, AskGuideResult>(
    "ask_guide",
    "/api/ai/ask-guide",
    (b) => b.result as AskGuideResult | undefined,
    "Guide Q&A is unavailable right now. Check the sections above.",
  );

  async function ask() {
    if (question.trim().length < 3) return;
    setRevealAnswer(false);
    await ai.run({ partId, question: question.trim().slice(0, 500) });
  }

  return (
    <Panel className="space-y-3">
      <h3 className="text-sm font-bold text-fg">Ask the {partShort} guide</h3>
      <p className="text-xs text-muted">Answers come only from this guide. You get a hint first.</p>
      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          maxLength={500}
          placeholder={`Ask a question about ${partShort}...`}
          className="field h-9 flex-1 text-sm"
        />
        <button
          type="button"
          disabled={ai.busy || question.trim().length < 3}
          onClick={ask}
          className="inline-flex h-9 shrink-0 cursor-pointer items-center justify-center rounded-lg bg-accent px-4 text-sm font-medium text-accent-ink hover:bg-accent-hi disabled:opacity-50"
        >
          {ai.busy ? "Checking..." : "Ask"}
        </button>
      </div>
      <VoiceMicButton onTranscript={(t) => setQuestion((prev) => (prev ? `${prev} ${t}` : t))} />
      {ai.message ? <Notice tone="neutral">{ai.message}</Notice> : null}
      {ai.data ? (
        <div className="space-y-2 rounded-lg border border-line bg-paper-3 p-3 text-sm">
          {!ai.data.answerable ? (
            <div className="space-y-2">
              <p className="font-medium text-fg">The guide does not cover this.</p>
              <Link
                href={`/w/iot/doubts?title=${encodeURIComponent(question.trim().slice(0, 120))}&part=${partId}`}
                className="inline-flex items-center rounded-md border border-blue/50 bg-paper px-3 py-1 text-xs font-semibold text-blue-t hover:bg-blue/10"
              >
                Ask mentors as a doubt
              </Link>
            </div>
          ) : (
            <>
              <p className="text-soft">
                <span className="font-semibold text-blue-t">Hint: </span>
                {ai.data.hint}
              </p>
              {revealAnswer ? (
                <p className="text-soft">
                  <span className="font-semibold text-fg">Answer: </span>
                  {ai.data.answer}
                </p>
              ) : (
                <button
                  type="button"
                  onClick={() => setRevealAnswer(true)}
                  className="cursor-pointer rounded-md border border-line bg-paper px-2.5 py-1 text-xs font-medium text-fg hover:border-blue/50"
                >
                  Show answer
                </button>
              )}
              {ai.data.usedSections.length > 0 ? (
                <p className="text-xs text-muted">Sections checked: {ai.data.usedSections.join(", ")}</p>
              ) : null}
            </>
          )}
          <AiNote />
        </div>
      ) : null}
    </Panel>
  );
}

// ───────────── 6. Pin & Wiring Q&A (rules first, mounted on wiring tab) ─────────────
interface PinQaResult {
  hint: string;
  answer: string;
  usedGpios: number[];
  answerable: boolean;
  rows?: { label: string; value: string }[];
}

export function PinQaPanel({ trackId }: { trackId: number | null }) {
  const [question, setQuestion] = useState("");
  const [source, setSource] = useState<"rules" | "ai" | null>(null);
  const ai = useAiCall<{ question: string; trackId: number | null }, { source: "rules" | "ai"; result: PinQaResult }>(
    "pin_qa",
    "/api/ai/pin-qa",
    (b) => (b.result ? { source: (b.source as "rules" | "ai") ?? "ai", result: b.result as PinQaResult } : undefined),
    "Pin Q&A is unavailable right now.",
  );

  async function ask() {
    if (question.trim().length < 3) return;
    const res = await ai.run({ question: question.trim().slice(0, 400), trackId });
    if (res) setSource(res.source);
  }

  return (
    <Panel className="mt-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-bold text-fg">Pin and wiring Q&amp;A</h3>
        <Badge tone="neutral">Lookups first</Badge>
      </div>
      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          maxLength={400}
          placeholder="e.g. Can GPIO34 do ADC? or Which pin for HC-SR04?"
          className="field h-9 flex-1 text-sm"
        />
        <button
          type="button"
          disabled={ai.busy || question.trim().length < 3}
          onClick={ask}
          className="inline-flex h-9 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-line bg-paper-2 px-3 text-xs font-semibold text-fg hover:border-blue/50 disabled:opacity-50"
        >
          {ai.busy ? "Checking..." : "Check pin"}
        </button>
      </div>
      {ai.message ? <Notice tone="neutral">{ai.message}</Notice> : null}
      {ai.data ? (
        <div className="space-y-2 rounded-lg border border-line bg-paper-3 p-3 text-xs">
          <Badge tone={source === "rules" ? "green" : "blue"}>{source === "rules" ? "Answered from pin table (no AI call)" : "AI answer grounded in pin table"}</Badge>
          <p className="text-sm text-soft">{ai.data.result.answer}</p>
          {ai.data.result.rows && ai.data.result.rows.length > 0 ? (
            <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 rounded border border-line bg-paper p-2 font-mono">
              {ai.data.result.rows.map((r, i) => (
                <div key={i} className="contents">
                  <dt className="text-muted">{r.label}</dt>
                  <dd className="text-fg">{r.value}</dd>
                </div>
              ))}
            </dl>
          ) : null}
          {source === "ai" ? <AiNote /> : null}
        </div>
      ) : null}
    </Panel>
  );
}
