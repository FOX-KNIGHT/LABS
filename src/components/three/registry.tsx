"use client";

import { memo, type ComponentType } from "react";
import type { PartId } from "@/content/part-types";
import { Esp32Model, ESP32_ANCHORS } from "./esp32";
import {
  BreadboardModel, BuzzerModel, BUZZER_ANCHORS, Dht11Model, DHT11_ANCHORS, Hcsr04Model, HCSR04_ANCHORS, IrModel, IR_ANCHORS, KeypadModel, KEYPAD_ANCHORS,
  LdrModel, LDR_ANCHORS, Mq2Model, MQ2_ANCHORS, OledModel, OLED_ANCHORS, PirModel, PIR_ANCHORS, Rc522Model, RC522_ANCHORS, RelayModel, RELAY_ANCHORS, Sg90Model, SG90_ANCHORS,
} from "./modules";
import { BasicKitModel, JumpersModel, MultimeterModel, StorageBoxModel, UsbCableModel } from "./objects";
import type { V3 } from "./primitives";

/** The side of the model where its pins are, so the wiring view can turn that side towards the ESP32. */
export type PinSide = "+x" | "-x" | "+z" | "-z";

export interface ModelDef {
  Model: ComponentType;
  /** pin id (see PART_PINS) to the tip of that pin, in model space */
  anchors: Record<string, V3>;
  pinSide: PinSide;
  /** radius of a sphere that holds the model, centred on `center` */
  radius: number;
  center: V3;
}

const keep = <T extends ComponentType>(c: T): T => memo(c) as unknown as T;

export const MODELS: Record<PartId, ModelDef> = {
  esp32: { Model: keep(Esp32Model), anchors: ESP32_ANCHORS, pinSide: "-x", radius: 3.4, center: [0, 0.3, 0] },
  breadboard: { Model: keep(BreadboardModel), anchors: {}, pinSide: "+z", radius: 9.2, center: [0, 0.4, 0] },
  jumpers: { Model: keep(JumpersModel), anchors: {}, pinSide: "+z", radius: 5.6, center: [-0.1, 1.45, 0] },
  "usb-cable": { Model: keep(UsbCableModel), anchors: {}, pinSide: "+z", radius: 7.4, center: [0.4, 0.4, 0.2] },
  hcsr04: { Model: keep(Hcsr04Model), anchors: HCSR04_ANCHORS, pinSide: "+z", radius: 3.1, center: [0, 0.5, 0] },
  "ir-obstacle": { Model: keep(IrModel), anchors: IR_ANCHORS, pinSide: "-x", radius: 2.8, center: [0, 0.3, 0] },
  sg90: { Model: keep(Sg90Model), anchors: SG90_ANCHORS, pinSide: "-x", radius: 3.8, center: [-1.3, 1.1, 0] },
  buzzer: { Model: keep(BuzzerModel), anchors: BUZZER_ANCHORS, pinSide: "+z", radius: 1.8, center: [0, 1.0, 0] },
  rc522: { Model: keep(Rc522Model), anchors: RC522_ANCHORS, pinSide: "+z", radius: 4.0, center: [0, 0.3, 0] },
  keypad4x4: { Model: keep(KeypadModel), anchors: KEYPAD_ANCHORS, pinSide: "+z", radius: 6.4, center: [0, 0.3, 1.4] },
  pir: { Model: keep(PirModel), anchors: PIR_ANCHORS, pinSide: "+z", radius: 2.6, center: [0, 0.6, 0] },
  dht11: { Model: keep(Dht11Model), anchors: DHT11_ANCHORS, pinSide: "+z", radius: 2.2, center: [0, 1.0, 0] },
  ldr: { Model: keep(LdrModel), anchors: LDR_ANCHORS, pinSide: "+x", radius: 2.5, center: [0, 0.3, 0] },
  mq2: { Model: keep(Mq2Model), anchors: MQ2_ANCHORS, pinSide: "-x", radius: 2.7, center: [0, 0.5, 0] },
  relay: { Model: keep(RelayModel), anchors: RELAY_ANCHORS, pinSide: "+x", radius: 3.4, center: [0, 0.5, 0] },
  oled: { Model: keep(OledModel), anchors: OLED_ANCHORS, pinSide: "-z", radius: 2.4, center: [0, 0.2, 0] },
  "storage-box": { Model: keep(StorageBoxModel), anchors: {}, pinSide: "+z", radius: 6.0, center: [0, 2.2, 0] },
  "basic-kit": { Model: keep(BasicKitModel), anchors: {}, pinSide: "+z", radius: 4.6, center: [0, 0.5, 0] },
  multimeter: { Model: keep(MultimeterModel), anchors: {}, pinSide: "+z", radius: 10.0, center: [2.5, 1.4, 1.0] },
};

/** Angle about the Y axis that turns a model so its pin side faces -X (towards the ESP32 in the wiring view). */
export const WIRING_TURN: Record<PinSide, number> = { "+z": -Math.PI / 2, "-z": Math.PI / 2, "+x": Math.PI, "-x": 0 };
