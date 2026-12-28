// Plain-English "Simple" versions of `what`, `why`, and `how` for all 19 part guides.
// Default guide view shows the existing "Technical" copy; students can toggle to Simple on device.
// Every entry carries `reviewed: false` for mentor verification in docs/REVIEW.md.
import type { PartId } from "./part-types";

export interface SimpleGuide {
  what: string;
  why: string;
  comparison: string;
  how: readonly string[];
  reviewed: false;
}

export const SIMPLE_GUIDES: Record<PartId, SimpleGuide> = {
  esp32: {
    what: "A small computer chip on a board that reads sensors, controls lights or motors, and connects to Wi-Fi and Bluetooth.",
    why: "It acts as the brain of your project so your circuit can make decisions on its own.",
    comparison: "Think of it like a tiny calculator with built-in Wi-Fi and 25+ switches it can turn on or off.",
    how: [
      "Plug it into your laptop with a USB data cable.",
      "Pick 'ESP32 Dev Module' in Arduino IDE and choose the port.",
      "Upload a small test program and watch messages in Serial Monitor.",
    ],
    reviewed: false,
  },
  breadboard: {
    what: "A plastic board with rows of tiny holes joined underneath by hidden metal strips.",
    why: "It lets you snap parts and wires together safely without soldering or melting anything.",
    comparison: "Like LEGO bricks that carry electricity along hidden tracks.",
    how: [
      "Push the ESP32 across the middle groove so opposite pins do not touch.",
      "Use the red side strip for power (+) and blue side strip for ground (-).",
      "Connect parts using short jumper wires into matching 5-hole rows.",
    ],
    reviewed: false,
  },
  jumpers: {
    what: "Short flexible wires with metal tips or sockets at each end.",
    why: "They link holes on the breadboard to pins on sensors and your ESP32.",
    comparison: "Like extension cords shrunk down for low-voltage desk circuits.",
    how: [
      "Use red for power, black for ground, and other colours for signals.",
      "Push wires in by holding the plastic tip so they do not bend.",
      "Swap out any wire that feels loose or fails a beep test.",
    ],
    reviewed: false,
  },
  "usb-cable": {
    what: "The cable that gives your ESP32 power and carries your code from the laptop.",
    why: "Some cheap cables only charge phones and cannot send code at all.",
    comparison: "Like a road with two lanes: one lane carries power, the other carries data.",
    how: [
      "Plug the cable into your laptop and the ESP32 micro-USB socket.",
      "Check that the red power light turns on AND a new port appears.",
      "If no port shows up, try another cable that transfers phone photos.",
    ],
    reviewed: false,
  },
  hcsr04: {
    what: "A sensor with two metal eyes that bounces high-pitched sound off objects to measure distance.",
    why: "It lets your build detect how far away a person, wall, or water surface is without touching it.",
    comparison: "Works like a bat or dolphin listening for its own echo.",
    how: [
      "Power it with 5 V (VIN) and connect GND.",
      "Protect the Echo pin with two resistors (a voltage divider) before connecting it to the ESP32.",
      "Send a tiny trigger pulse and measure how long the echo takes to come back.",
    ],
    reviewed: false,
  },
  "ir-obstacle": {
    what: "A small board that shines invisible infrared light forward and watches if it bounces back.",
    why: "Great for short-range counting, hand triggers, or spotting when a door closes.",
    comparison: "Like a TV remote flashlight paired with a tiny eye right beside it.",
    how: [
      "Connect VCC to 3.3 V, GND to GND, and OUT to a GPIO pin.",
      "Hold an object in front of the two LEDs at your target distance.",
      "Turn the blue screw gently until the indicator LED turns on right at that spot.",
    ],
    reviewed: false,
  },
  sg90: {
    what: "A tiny blue motor that turns to an exact angle between 0° and 180° and holds it.",
    why: "Lets you swing a small gate, lock latch, or pointer arm cleanly.",
    comparison: "Like a clock hand you can tell to point straight to 3 o'clock or 6 o'clock.",
    how: [
      "Brown goes to GND, red goes to 5 V (VIN), orange goes to a signal pin.",
      "Do not force the plastic horn by hand or it can strip the tiny gears.",
      "Send angle commands smoothly with small pauses.",
    ],
    reviewed: false,
  },
  buzzer: {
    what: "A small round speaker that makes a loud beep when you turn its pin on.",
    why: "Gives instant sound alerts even when nobody is looking at a phone or screen.",
    comparison: "Like a tiny microwave finish beep on your breadboard.",
    how: [
      "Connect the '+' (longer) leg to a GPIO pin and '-' leg to GND.",
      "Use simple HIGH/LOW pulses for an active buzzer, or tone() for a passive one.",
      "Use short beep patterns so alerts are easy to tell apart.",
    ],
    reviewed: false,
  },
  rc522: {
    what: "A flat blue card reader that reads unique ID numbers from tap cards and key fobs.",
    why: "Used for access locks, check-in desks, or identifying tagged items.",
    comparison: "Like a metro-card tap pad shrunk down for your kit.",
    how: [
      "Connect it strictly to 3.3 V (never 5 V VIN).",
      "Plug in the SPI pins carefully (SCK, MISO, MOSI, SDA, RST).",
      "Tap a card and copy its printed hex ID into your allowed list.",
    ],
    reviewed: false,
  },
  keypad4x4: {
    what: "A grid of 16 numbered and lettered buttons wired as 4 rows and 4 columns.",
    why: "Lets someone type a PIN code or pick a menu option without a laptop.",
    comparison: "Like the number pad on a locker or ATM.",
    how: [
      "Connect the 8 flat header pins to safe input/output GPIOs (avoid pins 34–39).",
      "Load the Keypad library and check which pin order matches your board.",
      "Print each pressed key to Serial Monitor first to verify every row and column.",
    ],
    reviewed: false,
  },
  pir: {
    what: "A sensor under a white dome that notices moving body heat across a room.",
    why: "Wakes up lights, alarms, or displays only when someone walks by.",
    comparison: "Like the motion sensor light in a stairwell.",
    how: [
      "Power with 5 V (VIN) or 3.3 V per your board label, plus GND and OUT.",
      "Wait 30–60 seconds after plugging in so it settles to the room heat.",
      "Walk sideways in front of the dome to test triggers.",
    ],
    reviewed: false,
  },
  dht11: {
    what: "A small blue box sensor that measures room temperature and air humidity.",
    why: "Tracks comfort, storage conditions, or fan triggers easily.",
    comparison: "Like a simple digital weather thermometer built onto three pins.",
    how: [
      "Connect VCC to 3.3 V, GND to GND, and DATA to a safe GPIO.",
      "Read it at most once every 2 seconds — reading faster gives errors.",
      "Always check for failed readings (NaN) before showing a number.",
    ],
    reviewed: false,
  },
  ldr: {
    what: "A light-sensitive disc whose electrical resistance changes with brightness.",
    why: "Lets your circuit turn lights on at dusk or notice when a box lid opens.",
    comparison: "Like automatic phone screen brightness, but with one simple reading.",
    how: [
      "Wire VCC to 3.3 V, GND to GND, and AO to an ADC1 pin (like GPIO32 or 34).",
      "Print the reading in bright light and covered by your hand.",
      "Pick a threshold halfway between the two values.",
    ],
    reviewed: false,
  },
  mq2: {
    what: "A metal mesh gas sensor that warms up inside to detect smoke or flammable gas.",
    why: "Demonstrates kitchen, lab, or mine safety alerts.",
    comparison: "Like an electronic nose that gets excited when smoke floats by.",
    how: [
      "Power it from 5 V (VIN) and let it warm up for a few minutes.",
      "Use a two-resistor divider on AO/DO so 5 V never hits the 3.3 V ESP32 pin.",
      "Test safely with blown-out incense smoke — never an open flame.",
    ],
    reviewed: false,
  },
  relay: {
    what: "An electrically controlled switch that lets a tiny ESP32 signal flip another low-voltage circuit.",
    why: "Controls small 5 V fans or lamps that need more current than a GPIO pin can give.",
    comparison: "Like a tiny robot finger flipping a clicky wall switch safely at low voltage.",
    how: [
      "Power the control side with 5 V (VIN), GND, and IN on a safe GPIO.",
      "Test the click sound first with nothing wired to the screw terminals.",
      "Keep all workshop builds strictly low voltage — never wire mains AC power.",
    ],
    reviewed: false,
  },
  oled: {
    what: "A tiny bright screen that shows text, live readings, and status icons with only two data wires.",
    why: "Makes your project work stand-alone without staying plugged into a laptop.",
    comparison: "Like a tiny smartwatch display you control from code.",
    how: [
      "Wire VCC to 3.3 V, GND to GND, SDA to GPIO21, and SCL to GPIO22.",
      "Run the I2C address finder if the screen stays blank (usually 0x3C).",
      "Clear the buffer before redrawing new numbers so text stays sharp.",
    ],
    reviewed: false,
  },
  "storage-box": {
    what: "The plastic organiser box that holds your team's entire kit safely.",
    why: "Keeps loose wires, tiny resistors, and fragile screens from getting bent or lost.",
    comparison: "Like a pencil box built for circuit parts.",
    how: [
      "Count every part against your kit sheet when collecting and returning.",
      "Keep delicate screens and boards separate from loose metal pins.",
      "Pack your tools cleanly before moving to the Demo Day table.",
    ],
    reviewed: false,
  },
  "basic-kit": {
    what: "Your pack of resistors, LEDs, and push buttons for building simple indicators and dividers.",
    why: "LEDs need resistors to survive, and buttons let you test inputs cleanly.",
    comparison: "Like nuts, bolts, and washers — the basic building blocks of every circuit.",
    how: [
      "Always pair an LED with a 220 Ω or 330 Ω resistor.",
      "Use 1 kΩ + 2 kΩ resistors to step a 5 V sensor signal down safely to ~3.3 V.",
      "Wire the long LED leg toward the GPIO pin and short leg toward GND.",
    ],
    reviewed: false,
  },
  multimeter: {
    what: "A handheld tester that checks voltage, resistance, and whether two points are connected.",
    why: "Instead of guessing why a circuit fails, it shows you the real electrical number.",
    comparison: "Like a doctor's stethoscope for wires and power rails.",
    how: [
      "Plug black probe into COM and red probe into VΩmA.",
      "Use DC Voltage (20 V) while USB is plugged in to check 3.3 V and 5 V rails.",
      "Unplug USB before using continuity (beep) mode to test broken wires.",
    ],
    reviewed: false,
  },
};
