"use client";
// The starter code of a part. The pin numbers in the code can be swapped for the pins the student really chose in the wiring check.

import { ChevronRight } from "lucide-react";
import { useMemo, useState } from "react";
import type { CodeSample, Connections, PartId } from "@/content/part-types";
import { getPart } from "@/content/parts";
import { codeForWiring, codePins } from "@/lib/wiring/code-pins";
import { pinName } from "@/lib/wiring/suggest";
import { CopyButton } from "../forms";
import { btn, cn } from "../styles";

function Sample({ partId, sample, example, conn, open, guide, onFocus }: { partId: PartId; sample: CodeSample; example: Connections; conn: Connections; open: boolean; guide: boolean; onFocus: (pinId: string | null) => void }) {
  const part = getPart(partId);
  const pins = useMemo(() => {
    const seen = new Set<string>();
    return codePins(sample.code, example).filter((p) => !seen.has(p.pinId) && !!seen.add(p.pinId));
  }, [sample.code, example]);
  const mine = useMemo(() => codeForWiring(sample.code, example, conn), [sample.code, example, conn]);
  const useMine = !guide && mine.changed.length > 0;
  const shown = useMine ? mine.code : sample.code;
  const label = (id: string) => part.pins.find((p) => p.id === id)?.label ?? id;

  return (
    <details open={open} className="group rounded-2xl border border-line bg-panel/80">
      <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-2 px-4 py-3 [&::-webkit-details-marker]:hidden">
        <span className="flex items-center gap-2 font-bold">
          <ChevronRight aria-hidden className="h-4 w-4 text-muted transition group-open:rotate-90" />
          {sample.title}
        </span>
        <span className="font-mono text-sm text-muted">{sample.filename}</span>
      </summary>
      <div className="border-t border-line p-4">
        {sample.libraries.length > 0 ? (
          <p className="mb-3 text-sm leading-relaxed text-soft">
            <span className="font-bold">Install first: </span>
            {sample.libraries.join(", ")}. In the Arduino IDE open the Library Manager and search for each name.
          </p>
        ) : null}

        {pins.length > 0 ? (
          <div className="mb-3">
            <p className="mb-1.5 text-sm font-bold text-soft">{useMine ? "Pins in this code (your pins)" : "Pins in this code"}</p>
            <ul className="flex flex-wrap gap-2">
              {pins.map((p) => {
                const ref = useMine ? conn[p.pinId] || example[p.pinId] : example[p.pinId];
                return (
                  <li key={p.pinId}>
                    <button type="button" onMouseEnter={() => onFocus(p.pinId)} onMouseLeave={() => onFocus(null)} onFocus={() => onFocus(p.pinId)} onBlur={() => onFocus(null)} className="rounded-full border border-line bg-bg2 px-3 py-1 text-sm transition hover:border-blue/60">
                      <span className="font-bold">{label(p.pinId)}</span>
                      <span className="text-muted"> on </span>
                      <span className="font-bold text-blue-t">{ref ? pinName(ref) : `GPIO ${p.gpio}`}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        ) : null}

        <div className="overflow-hidden rounded-xl border border-line bg-code-surface">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-paper-3 px-4 py-2 text-xs">
            <span className="font-mono font-medium text-soft">{sample.filename}</span>
            <span className="text-xs font-medium text-muted">{useMine ? "Custom pins active" : "ESP32 sketch"}</span>
          </div>
          <pre className="overflow-x-auto p-4 font-mono text-[13px] leading-relaxed text-code-ink">
            <code>{shown}</code>
          </pre>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <CopyButton text={shown} label={useMine ? "Copy code with my pins" : "Copy code"} className={cn(useMine && "border-blue/60 text-blue-t")} />
          {useMine ? <CopyButton text={sample.code} label="Copy with the guide's pins" /> : null}
        </div>

        {useMine ? (
          <p className="mt-3 rounded-lg bg-blue/10 px-3 py-2 text-sm leading-relaxed text-soft">
            <span className="font-bold">Your pins are in the code: </span>
            {mine.changed.map((c) => `${c.name} is now ${c.to} (was ${c.from})`).join("; ")}.
            {mine.unwired.length > 0 ? ` Still on the guide's number, because you have not set a pin for it: ${mine.unwired.map(label).join(", ")}.` : ""}
          </p>
        ) : null}

        <ul className="mt-4 list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-soft">
          {sample.explain.map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ul>
      </div>
    </details>
  );
}

export function CodePanel({ partId, conn, onFocus, onOpenLab }: { partId: PartId; conn: Connections; onFocus: (pinId: string | null) => void; onOpenLab?: () => void }) {
  const part = getPart(partId);
  const example = part.wiring[0]?.connections ?? {};
  const [guide, setGuide] = useState(false);
  const wired = Object.values(conn).some(Boolean);
  const differs = part.code.some((c) => codeForWiring(c.code, example, conn).changed.length > 0);

  return (
    <div className="space-y-3">
      <p className="text-sm leading-relaxed text-muted">Open the Arduino IDE, choose the ESP32 Dev Module board, paste the code and upload.{part.wiring.length > 0 ? " The code uses the pins of the first wiring in the guide." : ""}</p>
      {part.wiring.length > 0 ? (
        differs ? (
          <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-line bg-panel/80 px-4 py-3 text-sm">
            <input type="checkbox" className="check" checked={!guide} onChange={(e) => setGuide(!e.target.checked)} />
            <span>
              <span className="font-bold">Use the pins I chose in the wiring check.</span> <span className="text-muted">The numbers in the code follow your wiring.</span>
            </span>
          </label>
        ) : !wired && onOpenLab ? (
          <p className="rounded-xl border border-line bg-panel/80 px-4 py-3 text-sm leading-relaxed text-soft">
            Wired it differently? Set your pins in the wiring check and this code will use them.{" "}
            <button type="button" onClick={onOpenLab} className={btn("soft", "sm", "ml-1 h-8")}>
              Open the wiring check
            </button>
          </p>
        ) : null
      ) : null}
      {part.code.map((c, i) => (
        <Sample key={c.id} partId={partId} sample={c} example={example} conn={conn} open={i === 0} guide={guide} onFocus={onFocus} />
      ))}
    </div>
  );
}
