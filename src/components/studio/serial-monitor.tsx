"use client";
// Browser-native Web Serial ESP32 USB monitor + deterministic brownout/panic diagnostic decoder.
// Zero cost, no drivers or backend required in desktop Chrome/Edge or Android Chrome USB OTG.

import { Download, Plug, Send, Terminal, Trash2, Unplug } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { detectSerialIssues } from "@/lib/wiring/serial-patterns";
import { btn, cn } from "../styles";
import { Badge, Notice } from "../ui";

interface WebSerialPort {
  open: (opts: { baudRate: number }) => Promise<void>;
  close: () => Promise<void>;
  readable: ReadableStream<Uint8Array> | null;
  writable: WritableStream<Uint8Array> | null;
}

interface WebSerialNav {
  serial?: {
    requestPort: () => Promise<WebSerialPort>;
  };
}

export function SerialMonitor() {
  const [supported, setSupported] = useState<boolean | null>(null);
  const [baud, setBaud] = useState(115200);
  const [connected, setConnected] = useState(false);
  const [lines, setLines] = useState<string[]>([]);
  const [tx, setTx] = useState("");
  const [error, setError] = useState<string | null>(null);

  const portRef = useRef<WebSerialPort | null>(null);
  const readerRef = useRef<ReadableStreamDefaultReader<Uint8Array> | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setSupported(typeof navigator !== "undefined" && !!(navigator as unknown as WebSerialNav).serial);
  }, []);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "nearest" });
  }, [lines.length]);

  const diagnostics = useMemo(() => detectSerialIssues(lines), [lines]);

  const disconnect = async () => {
    try {
      await readerRef.current?.cancel();
    } catch {
      /* ignore */
    }
    readerRef.current = null;
    try {
      await portRef.current?.close();
    } catch {
      /* ignore */
    }
    portRef.current = null;
    setConnected(false);
  };

  useEffect(() => {
    return () => {
      void disconnect();
    };
  }, []);

  const connect = async () => {
    setError(null);
    const serial = (navigator as unknown as WebSerialNav).serial;
    if (!serial) return;
    try {
      const port = await serial.requestPort();
      await port.open({ baudRate: baud });
      portRef.current = port;
      setConnected(true);
      setLines((prev) => [...prev, `[AURIX] Connected at ${baud} baud`]);

      const decoder = new TextDecoder();
      let buf = "";
      if (port.readable) {
        const reader = port.readable.getReader();
        readerRef.current = reader;
        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          if (!value) continue;
          buf += decoder.decode(value, { stream: true });
          const parts = buf.split(/\r?\n/);
          buf = parts.pop() ?? "";
          if (parts.length > 0) {
            setLines((prev) => [...prev.slice(-300), ...parts]);
          }
        }
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not open USB serial port.");
      setConnected(false);
    }
  };

  const sendTx = async () => {
    const msg = tx.trim();
    const port = portRef.current;
    if (!msg || !port?.writable) return;
    const writer = port.writable.getWriter();
    try {
      await writer.write(new TextEncoder().encode(`${msg}\n`));
      setLines((prev) => [...prev.slice(-300), `> ${msg}`]);
      setTx("");
    } finally {
      writer.releaseLock();
    }
  };

  const downloadLog = () => {
    const blob = new Blob([lines.join("\n")], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "esp32-serial-log.txt";
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 4000);
  };

  if (supported === false) {
    return (
      <Notice tone="blue" title="USB Web Serial monitor">
        Browser USB Serial works directly in desktop Chrome/Edge or Android Chrome with a USB OTG cable. Connect on desktop Chrome to inspect live ESP32 logs and auto-decode brownout or boot errors.
      </Notice>
    );
  }

  return (
    <div className="space-y-3">
      <div className="plate flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-line bg-paper-2 p-3">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={connected ? "green" : "neutral"}>{connected ? "Live USB" : "Standby"}</Badge>
          <select aria-label="Baud rate" value={baud} disabled={connected} onChange={(e) => setBaud(Number(e.target.value))} className="field font-mono h-8 w-28 text-xs">
            {[115200, 9600, 74880, 57600].map((b) => (
              <option key={b} value={b}>
                {b} baud
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {connected ? (
            <button type="button" onClick={() => void disconnect()} className={btn("danger", "sm", "h-8 px-2.5 text-xs")}>
              <Unplug aria-hidden className="h-3.5 w-3.5" />
              Disconnect
            </button>
          ) : (
            <button type="button" onClick={() => void connect()} className={btn("primary", "sm", "h-8 px-3 text-xs")}>
              <Plug aria-hidden className="h-3.5 w-3.5" />
              Connect ESP32
            </button>
          )}
          <button type="button" onClick={() => setLines([])} disabled={lines.length === 0} aria-label="Clear log" className={btn("ghost", "sm", "h-8 px-2.5 text-xs")}>
            <Trash2 aria-hidden className="h-3.5 w-3.5" />
          </button>
          <button type="button" onClick={downloadLog} disabled={lines.length === 0} aria-label="Download serial log" className={btn("ghost", "sm", "h-8 px-2.5 text-xs")}>
            <Download aria-hidden className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {error ? (
        <Notice tone="yellow" title="Serial port could not open">
          {error}
        </Notice>
      ) : null}

      {diagnostics.length > 0 ? (
        <div className="space-y-2">
          {diagnostics.map((d) => (
            <Notice key={d.id} tone={d.severity === "error" ? "red" : d.severity === "warning" ? "yellow" : "blue"} title={d.title}>
              {d.fix}
            </Notice>
          ))}
        </div>
      ) : null}

      <div className="overflow-hidden rounded-[10px] border border-line bg-code-surface">
        <div className="flex items-center justify-between border-b border-line bg-paper-3 px-3 py-1.5 text-xs text-muted">
          <span className="inline-flex items-center gap-1.5 font-medium text-soft">
            <Terminal aria-hidden className="h-3.5 w-3.5" />
            ESP32 Serial output
          </span>
          <span className="font-mono tabular-nums">{lines.length} lines</span>
        </div>
        <pre className="h-56 overflow-y-auto p-3 font-mono text-xs leading-relaxed text-code-ink">
          <code>{lines.length ? lines.join("\n") : "// Click Connect ESP32 above after plugging USB to stream boot/sensor logs here."}</code>
          <div ref={endRef} />
        </pre>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendTx();
          }}
          className="flex border-t border-line bg-paper"
        >
          <input
            value={tx}
            onChange={(e) => setTx(e.target.value)}
            disabled={!connected}
            placeholder={connected ? "Send serial command…" : "Connect USB serial to send commands"}
            className="h-9 flex-1 bg-transparent px-3 font-mono text-xs text-fg placeholder:text-muted/70 focus:outline-none disabled:opacity-50"
          />
          <button type="submit" disabled={!connected || !tx.trim()} className={cn("inline-flex h-9 items-center gap-1.5 border-l border-line px-3 text-xs font-medium text-blue-t hover:bg-paper-2 disabled:opacity-40")}>
            <Send aria-hidden className="h-3.5 w-3.5" />
            Send
          </button>
        </form>
      </div>
    </div>
  );
}
