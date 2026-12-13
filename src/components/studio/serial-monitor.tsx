"use client";
// Browser-native Web Serial ESP32 USB monitor + deterministic brownout/panic diagnostic decoder.
// Zero cost, no drivers or backend required in desktop Chrome/Edge or Android Chrome USB OTG.

import { Bluetooth, Download, Plug, Radio, Send, Terminal, Trash2, Unplug, Usb } from "lucide-react";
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
  serial?: { requestPort: () => Promise<WebSerialPort> };
  bluetooth?: {
    requestDevice: (opts: { filters?: { services: string[] }[]; acceptAllDevices?: boolean; optionalServices: string[] }) => Promise<{
      name?: string;
      gatt?: {
        connect: () => Promise<{
          getPrimaryService: (uuid: string) => Promise<{
            getCharacteristic: (uuid: string) => Promise<{
              startNotifications: () => Promise<unknown>;
              addEventListener: (type: string, fn: (ev: Event) => void) => void;
              writeValue: (data: BufferSource) => Promise<void>;
            }>;
          }>;
        }>;
        disconnect: () => void;
      };
    }>;
  };
}

type SerialTransport = "usb" | "ble" | "ws" | "loopback";
const NUS_SERVICE = "6e400001-b5a3-f393-e0a9-e50e24dcca9e";
const NUS_RX = "6e400002-b5a3-f393-e0a9-e50e24dcca9e";
const NUS_TX = "6e400003-b5a3-f393-e0a9-e50e24dcca9e";

function loopbackReply(cmd: string): string[] {
  const up = cmd.trim().toUpperCase();
  if (up === "AT") return ["OK AURIX ESP32-WROOM-32 v2.0"];
  if (up === "PINOUT") return ["I2C SDA=21 SCL=22 | VSPI MOSI=23 MISO=19 SCK=18 CS=5 | ADC1=32..39"];
  if (up === "TEMP") return ["DHT11 T=26.4C H=61% | 3.3V Rail OK"];
  if (up === "BROWNOUT" || up === "SIMULATE BROWNOUT") {
    return ["ets Jun  8 2016 00:22:57", "Brownout detector was triggered", "rst:0xc (SW_CPU_RESET),boot:0x13 (SPI_FAST_FLASH_BOOT)"];
  }
  if (up === "PANIC") {
    return ["Guru Meditation Error: Core  1 panic'ed (LoadProhibited). Exception was unhandled.", "Backtrace: 0x400d14a2:0x3ffb1fb0"];
  }
  return [`ECHO: ${cmd.trim()}`];
}

