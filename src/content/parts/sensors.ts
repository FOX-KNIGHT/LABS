import { PART_NAMES, PART_SHORT, type PartGuide } from "../part-types";
import { pg } from "../../lib/wiring/guide-helpers";
import { uses } from "./core";

// Pin plan used across the guides, so a track's parts never fight over a pin:
// HC-SR04 25/26 (second one 27/14), IR 33 (second one 32), PIR 14, DHT11 27, LDR AO 35, MQ-2 AO 34.

export const hcsr04: PartGuide = {
  id: "hcsr04",
  name: PART_NAMES.hcsr04,
  short: PART_SHORT.hcsr04,
  aliases: ["ultrasonic", "hc sr04", "hcsr04", "distance sensor", "sonar", "range finder"],
  category: "sensor",
  tagline: "Measures distance with sound: send a ping, time the echo.",
  what: "The HC-SR04 has two silver cylinders that look like eyes. One sends a burst of ultrasonic sound you cannot hear and the other listens for the echo. The time between the ping and the echo tells you how far away an object is.",
  why: "It gives a real distance in centimetres, from about 2 cm to 4 m, which a simple IR sensor cannot. Tracks 1 and 2 use it to map obstacles and to confirm that a body crossed a doorway.",
  how: [
    "Switch the USB cable off, then press the sensor into the breadboard so its four pins sit in four different rows.",
    "Wire VCC to the VIN pin (the sensor needs 5 V) and GND to any GND pin.",
    "Wire TRIG to GPIO 25. The ESP32 sends the ping on this pin.",
    "Build the divider for ECHO: a 1 kΩ resistor from ECHO to GPIO 26, then a 2 kΩ resistor from GPIO 26 to GND. ECHO sends 5 V and the ESP32 pins cannot take 5 V.",
    "Upload the first sketch and open the Serial Monitor at 115200 baud.",
    "Hold a flat book 20 cm from the sensor and compare the reading with a ruler. Fix any constant error before you build on it.",
  ],
  tryThis: [
    { title: "Ruler test", task: "Measure a flat wall at 10, 20, 50 and 100 cm. Write down the error each time." },
    { title: "Median filter", task: "Take 5 readings, sort them and print the middle one. Compare the jumpy raw values with the filtered value." },
    { title: "Closer means faster", task: "Beep faster as the object gets closer: slow beeps at 100 cm and fast beeps at 10 cm." },
  ],
  specs: [
    { label: "Supply", value: "5 V, about 15 mA" },
    { label: "Range", value: "2 cm to about 400 cm" },
    { label: "Accuracy", value: "About 3 mm on a flat, hard surface" },
    { label: "Beam", value: "About 15 degrees wide" },
    { label: "Trigger", value: "A 10 microsecond HIGH pulse on TRIG" },
    { label: "ECHO signal", value: "5 V pulse, so it needs a divider for the ESP32" },
    { label: "Weak with", value: "Soft cloth, foam and surfaces tilted away from the sensor" },
  ],
  pins: [
    pg("hcsr04", "VCC", "power-5v", "Power for the sensor.", "VIN (5 V from USB)", "The sensor needs 5 V. On 3V3 it often reads nothing."),
    pg("hcsr04", "TRIG", "gpio-out", "The ESP32 sends a 10 microsecond pulse here to start one ping.", "Any output GPIO, for example GPIO 25"),
    pg("hcsr04", "ECHO", "gpio-in-5v", "The sensor holds this pin HIGH for as long as the echo takes to come back.", "A GPIO such as GPIO 26, through a divider (1 kΩ in series, then 2 kΩ to GND)", "This is a 5 V signal. Never wire it straight to the ESP32."),
    pg("hcsr04", "GND", "ground", "Ground, the return path for the current.", "Any GND pin"),
  ],
  wiringOptions: [
    {
      id: "echoDivider",
      label: "I built a divider on ECHO",
      help: "1 kΩ from ECHO to the GPIO, then 2 kΩ from that GPIO to GND. With no 2 kΩ resistor, put two 1 kΩ resistors in series.",
    },
  ],
  wiring: [
    {
      id: "one-sensor",
      title: "One sensor with a divider on ECHO",
      connections: { VCC: "VIN", TRIG: "GPIO25", ECHO: "GPIO26", GND: "GND" },
      options: { echoDivider: true },
      extraParts: ["One 1 kΩ resistor", "One 2 kΩ resistor, or two 1 kΩ resistors in series"],
      notes: [
        "Divider: ECHO goes through the 1 kΩ resistor to GPIO 26. The 2 kΩ resistor joins GPIO 26 to GND. The GPIO then sees about 3.3 V.",
        "Measure both resistors with the multimeter before you build the divider.",
      ],
    },
    {
      id: "second-sensor",
      title: "Second sensor (Track 1)",
      connections: { VCC: "VIN", TRIG: "GPIO27", ECHO: "GPIO14", GND: "GND" },
      options: { echoDivider: true },
      extraParts: ["One 1 kΩ resistor", "One 2 kΩ resistor, or two 1 kΩ resistors in series"],
      notes: ["Use these pins for the second sensor so it never shares a pin with the first one.", "Fire the two sensors one after the other, about 60 ms apart, so the echoes do not mix."],
    },
  ],
  code: [
    {
      id: "distance",
      title: "Read the distance",
      filename: "hcsr04_distance.ino",
      libraries: [],
      code: `// Measure distance with the HC-SR04.
// TRIG is on GPIO 25. ECHO is on GPIO 26 through a 1k and 2k divider.
const int TRIG_PIN = 25;
const int ECHO_PIN = 26;

void setup() {
  Serial.begin(115200);
  pinMode(TRIG_PIN, OUTPUT);
  pinMode(ECHO_PIN, INPUT);
  digitalWrite(TRIG_PIN, LOW);
}

float readCm() {
  digitalWrite(TRIG_PIN, LOW);
  delayMicroseconds(2);
  digitalWrite(TRIG_PIN, HIGH);        // a 10 microsecond pulse starts one ping
  delayMicroseconds(10);
  digitalWrite(TRIG_PIN, LOW);
  unsigned long us = pulseIn(ECHO_PIN, HIGH, 30000);   // wait at most 30 ms
  if (us == 0) return -1;              // no echo came back
  return us * 0.0343 / 2.0;            // sound travels 0.0343 cm per microsecond, there and back
}

void loop() {
  float cm = readCm();
  if (cm < 0) {
    Serial.println("No echo");
  } else {
    Serial.print(cm, 1);
    Serial.println(" cm");
  }
  delay(100);
}
`,
      explain: [
        "A 10 microsecond HIGH pulse on TRIG makes the sensor send one ping.",
        "pulseIn measures how long ECHO stays HIGH. The 30000 is a time-out in microseconds.",
        "Sound travels 0.0343 cm per microsecond. The pulse covers the trip there and back, so we divide by 2.",
        "A result of -1 means no echo came back, for example when the object is too far or too soft.",
      ],
    },
    {
      id: "median",
      title: "Steady the reading with a median of 5",
      filename: "hcsr04_median.ino",
      libraries: [],
      code: `// Take 5 readings and keep the middle one. This removes sudden jumps.
const int TRIG_PIN = 25;
const int ECHO_PIN = 26;

void setup() {
  Serial.begin(115200);
  pinMode(TRIG_PIN, OUTPUT);
  pinMode(ECHO_PIN, INPUT);
}

float readCm() {
  digitalWrite(TRIG_PIN, LOW);
  delayMicroseconds(2);
  digitalWrite(TRIG_PIN, HIGH);
  delayMicroseconds(10);
  digitalWrite(TRIG_PIN, LOW);
  unsigned long us = pulseIn(ECHO_PIN, HIGH, 30000);
  if (us == 0) return 400;             // no echo: treat it as far away
  return us * 0.0343 / 2.0;
}

float medianOf5() {
  float v[5];
  for (int i = 0; i < 5; i++) {
    v[i] = readCm();
    delay(30);                         // let the echo die out between pings
  }
  for (int i = 0; i < 4; i++) {        // sort the five values, smallest first
    for (int j = i + 1; j < 5; j++) {
      if (v[j] < v[i]) {
        float t = v[i];
        v[i] = v[j];
        v[j] = t;
      }
    }
  }
  return v[2];                         // the middle value
}

void loop() {
  Serial.print(medianOf5(), 1);
  Serial.println(" cm");
}
`,
      explain: [
        "readCm is the same measurement as the first sketch.",
        "medianOf5 takes five readings, 30 ms apart, so one old echo cannot spoil the next ping.",
        "The two loops sort the five numbers. The middle number ignores one very high or very low reading.",
        "A reading of 400 cm is used when no echo comes back, so the median stays a sensible number.",
      ],
    },
  ],
  safety: [
    "Switch the USB cable off before you change a wire.",
    "Never wire ECHO straight to a GPIO. It sends 5 V and can damage the pin.",
    "Measure the resistors with the multimeter before you build the divider.",
    "Keep your fingers off the two silver cylinders. Dirt and grease change the readings.",
  ],
  mistakes: [
    { mistake: "ECHO wired straight to the ESP32 pin.", fix: "Build the divider: 1 kΩ from ECHO to the GPIO, then 2 kΩ from the GPIO to GND." },
    { mistake: "VCC on 3V3, so the readings are zero or random.", fix: "Move VCC to VIN. The sensor needs 5 V." },
    { mistake: "The reading is wrong on cloth, foam or a tilted surface.", fix: "Aim at a flat, hard surface. Soft and tilted things do not send the sound back." },
    { mistake: "Two sensors fired at the same moment give odd numbers.", fix: "Fire one, wait about 60 ms, then fire the other." },
    { mistake: "TRIG and ECHO swapped, so it always says no echo.", fix: "TRIG is the output of the ESP32. ECHO is the input." },
  ],
  usedIn: uses(
    [1, "Mounted on the servo, it sweeps left, centre and right to build a three-sector distance map. A second one, tilted upward, catches head-height obstacles."],
    [2, "Placed across the door width, it confirms that a body (not a bag or an arm) crossed the doorway."],
  ),
  recognitionHints:
    "A blue PCB about 45 x 20 mm with two large silver metal cylinders at the front that look like eyes, one marked T (transmitter) and one marked R (receiver). A small crystal and a chip sit on the back. Four header pins labelled VCC, Trig, Echo and GND. Easily confused with a PIR sensor (white dome) and the IR obstacle sensor (small board with a clear LED and a black LED).",
};

