// The parts of each model that a student can point at: what the feature is and why it matters.
// Positions are in the part's own space (centimetres, Y up, the same space as the model and its pin anchors).
// Pins are not listed here. They already have their own markers, and their guide text lives with the pin table.

import type { PartId } from "@/content/part-types";
import type { V3 } from "./primitives";

export interface Hotspot {
  /** unique within the part */
  id: string;
  /** a few words, for the list and the tooltip */
  label: string;
  /** one to three plain sentences: what this feature is, and why it matters */
  text: string;
  /** a point on the feature */
  pos: V3;
  /** the way the feature faces. Its dot fades when this points away from the camera. Straight up when left out. */
  n?: V3;
  /** how close the camera comes when the feature is picked, as a share of the usual distance */
  zoom?: number;
  /** "warn" marks something that can hurt the part or the person. It is drawn in amber. */
  tone?: "info" | "warn";
}

const UP: V3 = [0, 1, 0];
const FRONT: V3 = [0, 0, 1];
const LEFT: V3 = [-1, 0, 0];
const RIGHT: V3 = [1, 0, 0];

export const HOTSPOTS: Record<PartId, readonly Hotspot[]> = {
  esp32: [
    { id: "module", label: "ESP32 module", text: "The brain of the board. Two processor cores, the Wi-Fi and Bluetooth radio and the flash memory all sit under this metal shield.", pos: [0, 0.46, -0.95], zoom: 0.7 },
    { id: "antenna", label: "Antenna", text: "The printed zig-zag is the Wi-Fi and Bluetooth antenna. Keep metal and your hand away from this end so the signal stays strong.", pos: [0, 0.25, -2.225], zoom: 0.7 },
    { id: "usb", label: "Micro-USB socket", text: "Power and programming come in here. Use a data cable: a charge-only cable powers the board, but the computer never sees it.", pos: [0, 0.32, 2.8], n: FRONT, zoom: 0.7 },
    { id: "serial", label: "USB-to-serial chip", text: "Turns the USB signal into the serial signal the ESP32 understands. If the computer cannot see the board, this chip's driver is usually what is missing.", pos: [0, 0.31, 1.15], zoom: 0.6 },
    { id: "en", label: "EN button (reset)", text: "Press it to restart your program. Nothing is erased.", pos: [-0.7, 0.46, 2.2], zoom: 0.55 },
    { id: "boot", label: "BOOT button", text: "If an upload cannot start and the IDE keeps saying Connecting, hold this button until the upload begins, then let go.", pos: [0.7, 0.46, 2.2], zoom: 0.55 },
    { id: "led", label: "On-board LED", text: "On most DevKit boards the blue LED is wired to GPIO 2, so a blink program works with nothing connected.", pos: [-0.55, 0.23, 0.55], zoom: 0.55 },
    { id: "left", label: "Left pin row", text: "15 pins: EN, the input-only pins VP, VN, D34 and D35, a block of GPIO pins, then GND and VIN (5 V).", pos: [-1.27, 0.64, -0.2], n: LEFT, zoom: 0.8 },
    { id: "right", label: "Right pin row", text: "15 pins: D23, D22, TX0 and RX0, then D21 down to D15, GND and 3V3. Leave TX0 and RX0 alone, because the USB connection uses them.", pos: [1.27, 0.64, -0.2], n: RIGHT, zoom: 0.8 },
  ],

  breadboard: [
    { id: "rails", label: "Power rails", text: "The long lines of holes along each edge are joined end to end. Red marks plus and blue marks minus. Put power on one and GND on the other, then share them with the parts.", pos: [-3.2, 0.87, -2.1], zoom: 0.75 },
    { id: "strips", label: "Terminal strips", text: "Each column of five holes is joined underneath. Two things pushed into the same column are connected.", pos: [-4.0, 0.87, -1.0], zoom: 0.75 },
    { id: "channel", label: "Centre channel", text: "The gap splits the board into two halves that are not joined. A chip with two rows of legs straddles it, so every leg gets its own column.", pos: [3.0, 0.62, 0], zoom: 0.75 },
    { id: "holes", label: "Holes", text: "Push in thin wires and component legs only. Thick pins stretch the holes, and the contacts go loose.", pos: [0.6, 0.87, 1.0], zoom: 0.75 },
  ],

  jumpers: [
    { id: "pin", label: "Pin end", text: "The stiff metal pin goes into a breadboard hole or onto a header pin. Push it straight in and do not twist it.", pos: [-4.0, 0.33, 0], zoom: 0.7 },
    { id: "colours", label: "Wire colours", text: "The colour does not change how a wire works. Pick a habit and keep to it: red for power, black or brown for ground, other colours for signals.", pos: [-0.1, 2.55, 0.12], zoom: 0.8 },
    { id: "pull", label: "Pulling a wire out", text: "Pull on the plastic end, never on the wire. Pulling the wire tears the joint inside the plug.", pos: [-4.0, 1.1, 0], zoom: 0.8 },
  ],

  "usb-cable": [
    { id: "micro", label: "Micro-USB plug", text: "This small end goes into the ESP32. It fits only one way round, so if it resists, flip it instead of pushing.", pos: [-4.3, 0.36, 1.9], zoom: 0.7 },
    { id: "usba", label: "USB-A plug", text: "This end goes into your laptop. A phone charger also works when you only need power.", pos: [4.6, 0.5, 0.95], zoom: 0.7 },
    { id: "data", label: "Data cable, not charge-only", text: "Some cables carry power only. The upload then fails and no port appears. If the board is not found, swap the cable before anything else.", pos: [-0.9, 0.36, -1.2], tone: "warn", zoom: 0.8 },
  ],

  hcsr04: [
    { id: "tx", label: "Transmitter (T)", text: "This cylinder sends a burst of ultrasound, too high-pitched to hear, each time you pulse Trig.", pos: [-1.15, 1.36, -0.05], zoom: 0.7 },
    { id: "rx", label: "Receiver (R)", text: "This cylinder listens for the echo. The Echo pin stays HIGH for as long as the sound took to go out and come back.", pos: [1.15, 1.36, -0.05], zoom: 0.7 },
    { id: "chip", label: "Controller chip", text: "Does the timing. It fires the burst after Trig has been HIGH for 10 microseconds, then reports the echo time on the Echo pin.", pos: [0, 0.3, 0.12], zoom: 0.55 },
    { id: "crystal", label: "Crystal", text: "Keeps the sensor's clock steady, so the timing, and with it the distance, stays accurate.", pos: [0, 0.5, -0.55], zoom: 0.55 },
  ],

  "ir-obstacle": [
    { id: "emitter", label: "Emitter (clear LED)", text: "Sends out invisible infrared light, all the time.", pos: [1.8, 0.46, -0.38], n: RIGHT, zoom: 0.65 },
    { id: "receiver", label: "Receiver (dark LED)", text: "Watches for that light bouncing back off something in front of the sensor. Pale surfaces bounce it well. Black and shiny things bounce it badly, so they are seen late or not at all.", pos: [1.8, 0.46, 0.38], n: RIGHT, zoom: 0.65 },
    { id: "pot", label: "Sensitivity screw", text: "Turn it with a small screwdriver to set how far away an object is noticed. Turn slowly and watch the LED.", pos: [0.05, 0.76, 0.05], zoom: 0.6 },
    { id: "chip", label: "Comparator chip", text: "Compares the receiver's signal with the sensitivity setting and gives the ESP32 a clean HIGH or LOW.", pos: [-0.68, 0.32, 0.4], zoom: 0.55 },
    { id: "leds", label: "Two indicator LEDs", text: "One shows that the board has power. The other lights when something is detected, even before you wire the OUT pin.", pos: [-0.52, 0.32, -0.45], zoom: 0.55 },
  ],

  sg90: [
    { id: "horn", label: "Horn (the arm)", text: "The arm that turns to the angle you ask for, from 0 to 180 degrees. Run a test that centres the servo at 90 degrees before you fit the horn.", pos: [-0.1, 2.76, 0], zoom: 0.75 },
    { id: "gears", label: "Motor and gears", text: "A small motor and plastic gears sit inside the blue case. Do not twist the horn by hand or force it past its stop, because the gears strip.", pos: [0, 1.0, 0.62], n: FRONT, tone: "warn", zoom: 0.75 },
    { id: "ear", label: "Mounting ear", text: "Screw or tie the servo down here. A servo that can move shakes itself loose as soon as it turns.", pos: [-1.4, 1.68, 0], zoom: 0.6 },
    { id: "lead", label: "Three-wire lead", text: "Orange is the signal, red is power (5 V) and brown is ground. The colours always follow this pattern.", pos: [-2.5, 0.4, 0], zoom: 0.7 },
  ],

  buzzer: [
    { id: "body", label: "Buzzer body", text: "An active buzzer has its own tone generator inside. Give it power and it beeps at one fixed pitch. For different pitches you need a passive buzzer.", pos: [0, 1.5, 0.64], n: FRONT, zoom: 0.6 },
    { id: "hole", label: "Sound opening", text: "The sound comes out of this hole. Peel off the sticker if there is one, and do not block it.", pos: [0, 1.87, 0], zoom: 0.55 },
    { id: "plus", label: "Plus mark and long leg", text: "The leg under the + mark is the positive one, and it is also the longer leg. Wire it to the signal pin and the short leg to GND.", pos: [-0.43, 1.87, 0], zoom: 0.55 },
  ],

  rc522: [
    { id: "coil", label: "Antenna coil", text: "The printed square is the antenna. Hold a tag flat and close, about 3 cm from this side, to read it.", pos: [0, 0.2, -1.2], zoom: 0.8 },
    { id: "chip", label: "MFRC522 chip", text: "The reader chip. It talks to the ESP32 over SPI, using the SCK, MOSI, MISO and SDA (select) pins.", pos: [0.55, 0.3, 1.6], zoom: 0.6 },
    { id: "crystal", label: "Crystal", text: "Sets the 13.56 MHz radio frequency that powers the tag and carries the data back and forth.", pos: [-0.75, 0.5, 1.6], zoom: 0.55 },
    { id: "header", label: "8-pin header", text: "SDA, SCK, MOSI, MISO, IRQ, GND, RST and 3.3V, in that order. Power it from 3V3 only: 5 V can destroy this board.", pos: [0, 0.74, 2.7], tone: "warn", zoom: 0.75 },
  ],

  keypad4x4: [
    { id: "keys", label: "16 keys", text: "A grid of 4 rows and 4 columns. Pressing a key joins one row wire to one column wire.", pos: [-0.84, 0.42, -0.84], zoom: 0.85 },
    { id: "abcd", label: "A to D keys", text: "The fourth column carries the letters A to D. They are ordinary keys, handy for menu choices or for enter and clear.", pos: [2.5, 0.42, -2.5], zoom: 0.7 },
    { id: "tail", label: "Ribbon tail", text: "A flat ribbon joins the keys to the pins. Do not fold it sharply, or the printed lines crack.", pos: [0, 0.15, 4.6], zoom: 0.75 },
    { id: "header", label: "8 pins", text: "Four row pins, then four column pins. Your code finds the pressed key by checking which row and which column meet.", pos: [0, 0.74, 6.15], zoom: 0.75 },
  ],

  pir: [
    { id: "lens", label: "Dome lens", text: "A Fresnel lens. It gathers the invisible heat (infrared) that people and animals give off and focuses it on the sensor underneath. Give it 30 to 60 seconds to settle after power-on.", pos: [0, 1.4, -0.35], zoom: 0.75 },
    { id: "screws", label: "Two adjustment screws", text: "One sets how far the sensor sees. The other sets how long OUT stays HIGH after it sees movement. Read the tiny print on your board to tell them apart.", pos: [-1.2, 0.77, 0.85], zoom: 0.6 },
  ],

  dht11: [
    { id: "case", label: "Sensor case", text: "The blue case holds a humidity sensor and a thermistor behind the grille. Air must reach the grille, so keep it away from heat sources.", pos: [0, 1.4, -0.12], n: FRONT, zoom: 0.7 },
    { id: "resistor", label: "Pull-up resistor", text: "This 3-pin module already carries the resistor the DATA line needs, so you do not add your own.", pos: [0.62, 0.22, 0.42], zoom: 0.55 },
    { id: "led", label: "Power LED", text: "Lit when the module has power. If it stays dark, check VCC and GND first.", pos: [-0.62, 0.3, 0.42], zoom: 0.55 },
  ],

  ldr: [
    { id: "eye", label: "Light-dependent resistor", text: "The squiggly track is a photoresistor. The brighter the light, the lower its resistance, and the module turns that into a voltage you can read.", pos: [-1.2, 0.8, 0], zoom: 0.65 },
    { id: "pot", label: "Threshold screw", text: "Sets the light level at which DO flips between HIGH and LOW. AO is not affected, because it follows the light smoothly.", pos: [-0.35, 0.77, 0], zoom: 0.6 },
    { id: "chip", label: "Comparator chip", text: "Compares the light level with the threshold and drives the DO pin.", pos: [0.4, 0.32, -0.35], zoom: 0.55 },
    { id: "led", label: "Output LED", text: "Shows the state of DO. Turn the screw and watch it change to set the threshold.", pos: [0.4, 0.3, 0.45], zoom: 0.55 },
  ],

  mq2: [
    { id: "head", label: "Sensor head", text: "The steel mesh covers a small heater. It gets hot, so do not touch it, and give it a minute or two to warm up. It senses smoke and gas, but it is not a certified alarm.", pos: [-0.15, 1.36, 0], tone: "warn", zoom: 0.7 },
    { id: "pot", label: "Threshold screw", text: "Sets the gas level at which DO switches. AO reports the level continuously.", pos: [0.98, 0.77, -0.5], zoom: 0.6 },
    { id: "chip", label: "Comparator chip", text: "Compares the gas level with the threshold. It works the same way as on the LDR module.", pos: [1.0, 0.32, 0.5], zoom: 0.55 },
  ],

  relay: [
    { id: "coil", label: "The relay", text: "Inside, a small electromagnet pulls a metal switch across. You hear a click each time it moves.", pos: [0.1, 1.74, 0], zoom: 0.7 },
    { id: "terminals", label: "Screw terminals (load side)", text: "COM, NO and NC are the switch itself. They never connect to the ESP32. In this lab use them with low-voltage parts only, never with mains.", pos: [-2.56, 0.65, 0], n: LEFT, tone: "warn", zoom: 0.7 },
    { id: "driver", label: "Optocoupler and driver", text: "A GPIO pin cannot power a relay coil by itself. The small four-legged chip passes the signal from IN with a flash of light, and a transistor beside it switches the larger coil current.", pos: [1.45, 0.4, -0.8], zoom: 0.55 },
    { id: "led", label: "Status LED", text: "Lights when the relay is switched on. Many modules switch on when IN goes LOW, so your code may look the wrong way round.", pos: [1.15, 0.3, 0.8], zoom: 0.55 },
  ],

  oled: [
    { id: "screen", label: "128 × 64 screen", text: "Every pixel makes its own light, so there is no backlight. It shows text, numbers and small pictures over I2C, usually at address 0x3C. Do not press on the glass.", pos: [0, 0.32, 0.25], zoom: 0.8 },
    { id: "header", label: "4-pin header", text: "On this board the order is GND, VCC, SCL, SDA, but some boards swap GND and VCC. Read the print on your board before you wire it.", pos: [0, 0.74, -1.2], tone: "warn", zoom: 0.8 },
  ],

  "storage-box": [
    { id: "lid", label: "Lid", text: "Keep the lid closed when you leave the bench. Dust, drinks and sleeves are the biggest enemies of small parts.", pos: [0, 4.62, 0], zoom: 0.85 },
    { id: "latches", label: "Latches", text: "Click both latches shut before you pick the box up, or the parts end up on the floor.", pos: [2.2, 3.9, 3.3], n: FRONT, zoom: 0.8 },
    { id: "inside", label: "The kit inside", text: "Put each kind of part back in its own place and tick it off the kit list when you return it. The lab volunteers check the box against that list.", pos: [-2.85, 0.55, 0.2], zoom: 0.85 },
  ],

  "basic-kit": [
    { id: "resistors", label: "Resistors", text: "The coloured bands give the value. The first two bands are digits and the third is the number of zeros: brown, black, red is 1, 0 and two zeros, so 1000 ohms (1 kΩ).", pos: [-1.2, 0.44, -1.45], zoom: 0.7 },
    { id: "leds", label: "LEDs", text: "The longer leg is positive. An LED always needs a resistor in series with it, or it burns out.", pos: [-1.4, 1.2, 0.2], zoom: 0.6 },
    { id: "buttons", label: "Push buttons", text: "A press joins the legs on opposite sides. Wire one leg to a GPIO pin and the other to GND, then use INPUT_PULLUP in the code.", pos: [1.6, 0.66, 0.2], zoom: 0.6 },
  ],

  multimeter: [
    { id: "display", label: "Display", text: "Shows the reading. The unit is at the right of the digits: V, mV, Ω or A.", pos: [0, 2.42, -4.4], zoom: 0.8 },
    { id: "dial", label: "Function dial", text: "Turn it to choose what to measure: DC volts, resistance (Ω) or continuity, the beep test. Start on a range higher than you expect.", pos: [0, 2.95, 0.9], zoom: 0.8 },
    { id: "jacks", label: "Probe sockets", text: "The black probe goes in COM and the red probe in the socket marked V Ω. Leave the 10 A socket alone for every job in this lab.", pos: [0, 2.4, 5.4], zoom: 0.8 },
    { id: "probes", label: "Probe tips", text: "Touch the tips to the two points you want to measure. In continuity mode a beep means the two points are joined.", pos: [11.5, 0.24, 3.6], zoom: 0.8 },
  ],
};

export const hotspotsFor = (id: PartId): readonly Hotspot[] => HOTSPOTS[id];
