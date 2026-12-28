"use client";
// Global Cmd+K / Ctrl+K & header Quick-Jump hardware command palette.
// Pure client navigation + ESP32 GPIO rule lookup across parts, 3D bench, and tracks.

import { Boxes, Cpu, LayoutGrid, Search, Sparkles, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { buildCommandEntries, searchCommandItems, type CommandGroup } from "@/lib/command-index";
import { VoiceMicButton } from "./voice-mic";
import { cn } from "./styles";

const GROUP_LABEL: Record<CommandGroup, string> = {
  workbench: "3D Studio & Tools",
  parts: "Hardware Library",
  gpio: "ESP32 Pin Reference",
  tracks: "Workshop Tracks",
  routes: "Navigation",
};

export function CommandPalette({ scope }: { scope: "member" | "host" | "public" }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [idx, setIdx] = useState(0);
  const [pickedIds, setPickedIds] = useState<string[] | null>(null);
  const [picking, setPicking] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const entries = useMemo(() => buildCommandEntries(scope), [scope]);
  const matches = useMemo(() => {
    const base = searchCommandItems(query, entries, 14);
    if (!pickedIds || pickedIds.length === 0) return base;
    const picked = pickedIds
      .map((id) => entries.find((e) => e.id === id))
      .filter((e): e is NonNullable<typeof e> => Boolean(e));
    const seen = new Set(picked.map((e) => e.id));
    return [...picked, ...base.filter((e) => !seen.has(e.id))];
  }, [query, entries, pickedIds]);

  async function pickPlainLanguage() {
    if (scope === "public" || query.trim().length < 2 || picking) return;
    setPicking(true);
    try {
      const top8 = searchCommandItems(query, entries, 8).map((c) => ({ id: c.id, title: c.title, subtitle: c.subtitle }));
      const res = await fetch("/api/ai/command-pick", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: query.trim(), candidates: top8 }),
      });
      if (!res.ok) return;
      const body = (await res.json()) as { ok?: boolean; ids?: string[] };
      if (body.ok && Array.isArray(body.ids)) {
        const valid = new Set(entries.map((e) => e.id));
        setPickedIds(body.ids.filter((id) => valid.has(id)).slice(0, 3));
        setIdx(0);
      }
    } catch {
      // Lexical search remains active as fallback.
    } finally {
      setPicking(false);
    }
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((v) => !v);
      } else if (e.key === "Escape" && open) {
        e.preventDefault();
        setOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  useEffect(() => {
    if (!open) {
      setQuery("");
      setIdx(0);
      setPickedIds(null);
      return;
    }
    const id = window.setTimeout(() => inputRef.current?.focus(), 20);
    return () => window.clearTimeout(id);
  }, [open]);

  const active = matches[Math.min(idx, Math.max(0, matches.length - 1))];

  const choose = (href: string) => {
    setOpen(false);
    router.push(href);
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Quick jump search (Ctrl+K)"
        className="plate inline-flex h-10 shrink-0 cursor-pointer items-center gap-2 whitespace-nowrap rounded-lg border border-line bg-paper-2 px-2.5 text-sm font-medium text-muted transition-colors hover:border-line-strong hover:bg-paper-3 hover:text-fg sm:px-3"
      >
        <Search aria-hidden className="h-4 w-4 shrink-0 text-blue-t" />
        {scope === "public" ? (
          <>
            <span className="hidden sm:inline lg:hidden">Search</span>
            <span className="hidden lg:inline">Search parts &amp; pins</span>
          </>
        ) : (
          <>
            <span className="hidden sm:inline lg:hidden">Search parts</span>
            <span className="sr-only">Search parts &amp; pins</span>
          </>
        )}
        <kbd className="font-mono hidden rounded border border-line bg-paper px-1.5 py-0.5 text-[11px] text-muted md:inline">
          ⌘K
        </kbd>
      </button>

      {open ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="AURIX quick command palette"
          className="fixed inset-0 z-50 flex items-start justify-center bg-[var(--backdrop-scrim)] px-4 pt-[10dvh]"
          onClick={(e) => {
            if (e.target === e.currentTarget) setOpen(false);
          }}
        >
          <div className="plate w-full max-w-xl overflow-hidden rounded-[12px] border border-line-strong bg-paper-2 shadow-pop">
            <div className="flex items-center gap-3 border-b border-line bg-paper px-4 py-3">
              <Search aria-hidden className="h-4 w-4 shrink-0 text-blue-t" />
              <input
                ref={inputRef}
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setPickedIds(null);
                  setIdx(0);
                }}
                onKeyDown={(e) => {
                  if (e.key === "ArrowDown") {
                    e.preventDefault();
                    setIdx((i) => Math.min(i + 1, Math.max(0, matches.length - 1)));
                  } else if (e.key === "ArrowUp") {
                    e.preventDefault();
                    setIdx((i) => Math.max(0, i - 1));
                  } else if (e.key === "Enter" && active) {
                    e.preventDefault();
                    choose(active.href);
                  }
                }}
                placeholder="Type a part (OLED), pin (ADC1, GPIO21), resistor, or page…"
                className="w-full bg-transparent text-sm text-fg placeholder:text-muted/75 focus:outline-none"
              />
              <VoiceMicButton
                showNote={false}
                onTranscript={(t) => {
                  setQuery(t);
                  setPickedIds(null);
                  setIdx(0);
                }}
              />
              {scope !== "public" && query.trim().length >= 3 ? (
                <button
                  type="button"
                  disabled={picking}
                  onClick={() => void pickPlainLanguage()}
                  className="shrink-0 rounded-md border border-blue/40 bg-blue/10 px-2 py-1 text-[11px] font-bold text-blue-t disabled:opacity-50"
                >
                  {picking ? "Matching…" : "Best match"}
                </button>
              ) : null}
              <button
                type="button"
                aria-label="Close search"
                onClick={() => setOpen(false)}
                className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-md text-muted hover:bg-paper-3 hover:text-fg"
              >
                <X aria-hidden className="h-4 w-4" />
              </button>
            </div>

            <div className="max-h-[58dvh] overflow-y-auto p-2">
              {matches.length === 0 ? (
                <p className="px-4 py-8 text-center text-sm text-muted">
                  No matching component, GPIO rule, or route. Try &ldquo;bench&rdquo;, &ldquo;adc1&rdquo;, &ldquo;resistor&rdquo;, or &ldquo;servo&rdquo;.
                </p>
              ) : (
                <ul role="listbox" aria-label="Search results" className="space-y-1">
                  {matches.map((item, i) => {
                    const selected = i === idx;
                    const Icon =
                      item.group === "workbench"
                        ? Sparkles
                        : item.group === "gpio"
                          ? Cpu
                          : item.group === "parts"
                            ? Boxes
                            : LayoutGrid;
                    return (
                      <li key={item.id}>
                        <button
                          type="button"
                          role="option"
                          aria-selected={selected}
                          onMouseEnter={() => setIdx(i)}
                          onClick={() => choose(item.href)}
                          className={cn(
                            "flex w-full cursor-pointer items-center gap-3 rounded-lg border px-3 py-2.5 text-left transition-colors",
                            selected
                              ? "border-accent/55 bg-accent/12 text-fg"
                              : "border-transparent text-soft hover:bg-paper-3",
                          )}
                        >
                          <span className={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-line bg-paper", selected && "border-accent/40 text-blue-t")}>
                            <Icon aria-hidden className="h-4 w-4" />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="flex items-center gap-2">
                              <span className="truncate text-sm font-medium text-fg">{item.title}</span>
                              {item.badge ? (
                                <span className="shrink-0 rounded border border-line bg-paper px-1.5 py-0.5 text-[10px] font-medium text-muted">
                                  {item.badge}
                                </span>
                              ) : null}
                            </span>
                            <span className="mt-0.5 block truncate text-xs text-muted">
                              {GROUP_LABEL[item.group]} - {item.subtitle}
                            </span>
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            {active?.detail ? (
              <div className="border-t border-line bg-paper px-4 py-2.5 text-xs text-soft">
                <span className="font-mono font-medium text-blue-t">{active.title}:</span> {active.detail}
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
    </>
  );
}