export function SerialMonitor() {
  const [transport, setTransport] = useState<SerialTransport>("usb");
  const [usbSupported, setUsbSupported] = useState<boolean>(false);
  const [bleSupported, setBleSupported] = useState<boolean>(false);
  const [baud, setBaud] = useState(115200);
  const [wsUrl, setWsUrl] = useState("ws://192.168.4.1:81");
  const [connectedLabel, setConnectedLabel] = useState<string | null>(null);
  const [lines, setLines] = useState<string[]>([]);
  const [tx, setTx] = useState("");
  const [error, setError] = useState<string | null>(null);

  const portRef = useRef<WebSerialPort | null>(null);
  const readerRef = useRef<ReadableStreamDefaultReader<Uint8Array> | null>(null);
  const bleRxRef = useRef<{ writeValue: (d: BufferSource) => Promise<void> } | null>(null);
  const bleDisconnectRef = useRef<(() => void) | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const nav = typeof navigator !== "undefined" ? (navigator as unknown as WebSerialNav) : undefined;
    const hasUsb = !!nav?.serial;
    const hasBle = !!nav?.bluetooth;
    setUsbSupported(hasUsb);
    setBleSupported(hasBle);
    if (!hasUsb) setTransport("loopback");
  }, []);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "nearest" });
  }, [lines.length]);

  const diagnostics = useMemo(() => detectSerialIssues(lines), [lines]);
  const connected = transport === "loopback" || connectedLabel !== null;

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
    try {
      bleDisconnectRef.current?.();
    } catch {
      /* ignore */
    }
    bleRxRef.current = null;
    bleDisconnectRef.current = null;
    try {
      wsRef.current?.close();
    } catch {
      /* ignore */
    }
    wsRef.current = null;
    setConnectedLabel(null);
  };

  useEffect(() => {
    return () => {
      void disconnect();
    };
  }, []);

  const connect = async () => {
    setError(null);
    await disconnect();
    const nav = navigator as unknown as WebSerialNav;
    if (transport === "usb") {
      if (!nav.serial) {
        setError("USB Web Serial requires desktop Chrome/Edge or Android Chrome OTG. Switch to Loopback, BLE, or WebSocket.");
        return;
      }
      try {
        const port = await nav.serial.requestPort();
        await port.open({ baudRate: baud });
        portRef.current = port;
        setConnectedLabel(`USB ${baud}`);
        setLines((prev) => [...prev, `[AURIX] Connected USB Serial at ${baud} baud`]);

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
            if (parts.length > 0) setLines((prev) => [...prev.slice(-300), ...parts]);
          }
        }
      } catch (e) {
        setError(e instanceof Error ? e.message : "Could not open USB serial port.");
        setConnectedLabel(null);
      }
    } else if (transport === "ble") {
      if (!nav.bluetooth) {
        setError("Web Bluetooth NUS requires Chrome/Edge on HTTPS or localhost.");
        return;
      }
      try {
        const dev = await nav.bluetooth.requestDevice({
          filters: [{ services: [NUS_SERVICE] }],
          optionalServices: [NUS_SERVICE],
        });
        const server = await dev.gatt?.connect();
        if (!server) throw new Error("GATT connection unavailable.");
        const svc = await server.getPrimaryService(NUS_SERVICE);
        const rx = await svc.getCharacteristic(NUS_RX);
        const txChar = await svc.getCharacteristic(NUS_TX);
        await txChar.startNotifications();
        txChar.addEventListener("characteristicvaluechanged", (ev) => {
          const dv = (ev.target as unknown as { value?: DataView })?.value;
          if (!dv) return;
          const text = new TextDecoder().decode(dv.buffer).trim();
          if (text) setLines((prev) => [...prev.slice(-300), text]);
        });
        bleRxRef.current = rx;
        bleDisconnectRef.current = () => dev.gatt?.disconnect();
        const devName = dev.name || "ESP32 BLE";
        setConnectedLabel(`BLE: ${devName}`);
        setLines((prev) => [...prev, `[AURIX] Connected BLE UART (${devName})`]);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Could not connect over BLE Nordic UART.");
        setConnectedLabel(null);
      }
    } else if (transport === "ws") {
      try {
        const ws = new WebSocket(wsUrl.trim());
        wsRef.current = ws;
        ws.onopen = () => {
          setConnectedLabel(`WS: ${wsUrl.trim()}`);
          setLines((prev) => [...prev, `[AURIX] Connected WebSocket (${wsUrl.trim()})`]);
        };
        ws.onmessage = (ev) => {
          const text = String(ev.data ?? "").trim();
          if (text) setLines((prev) => [...prev.slice(-300), text]);
        };
        ws.onerror = () => setError("WebSocket serial bridge unreachable. Check Wi-Fi AP or bridge server.");
        ws.onclose = () => {
          setConnectedLabel(null);
          wsRef.current = null;
        };
      } catch (e) {
        setError(e instanceof Error ? e.message : "Invalid WebSocket URL.");
      }
    }
  };

  const sendLine = async (raw: string) => {
    const msg = raw.trim();
    if (!msg) return;
    setLines((prev) => [...prev.slice(-300), `> ${msg}`]);
    if (transport === "loopback") {
      setLines((prev) => [...prev.slice(-300), ...loopbackReply(msg)]);
      return;
    }
    if (transport === "usb" && portRef.current?.writable) {
      const writer = portRef.current.writable.getWriter();
      try {
        await writer.write(new TextEncoder().encode(`${msg}\n`));
      } finally {
        writer.releaseLock();
      }
    } else if (transport === "ble" && bleRxRef.current) {
      await bleRxRef.current.writeValue(new TextEncoder().encode(`${msg}\n`));
    } else if (transport === "ws" && wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(`${msg}\n`);
    }
  };

  const sendTx = async () => {
    const msg = tx.trim();
    if (!msg) return;
    await sendLine(msg);
    setTx("");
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

  return (
    <div className="space-y-3">
      <div className="plate space-y-2.5 rounded-[10px] border border-line bg-paper-2 p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: "usb", label: usbSupported ? "USB Serial" : "USB (Chrome)", icon: Usb },
                { id: "ble", label: bleSupported ? "BLE UART" : "BLE", icon: Bluetooth },
                { id: "ws", label: "Wi-Fi WS", icon: Radio },
                { id: "loopback", label: "Loopback", icon: Terminal },
              ] as const
            ).map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    if (t.id === "loopback") void disconnect();
                    setTransport(t.id);
                    setError(null);
                  }}
                  className={cn(
                    "inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-colors",
                    transport === t.id ? "border-accent bg-accent/15 text-blue-t" : "border-line bg-paper text-muted hover:text-fg",
                  )}
                >
                  <Icon aria-hidden className="h-3.5 w-3.5" />
                  {t.label}
                </button>
              );
            })}
          </div>
          <Badge tone={connectedLabel ? "green" : transport === "loopback" ? "blue" : "neutral"}>
            {connectedLabel ?? (transport === "loopback" ? "Loopback Ready" : "Standby")}
          </Badge>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            {transport === "usb" ? (
              <select aria-label="Baud rate" value={baud} disabled={!!connectedLabel} onChange={(e) => setBaud(Number(e.target.value))} className="field font-mono h-8 w-32 text-xs">
                {[115200, 9600, 57600, 74880, 921600].map((b) => (
                  <option key={b} value={b}>
                    {b} baud
                  </option>
                ))}
              </select>
            ) : transport === "ws" ? (
              <input
                value={wsUrl}
                onChange={(e) => setWsUrl(e.target.value)}
                disabled={!!connectedLabel}
                placeholder="ws://192.168.4.1:81"
                className="field font-mono h-8 w-52 text-xs"
              />
            ) : null}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {transport !== "loopback" ? (
              connectedLabel ? (
                <button type="button" onClick={() => void disconnect()} className={btn("danger", "sm", "h-8 px-2.5 text-xs")}>
                  <Unplug aria-hidden className="h-3.5 w-3.5" />
                  Disconnect
                </button>
              ) : (
                <button type="button" onClick={() => void connect()} className={btn("primary", "sm", "h-8 px-3 text-xs")}>
                  <Plug aria-hidden className="h-3.5 w-3.5" />
                  {transport === "ble" ? "Pair BLE" : transport === "ws" ? "Connect WS" : "Connect ESP32"}
                </button>
              )
            ) : null}
            <button type="button" onClick={() => setLines([])} disabled={lines.length === 0} aria-label="Clear log" className={btn("ghost", "sm", "h-8 px-2.5 text-xs")}>
              <Trash2 aria-hidden className="h-3.5 w-3.5" />
            </button>
            <button type="button" onClick={downloadLog} disabled={lines.length === 0} aria-label="Download serial log" className={btn("ghost", "sm", "h-8 px-2.5 text-xs")}>
              <Download aria-hidden className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      {error ? (
        <Notice tone="yellow" title="Serial link could not open">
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

      <div className="flex flex-wrap gap-1.5">
        {["AT", "PINOUT", "TEMP", "Simulate Brownout", "PANIC"].map((cmd) => (
          <button
            key={cmd}
            type="button"
            disabled={!connected}
            onClick={() => void sendLine(cmd)}
            className="chip font-mono cursor-pointer hover:border-line-strong hover:text-fg disabled:cursor-not-allowed disabled:opacity-45"
          >
            {cmd}
          </button>
        ))}
      </div>

      <div className="overflow-hidden rounded-[10px] border border-line bg-code-surface">
        <div className="flex items-center justify-between border-b border-line bg-paper-3 px-3 py-1.5 text-xs text-muted">
          <span className="inline-flex items-center gap-1.5 font-medium text-soft">
            <Terminal aria-hidden className="h-3.5 w-3.5" />
            ESP32 Serial output
          </span>
          <span className="font-mono tabular-nums">{lines.length} lines</span>
        </div>
        <pre className="h-56 overflow-y-auto p-3 font-mono text-xs leading-relaxed text-code-ink">
          <code>{lines.length ? lines.join("\n") : "// Switch to USB, BLE UART, Wi-Fi WS, or try AT / Simulate Brownout in Loopback mode."}</code>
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
            placeholder={connected ? "Send serial command…" : "Connect serial transport to send commands"}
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