export const irObstacle: PartGuide = {
  id: "ir-obstacle",
  name: PART_NAMES["ir-obstacle"],
  short: PART_SHORT["ir-obstacle"],
  aliases: ["ir sensor", "infrared", "fc-51", "obstacle avoidance", "proximity", "ir obstacle"],
  category: "sensor",
  tagline: "A quick yes or no: is something right in front of the sensor?",
  what: "A small board with an infrared LED and a matching receiver. The LED sends out invisible light. When an object bounces the light back, the output pin goes LOW and a small LED on the board lights up. A blue screw sets how far the sensor sees.",
  why: "It answers fast and needs almost no code, for objects about 2 to 30 cm away. Track 1 uses one to find a missing floor, and Track 2 uses two across a doorway to find which way people walk.",
  how: [
    "Wire VCC to 3V3, GND to GND and OUT to GPIO 33. Use 3V3 so the OUT pin never goes above 3.3 V.",
    "Plug in the USB cable. A small power LED on the board should light.",
    "Hold your hand 5 cm in front of the two small LEDs at the front. A second LED on the board should light.",
    "Turn the blue screw with a small screwdriver until the sensor switches at the distance you want.",
    "Upload the first sketch. The Serial Monitor shows OBJECT when something is in front of the sensor.",
    "Test it in sunlight and under a lamp. If the LED stays on all the time, shade the sensor with a small tube of black card.",
  ],
  tryThis: [
    { title: "Find the range", task: "Set the screw so the sensor switches at about 10 cm. Measure the real range with a ruler using white paper, then a black object." },
    { title: "Count the passes", task: "Count how many times your hand passes in front of the sensor and print the total." },
    { title: "Which way?", task: "Put two sensors 15 cm apart. Print LEFT TO RIGHT or RIGHT TO LEFT, depending on which one sees you first." },
  ],
  specs: [
    { label: "Supply", value: "3.3 V to 5 V (use 3.3 V with the ESP32)" },
    { label: "Range", value: "About 2 to 30 cm, set with the screw" },
    { label: "Output", value: "LOW when an object is seen, HIGH when clear" },
    { label: "Beam", value: "About 35 degrees" },
    { label: "Weak with", value: "Black or shiny objects, glass and strong sunlight" },
  ],
  pins: [
    pg("ir-obstacle", "VCC", "power-3v3-or-5v", "Power for the sensor.", "3V3, so that OUT stays at 3.3 V", "On VIN the OUT pin would swing to 5 V."),
    pg("ir-obstacle", "GND", "ground", "Ground, the return path for the current.", "Any GND pin"),
    pg("ir-obstacle", "OUT", "gpio-in", "Goes LOW when an object is in front of the sensor.", "Any GPIO, for example GPIO 33", "It reads HIGH when nothing is there."),
  ],
  wiringOptions: [],
  wiring: [
    {
      id: "one-sensor",
      title: "One sensor on 3.3 V",
      connections: { VCC: "3V3", GND: "GND", OUT: "GPIO33" },
      notes: ["Power it from 3V3 so the signal never goes above 3.3 V.", "The LED on the board lights when the sensor sees something."],
    },
    {
      id: "second-sensor",
      title: "Second sensor (Tracks 1 and 2)",
      connections: { VCC: "3V3", GND: "GND", OUT: "GPIO32" },
      notes: ["Both sensors share the same 3V3 and GND pins. Only OUT needs its own GPIO."],
    },
  ],
  code: [
    {
      id: "detect",
      title: "Detect an object",
      filename: "ir_obstacle.ino",
      libraries: [],
      code: `// OUT is LOW when the beam bounces back from an object.
const int IR_PIN = 33;

void setup() {
  Serial.begin(115200);
  pinMode(IR_PIN, INPUT);
}

void loop() {
  bool seen = (digitalRead(IR_PIN) == LOW);
  Serial.println(seen ? "OBJECT" : "clear");
  delay(100);
}
`,
      explain: ["The module pulls OUT LOW when it sees something, so we test for LOW.", "digitalRead gives HIGH or LOW. The ? : line picks the word to print.", "Turn the blue screw to change the distance at which it switches."],
    },
    {
      id: "count",
      title: "Count each time the beam is broken",
      filename: "ir_count.ino",
      libraries: [],
      code: `// Count one pass each time the beam goes from clear to broken.
const int IR_PIN = 33;
int count = 0;
bool wasSeen = false;

void setup() {
  Serial.begin(115200);
  pinMode(IR_PIN, INPUT);
}

void loop() {
  bool seen = (digitalRead(IR_PIN) == LOW);
  if (seen && !wasSeen) {          // the beam was clear a moment ago and is broken now
    count++;
    Serial.print("Count: ");
    Serial.println(count);
  }
  wasSeen = seen;
  delay(20);                       // a short pause also steadies the reading
}
`,
      explain: ["wasSeen remembers the last reading.", "We count only when the reading changes from clear to broken, so one hand counts once.", "The 20 ms pause stops tiny flickers from counting twice."],
    },
  ],
  safety: [
    "Switch the USB cable off before you change a wire.",
    "Power the sensor from 3V3, not VIN, so the signal stays safe for the ESP32.",
    "The infrared light is invisible. Do not stare into the LED from very close.",
  ],
  mistakes: [
    { mistake: "VCC on VIN, so OUT sends 5 V into the ESP32.", fix: "Move VCC to 3V3. The sensor works on 3.3 V." },
    { mistake: "The LED on the board is always on.", fix: "Turn the screw until it just switches off. Shade the sensor from sunlight and lamps." },
    { mistake: "The reading looks reversed.", fix: "OUT is LOW when the sensor sees something. Test for LOW, not HIGH." },
    { mistake: "It does not see a black object.", fix: "Black absorbs infrared. Test with a white object, and use the HC-SR04 for dark things." },
    { mistake: "Two sensors disturb each other.", fix: "Space them about 15 cm apart and shade each one with a short card tube." },
  ],
  usedIn: uses(
    [1, "One sensor points down in front of the stick to find a missing floor (a step down). The other points sideways at knee height."],
    [2, "Two sensors about 15 cm apart across the doorway. The order in which the beams break gives the direction."],
  ),
  recognitionHints:
    "A small board about 3 x 1.5 cm, usually blue or green. Two LEDs face forward: one clear (the transmitter) and one dark (the receiver). A small blue box potentiometer with a brass screw, a small LM393 chip, two tiny indicator LEDs and a 3-pin header (VCC, GND, OUT). Easily confused with the LDR module (it has a flat disc with a wavy track) and with the sound sensor.",
};

