"use client";
// The interactive 3D board on the landing page. Static render appears at once, and live 3D fades in over it unless Save-Data is on.

import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import { hotspotsFor } from "./three/hotspots";
import { PartThumb } from "./part-thumb";

const Viewer = dynamic(() => import("./three/PartViewer"), { ssr: false, loading: () => null });
const HOTSPOTS = hotspotsFor("esp32");

export function HeroStage() {
  const box = useRef<HTMLDivElement>(null);
  const [live, setLive] = useState(false);
  const [ready, setReady] = useState(false);
  const [onScreen, setOnScreen] = useState(true);

  useEffect(() => {
    const nav = navigator as Navigator & { connection?: { saveData?: boolean } };
    if (nav.connection?.saveData) return;
    const t = window.setTimeout(() => setLive(true), 350);
    return () => window.clearTimeout(t);
  }, []);

  // Keep the static fallback visible if WebGL is unavailable.
  useEffect(() => {
    if (!live) return;
    const t = window.setTimeout(() => setReady(true), 6000);
    return () => window.clearTimeout(t);
  }, [live]);

  // Pause rotation when scrolled off-screen to preserve battery.
  useEffect(() => {
    const el = box.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([e]) => setOnScreen(e.isIntersecting), { threshold: 0.1 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <figure className="m-0">
      <div ref={box} className="stage ticks plate relative mx-auto aspect-[5/4] min-h-[380px] w-full overflow-hidden rounded-[10px] border border-line sm:min-h-[480px] lg:min-h-[540px]">
        <div className={`absolute inset-0 p-8 transition-opacity duration-[var(--dur-long)] ease-[var(--ease-out)] motion-reduce:transition-none ${ready ? "opacity-0" : "opacity-100"}`}>
          <PartThumb partId="esp32" priority />
        </div>
        {live ? (
          <div className="absolute inset-0">
            <Viewer partId="esp32" bare autoRotate={onScreen} hotspots={HOTSPOTS} heightClass="h-full" onReady={() => setReady(true)} />
          </div>
        ) : null}
      </div>
      <figcaption className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm text-muted">
        <span>Interactive ESP32-WROOM board: drag to orbit or tap a marker to inspect pins.</span>
        <span className="text-xs tabular-nums text-muted">30-pin DevKit V1</span>
      </figcaption>
    </figure>
  );
}
