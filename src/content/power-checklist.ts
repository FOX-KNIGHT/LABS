// Typed power-up safety checklist items selected by rules before first power-on.
// Every item carries `reviewed: false` for mentor verification in docs/REVIEW.md.

export type SafetyCheckId =
  | "voltage"
  | "common-ground"
  | "polarity"
  | "led-resistor"
  | "current-limit"
  | "no-mains"
  | "battery"
  | "divider-check";

export interface PowerCheckItem {
  id: SafetyCheckId;
  title: string;
  detail: string;
  reviewed: false;
}

export const POWER_CHECK_ITEMS: Record<SafetyCheckId, PowerCheckItem> = {
  voltage: {
    id: "voltage",
    title: "Match supply voltage (3.3 V vs 5 V)",
    detail: "Confirm 3.3 V-only parts (like RC522, OLED, DHT11) connect to 3V3 and 5 V modules (HC-SR04, MQ-2, relay, servo) connect to VIN.",
    reviewed: false,
  },
  "common-ground": {
    id: "common-ground",
    title: "Verify common ground (GND)",
    detail: "Every powered module and external supply must share a GND wire back to the ESP32 GND pin.",
    reviewed: false,
  },
  polarity: {
    id: "polarity",
    title: "Check polarity before plugging in USB",
    detail: "Confirm VCC/GND are not reversed, buzzer '+' matches signal, and servo brown/red/orange wires are in the right order.",
    reviewed: false,
  },
  "led-resistor": {
    id: "led-resistor",
    title: "Place a series resistor on every LED",
    detail: "Never connect an LED directly across a GPIO or power rail — use a 220 Ω or 330 Ω resistor in series.",
    reviewed: false,
  },
  "current-limit": {
    id: "current-limit",
    title: "Stay inside the USB current limit (500 mA)",
    detail: "Do not power multiple servos, relays, or gas heaters from the 3V3 regulator. Disconnect heavy loads while flashing.",
    reviewed: false,
  },
  "no-mains": {
    id: "no-mains",
    title: "Low voltage only — no mains AC",
    detail: "Keep COM/NO/NC relay terminals disconnected or wired only to a low-voltage DC load (5 V / 3.3 V). Never connect wall mains power.",
    reviewed: false,
  },
  battery: {
    id: "battery",
    title: "Check battery cell handling and polarity",
    detail: "Confirm battery polarity, insulation, and fuse/protection board before switching on. Never short battery leads or leave cells loose on metal.",
    reviewed: false,
  },
  "divider-check": {
    id: "divider-check",
    title: "Verify 5 V -> 3.3 V voltage divider output",
    detail: "Measure divider output with a multimeter (≤ 3.35 V) before connecting a 5 V sensor output (HC-SR04 ECHO, MQ-2 AO/DO) to an ESP32 GPIO.",
    reviewed: false,
  },
};