export const pir: PartGuide = {
  id: "pir",
  name: PART_NAMES.pir,
  short: PART_SHORT.pir,
  aliases: ["motion sensor", "hc-sr501", "pir", "presence", "infrared motion", "human sensor"],
  category: "sensor",
  tagline: "Notices when a warm body moves in front of it.",
  what: "A PIR (passive infrared) sensor has a white dome lens over a small sensing chip. It notices changes in the heat that people give off. When a warm body moves across its view, the OUT pin goes HIGH.",
  why: "It tells your project that someone is there without using a camera. Tracks 3 and 4 use it to wake the kiosk and to log people who linger at the cabinet. Tracks 5 and 6 use it to detect movement in the cabinet and in the room.",
  how: [
    "Find the three pins. They are printed on the back of the board, next to the pins, as VCC, OUT and GND.",
    "Wire VCC to VIN (5 V), GND to GND and OUT to GPIO 14.",
    "Switch on and wait 30 to 60 seconds. The sensor learns the room during this time and may trigger by itself.",
    "Find the two orange knobs. One sets the sensitivity (how far it sees) and the other sets how long OUT stays HIGH. Turn each a little at a time and test.",
    "Find the jumper. On H (repeat trigger) OUT stays HIGH while movement continues. On L it gives a single pulse. Use H for presence detection.",
    "Upload the first sketch and wave your hand. The Serial Monitor prints MOTION.",
  ],
  tryThis: [
    { title: "Find the range", task: "Walk towards the sensor from 6 m away, slowly and then fast. Note where it first triggers each time." },
    { title: "Sit still", task: "Sit still in front of it for 2 minutes. When does it stop seeing you? Change the time knob and try again." },
    { title: "Wake and sleep", task: "Print WAKE when motion starts and SLEEP when 10 seconds pass with no motion, using a timer in your code." },
  ],
  specs: [
    { label: "Supply", value: "5 V on VCC (the module accepts 4.5 V to 20 V)" },
    { label: "Output", value: "3.3 V HIGH when it sees movement, safe for the ESP32" },
    { label: "Range", value: "About 3 to 7 m, set by a knob" },
    { label: "View angle", value: "About 110 degrees" },
    { label: "Hold time", value: "From about 3 seconds to several minutes, set by a knob" },
    { label: "Warm-up", value: "30 to 60 seconds after power on" },
  ],
  pins: [
    pg("pir", "VCC", "power-5v", "Power for the sensor.", "VIN (5 V from USB)", "The module needs about 5 V. On 3V3 it may never trigger."),
    pg("pir", "OUT", "gpio-in", "Goes HIGH while the sensor sees movement.", "Any GPIO, for example GPIO 14", "The output is 3.3 V, so you can connect it directly."),
    pg("pir", "GND", "ground", "Ground, the return path for the current.", "Any GND pin"),
  ],
  wiringOptions: [],
  wiring: [
    {
      id: "basic",
      title: "PIR on 5 V, signal on GPIO 14",
      connections: { VCC: "VIN", OUT: "GPIO14", GND: "GND" },
      notes: ["VCC goes to VIN for 5 V. The OUT signal is only 3.3 V, so it can go straight to a GPIO.", "Set the jumper to H (repeat trigger)."],
    },
  ],
  code: [
    {
      id: "motion",
      title: "Print when motion starts and stops",
      filename: "pir_motion.ino",
      libraries: [],
      code: `// The PIR OUT pin is HIGH while it sees movement.
const int PIR_PIN = 14;
bool wasMoving = false;

void setup() {
  Serial.begin(115200);
  pinMode(PIR_PIN, INPUT);
  Serial.println("Warming up for 30 seconds...");
  delay(30000);                     // the sensor needs time to learn the room
  Serial.println("Ready");
}

void loop() {
  bool moving = (digitalRead(PIR_PIN) == HIGH);
  if (moving && !wasMoving) Serial.println("MOTION");
  if (!moving && wasMoving) Serial.println("quiet");
  wasMoving = moving;
  delay(50);
}
`,
      explain: ["The 30 second delay lets the sensor warm up. Early readings are not reliable.", "wasMoving remembers the last reading, so we print only when the state changes.", "The loop checks the pin 20 times a second."],
    },
    {
      id: "presence",
      title: "Presence with a quiet timer",
      filename: "pir_presence.ino",
      libraries: [],
      code: `// Say EMPTY only after 10 seconds with no movement. Good for a person who sits still.
const int PIR_PIN = 14;
const unsigned long QUIET_MS = 10000;
unsigned long lastMotion = 0;
bool present = false;

void setup() {
  Serial.begin(115200);
  pinMode(PIR_PIN, INPUT);
  delay(30000);                     // warm-up
}

void loop() {
  if (digitalRead(PIR_PIN) == HIGH) {
    lastMotion = millis();          // any movement restarts the timer
    if (!present) {
      present = true;
      Serial.println("PRESENT");
    }
  }
  if (present && millis() - lastMotion > QUIET_MS) {
    present = false;
    Serial.println("EMPTY");
  }
  delay(50);
}
`,
      explain: ["A PIR sees movement, not people. A person who sits still stops triggering it.", "lastMotion stores when we last saw movement.", "We say EMPTY only after QUIET_MS milliseconds with no movement at all. Track 6 builds on this idea."],
    },
  ],
  safety: [
    "Switch the USB cable off before you change a wire.",
    "Keep the sensor away from heaters, fans and windows. They fake motion.",
    "It detects heat, not people. Do not use it as the only safety device in a project.",
  ],
  mistakes: [
    { mistake: "It triggers by itself right after power on.", fix: "Wait 30 to 60 seconds for the warm-up." },
    { mistake: "It never triggers.", fix: "Power it from VIN (5 V), not 3V3, and check that the dome faces the room." },
    { mistake: "OUT stays HIGH for a long time.", fix: "Turn the time knob a little shorter and test again." },
    { mistake: "It does not see a person who sits still.", fix: "A PIR sees movement. Use a timer after the last movement before you decide a room is empty." },
    { mistake: "False alarms near a heater, a fan or a sunny window.", fix: "Move the sensor so it points away from heat sources and moving air." },
  ],
  usedIn: uses(
    [3, "Wakes the kiosk when someone walks up to it."],
    [4, "Logs anyone who lingers at the cabinet without a valid card or PIN."],
    [5, "Detects movement inside the cabinet. Together with the LDR door signal it raises the intrusion alert."],
    [6, "Tracks presence in the room. Any movement resets the timer before the load switches off."],
  ),
  recognitionHints:
    "A white semi-transparent dome (a Fresnel lens) about 23 mm across, on a green rectangular PCB about 32 x 24 mm. Two orange adjustment knobs, a 3-pin header (GND, OUT, VCC) and a 3-pin jumper block. A metal can with a small window sits under the dome. Easily confused with a gas sensor (metal mesh cap) and the ultrasonic sensor (two silver cylinders).",
};

