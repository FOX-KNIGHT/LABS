"use client";

import { useEffect, useRef, useState } from "react";
import { Mic, MicOff } from "lucide-react";
import { cn } from "./styles";

interface SpeechRecLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
}

type SpeechCtor = new () => SpeechRecLike;

function getSpeechCtor(): SpeechCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: SpeechCtor; webkitSpeechRecognition?: SpeechCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

/**
 * Web-only microphone input button (hidden automatically when SpeechRecognition is unavailable).
 * Fills the linked text box for editing and never submits automatically.
 */
export function VoiceMicButton({
  lang = "en-IN",
  onTranscript,
  className,
  showNote = true,
}: {
  lang?: "en-IN" | "hi-IN";
  onTranscript: (text: string) => void;
  className?: string;
  showNote?: boolean;
}) {
  const [supported, setSupported] = useState(false);
  const [listening, setListening] = useState(false);
  const recRef = useRef<SpeechRecLike | null>(null);

  useEffect(() => {
    setSupported(Boolean(getSpeechCtor()));
    return () => {
      try {
        recRef.current?.stop();
      } catch {
        // ignore
      }
    };
  }, []);

  if (!supported) return null;

  function toggle() {
    if (listening) {
      try {
        recRef.current?.stop();
      } catch {
        // ignore
      }
      setListening(false);
      return;
    }
    const Ctor = getSpeechCtor();
    if (!Ctor) return;
    const rec = new Ctor();
    rec.lang = lang;
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    rec.onresult = (ev) => {
      const text = ev.results?.[0]?.[0]?.transcript?.trim();
      if (text) onTranscript(text);
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);
    recRef.current = rec;
    try {
      rec.start();
      setListening(true);
    } catch {
      setListening(false);
    }
  }

  return (
    <span className={cn("inline-flex flex-wrap items-center gap-2", className)}>
      <button
        type="button"
        onClick={toggle}
        aria-label={listening ? "Stop voice input" : "Speak question"}
        aria-pressed={listening}
        className={cn(
          "inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors",
          listening ? "border-red bg-red/12 text-red-t" : "border-line bg-paper-2 text-soft hover:border-blue/50 hover:text-fg",
        )}
      >
        {listening ? <MicOff aria-hidden className="h-3.5 w-3.5" /> : <Mic aria-hidden className="h-3.5 w-3.5" />}
        {listening ? "Listening..." : "Speak"}
      </button>
      {showNote ? <span className="text-[11px] text-muted">Your browser may send audio to its speech service.</span> : null}
    </span>
  );
}
