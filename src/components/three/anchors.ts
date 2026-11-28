// Pure 3D model geometry bounds and header pin tip coordinates (cm units, Y up, XZ board plane).
// Kept React- and WebGL-free so pure spatial solvers and Node tests can share the exact model anchors.

import { ESP32_BOARD, type PartId } from "@/content/part-types";

export type V3 = [number, number, number];
export type PinSide = "+x" | "-x" | "+z" | "-z";

export interface ModelGeometry {
  anchors: Record<string, V3>;
  pinSide: PinSide;
  radius: number;
  center: V3;
}

const PITCH = 0.254;
const PCB_TOP = 0.16;
const TIP = 0.62;

function rowOf(n: number, centre: [number, number], axis: "x" | "z", tip: number, pitch = PITCH): V3[] {
  return Array.from({ length: n }, (_, i) => {
    const off = (i - (n - 1) / 2) * pitch;
    return axis === "x" ? ([centre[0] + off, tip, centre[1]] as V3) : ([centre[0], tip, centre[1] + off] as V3);
  });
}

function zip(ids: readonly string[], tips: V3[]): Record<string, V3> {
  return Object.fromEntries(ids.map((id, i) => [id, tips[i]]));
}

const ESP_Z0 = -1.55;
const espSide = (list: typeof ESP32_BOARD.left, x: number): [string, V3][] => list.map((p, i) => [p.id, [x, TIP, ESP_Z0 + i * PITCH]]);

/** World/model coordinates of every ESP32 DevKit header pin tip (`GND_L`, `GND_R`, `VIN`, `3V3`, `EN`, `GPIO*`). */
export const ESP32_PIN_TIPS: Record<string, V3> = Object.fromEntries([...espSide(ESP32_BOARD.left, -1.27), ...espSide(ESP32_BOARD.right, 1.27)]);

const SG_END = -4.45;
const SG_Z = [-0.254, 0, 0.254];
const RL_SCREW_Y = PCB_TOP + 0.95;

export const PART_GEOMETRY: Record<PartId, ModelGeometry> = {
  esp32: { anchors: ESP32_PIN_TIPS, pinSide: "-x", radius: 3.4, center: [0, 0.3, 0] },
  breadboard: { anchors: {}, pinSide: "+z", radius: 9.2, center: [0, 0.4, 0] },
  jumpers: { anchors: {}, pinSide: "+z", radius: 5.6, center: [-0.1, 1.45, 0] },
  "usb-cable": { anchors: {}, pinSide: "+z", radius: 7.4, center: [0.4, 0.4, 0.2] },
  hcsr04: { anchors: zip(["VCC", "TRIG", "ECHO", "GND"], rowOf(4, [0, 0.82], "x", TIP)), pinSide: "+z", radius: 3.1, center: [0, 0.5, 0] },
  "ir-obstacle": { anchors: zip(["VCC", "GND", "OUT"], rowOf(3, [-1.38, 0], "z", TIP)), pinSide: "-x", radius: 2.8, center: [0, 0.3, 0] },
  sg90: { anchors: { SIG: [SG_END, 0.32, SG_Z[0]], VCC: [SG_END, 0.32, SG_Z[1]], GND: [SG_END, 0.32, SG_Z[2]] }, pinSide: "-x", radius: 3.8, center: [-1.3, 1.1, 0] },
  buzzer: { anchors: { POS: [-0.38, 0.16, 0], NEG: [0.38, 0.42, 0] }, pinSide: "+z", radius: 1.8, center: [0, 1.0, 0] },
  rc522: { anchors: zip(["SDA", "SCK", "MOSI", "MISO", "IRQ", "GND", "RST", "3V3"], rowOf(8, [0, 2.7], "x", TIP)), pinSide: "+z", radius: 4.0, center: [0, 0.3, 0] },
  keypad4x4: { anchors: zip(["R1", "R2", "R3", "R4", "C1", "C2", "C3", "C4"], rowOf(8, [0, 6.15], "x", 0.6)), pinSide: "+z", radius: 6.4, center: [0, 0.3, 1.4] },
  pir: { anchors: zip(["VCC", "OUT", "GND"], rowOf(3, [0, 1.05], "x", TIP)), pinSide: "+z", radius: 2.6, center: [0, 0.6, 0] },
  dht11: { anchors: zip(["VCC", "DATA", "GND"], rowOf(3, [0, 0.8], "x", TIP)), pinSide: "+z", radius: 2.2, center: [0, 1.0, 0] },
  ldr: { anchors: zip(["VCC", "GND", "DO", "AO"], rowOf(4, [1.45, 0], "z", TIP)), pinSide: "+x", radius: 2.5, center: [0, 0.3, 0] },
  mq2: { anchors: zip(["VCC", "GND", "DO", "AO"], rowOf(4, [-1.55, 0], "z", TIP)), pinSide: "-x", radius: 2.7, center: [0, 0.5, 0] },
  relay: {
    anchors: {
      ...zip(["VCC", "GND", "IN"], rowOf(3, [2.1, 0], "z", TIP)),
      NO: [-2.0, RL_SCREW_Y, -0.62],
      COM: [-2.0, RL_SCREW_Y, 0],
      NC: [-2.0, RL_SCREW_Y, 0.62],
    },
    pinSide: "+x",
    radius: 3.4,
    center: [0, 0.5, 0],
  },
  oled: { anchors: zip(["GND", "VCC", "SCL", "SDA"], rowOf(4, [0, -1.2], "x", TIP)), pinSide: "-z", radius: 2.4, center: [0, 0.2, 0] },
  "storage-box": { anchors: {}, pinSide: "+z", radius: 6.0, center: [0, 2.2, 0] },
  "basic-kit": { anchors: {}, pinSide: "+z", radius: 4.6, center: [0, 0.5, 0] },
  multimeter: { anchors: {}, pinSide: "+z", radius: 10.0, center: [2.5, 1.4, 1.0] },
};

/** Angle around Y that turns a part so its `pinSide` faces `-X` (towards the center ESP32 from the +X flank). */
export const WIRING_TURN: Record<PinSide, number> = { "+z": -Math.PI / 2, "-z": Math.PI / 2, "+x": Math.PI, "-x": 0 };