export const dht11: PartGuide = {
  id: "dht11",
  name: PART_NAMES.dht11,
  short: PART_SHORT.dht11,
  aliases: ["dht", "temperature sensor", "humidity sensor", "dht 11", "temp", "temperature and humidity"],
  category: "sensor",
  tagline: "Reads the air temperature and humidity on a single wire.",
  what: "The DHT11 measures the temperature and the humidity of the air. It is a small blue plastic block with a grid on the front. The lab module has three pins and a resistor already fitted, and it sends both readings as a digital signal on one data wire.",
  why: "Track 5 uses it to watch the inside of a cabinet for overheating. Track 6 turns a fan on only when the room is warm and someone is present.",
  how: [
    "Read the printed labels on the three pins: VCC (or +), DATA (or S or OUT) and GND (or −). The order is different on different boards, so do not trust the position.",
    "Wire VCC to 3V3 and GND to GND.",
    "Wire DATA to GPIO 27.",
    "Install the library: Sketch, Include Library, Manage Libraries. Search for DHT sensor library by Adafruit and install it together with Adafruit Unified Sensor.",
    "Upload the first sketch. The DHT11 is slow, so you get one reading every 2 seconds.",
    "Breathe gently on the sensor. The humidity should jump up within a few seconds.",
  ],
  tryThis: [
    { title: "Breath test", task: "Breathe on the sensor and watch the humidity rise. Time how long it takes to fall back to normal." },
    { title: "Check it against a thermometer", task: "Put a reference thermometer next to it for 10 minutes. Write down how many degrees the two differ." },
    { title: "Fan with a gap", task: "Print FAN ON above a set temperature and FAN OFF only after it falls 2 degrees below it. The gap is called hysteresis." },
  ],
  specs: [
    { label: "Temperature", value: "0 to 50 °C, accurate to about 2 °C" },
    { label: "Humidity", value: "20 to 90 %RH, accurate to about 5 %" },
    { label: "Speed", value: "One reading every 2 seconds at most" },
    { label: "Resolution", value: "1 °C and 1 %" },
    { label: "Supply", value: "3.3 V to 5 V (use 3.3 V)" },
    { label: "Signal", value: "One digital data wire" },
  ],
  pins: [
    pg("dht11", "VCC", "power-3v3-or-5v", "Power for the sensor.", "3V3", "On VIN the DATA line would sit at 5 V."),
    pg("dht11", "DATA", "gpio-out", "Sends both readings to the ESP32 on one wire.", "Any normal GPIO, for example GPIO 27", "The library drives the line and then reads it, so avoid GPIO 34 to 39."),
    pg("dht11", "GND", "ground", "Ground, the return path for the current.", "Any GND pin"),
  ],
  wiringOptions: [],
  wiring: [
    {
      id: "basic",
      title: "DHT11 module on 3.3 V",
      connections: { VCC: "3V3", DATA: "GPIO27", GND: "GND" },
      notes: ["If you have the bare 4-pin sensor, it needs a 10 kΩ resistor between VCC and DATA. The module already has one.", "Keep the sensor away from the ESP32 and the relay. They warm the air around them."],
    },
  ],
  code: [
    {
      id: "read",
      title: "Read temperature and humidity",
      filename: "dht11_read.ino",
      libraries: ["DHT sensor library (Adafruit)", "Adafruit Unified Sensor"],
      code: `#include <DHT.h>

const int DHT_PIN = 27;
DHT dht(DHT_PIN, DHT11);

void setup() {
  Serial.begin(115200);
  dht.begin();
}

void loop() {
  delay(2000);                              // the DHT11 needs 2 seconds between readings
  float humidity = dht.readHumidity();
  float tempC = dht.readTemperature();      // in degrees Celsius
  if (isnan(humidity) || isnan(tempC)) {
    Serial.println("DHT11 read failed. Check the wiring.");
    return;
  }
  Serial.print("Temperature: ");
  Serial.print(tempC, 0);
  Serial.print(" C   Humidity: ");
  Serial.print(humidity, 0);
  Serial.println(" %");
}
`,
      explain: ["DHT dht(DHT_PIN, DHT11) tells the library which pin and which sensor type.", "delay(2000) respects the sensor's slow speed.", "isnan checks whether the reading failed. A failed reading means a wiring or timing problem."],
    },
    {
      id: "hysteresis",
      title: "Fan decision with a gap",
      filename: "dht11_hysteresis.ino",
      libraries: ["DHT sensor library (Adafruit)", "Adafruit Unified Sensor"],
      code: `#include <DHT.h>

const int DHT_PIN = 27;
const float FAN_ON_C = 32.0;      // switch on at or above this
const float FAN_OFF_C = 30.0;     // switch off at or below this (the gap stops flicker)
DHT dht(DHT_PIN, DHT11);
bool fanOn = false;

void setup() {
  Serial.begin(115200);
  dht.begin();
}

void loop() {
  delay(2000);
  float t = dht.readTemperature();
  if (isnan(t)) return;
  if (!fanOn && t >= FAN_ON_C) fanOn = true;
  if (fanOn && t <= FAN_OFF_C) fanOn = false;
  Serial.print(t, 0);
  Serial.println(fanOn ? " C   FAN ON" : " C   FAN OFF");
}
`,
      explain: ["Two different limits stop the fan from switching on and off again and again near one temperature.", "fanOn remembers the current state.", "Later you will send fanOn to a relay. See the relay guide."],
    },
  ],
  safety: [
    "Switch the USB cable off before you change a wire.",
    "The DHT11 only works from 0 to 50 °C. Do not use it near a heater or in a freezer.",
    "It is not a fire detector. Never rely on it for life safety.",
  ],
  mistakes: [
    { mistake: "The Serial Monitor shows read failed or nan.", fix: "Check the DATA wire and the library, and wait 2 seconds between readings." },
    { mistake: "Reading every 100 ms.", fix: "The DHT11 is slow. Wait at least 2 seconds." },
    { mistake: "The temperature is too high inside a box.", fix: "The ESP32 and the relay warm the air. Mount the sensor away from them and compare with a thermometer." },
    { mistake: "VCC and DATA mixed up.", fix: "Read the printed labels on your module. The pin order differs between boards." },
    { mistake: "The bare 4-pin sensor does not work.", fix: "Add a 10 kΩ resistor from DATA to VCC. The module version already has it." },
  ],
  usedIn: uses(
    [5, "Measures the temperature and humidity inside the cabinet so the fan can start before it overheats."],
    [6, "Turns the fan on only when someone is present and the temperature is above the setpoint."],
  ),
  recognitionHints:
    "A small blue plastic block about 15 x 12 x 5 mm with a grid of slots on the front, usually mounted on a small blue or green PCB with three pins marked + / OUT / − or VCC / DATA / GND, with a small resistor on the board. The look-alike DHT22 has a white body and is larger. Easily confused with the DHT22 and with other small sensor modules.",
};

