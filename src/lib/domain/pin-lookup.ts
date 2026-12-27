// Deterministic ESP32 pin & track pin-plan lookup (zero AI calls).
import { describeRef, GPIO_INFO } from "@/content/esp32";
import { PART_NAMES, PART_SHORT, type PartId, type TrackId } from "@/content/part-types";
import { PIN_PLANS } from "@/content/pinplans";

export interface PinLookupResult {
  matched: boolean;
  answer: string;
  rows: { label: string; value: string }[];
  gpios: number[];
}

const PART_ALIAS_MAP: [RegExp, PartId][] = [
  [/\b(hc-?sr04|ultrasonic|distance)\b/i, "hcsr04"],
  [/\b(ir\s*obstacle|ir\s*sensor)\b/i, "ir-obstacle"],
  [/\b(sg90|servo|motor)\b/i, "sg90"],
  [/\b(buzzer|piezo|beep)\b/i, "buzzer"],
  [/\b(rc522|rfid|card\s*reader)\b/i, "rc522"],
  [/\b(keypad|4x4)\b/i, "keypad4x4"],
  [/\b(pir|motion)\b/i, "pir"],
  [/\b(dht11|dht|temperature|humidity)\b/i, "dht11"],
  [/\b(ldr|light\s*sensor)\b/i, "ldr"],
  [/\b(mq-?2|gas|smoke)\b/i, "mq2"],
  [/\b(relay)\b/i, "relay"],
  [/\b(oled|ssd1306|display|screen)\b/i, "oled"],
];

/**
 * Answers straightforward pin questions directly from `esp32.ts` and `pinplans.ts`.
 * Returns `matched: false` when the question needs open-ended live Q&A.
 */
export function lookupPinQuestion(question: string, trackId?: TrackId | null): PinLookupResult {
  const q = question.trim();
  if (!q) return { matched: false, answer: "", rows: [], gpios: [] };

  // 1. Specific GPIO number query (e.g. "can GPIO34 do ADC?" or "is GPIO12 safe?")
  const gpioMatch = /\bgpio\s*(\d{1,2})\b|\bpin\s*(\d{1,2})\b/i.exec(q);
  if (gpioMatch) {
    const n = Number(gpioMatch[1] ?? gpioMatch[2]);
    const info = GPIO_INFO[n];
    if (info) {
      const desc = describeRef(`GPIO${n}`);
      const rows = [
        { label: `GPIO${n} summary`, value: desc },
        { label: "ADC support", value: info.adc ? `ADC${info.adc.unit} channel ${info.adc.channel}${info.adc.unit === 2 ? " (avoid with Wi-Fi)" : " (Wi-Fi safe)"}` : "No ADC" },
        { label: "Input only", value: info.inputOnly ? "Yes (no output, no internal pull-up)" : "No (input and output)" },
        { label: "Strapping / Flash", value: info.flash ? "SPI Flash — NEVER USE" : info.strapping ? "Strapping pin — use with care" : "Safe general pin" },
      ];
      let answer = `GPIO${n}: ${desc}`;
      if (/adc|analog/i.test(q)) {
        answer = info.adc
          ? info.adc.unit === 1
            ? `Yes — GPIO${n} is on ADC1 (channel ${info.adc.channel}) and works reliably even with Wi-Fi on.`
            : `GPIO${n} is on ADC2 (channel ${info.adc.channel}), which conflicts with Wi-Fi. Prefer ADC1 (GPIO32–39).`
          : `No — GPIO${n} does not support analog ADC readings. Use GPIO32–39 (ADC1).`;
      } else if (/pull-?up|output/i.test(q) && info.inputOnly) {
        answer = `GPIO${n} is input-only and cannot drive outputs or enable INPUT_PULLUP.`;
      }
      return { matched: true, answer, rows, gpios: [n] };
    }
  }

  // 2. I2C default pins query
  if (/\bi2c\b|\bsda\b|\bscl\b/i.test(q)) {
    return {
      matched: true,
      answer: "Default ESP32 I2C pins are SDA = GPIO21 and SCL = GPIO22 (both 3.3 V logic).",
      rows: [
        { label: "SDA", value: "GPIO21" },
        { label: "SCL", value: "GPIO22" },
      ],
      gpios: [21, 22],
    };
  }

  // 3. SPI / VSPI default pins query
  if (/\bspi\b|\bvspi\b|\bmosi\b|\bmiso\b|\bsck\b/i.test(q)) {
    return {
      matched: true,
      answer: "Default ESP32 VSPI pins are SCK = GPIO18, MISO = GPIO19, MOSI = GPIO23, SS/CS = GPIO5.",
      rows: [
        { label: "SCK", value: "GPIO18" },
        { label: "MISO", value: "GPIO19" },
        { label: "MOSI", value: "GPIO23" },
        { label: "SS / SDA", value: "GPIO5" },
      ],
      gpios: [5, 18, 19, 23],
    };
  }

  // 4. Wi-Fi safe analog pins query
  if (/(adc1|wifi.*analog|analog.*wifi|safe.*analog)/i.test(q)) {
    return {
      matched: true,
      answer: "Use ADC1 pins with Wi-Fi enabled: GPIO32, GPIO33, GPIO34, GPIO35, GPIO36 (VP), and GPIO39 (VN).",
      rows: [
        { label: "Wi-Fi safe ADC1", value: "GPIO32, 33, 34, 35, 36, 39" },
        { label: "Avoid with Wi-Fi (ADC2)", value: "GPIO0, 2, 4, 12–15, 25–27" },
      ],
      gpios: [32, 33, 34, 35, 36, 39],
    };
  }

  // 5. Part-specific track pin plan lookup
  for (const [re, pid] of PART_ALIAS_MAP) {
    if (re.test(q)) {
      const plans = trackId ? PIN_PLANS.filter((p) => p.trackId === trackId) : PIN_PLANS;
      for (const plan of plans) {
        const entry = plan.parts.find((x) => x.partId === pid);
        if (entry) {
          const rows = Object.entries(entry.connections)
            .filter((pair): pair is [string, NonNullable<(typeof pair)[1]>] => Boolean(pair[1]))
            .map(([pin, ref]) => ({ label: pin, value: String(ref) }));
          const gpios = rows
            .map((r) => (/^GPIO(\d+)$/.exec(r.value) ? Number(r.value.slice(4)) : null))
            .filter((n): n is number => n !== null);
          return {
            matched: true,
            answer: `Track ${plan.trackId} pin plan for ${PART_NAMES[pid]} (${PART_SHORT[pid]}): ` + rows.map((r) => `${r.label} → ${r.value}`).join(", ") + ".",
            rows,
            gpios: [...new Set(gpios)],
          };
        }
      }
    }
  }

  return { matched: false, answer: "", rows: [], gpios: [] };
}
