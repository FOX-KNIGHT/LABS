"use client";

import { Camera, CameraOff, CircleCheck, Cpu, Flashlight, FlashlightOff, ImagePlus, LoaderCircle, RefreshCw, ScanLine, SwitchCamera, Wand, X } from "lucide-react";
import Link from "@/components/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { PART_IDS, PART_NAMES, PART_SHORT, type PartId } from "@/content/part-types";
import { PARTS } from "@/content/parts";
import { FrameWatcher, cameraSupport, captureVisible, describeCameraProblem, openCamera, setTorch, stopStream, torchSupported, type CameraFacing, type CameraProblem } from "@/lib/client/camera";
import { callAi, leftText } from "@/lib/client/ai-call";
import { fileToJpegDataUrl } from "@/lib/client/image";
import { btn, cn } from "./styles";

interface Recognition {
  partId: PartId | null;
  confidence: number;
  reason: string;
  alternatives: { partId: PartId; confidence: number }[];
  demo?: boolean;
}

type Phase =
  | { name: "idle" }
  | { name: "reading"; preview: string | null; note?: string }
  | { name: "found"; preview: string | null; result: Recognition }
  | { name: "unsure"; preview: string | null; result: Recognition }
  | { name: "error"; message: string; preview: string | null };

type Hint = "none" | "dark" | "bright" | "moving" | "steady" | "paused";

const SURE = 0.6;
const TICK_MS = 350;
/** Below this the picture counts as still. Above MOVED the camera was moved on purpose. */
const STEADY_MOTION = 2.5;
const MOVED_MOTION = 7;
/** About 1.4 seconds of stillness before the scanner scans by itself. */
const STEADY_TICKS = 4;
/** Automatic scans per camera session. Every scan comes out of the person's daily allowance, so a phone pointed at a table must not spend it. */
const MAX_AUTO = 2;
const AUTO_KEY = "aurix-auto-scan";

function hintText(h: Hint, auto: boolean): string {
  switch (h) {
    case "dark":
      return "Too dark. Add light or use the flashlight.";
    case "bright":
      return "Too bright. Turn away from the glare.";
    case "moving":
      return "Fit the whole part in the frame.";
    case "steady":
      return auto ? "Hold steady. Scanning." : "Tap the round button to scan.";
    case "paused":
      return "Tap the round button to scan.";
    default:
      return "";
  }
}