export const ldr: PartGuide = {
  id: "ldr",
  name: PART_NAMES.ldr,
  short: PART_SHORT.ldr,
  aliases: ["photoresistor", "light sensor", "ldr module", "photocell", "light dependent resistor", "brightness"],
  category: "sensor",
  tagline: "Tells you how bright it is, as a number or as a yes or no.",
  what: "An LDR is a resistor whose value changes with light: it is high in the dark and low in bright light. The lab module adds a small comparator chip and four pins. AO gives a number that follows the light and DO gives a yes or no, set by a screw.",
  why: "Track 5 mounts it inside a dark cabinet, so a door opening lets light in and the reading jumps. Track 6 allows the lights to switch on only when the room is dark.",
  how: [
    "Wire VCC to 3V3 and GND to GND.",
    "Wire AO to GPIO 35. This pin can read analog values while Wi-Fi is on. Leave DO free for now.",
    "Upload the first sketch and open the Serial Monitor.",
    "Cover the sensor with your hand, then shine a phone torch on it. Write down both numbers and note which way the number moves.",
    "Pick a threshold between the two numbers. Add a gap (hysteresis) so the signal does not flicker near the threshold.",
    "To use DO instead, turn the blue screw until the LED on the board switches at the light level you want, then wire DO to a GPIO.",
  ],
  tryThis: [
    { title: "Light meter", task: "Print the reading in a dark corner, in a normal room and under a lamp. Write down the three numbers." },
    { title: "Door detector", task: "Put the sensor in a box with a lid. Print DOOR OPEN when you lift the lid and DOOR CLOSED when you close it." },
    { title: "Smooth it", task: "Average 10 readings to remove the flicker you see under tube lights." },
  ],
  specs: [
    { label: "Supply", value: "3.3 V to 5 V (use 3.3 V)" },
    { label: "AO", value: "An analog voltage you read with analogRead (0 to 4095 on the ESP32)" },
    { label: "DO", value: "HIGH or LOW around a light level set by the screw" },
    { label: "Response", value: "About 20 to 30 ms" },
    { label: "Direction", value: "Depends on the module. Test whether the number rises or falls in bright light" },
  ],
  pins: [
    pg("ldr", "VCC", "power-3v3-or-5v", "Power for the module.", "3V3", "On VIN the AO and DO outputs can rise to 5 V."),
    pg("ldr", "GND", "ground", "Ground, the return path for the current.", "Any GND pin"),
    pg("ldr", "DO", "gpio-in", "Digital output: HIGH or LOW around a light level you set with the screw.", "Any GPIO, for example GPIO 33", "Optional. Use AO, DO or both."),
    pg("ldr", "AO", "adc", "Analog output: a voltage that follows the light.", "An ADC1 pin: GPIO 32, 33, 34, 35, 36 or 39, for example GPIO 35", "Avoid ADC2 pins such as GPIO 25, 26 and 27. They stop working when Wi-Fi is on."),
  ],
  wiringOptions: [],
  wiring: [
    {
      id: "analog",
      title: "Analog reading on GPIO 35",
      connections: { VCC: "3V3", GND: "GND", AO: "GPIO35" },
      notes: ["GPIO 35 is an ADC1 pin, so analogRead works while Wi-Fi is on.", "GPIO 35 is input only, which is fine for reading a sensor."],
    },
    {
      id: "digital",
      title: "Yes or no signal on GPIO 33",
      connections: { VCC: "3V3", GND: "GND", DO: "GPIO33" },
      notes: ["Turn the blue screw until the LED on the board switches at the light level you want."],
    },
  ],
  code: [
    {
      id: "level",
      title: "Print the light level",
      filename: "ldr_level.ino",
      libraries: [],
      code: `// AO of the LDR module is on GPIO 35 (an ADC1 pin, so it works with Wi-Fi on).
const int LDR_PIN = 35;

void setup() {
  Serial.begin(115200);
  analogReadResolution(12);          // readings run from 0 to 4095
}

void loop() {
  int level = analogRead(LDR_PIN);
  Serial.println(level);
  delay(200);
}
`,
      explain: ["analogRead gives a number from 0 to 4095 that follows the voltage on AO.", "Cover the sensor and shine a torch on it to see which way your module moves.", "Use these numbers to choose your thresholds."],
    },
    {
      id: "door",
      title: "Detect a door opening",
      filename: "ldr_door.ino",
      libraries: [],
      code: `// The LDR sits in a dark box. Light reaching it means the door opened.
// Set these two numbers from your own readings. If your module gives a LOWER number in bright light,
// swap the greater-than and less-than signs.
const int LDR_PIN = 35;
const int DARK_BELOW = 800;
const int LIGHT_ABOVE = 1500;        // the gap between the two numbers stops flicker
bool doorOpen = false;

void setup() {
  Serial.begin(115200);
  analogReadResolution(12);
}

void loop() {
  int level = analogRead(LDR_PIN);
  if (!doorOpen && level > LIGHT_ABOVE) {
    doorOpen = true;
    Serial.println("DOOR OPEN");
  }
  if (doorOpen && level < DARK_BELOW) {
    doorOpen = false;
    Serial.println("DOOR CLOSED");
  }
  delay(50);
}
`,
      explain: ["Two different limits make a gap, so the door state does not flicker near one number.", "doorOpen remembers the last state, so we print only when it changes.", "Calibrate DARK_BELOW and LIGHT_ABOVE on site. A fixed number from another room may not work."],
    },
  ],
  safety: [
    "Switch the USB cable off before you change a wire.",
    "Power the module from 3V3 so its outputs stay safe for the ESP32.",
    "Do not point a strong torch at the sensor from very close for long. It can heat the module.",
  ],
  mistakes: [
    { mistake: "AO on an ADC2 pin such as GPIO 25, 26 or 27.", fix: "analogRead fails when Wi-Fi is on. Use GPIO 32, 33, 34, 35, 36 or 39." },
    { mistake: "VCC on VIN, so AO and DO reach 5 V.", fix: "Move VCC to 3V3." },
    { mistake: "The reading flickers under tube lights.", fix: "Average 10 readings, or use a gap between the two limits." },
    { mistake: "The threshold from one room fails in another.", fix: "Calibrate on site, in the place where the sensor will live." },
    { mistake: "The number moves the opposite way to what you expected.", fix: "Check which way your module moves and swap your comparison." },
  ],
  usedIn: uses(
    [5, "Sits inside the dark cabinet. Light suddenly reaching it means the door has opened."],
    [6, "Allows the lights to switch on only when the room is dark."],
  ),
  recognitionHints:
    "A small blue or green PCB about 3 x 1.5 cm. At the front is a flat round light-dependent resistor (a tiny disc, orange or brown, with a wavy snake-like track on top). A blue potentiometer with a brass screw, an LM393 chip, two tiny LEDs and a 4-pin header marked VCC, GND, DO, AO. Looks like the IR obstacle module and the sound sensor, but the disc with the wavy track is the sign.",
};

