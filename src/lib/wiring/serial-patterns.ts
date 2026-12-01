// Deterministic ESP32 USB serial boot/crash pattern matcher. Zero external APIs or cost.

export interface SerialDiagnostic {
  id: string;
  severity: "error" | "warning" | "info";
  title: string;
  fix: string;
}

const RULES: { id: string; pattern: RegExp; severity: SerialDiagnostic["severity"]; title: string; fix: string }[] = [
  {
    id: "brownout",
    pattern: /brownout detector was triggered/i,
    severity: "error",
    title: "ESP32 USB 5 V brownout reset detected",
    fix: "Wi-Fi startup plus high-draw parts (SG90 servo, MQ-2 heater, or relay coil) dipped USB below ~4.6 V. Move 5 V loads to an external 5 V supply with shared GND.",
  },
  {
    id: "panic",
    pattern: /(guru meditation error|core\s+\d+\s+panic|backtrace:)/i,
    severity: "error",
    title: "ESP32 firmware crash / Guru Meditation panic",
    fix: "Check null sensor pointers, array out-of-bounds reads, delay() inside interrupts, or missing IRAM_ATTR on ISR callbacks.",
  },
  {
    id: "upload-timeout",
    pattern: /(failed to connect to esp32|timed out waiting for packet header|wrong boot mode)/i,
    severity: "error",
    title: "Flashing or boot-mode strapping conflict",
    fix: "Unplug anything pulling GPIO 0, GPIO 2, GPIO 12, or GPIO 15 during upload, then hold the BOOT button while tapping EN.",
  },
  {
    id: "i2c-fail",
    pattern: /(ssd1306 allocation failed|i2c.*nack|no i2c devices|failed to find.*sensor)/i,
    severity: "warning",
    title: "I2C bus device not responding",
    fix: "Check SDA (GPIO 21), SCL (GPIO 22), 3V3 power, and GND continuity, and verify your OLED address (0x3C default).",
  },
  {
    id: "wifi-ok",
    pattern: /(wifi connected|got ip:|ip address:)/i,
    severity: "info",
    title: "Wi-Fi link established",
    fix: "Remember ADC2 analog pins (GPIO 0, 2, 4, 12-15, 25-27) cannot be read reliably while Wi-Fi is active. Use ADC1 (GPIO 32-39).",
  },
];

/** Scans serial console lines and returns deduplicated hardware/firmware fixes sorted by severity. */
export function detectSerialIssues(lines: readonly string[]): SerialDiagnostic[] {
  const joined = lines.slice(-120).join("\n");
  const hits: SerialDiagnostic[] = [];
  for (const r of RULES) {
    if (r.pattern.test(joined)) {
      hits.push({ id: r.id, severity: r.severity, title: r.title, fix: r.fix });
    }
  }
  const rank = { error: 0, warning: 1, info: 2 };
  hits.sort((a, b) => rank[a.severity] - rank[b.severity]);
  return hits;
}