/** Point the camera at a part and the scanner names it, then opens its guide. A photo from the camera app or the gallery works too. */
export function Scanner({ state, base = "/w/iot/workzone", left: leftAtStart = null }: { state: "on" | "demo" | "off"; base?: string; /** scans this person has left today; null when there is no limit */ left?: number | null }) {
  const router = useRouter();
  const [phase, setPhase] = useState<Phase>({ name: "idle" });
  const [cam, setCam] = useState<"off" | "starting" | "on">("off");
  const [problem, setProblem] = useState<CameraProblem | null>(null);
  const [facing, setFacing] = useState<CameraFacing>("environment");
  const [canFlip, setCanFlip] = useState(false);
  const [torchOk, setTorchOk] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [auto, setAuto] = useState(true);
  const [hint, setHint] = useState<Hint>("none");
  const [left, setLeft] = useState<number | null>(leftAtStart);
  const [markingQuery, setMarkingQuery] = useState("");
  const leftRef = useRef<number | null>(leftAtStart);

  const offlineMatches = useMemo(() => {
    const q = markingQuery.trim().toLowerCase();
    if (!q) return [];
    const tokens = q.split(/\s+/).filter(Boolean);
    return PARTS.map((p) => {
      const hay = `${p.id} ${p.name} ${p.short} ${p.aliases.join(" ")} ${p.recognitionHints}`.toLowerCase();
      let score = 0;
      for (const tok of tokens) {
        if (p.id.toLowerCase().includes(tok) || p.short.toLowerCase().includes(tok)) score += 35;
        if (p.aliases.some((a) => a.toLowerCase().includes(tok))) score += 30;
        if (p.recognitionHints.toLowerCase().includes(tok)) score += 20;
        if (hay.includes(tok)) score += 10;
      }
      return { part: p, pct: Math.min(99, score) };
    })
      .filter((x) => x.pct > 0)
      .sort((a, b) => b.pct - a.pct)
      .slice(0, 5);
  }, [markingQuery]);

  const video = useRef<HTMLVideoElement>(null);
  const frame = useRef<HTMLDivElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const watcher = useRef<FrameWatcher | null>(null);
  const loop = useRef({ steady: 0, armed: true, tries: 0 });
  const alive = useRef(true);
  const request = useRef<AbortController | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const shootRef = useRef<(by: "tap" | "auto") => void>(() => {});
  const phaseRef = useRef<Phase["name"]>("idle");
  const autoRef = useRef(true);
  const nativeCamera = useRef<HTMLInputElement>(null);
  const gallery = useRef<HTMLInputElement>(null);

  const busy = phase.name === "reading" || phase.name === "found";
  const preview = phase.name === "idle" ? null : phase.preview;
  const result = phase.name === "found" || phase.name === "unsure" ? phase.result : null;

  useEffect(() => {
    phaseRef.current = phase.name;
  }, [phase.name]);
  useEffect(() => {
    autoRef.current = auto;
  }, [auto]);
  useEffect(() => {
    leftRef.current = left;
  }, [left]);
  // With a daily allowance the last scan is kept for a tap, so the scanner never spends it on its own.
  const autoActive = auto && (left === null || left > 1);
  const spent = left === 0;

  // remembered choice for automatic scanning
  useEffect(() => {
    try {
      if (localStorage.getItem(AUTO_KEY) === "0") setAuto(false);
    } catch {
      /* private mode: keep the default */
    }
  }, []);

  const stopCamera = useCallback(() => {
    stopStream(stream.current);
    stream.current = null;
    if (video.current) video.current.srcObject = null;
    setCam("off");
    setTorchOn(false);
    setTorchOk(false);
    setHint("none");
  }, []);

  // the camera is released when the page is left, hidden or locked, so the green camera light never stays on
  useEffect(() => {
    alive.current = true;
    const onHide = () => {
      if (document.hidden) stopCamera();
    };
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", stopCamera);
    return () => {
      alive.current = false;
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", stopCamera);
      stopStream(stream.current);
      stream.current = null;
      request.current?.abort();
      window.clearTimeout(timer.current);
    };
  }, [stopCamera]);

  const ask = useCallback(
    async (body: Record<string, unknown>, previewUrl: string | null) => {
      request.current?.abort();
      const ctl = new AbortController();
      request.current = ctl;
      setPhase({ name: "reading", preview: previewUrl });
      try {
        const res = await callAi<Recognition>("/api/ai/recognize", body, {
          pick: (b) => (b.result as Recognition | undefined) ?? undefined,
          fallback: "The scanner could not read that photo. Try again, or pick the part from the library.",
          signal: ctl.signal,
          onWait: (s) => setPhase({ name: "reading", preview: previewUrl, note: `The scanner is busy. Trying again in ${s} seconds.` }),
        });
        if ("aborted" in res || ctl.signal.aborted) return;
        if (res.left !== undefined) setLeft(res.left);
        if (!res.ok) {
          setPhase({ name: "error", message: res.message, preview: previewUrl });
          return;
        }
        const r = res.data;
        if (r.partId && r.confidence >= SURE) {
          setPhase({ name: "found", preview: previewUrl, result: r });
          try {
            navigator.vibrate?.(40);
          } catch {
            /* not every phone can vibrate */
          }
          timer.current = window.setTimeout(() => router.push(`${base}/${r.partId}?scan=${Math.round(r.confidence * 100)}`), 900);
        } else {
          setPhase({ name: "unsure", preview: previewUrl, result: r });
        }
      } catch {
        if (ctl.signal.aborted) return;
        setPhase({ name: "error", message: "No connection. Check your internet and try again.", preview: previewUrl });
      }
    },
    [router, base],
  );

  const shoot = useCallback(
    (by: "tap" | "auto") => {
      const v = video.current;
      const f = frame.current;
      if (!v || !f || phaseRef.current !== "idle" || leftRef.current === 0) return;
      const box = f.getBoundingClientRect();
      const dataUrl = captureVisible(v, box.width, box.height);
      if (!dataUrl) {
        setPhase({ name: "error", message: "The camera is not ready yet. Wait a second and try again.", preview: null });
        return;
      }
      if (by === "tap") loop.current.tries = 0;
      void ask({ image: dataUrl }, dataUrl);
    },
    [ask],
  );
  useEffect(() => {
    shootRef.current = shoot;
  }, [shoot]);

  async function startCamera(next: CameraFacing = facing) {
    const support = cameraSupport();
    if (!support.ok) {
      setProblem(support.problem);
      return;
    }
    setProblem(null);
    setCam("starting");
    window.setTimeout(() => frame.current?.scrollIntoView({ block: "start", behavior: "smooth" }), 60);
    stopStream(stream.current);
    stream.current = null;
    try {
      const s = await openCamera(next);
      if (!alive.current) {
        stopStream(s);
        return;
      }
      stream.current = s;
      const v = video.current;
      if (v) {
        v.srcObject = s;
        await v.play().catch(() => {});
      }
      setTorchOk(torchSupported(s));
      setTorchOn(false);
      const devices = await navigator.mediaDevices.enumerateDevices().catch(() => []);
      setCanFlip(devices.filter((d) => d.kind === "videoinput").length > 1);
      watcher.current = new FrameWatcher();
      loop.current = { steady: 0, armed: true, tries: 0 };
      setFacing(next);
      setCam("on");
      // bring the viewfinder and the round button on screen, like a camera app
      window.setTimeout(() => frame.current?.scrollIntoView({ block: "start", behavior: "smooth" }), 60);
    } catch (e) {
      stopStream(stream.current);
      stream.current = null;
      setCam("off");
      setProblem(describeCameraProblem(e));
    }
  }

  // While the camera is on, look at the picture every moment. A steady, lit picture is scanned by itself.
  useEffect(() => {
    if (cam !== "on") return;
    const id = window.setInterval(() => {
      const v = video.current;
      const w = watcher.current;
      if (!v || !w || v.readyState < 2 || phaseRef.current !== "idle") return;
      const st = w.sample(v);
      if (!st) return;
      const L = loop.current;
      const dark = st.brightness < 35;
      const bright = st.brightness > 238;
      const still = st.motion < STEADY_MOTION;
      if (!L.armed && st.motion > MOVED_MOTION) L.armed = true;
      const autoOn = autoRef.current && (leftRef.current === null || leftRef.current > 1);
      const wantsAuto = autoOn && L.armed && L.tries < MAX_AUTO;
      setHint(dark ? "dark" : bright ? "bright" : !still ? "moving" : wantsAuto || !autoOn ? "steady" : "paused");
      if (wantsAuto && !dark && !bright && still) {
        L.steady += 1;
        if (L.steady >= STEADY_TICKS) {
          L.steady = 0;
          L.armed = false;
          L.tries += 1;
          shootRef.current("auto");
        }
      } else {
        L.steady = 0;
      }
    }, TICK_MS);
    return () => window.clearInterval(id);
  }, [cam]);

  async function onFile(file: File | undefined) {
    if (!file) return;
    try {
      const dataUrl = await fileToJpegDataUrl(file);
      await ask({ image: dataUrl }, dataUrl);
    } catch (e) {
      setPhase({ name: "error", message: e instanceof Error ? e.message : "That photo could not be used.", preview: null });
    }
  }

  function again() {
    window.clearTimeout(timer.current);
    request.current?.abort();
    setPhase({ name: "idle" });
    loop.current.armed = false;
    loop.current.steady = 0;
    watcher.current?.reset();
  }

  function toggleAuto() {
    const next = !auto;
    setAuto(next);
    loop.current.steady = 0;
    try {
      localStorage.setItem(AUTO_KEY, next ? "1" : "0");
    } catch {
      /* private mode */
    }
  }

  async function toggleTorch() {
    const next = !torchOn;
    if (await setTorch(stream.current, next)) setTorchOn(next);
  }

  if (state === "off") {
    return (
      <div className="bento-bay border-dashed px-5 py-8 text-center">
        <p className="font-bold">The scanner is switched off</p>
        <p className="mx-auto mt-1 max-w-md text-sm leading-relaxed text-muted">The organisers have not turned it on yet. Pick a part from the library below and you get the same guide.</p>
      </div>
    );
  }

  const live = cam === "on" && !preview;

  return (
    <div>
      <div
        ref={frame}
        className={cn(
          "vf stage plate mx-auto flex w-full max-w-xl scroll-mt-32 items-center justify-center overflow-hidden rounded-[14px] border border-line",
          // short while the camera is closed, so the Open camera button is on the first screen; tall like a camera app once it is open
          cam === "off" ? "aspect-[4/3]" : "aspect-[3/4] max-h-[62dvh] sm:aspect-[4/3] sm:max-h-none",
        )}
      >
        <i />
        <i />
        <i />
        <i />
        <div className="pointer-events-none absolute left-4 top-4 z-10 inline-flex items-center gap-2 rounded-md border border-line bg-paper-2 px-2.5 py-1 text-xs font-medium text-fg">
          {phase.name === "reading" ? "Analysing" : phase.name === "found" ? "Part detected" : live ? (autoActive ? "Auto scan ready" : "Manual capture") : "Optical workbench"}
        </div>
        <video
          ref={video}
          playsInline
          muted
          autoPlay
          poster="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='640' height='480'%3E%3Crect width='640' height='480' fill='%23161a26'/%3E%3C/svg%3E"
          aria-label="Live camera"
          className={cn("absolute inset-0 h-full w-full object-cover", cam === "on" ? "block" : "hidden")}
        />
        {preview ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={preview} alt="The photo being scanned" className="absolute inset-0 h-full w-full bg-paper-2 object-contain" />
        ) : null}
        {cam !== "on" && !preview ? (
          <div className="px-8 text-center">
            {cam === "starting" ? <LoaderCircle aria-hidden className="mx-auto h-9 w-9 animate-spin text-muted" /> : problem ? <CameraOff aria-hidden className="mx-auto h-9 w-9 text-muted" /> : <Camera aria-hidden className="mx-auto h-9 w-9 text-muted" />}
            <p className="mt-3 font-medium text-fg">{cam === "starting" ? "Opening camera" : "Point the camera at one part"}</p>
            <p className="mt-1 text-sm leading-relaxed text-muted">{cam === "starting" ? "If your phone asks, allow camera access." : "Place the component on a plain surface with steady light."}</p>
          </div>
        ) : null}
        {live && hint !== "none" ? (
          <p aria-hidden className={cn("absolute inset-x-4 bottom-4 rounded-lg border border-line bg-paper-2 px-4 py-2 text-center text-sm font-medium", hint === "dark" || hint === "bright" ? "text-yellow-t" : "text-soft")}>
            {hintText(hint, autoActive)}
          </p>
        ) : null}
        {live && (torchOk || canFlip) ? (
          <div className="absolute right-3 top-3 flex flex-col gap-2">
            {torchOk ? (
              <button type="button" onClick={() => void toggleTorch()} aria-pressed={torchOn} aria-label={torchOn ? "Turn off flashlight" : "Turn on flashlight"} className="flex h-11 w-11 items-center justify-center rounded-lg border border-line bg-paper-2 text-fg transition-colors hover:bg-paper-3">
                {torchOn ? <Flashlight aria-hidden className="h-5 w-5 text-yellow-t" /> : <FlashlightOff aria-hidden className="h-5 w-5" />}
              </button>
            ) : null}
            {canFlip ? (
              <button type="button" onClick={() => void startCamera(facing === "environment" ? "user" : "environment")} aria-label="Switch camera" className="flex h-11 w-11 items-center justify-center rounded-lg border border-line bg-paper-2 text-fg transition-colors hover:bg-paper-3">
                <SwitchCamera aria-hidden className="h-5 w-5" />
              </button>
            ) : null}
          </div>
        ) : null}
        {phase.name === "reading" ? <span className="vf-sweep" /> : null}
        {phase.name === "reading" && phase.note ? <p className="absolute inset-x-4 bottom-4 rounded-xl bg-bg/90 px-4 py-2.5 text-center text-sm font-bold backdrop-blur">{phase.note}</p> : null}
        {phase.name === "found" ? (
          <div className="absolute inset-x-4 bottom-4 flex flex-wrap items-center justify-center gap-x-2 gap-y-0.5 rounded-xl bg-bg/90 px-4 py-3 backdrop-blur">
            <CircleCheck aria-hidden className="h-5 w-5 text-green-t" />
            <span className="font-bold">{PART_NAMES[phase.result.partId as PartId]}</span>
            <span className="text-sm text-muted">{Math.round(phase.result.confidence * 100)}% sure</span>
          </div>
        ) : null}
      </div>

      <p className="sr-only" role="status" aria-live="polite">
        {phase.name === "reading" ? "Reading the photo" : phase.name === "found" ? `Found ${PART_NAMES[phase.result.partId as PartId]}. Opening its guide.` : ""}
      </p>

      <input ref={nativeCamera} type="file" accept="image/*" capture="environment" className="sr-only" tabIndex={-1} onChange={(e) => { void onFile(e.target.files?.[0]); e.target.value = ""; }} />
      <input ref={gallery} type="file" accept="image/*" className="sr-only" tabIndex={-1} onChange={(e) => { void onFile(e.target.files?.[0]); e.target.value = ""; }} />

      {state === "on" && leftText(left) ? (
        <p role="status" className={cn("mx-auto mt-3 max-w-xl text-center text-sm font-bold", spent ? "text-red-t" : "text-muted")}>
          {leftText(left)}
        </p>
      ) : null}
      {spent ? (
        <div className="bento-bay mx-auto mt-3 max-w-xl px-4 py-3 text-sm leading-relaxed">
          <p className="font-bold">You have used today&apos;s scans</p>
          <p className="mt-0.5 text-muted">
            Pick a part from the <a href="#library" className="font-bold text-blue-t underline-offset-2 hover:underline">library</a> below: it opens the same guide. Your scans come back at midnight.
          </p>
        </div>
      ) : null}

      {cam === "on" ? (
        <>
          <div className="mx-auto mt-4 grid w-full max-w-xl grid-cols-[1fr_auto_1fr] items-center gap-3">
            <div className="flex justify-start">
              <button
                type="button"
                aria-pressed={auto}
                aria-label="Scan by itself when the picture is steady"
                onClick={toggleAuto}
                className={cn("flex h-12 items-center gap-2 rounded-full border px-4 text-sm font-bold transition", auto ? "border-blue bg-blue/15 text-blue-t" : "border-line text-muted hover:text-fg")}
              >
                <Wand aria-hidden className="h-4 w-4" />
                Auto
              </button>
            </div>
            {phase.name === "unsure" || phase.name === "error" ? (
              <button type="button" onClick={again} className={btn("primary", "lg", "h-[68px] !rounded-full px-6")}>
                <RefreshCw aria-hidden className="h-5 w-5" />
                Scan again
              </button>
            ) : (
              <button
                type="button"
                disabled={busy || spent}
                aria-label="Scan this part"
                onClick={() => shoot("tap")}
                className="group flex h-[76px] w-[76px] items-center justify-center rounded-full border-4 border-fg/70 p-1.5 transition active:scale-95 disabled:cursor-wait disabled:opacity-70"
              >
                <span className="flex h-full w-full items-center justify-center rounded-full bg-blue text-white transition group-hover:brightness-110">
                  {phase.name === "reading" || phase.name === "found" ? <LoaderCircle aria-hidden className="h-7 w-7 animate-spin" /> : <ScanLine aria-hidden className="h-7 w-7" />}
                </span>
              </button>
            )}
            <div className="flex justify-end">
              <button type="button" onClick={stopCamera} aria-label="Close the camera" className="flex h-12 items-center gap-2 rounded-full border border-line px-4 text-sm font-bold text-muted transition hover:text-fg">
                <X aria-hidden className="h-4 w-4" />
                Close
              </button>
            </div>
          </div>
          <p className="mx-auto mt-3 max-w-xl text-center text-xs leading-relaxed text-muted">{autoActive ? "Auto is on: hold the part steady and it scans by itself." : auto && left !== null ? "Auto is paused so your last scan stays for a tap. Tap the round button to scan." : "Auto is off: tap the round button to scan."}</p>
        </>
      ) : (
        <div className="mx-auto mt-4 grid w-full max-w-xl gap-3">
          <button type="button" disabled={cam === "starting" || busy || spent} className={btn("primary", "lg", "w-full")} onClick={() => void startCamera()}>
            {cam === "starting" || phase.name === "reading" ? <LoaderCircle aria-hidden className="h-5 w-5 animate-spin" /> : <Camera aria-hidden className="h-5 w-5" />}
            {cam === "starting" ? "Opening the camera" : phase.name === "reading" ? "Reading the photo" : "Open camera"}
          </button>
          <div className="grid grid-cols-2 gap-3">
            <button type="button" disabled={busy || spent} className={btn("ghost", "md")} onClick={() => nativeCamera.current?.click()}>
              <Camera aria-hidden className="h-4 w-4" />
              Camera app
            </button>
            <button type="button" disabled={busy || spent} className={btn("ghost", "md")} onClick={() => gallery.current?.click()}>
              <ImagePlus aria-hidden className="h-4 w-4" />
              Choose a photo
            </button>
          </div>
          {phase.name === "unsure" || phase.name === "error" ? (
            <button type="button" className={btn("soft", "md")} onClick={again}>
              <RefreshCw aria-hidden className="h-4 w-4" />
              Start over
            </button>
          ) : null}
        </div>
      )}
      <p className="mt-3 text-center text-xs text-muted">Your picture is sent to the scanner and then dropped. It is never saved.</p>

      {problem && cam === "off" ? (
        <p role="alert" className="mx-auto mt-4 max-w-xl rounded-lg bg-yellow/15 px-4 py-3 text-sm font-bold leading-relaxed text-yellow-t">
          {problem.message}
        </p>
      ) : null}

      {phase.name === "error" ? (
        <p role="alert" className="mx-auto mt-4 max-w-xl rounded-lg bg-red/15 px-4 py-3 text-sm font-bold text-red-t">
          {phase.message}
        </p>
      ) : null}

      {phase.name === "unsure" && result ? (
        <div className="plate mx-auto mt-5 max-w-xl rounded-[10px] border border-yellow/50 bg-yellow/10 p-4" role="status">
          <p className="font-bold text-yellow-t">
            {result.demo ? "Demo mode: tap a part below to test scanning" : result.partId ? `Maybe ${PART_NAMES[result.partId]}, but I am not sure` : "I could not tell which part this is"}
          </p>
          <p className="mt-1 text-sm leading-relaxed text-soft">{result.reason}</p>
          {result.demo ? (
            <div className="mt-3 flex flex-wrap gap-2">
              {PART_IDS.map((p) => (
                <button key={p} type="button" disabled={busy} className={btn("ghost", "sm")} onClick={() => void ask({ mockPartId: p }, null)}>
                  {PART_SHORT[p]}
                </button>
              ))}
            </div>
          ) : (
            <>
              {result.partId || result.alternatives.length > 0 ? (
                <div className="mt-3 flex flex-wrap gap-2">
                  {[...(result.partId ? [{ partId: result.partId, confidence: result.confidence }] : []), ...result.alternatives].slice(0, 4).map((a) => (
                    <Link key={a.partId} href={`${base}/${a.partId}`} className={btn("soft", "sm")}>
                      {PART_SHORT[a.partId]}
                    </Link>
                  ))}
                </div>
              ) : null}
              <p className="mt-3 text-sm text-muted">Try again with the part alone on a plain surface, or choose it from the library below.</p>
            </>
          )}
        </div>
      ) : null}

      {state === "demo" && !(phase.name === "unsure" && result?.demo) ? (
        <div className="plate mx-auto mt-6 max-w-xl rounded-[10px] border border-dashed border-line-strong bg-paper-2 p-4">
          <p className="text-sm font-bold text-fg">Demo scanner</p>
          <p className="mt-1 text-sm leading-relaxed text-muted">No AI vision key is configured in local demo mode. Tap any part to simulate scanning it and open its 3D guide.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {PART_IDS.map((p) => (
              <button key={p} type="button" disabled={busy} className={cn(btn("ghost", "sm"))} onClick={() => void ask({ mockPartId: p }, null)}>
                {PART_SHORT[p]}
              </button>
            ))}
          </div>
        </div>
      ) : null}

      <div className="plate mx-auto mt-4 max-w-xl rounded-[10px] border border-line bg-paper-2 p-4">
        <div className="flex items-center gap-2">
          <Cpu aria-hidden className="h-4 w-4 text-blue-t" />
          <p className="text-sm font-bold text-fg">Offline IC marking &amp; PCB matcher</p>
        </div>
        <p className="mt-1 text-xs text-muted">Type chip text printed on the board or pick a common silkscreen code — works 100% offline with zero daily limit.</p>
        <input
          value={markingQuery}
          onChange={(e) => setMarkingQuery(e.target.value)}
          placeholder="e.g. SSD1306, HC-SR04, MFRC522, LM393, CP2102, SG90..."
          className="field mt-2.5 h-9 text-xs"
        />
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {["ESP32", "SSD1306", "HC-SR04", "MFRC522", "MQ-2", "DHT11", "SG90"].map((sample) => (
            <button key={sample} type="button" onClick={() => setMarkingQuery(sample)} className="chip cursor-pointer hover:border-line-strong hover:text-fg">
              {sample}
            </button>
          ))}
        </div>
        {offlineMatches.length > 0 ? (
          <ul className="mt-3 divide-y divide-line rounded-lg border border-line bg-paper">
            {offlineMatches.map((m) => (
              <li key={m.part.id} className="flex items-center justify-between gap-2 px-3 py-2 text-xs">
                <div className="min-w-0">
                  <p className="font-bold text-fg">{m.part.name}</p>
                  <p className="truncate text-muted">{m.part.recognitionHints}</p>
                </div>
                <Link href={`${base}/${m.part.id}`} className={btn("soft", "sm", "shrink-0 h-7 px-2.5 text-xs")}>
                  Open 3D ({m.pct}%)
                </Link>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </div>
  );
}