export const mq2: PartGuide = {
  id: "mq2",
  name: PART_NAMES.mq2,
  short: PART_SHORT.mq2,
  aliases: ["gas sensor", "smoke sensor", "mq2", "mq 2", "lpg sensor", "methane", "air quality"],
  category: "sensor",
  tagline: "Smells smoke and gas, but only after it warms up and is calibrated.",
  what: "The MQ-2 has a metal mesh cap over a small heated element. Smoke, LPG, methane and other gases change the resistance of the element. The module turns this into an analog voltage on AO and a yes or no on DO.",
  why: "Track 5 uses it to watch a cabinet for smoke. It also teaches an important lesson: sensors need warm-up and calibration before you can trust a number.",
  how: [
    "Wire VCC to VIN (5 V) and GND to GND. The heater needs 5 V.",
    "Build the divider for AO: a 10 kΩ resistor from AO to GPIO 34, then a 20 kΩ resistor from GPIO 34 to GND. AO can reach 5 V.",
    "Upload the first sketch and leave it on for at least 5 minutes in clean air. A brand new sensor works best after a day of warm-up.",
    "Write down the reading in clean air. This is your baseline.",
    "Test with a small, supervised smoke source such as an incense stick held a few centimetres away. Never use a flame near the board.",
    "Set the alarm level above your baseline, for example 1.5 times the clean-air value, and add a gap before the alarm clears.",
  ],
  tryThis: [
    { title: "Find your baseline", task: "Print the average of 50 readings after warm-up. Do it on two different days and compare the numbers." },
    { title: "Smoke test", task: "Hold an incense stick 10 cm away, with a mentor watching. Write down how many seconds the reading takes to rise and to fall." },
    { title: "Alarm with a gap", task: "Print ALARM above one level and CLEAR only after the reading stays below a lower level for 10 seconds." },
  ],
  specs: [
    { label: "Supply", value: "5 V. The heater uses about 150 mA and gets hot" },
    { label: "Detects", value: "LPG, smoke, methane, propane, hydrogen and alcohol vapour" },
    { label: "Warm-up", value: "A few minutes each time, and about a day for a new sensor" },
    { label: "AO", value: "An analog level that can reach about 5 V, so it needs a divider" },
    { label: "DO", value: "HIGH or LOW around a level set by the screw (5 V signal)" },
    { label: "Limit", value: "A learning sensor. It is not a certified gas or smoke alarm" },
  ],
  pins: [
    pg("mq2", "VCC", "power-5v", "Power for the module and its heater.", "VIN (5 V from USB)", "The heater needs 5 V."),
    pg("mq2", "GND", "ground", "Ground, the return path for the current.", "Any GND pin"),
    pg("mq2", "DO", "gpio-in-5v", "Digital output: switches when the gas level passes a limit set by the screw.", "A GPIO such as GPIO 33, through a divider", "This is a 5 V signal. Optional if you use AO."),
    pg("mq2", "AO", "adc-5v", "Analog output: a voltage that rises with smoke and gas.", "An ADC1 pin such as GPIO 34, through a divider (10 kΩ in series, then 20 kΩ to GND)", "This can reach 5 V. Always use the divider."),
  ],
  wiringOptions: [
    {
      id: "aoDivider",
      label: "I built a divider on AO",
      help: "10 kΩ from AO to the ADC pin, then 20 kΩ from that pin to GND. Two 10 kΩ resistors in series make 20 kΩ.",
    },
    {
      id: "doDivider",
      label: "I built a divider on DO",
      help: "10 kΩ from DO to the GPIO, then 20 kΩ from that GPIO to GND.",
    },
  ],
  wiring: [
    {
      id: "analog",
      title: "Analog reading on GPIO 34 with a divider",
      connections: { VCC: "VIN", GND: "GND", AO: "GPIO34" },
      options: { aoDivider: true },
      extraParts: ["One 10 kΩ resistor", "One 20 kΩ resistor, or two 10 kΩ resistors in series"],
      notes: ["GPIO 34 is an ADC1 pin, so it works while Wi-Fi is on.", "The divider keeps the pin below 3.3 V. Measure both resistors with the multimeter before you build it."],
    },
    {
      id: "digital",
      title: "Yes or no signal on GPIO 33 with a divider",
      connections: { VCC: "VIN", GND: "GND", DO: "GPIO33" },
      options: { doDivider: true },
      extraParts: ["One 10 kΩ resistor", "One 20 kΩ resistor, or two 10 kΩ resistors in series"],
      notes: ["Turn the blue screw until the LED on the board switches at the level you want."],
    },
  ],
  code: [
    {
      id: "read",
      title: "Warm up, then read the level",
      filename: "mq2_read.ino",
      libraries: [],
      code: `// AO is on GPIO 34 through a 10k and 20k divider.
const int MQ2_PIN = 34;
const unsigned long WARM_UP_MS = 60000;   // wait a minute before you trust the numbers

void setup() {
  Serial.begin(115200);
  analogReadResolution(12);
  Serial.println("Warming up...");
  delay(WARM_UP_MS);
}

void loop() {
  int raw = analogRead(MQ2_PIN);          // 0 to 4095
  Serial.println(raw);
  delay(500);
}
`,
      explain: ["The heater needs time. Numbers right after power on are not reliable.", "The divider keeps the pin below 3.3 V and makes every reading about two thirds of the real AO voltage.", "Write down the reading in clean air. It is your baseline."],
    },
    {
      id: "alarm",
      title: "Learn clean air, then raise an alarm",
      filename: "mq2_alarm.ino",
      libraries: [],
      code: `// Learn the clean-air level, then raise an alarm when the reading goes well above it.
const int MQ2_PIN = 34;
int baseline = 0;
bool alarm = false;

int average(int samples) {
  long sum = 0;
  for (int i = 0; i < samples; i++) {
    sum += analogRead(MQ2_PIN);
    delay(20);
  }
  return sum / samples;
}

void setup() {
  Serial.begin(115200);
  analogReadResolution(12);
  Serial.println("Warming up for 60 seconds. Keep the air clean.");
  delay(60000);
  baseline = average(50);
  Serial.print("Clean air baseline: ");
  Serial.println(baseline);
}

void loop() {
  int level = average(10);
  int alarmAt = baseline * 3 / 2;     // 1.5 times the clean-air level
  int clearAt = baseline * 5 / 4;     // 1.25 times: a gap, so the alarm does not flicker
  if (!alarm && level > alarmAt) {
    alarm = true;
    Serial.println("SMOKE ALARM");
  }
  if (alarm && level < clearAt) {
    alarm = false;
    Serial.println("Clear");
  }
  delay(200);
}
`,
      explain: ["The sketch learns the clean-air level after the warm-up.", "Averaging 10 readings smooths out noise.", "The alarm starts at 1.5 times the baseline and ends at 1.25 times, so it does not flicker.", "Calibrate again when the room, the weather or the sensor position changes."],
    },
  ],
  safety: [
    "The metal cap gets hot while the sensor is on. Do not touch it.",
    "Use only a small, supervised smoke source such as an incense stick. Never use a flame, a lighter or gas near the board.",
    "This is a learning sensor. It is not a certified smoke or gas alarm.",
    "Switch the USB cable off before you change a wire.",
  ],
  mistakes: [
    { mistake: "AO wired straight to the ESP32.", fix: "Build the divider: 10 kΩ from AO to the pin, then 20 kΩ from the pin to GND." },
    { mistake: "Trusting the numbers right after power on.", fix: "Warm it up first, at least a few minutes. A new sensor needs about a day." },
    { mistake: "AO on an ADC2 pin such as GPIO 25, 26 or 27.", fix: "analogRead fails while Wi-Fi is on. Use GPIO 32 to 39." },
    { mistake: "VCC on 3V3, so the readings are low and wrong.", fix: "Move VCC to VIN. The heater needs 5 V." },
    { mistake: "The alarm flickers on and off.", fix: "Average several readings and use two different limits (a gap)." },
  ],
  usedIn: uses([5, "Detects smoke in the cabinet. It needs a warm-up, a clean-air calibration and a divider on its analog output."]),
  recognitionHints:
    "A blue PCB about 3.2 x 2.2 cm with a large silver metal mesh cap on top (a cylinder about 1 cm across with fine stainless mesh and a plastic base). A blue potentiometer with a brass screw, an LM393 chip, two small LEDs and a 4-pin header marked VCC, GND, DO, AO. Easily confused with the LDR module, but the metal mesh cap is the sign. Other MQ sensors look the same with a different label on the cap.",
};
