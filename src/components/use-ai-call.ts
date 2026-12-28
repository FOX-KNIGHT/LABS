"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { callAi } from "@/lib/client/ai-call";

export type AiUiState = "idle" | "loading" | "ok" | "off" | "over-limit" | "blocked" | "unavailable" | "invalid-output" | "offline";

export interface UseAiCallResult<Req, Res> {
  state: AiUiState;
  data: Res | null;
  message: string | null;
  left: number | null;
  busy: boolean;
  run: (payload: Req, opts?: { debounceMs?: number }) => Promise<Res | null>;
  reset: () => void;
}

function mapKindToState(kind: string): AiUiState {
  if (kind === "off" || kind === "paused") return "off";
  if (kind === "limit" || kind === "site-limit" || kind === "feature-limit" || kind === "slow" || kind === "busy" || kind === "quota") return "over-limit";
  if (kind === "blocked") return "blocked";
  if (kind === "output") return "invalid-output";
  if (kind === "network") return "offline";
  return "unavailable";
}

/**
 * Shared client hook for live AI calls.
 * Enforces single in-flight request per feature, offline detection, optional debounce,
 * and zero automatic retries.
 */
export function useAiCall<Req, Res>(
  feature: string,
  url: string,
  pick: (body: Record<string, unknown>) => Res | undefined,
  fallbackMessage = "AI help is unavailable right now.",
): UseAiCallResult<Req, Res> {
  const [state, setState] = useState<AiUiState>("idle");
  const [data, setData] = useState<Res | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [left, setLeft] = useState<number | null>(null);
  const inFlight = useRef(false);
  const abortRef = useRef<AbortController | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pickRef = useRef(pick);
  pickRef.current = pick;

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
      abortRef.current?.abort();
    };
  }, [feature]);

  const execute = useCallback(
    async (payload: Req): Promise<Res | null> => {
      if (typeof navigator !== "undefined" && navigator.onLine === false) {
        setState("offline");
        setMessage("You appear to be offline. Check your connection and try again.");
        return null;
      }
      if (inFlight.current) return null;
      inFlight.current = true;
      abortRef.current?.abort();
      const ctrl = new AbortController();
      abortRef.current = ctrl;
      setState("loading");
      setMessage(null);

      try {
        const res = await callAi<Res>(url, payload, {
          pick: (body) => pickRef.current(body),
          fallback: fallbackMessage,
          signal: ctrl.signal,
        });
        if ("aborted" in res) return null;
        if (typeof res.left === "number") setLeft(res.left);
        if (res.ok) {
          setData(res.data);
          setState("ok");
          return res.data;
        }
        setState(mapKindToState(res.kind));
        setMessage(res.message);
        return null;
      } finally {
        inFlight.current = false;
      }
    },
    [url, fallbackMessage],
  );

  const run = useCallback(
    (payload: Req, opts?: { debounceMs?: number }): Promise<Res | null> => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      const ms = opts?.debounceMs ?? 0;
      if (ms > 0) {
        return new Promise<Res | null>((resolve) => {
          timerRef.current = setTimeout(() => {
            timerRef.current = null;
            void execute(payload).then(resolve);
          }, ms);
        });
      }
      return execute(payload);
    },
    [execute],
  );

  const reset = useCallback(() => {
    if (timerRef.current) clearTimeout(timerRef.current);
    abortRef.current?.abort();
    inFlight.current = false;
    setState("idle");
    setData(null);
    setMessage(null);
  }, []);

  return { state, data, message, left, busy: state === "loading", run, reset };
}
