import { PART_NAMES, PART_SHORT, type PartGuide } from "../part-types";
import { pg } from "../../lib/wiring/guide-helpers";
import { uses } from "./core";

// Pin plan: SG90 signal 13, buzzer 4, relay IN 26, OLED on the default I2C pins (SDA 21, SCL 22).

export const sg90: PartGuide = {
  id: "sg90",
  name: PART_NAMES.sg90,
  short: PART_SHORT.sg90,
  aliases: ["servo", "micro servo", "sg90", "servo motor", "9g servo", "motor"],
  category: "actuator",
  tagline: "A small motor that moves to an angle you choose and holds it.",
  what: "A servo is a small motor that turns to an angle you ask for and then holds it there. The SG90 turns about 180 degrees. It has a plastic case, a three-wire cable and a bag of plastic arms (called horns) and screws.",
  why: "It gives your project a movement you control. Tracks 1 to 4 use it to sweep a sensor, lower a barrier arm or move a latch bolt.",
  how: [
    "Check the three wires: orange (or yellow) is the signal, red is power and brown is ground.",
    "Wire red to VIN (5 V), brown to GND and orange to GPIO 13.",
    "Install the ESP32Servo library from the Library Manager.",
    "Upload the sweep sketch. The servo should turn from 0 to 180 degrees and back.",
    "Fit a horn only after the servo has moved once. Centre it at 90 degrees, then press the horn on and add the screw.",
    "If the board resets or the servo jitters when it moves, power the servo from its own 5 V supply and join its GND to the ESP32 GND.",
  ],
  tryThis: [
    { title: "Sweep", task: "Make the servo sweep from 0 to 180 and back, moving 2 degrees every 15 ms. Then make it twice as slow." },
    { title: "Barrier arm", task: "Fit a card arm. Lower it to 90 degrees on a command and lift it to 0 when the command ends. The default position must be open." },
    { title: "Timed latch", task: "Move to the open angle, wait 3 seconds, then return to the locked angle. Then make the wait 20 seconds." },
  ],
  specs: [
    { label: "Supply", value: "4.8 V to 6 V (use 5 V)" },
    { label: "Turn", value: "About 180 degrees" },
    { label: "Torque", value: "About 1.8 kg·cm at 4.8 V" },
    { label: "Speed", value: "About 0.1 s for 60 degrees" },
    { label: "Signal", value: "50 Hz pulses, 0.5 to 2.4 ms wide" },
    { label: "Current", value: "About 100 to 250 mA moving, up to about 650 mA when blocked" },
    { label: "Weight", value: "9 g" },
  ],
  pins: [
    pg("sg90", "SIG", "pwm", "The ESP32 sends pulses here. The width of the pulse sets the angle.", "Any output GPIO, for example GPIO 13", "Use an output pin, not GPIO 34 to 39."),
    pg("sg90", "VCC", "power-5v", "Power for the motor.", "VIN (5 V from USB)", "On 3V3 the servo is weak and jitters."),
    pg("sg90", "GND", "ground", "Ground, the return path for the current.", "Any GND pin"),
  ],
  wiringOptions: [],
  wiring: [
    {
      id: "basic",
      title: "Servo on 5 V, signal on GPIO 13",
      connections: { SIG: "GPIO13", VCC: "VIN", GND: "GND" },
      extraParts: ["Optional: a 470 µF capacitor across the red and brown wires, close to the servo"],
      notes: [
        "A moving servo pulls bursts of current. If the board resets, power the servo from a separate 5 V supply and join the two grounds.",
        "The capacitor (long leg to red, short leg to brown) smooths the bursts.",
      ],
    },
  ],
  code: [
    {
      id: "sweep",
      title: "Sweep from 0 to 180 degrees",
      filename: "servo_sweep.ino",
      libraries: ["ESP32Servo"],
      code: `#include <ESP32Servo.h>

const int SERVO_PIN = 13;
Servo gate;

void setup() {
  gate.setPeriodHertz(50);              // the standard servo signal is 50 pulses a second
  gate.attach(SERVO_PIN, 500, 2400);    // pulse range in microseconds for the SG90
}

void loop() {
  for (int angle = 0; angle <= 180; angle += 2) {
    gate.write(angle);
    delay(15);
  }
  for (int angle = 180; angle >= 0; angle -= 2) {
    gate.write(angle);
    delay(15);
  }
}
`,
      explain: ["setPeriodHertz(50) sets the standard servo signal.", "attach gives the pin and the shortest and longest pulse in microseconds.", "write(angle) moves the servo to that angle. The loops move it 2 degrees at a time with a short pause."],
    },
    {
      id: "latch",
      title: "Open for a few seconds, then lock again",
      filename: "servo_latch.ino",
      libraries: ["ESP32Servo"],
      code: `// Type any character in the Serial Monitor to open the latch for 3 seconds.
#include <ESP32Servo.h>

const int SERVO_PIN = 13;
const int LOCKED_ANGLE = 0;
const int OPEN_ANGLE = 90;
const unsigned long OPEN_MS = 3000;

Servo latch;

void setup() {
  Serial.begin(115200);
  latch.setPeriodHertz(50);
  latch.attach(SERVO_PIN, 500, 2400);
  latch.write(LOCKED_ANGLE);            // always start locked
}

void loop() {
  if (Serial.available()) {
    while (Serial.available()) Serial.read();   // throw the typed characters away
    Serial.println("Open");
    latch.write(OPEN_ANGLE);
    delay(OPEN_MS);
    latch.write(LOCKED_ANGLE);
    Serial.println("Locked");
  }
}
`,
      explain: ["The sketch starts in the locked position.", "Any character from the Serial Monitor opens the latch.", "After OPEN_MS milliseconds it returns to the locked angle. In Track 4 the wait is 20 seconds."],
    },
  ],
  safety: [
    "Keep fingers, hair and loose wires away from the arm while it moves.",
    "A barrier arm must fail open. Design it so that without power it lifts or can be pushed aside, and never let it block an exit.",
    "A blocked servo draws a lot of current and gets hot. Do not hold the arm against the stop.",
    "Switch the USB cable off before you change a wire.",
  ],
  mistakes: [
    { mistake: "The board resets or the servo jitters when it moves.", fix: "Power the servo from a separate 5 V supply, join the grounds and add a 470 µF capacitor." },
    { mistake: "Servo on 3V3.", fix: "Move the red wire to VIN. The servo needs about 5 V." },
    { mistake: "The sketch will not compile because of the Servo library.", fix: "Install ESP32Servo and include ESP32Servo.h. The standard Servo library is for other boards." },
    { mistake: "Signal wired to GPIO 34 to 39.", fix: "Those pins are input only. Use an output pin such as GPIO 13." },
    { mistake: "The horn hits the end stop and the servo buzzes.", fix: "Centre the servo at 90 degrees before you fit the horn, and keep your angles inside the real range." },
  ],
  usedIn: uses(
    [1, "Carries the first HC-SR04 and sweeps it left, centre and right to build a three-sector distance map."],
    [2, "Lowers the barrier arm when the count reaches the limit. The arm must fail open."],
    [3, "Opens a latch for 3 seconds after a valid card or PIN."],
    [4, "Moves the latch bolt for 20 seconds, then locks again. The latch must fail secure."],
  ),
  recognitionHints:
    "A small blue (or black) plastic box about 23 x 12 x 29 mm with a white plastic output spindle on top and a cable of three wires (brown, red and orange or yellow) ending in a 3-pin female connector. It is often packed with white plastic horns (a single arm, a double arm, a cross) and tiny screws. Easily confused with a DC motor or a stepper motor, which have two or five wires.",
};

export const buzzer: PartGuide = {
  id: "buzzer",
  name: PART_NAMES.buzzer,
  short: PART_SHORT.buzzer,
  aliases: ["beeper", "piezo", "alarm", "active buzzer", "speaker", "sound"],
  category: "actuator",
  tagline: "A beep you can switch on and off: the simplest warning.",
  what: "A small black cylinder that makes a beep when current flows through it. The lab buzzer is an active buzzer: it has its own tone circuit inside, so you switch it on and off and it beeps at one fixed pitch. The long leg is positive (+).",
  why: "Sound is a warning that needs no screen and no language. Every track uses the buzzer for an alert, a confirmation beep or a warning before something switches off.",
  how: [
    "Find the long leg. It is the positive (+) side, and a + sign is printed on top.",
    "Wire the long leg to GPIO 4 and the short leg to GND.",
    "Upload the first sketch. You should hear three short beeps, then a pause.",
    "If you hear nothing, peel off the small sticker on top and check that the long leg goes to GPIO 4.",
    "If the buzzer sounds all the time and never stops, you may have a passive buzzer. Use the third sketch for it.",
    "Try the second sketch to hear how patterns can carry a message.",
  ],
  tryThis: [
    { title: "Three beeps", task: "Make a function beep(times) that gives that number of short beeps. Use it for 1, 2 and 3." },
    { title: "Closer means faster", task: "Make the gap between beeps shorter as a distance number gets smaller, from 100 down to 10." },
    { title: "Confirm and reject", task: "Make one short beep mean yes and one long beep mean no. Ask a friend to tell them apart with their eyes closed." },
  ],
  specs: [
    { label: "Type", value: "Active buzzer: it has its own tone circuit" },
    { label: "Supply", value: "3.3 V to 5 V, about 20 to 30 mA" },
    { label: "Pitch", value: "Fixed, about 2 to 4 kHz" },
    { label: "Legs", value: "Long leg is +, short leg is −" },
    { label: "Loudness", value: "About 85 dB at 10 cm" },
  ],
  pins: [
    pg("buzzer", "POS", "gpio-out", "The ESP32 switches the buzzer on and off with this leg.", "Any output GPIO, for example GPIO 4", "HIGH makes it beep, LOW makes it stop."),
    pg("buzzer", "NEG", "ground", "The return path for the current.", "Any GND pin"),
  ],
  wiringOptions: [],
  wiring: [
    {
      id: "basic",
      title: "Active buzzer on GPIO 4",
      connections: { POS: "GPIO4", NEG: "GND" },
      notes: [
        "A 3-pin buzzer module has S (signal), VCC and GND. Connect S to GPIO 4, VCC to 3V3 and GND to GND. Some of these modules beep when S is LOW, so test it.",
        "Keep each beep short. The buzzer draws more current than an LED.",
      ],
    },
  ],
  code: [
    {
      id: "beep",
      title: "Three short beeps",
      filename: "buzzer_beep.ino",
      libraries: [],
      code: `const int BUZZER_PIN = 4;

void beep(int ms) {
  digitalWrite(BUZZER_PIN, HIGH);    // HIGH makes an active buzzer sound
  delay(ms);
  digitalWrite(BUZZER_PIN, LOW);
}

void setup() {
  pinMode(BUZZER_PIN, OUTPUT);
  digitalWrite(BUZZER_PIN, LOW);
}

void loop() {
  for (int i = 0; i < 3; i++) {
    beep(100);
    delay(150);
  }
  delay(2000);
}
`,
      explain: ["An active buzzer sounds whenever its pin is HIGH.", "beep(ms) switches it on, waits and switches it off.", "The loop gives three 100 ms beeps and then pauses for 2 seconds."],
    },
    {
      id: "patterns",
      title: "Patterns that carry a message",
      filename: "buzzer_patterns.ino",
      libraries: [],
      code: `// Warning patterns. Faster beeps mean closer. Replace distanceCm with a real sensor reading later.
const int BUZZER_PIN = 4;

void beep(int onMs, int offMs) {
  digitalWrite(BUZZER_PIN, HIGH);
  delay(onMs);
  digitalWrite(BUZZER_PIN, LOW);
  delay(offMs);
}

void setup() {
  pinMode(BUZZER_PIN, OUTPUT);
  digitalWrite(BUZZER_PIN, LOW);
}

void loop() {
  for (int distanceCm = 100; distanceCm >= 10; distanceCm -= 10) {
    int gap = map(distanceCm, 10, 100, 80, 800);   // closer means a shorter pause
    beep(40, gap);
  }
  delay(1500);
  beep(1000, 0);                                   // one long beep: a different message
  delay(2000);
}
`,
      explain: ["map turns a distance from 10 to 100 into a pause from 80 to 800 ms.", "Short pauses sound urgent. Long pauses sound calm.", "A single long beep is a different message from a fast run of short beeps."],
    },
    {
      id: "passive",
      title: "If your buzzer is a passive one",
      filename: "buzzer_passive.ino",
      libraries: [],
      code: `// A passive buzzer has no tone circuit. The ESP32 must make the tone with a fast PWM signal.
const int BUZZER_PIN = 4;

void setup() {
  ledcAttach(BUZZER_PIN, 2000, 8);      // pin, starting frequency, resolution in bits
}

void loop() {
  ledcWriteTone(BUZZER_PIN, 2000);      // play 2000 Hz
  delay(200);
  ledcWriteTone(BUZZER_PIN, 0);         // silence
  delay(800);
}
`,
      explain: ["A passive buzzer only clicks when you switch it on and off slowly.", "ledcAttach and ledcWriteTone make a tone of the frequency you ask for. This is for Arduino-ESP32 core 3.x.", "A frequency of 0 stops the sound."],
    },
  ],
  safety: [
    "Keep the buzzer away from your ear when you test it. It is loud at close range.",
    "Do not leave it on for long. It draws more current than an LED.",
    "Switch the USB cable off before you change a wire.",
  ],
  mistakes: [
    { mistake: "The legs are swapped, so there is no sound.", fix: "The long leg is +. It goes to the GPIO." },
    { mistake: "It sounds all the time.", fix: "Check that the long leg goes to a GPIO and not to 3V3 or VIN. If it still sounds all the time, it may be the wrong type." },
    { mistake: "A passive buzzer only clicks.", fix: "Use ledcWriteTone, as in the third sketch." },
    { mistake: "It is very quiet.", fix: "Peel off the small sticker on top. It covers the sound hole." },
    { mistake: "The board does not start when the buzzer is on GPIO 12 or GPIO 2.", fix: "Use GPIO 4. GPIO 12 and GPIO 2 are boot pins." },
  ],
  usedIn: uses(
    [1, "Encodes the warning: faster beeps mean closer, one, two or three short beeps mean left, centre or right, and a continuous tone means a drop."],
    [2, "Sounds when the count reaches the limit and the barrier comes down."],
    [3, "Gives one short beep for a valid card and a long beep for an unknown tag."],
    [4, "Sounds after three failed attempts, during the 5 minute lock-out."],
    [5, "Gives the local alarm for heat, smoke or an intrusion."],
    [6, "Plays a short warning before the load switches off."],
  ),
  recognitionHints:
    "A black plastic cylinder about 12 mm across and 9 mm high with a small hole on top, often covered by a sticker, and two legs underneath with one longer than the other. A + sign is printed on top next to the long leg. An active buzzer has a sealed black back, while a passive one shows a green circuit board underneath. Easily confused with a small electrolytic capacitor, which is taller, and with a flat piezo disc.",
};

export const relay: PartGuide = {
  id: "relay",
  name: PART_NAMES.relay,
  short: PART_SHORT.relay,
  aliases: ["relay", "relay module", "5v relay", "switch", "1 channel relay", "contactor"],
  category: "actuator",
  tagline: "An electric switch: a tiny signal turns a bigger load on and off.",
  what: "A relay is an electrically operated switch. The ESP32 sends a small signal to IN, a coil inside clicks, and a pair of metal contacts joins or separates a second circuit. The two sides are separate: the control side (VCC, GND, IN) and the load side (the screw terminals COM, NO and NC).",
  why: "A GPIO pin cannot power a fan or a lamp. A relay lets the ESP32 switch a larger low-voltage load on and off. Tracks 5 and 6 use it for a 5 V fan or lamp and for a low-voltage alarm contact.",
  how: [
    "Wire VCC to VIN (5 V), GND to GND and IN to GPIO 26.",
    "Upload the first sketch. You should hear a click every 3 seconds and see the LED on the module change.",
    "Leave the load side empty for this first test.",
    "To switch a small 5 V load, cut its positive wire. Connect the supply side to COM and the load side to NO. The load is on only while the relay is on.",
    "Power the load from its own 5 V supply, for example a USB power bank. Do not take the load's power from an ESP32 pin.",
    "Use the multimeter in continuity mode on COM and NO. It should beep only while the relay is switched on.",
  ],
  tryThis: [
    { title: "Click test", task: "Switch the relay on for 2 seconds and off for 2 seconds. Find out whether your module is ON when IN is LOW or when IN is HIGH." },
    { title: "Fan on a timer", task: "Switch a small 5 V fan on for 10 seconds every minute, with the fan on its own supply." },
    { title: "Safe start", task: "Make sure the load stays OFF while the board starts and resets. Check it by pressing the EN button." },
  ],
  specs: [
    { label: "Coil supply", value: "5 V, about 70 to 90 mA when on" },
    { label: "Control signal", value: "IN, usually switches ON when IN is LOW" },
    { label: "Terminals", value: "COM (common), NO (normally open), NC (normally closed)" },
    { label: "In AURIX", value: "Low voltage only: 5 to 12 V DC and under 1 A" },
    { label: "Isolation", value: "Often an opto-coupler on the control side" },
  ],
  pins: [
    pg("relay", "VCC", "power-5v", "Power for the relay coil.", "VIN (5 V from USB)", "On 3V3 the relay may click weakly or not switch."),
    pg("relay", "GND", "ground", "Ground, the return path for the current.", "Any GND pin"),
    pg("relay", "IN", "gpio-out", "The ESP32 signal that switches the relay.", "Any output GPIO, for example GPIO 26", "Most modules switch ON when IN is LOW."),
    pg("relay", "COM", "contact", "The common terminal of the switch on the load side.", "The load circuit only. Never the ESP32", "The load side is a separate circuit."),
    pg("relay", "NO", "contact", "Normally open: joined to COM only while the relay is on.", "The load circuit only. Never the ESP32"),
    pg("relay", "NC", "contact", "Normally closed: joined to COM only while the relay is off.", "The load circuit only. Never the ESP32"),
  ],
  wiringOptions: [],
  wiring: [
    {
      id: "basic",
      title: "Control side of the relay",
      connections: { VCC: "VIN", GND: "GND", IN: "GPIO26" },
      extraParts: ["A small 5 V load (a USB fan or lamp) with its own power supply"],
      notes: [
        "Only VCC, GND and IN go to the ESP32. COM, NO and NC belong to the load circuit.",
        "Put NO in series with the load's positive wire so the load is off by default.",
      ],
    },
  ],
  code: [
    {
      id: "toggle",
      title: "Switch the relay every 3 seconds",
      filename: "relay_toggle.ino",
      libraries: [],
      code: `const int RELAY_PIN = 26;
// Most relay modules switch ON when IN is LOW. If yours is the other way round, swap these two lines.
const int RELAY_ON = LOW;
const int RELAY_OFF = HIGH;

void setup() {
  pinMode(RELAY_PIN, OUTPUT);
  digitalWrite(RELAY_PIN, RELAY_OFF);   // start with the load off
}

void loop() {
  digitalWrite(RELAY_PIN, RELAY_ON);
  delay(3000);
  digitalWrite(RELAY_PIN, RELAY_OFF);
  delay(3000);
}
`,
      explain: ["RELAY_ON and RELAY_OFF hide the fact that most modules work backwards.", "setup() writes the OFF level right after pinMode, so the load stays off at start-up.", "The loop switches the relay every 3 seconds. You should hear a click each time."],
    },
    {
      id: "thermostat",
      title: "A fan that switches with the temperature",
      filename: "relay_thermostat.ino",
      libraries: ["DHT sensor library (Adafruit)", "Adafruit Unified Sensor"],
      code: `#include <DHT.h>

const int DHT_PIN = 27;
const int RELAY_PIN = 26;
const int RELAY_ON = LOW;
const int RELAY_OFF = HIGH;
const float FAN_ON_C = 32.0;      // switch on at or above this
const float FAN_OFF_C = 30.0;     // switch off at or below this
DHT dht(DHT_PIN, DHT11);
bool fanOn = false;

void setup() {
  Serial.begin(115200);
  pinMode(RELAY_PIN, OUTPUT);
  digitalWrite(RELAY_PIN, RELAY_OFF);
  dht.begin();
}

void loop() {
  delay(2000);
  float t = dht.readTemperature();
  if (isnan(t)) return;                      // skip a failed reading
  if (!fanOn && t >= FAN_ON_C) fanOn = true;
  if (fanOn && t <= FAN_OFF_C) fanOn = false;
  digitalWrite(RELAY_PIN, fanOn ? RELAY_ON : RELAY_OFF);
  Serial.print(t, 0);
  Serial.println(fanOn ? " C   FAN ON" : " C   FAN OFF");
}
`,
      explain: ["The DHT11 gives the temperature every 2 seconds.", "Two different limits (32 and 30) stop the relay from clicking on and off near one temperature.", "The relay follows fanOn. The fan itself runs from its own 5 V supply through COM and NO."],
    },
  ],
  safety: [
    "AURIX rule: switch only low-voltage loads such as a 5 V fan or lamp. Never connect the relay to mains, the wall socket.",
    "Do not connect the relay to a real fire alarm panel or to any safety system.",
    "Keep the load side wires and the ESP32 side wires apart. COM, NO and NC must never touch an ESP32 pin.",
    "Switch the USB cable off and unplug the load supply before you change a wire.",
    "Mains wiring can kill. If an idea needs mains power, stop and ask a mentor.",
  ],
  mistakes: [
    { mistake: "The relay is ON when you expect it to be OFF.", fix: "Most modules are active LOW: they switch ON when IN is LOW. Swap RELAY_ON and RELAY_OFF." },
    { mistake: "The board resets when the relay clicks.", fix: "The supply dips. Power the load from its own supply and use a power bank that gives at least 1 A." },
    { mistake: "COM, NO or NC wired to an ESP32 pin.", fix: "The load side is a separate circuit. Wire only VCC, GND and IN to the ESP32." },
    { mistake: "The relay clicks once at start-up.", fix: "Write the OFF level to IN right after pinMode, as the sketch does." },
    { mistake: "The load never switches off.", fix: "Use NO, not NC. NO is open (off) when the relay is off." },
  ],
  usedIn: uses(
    [5, "Switches a 5 V cooling fan with hysteresis and also works as a low-voltage alarm contact."],
    [6, "Switches a 5 V fan or lamp when the room is empty or occupied."],
  ),
  recognitionHints:
    "A blue (or green or black) PCB about 5 x 4 cm with a large blue cube-shaped relay in the middle, marked SRD-05VDC-SL-C with 10A 250VAC. A green or blue 3-way screw terminal block (COM, NO, NC) on one side, a 3-pin header (VCC, GND, IN) on the other side, a red power LED and a second LED for the relay. Easily confused with a motor driver or a power supply module. The big blue cube is the sign.",
};

export const oled: PartGuide = {
  id: "oled",
  name: PART_NAMES.oled,
  short: PART_SHORT.oled,
  aliases: ["oled", "display", "ssd1306", "screen", "i2c display", "lcd", "0.96"],
  category: "display",
  tagline: "A tiny screen for numbers and status, on just two signal wires.",
  what: "A tiny screen of 128 by 64 pixels that lights its own pixels. It has four pins and talks to the ESP32 over I2C, a two-wire link: SDA carries the data and SCL carries the clock. It shows text, numbers and simple drawings in one colour.",
  why: "Tracks 5 and 6 show their status on the device itself. A person standing next to it can read what it is doing without a phone or a laptop.",
  how: [
    "Read the pin order printed on your board. Some are GND, VCC, SCL, SDA and others are VCC, GND, SCL, SDA.",
    "Wire VCC to 3V3, GND to GND, SDA to GPIO 21 and SCL to GPIO 22.",
    "Install two libraries from the Library Manager: Adafruit SSD1306 and Adafruit GFX Library.",
    "Upload the hello sketch. The word AURIX should appear on the screen.",
    "If the screen stays blank, upload the I2C scanner sketch. It prints the address of the display, usually 0x3C.",
    "Keep the text short and large. Symbols and numbers can be read at a glance.",
  ],
  tryThis: [
    { title: "Hello", task: "Show your team name in large letters with a line under it." },
    { title: "Live number", task: "Show a number that counts up once a second." },
    { title: "Status screen", task: "Show EMPTY, PRESENT or LINGERING in large letters, with the seconds on the timer below." },
  ],
  specs: [
    { label: "Size", value: "0.96 inch, 128 x 64 pixels" },
    { label: "Driver chip", value: "SSD1306" },
    { label: "Link", value: "I2C, address 0x3C (some boards use 0x3D)" },
    { label: "Supply", value: "3.3 V to 5 V (use 3.3 V)" },
    { label: "Colour", value: "One colour: white, blue, or yellow with blue" },
    { label: "Current", value: "About 20 mA" },
  ],
  pins: [
    pg("oled", "GND", "ground", "Ground, the return path for the current.", "Any GND pin"),
    pg("oled", "VCC", "power-3v3-or-5v", "Power for the display.", "3V3", "On VIN the SDA and SCL lines would sit at 5 V."),
    pg("oled", "SCL", "i2c-scl", "The I2C clock line.", "GPIO 22, the default I2C clock pin"),
    pg("oled", "SDA", "i2c-sda", "The I2C data line.", "GPIO 21, the default I2C data pin"),
  ],
  wiringOptions: [],
  wiring: [
    {
      id: "basic",
      title: "OLED on the default I2C pins",
      connections: { GND: "GND", VCC: "3V3", SCL: "GPIO22", SDA: "GPIO21" },
      notes: ["SDA is GPIO 21 and SCL is GPIO 22. They are not interchangeable.", "Other I2C parts can share the same two wires, as long as their addresses are different."],
    },
  ],
  code: [
    {
      id: "hello",
      title: "Show a message",
      filename: "oled_hello.ino",
      libraries: ["Adafruit SSD1306", "Adafruit GFX Library"],
      code: `#include <Wire.h>
#include <Adafruit_GFX.h>
#include <Adafruit_SSD1306.h>

const int SDA_PIN = 21;
const int SCL_PIN = 22;
Adafruit_SSD1306 display(128, 64, &Wire, -1);

void setup() {
  Serial.begin(115200);
  Wire.begin(SDA_PIN, SCL_PIN);
  if (!display.begin(SSD1306_SWITCHCAPVCC, 0x3C)) {      // 0x3C is the usual I2C address
    Serial.println("OLED not found. Check the wires and the address.");
    while (true) delay(1000);
  }
  display.clearDisplay();
  display.setTextColor(SSD1306_WHITE);
  display.setTextSize(3);
  display.setCursor(0, 0);
  display.println("AURIX");
  display.setTextSize(1);
  display.println();
  display.println("Hello from my ESP32");
  display.display();                                       // nothing shows until display() is called
}

void loop() {
}
`,
      explain: ["Wire.begin starts I2C on the two pins.", "display.begin looks for the screen at address 0x3C. If it is missing the sketch says so and stops.", "You draw into a memory copy of the screen. Nothing appears until display.display() sends it."],
    },
    {
      id: "status",
      title: "A status word and a timer",
      filename: "oled_status.ino",
      libraries: ["Adafruit SSD1306", "Adafruit GFX Library"],
      code: `#include <Wire.h>
#include <Adafruit_GFX.h>
#include <Adafruit_SSD1306.h>

Adafruit_SSD1306 display(128, 64, &Wire, -1);
const char* state = "PRESENT";   // change this word from your own logic later
int seconds = 0;

void setup() {
  Serial.begin(115200);
  Wire.begin(21, 22);
  if (!display.begin(SSD1306_SWITCHCAPVCC, 0x3C)) {
    Serial.println("OLED not found.");
    while (true) delay(1000);
  }
  display.setTextColor(SSD1306_WHITE);
}

void loop() {
  display.clearDisplay();
  display.setTextSize(2);
  display.setCursor(0, 0);
  display.println(state);
  display.setTextSize(4);
  display.setCursor(0, 28);
  display.print(seconds);
  display.print("s");
  display.display();
  seconds++;
  delay(1000);
}
`,
      explain: ["The screen is cleared and drawn again once a second.", "Text size 2 gives the state word and size 4 gives the big timer.", "Later, set state from your own logic, for example EMPTY or LINGERING."],
    },
    {
      id: "scanner",
      title: "I2C scanner: find the address",
      filename: "i2c_scanner.ino",
      libraries: [],
      code: `#include <Wire.h>

void setup() {
  Serial.begin(115200);
  Wire.begin(21, 22);
  Serial.println("Scanning...");
  for (byte address = 1; address < 127; address++) {
    Wire.beginTransmission(address);
    if (Wire.endTransmission() == 0) {
      Serial.print("Found a device at 0x");
      Serial.println(address, HEX);
    }
  }
  Serial.println("Done");
}

void loop() {
}
`,
      explain: ["The sketch asks every possible address if anything answers.", "Your display should answer at 0x3C or 0x3D.", "If nothing answers, check the SDA and SCL wires and the power."],
    },
  ],
  safety: [
    "Switch the USB cable off before you change a wire.",
    "Do not press on the glass. The screen is fragile.",
    "Do not leave one bright image on the screen for days. It can leave a ghost image.",
  ],
  mistakes: [
    { mistake: "SDA and SCL swapped.", fix: "SDA (data) goes to GPIO 21 and SCL (clock) goes to GPIO 22." },
    { mistake: "The screen stays blank although the code runs.", fix: "Call display.display() after you draw. Nothing shows until you do." },
    { mistake: "The pin order does not match the picture.", fix: "Read the print on your board. The order differs between makers." },
    { mistake: "The sketch says OLED not found.", fix: "Run the I2C scanner and use the address it prints, which may be 0x3D." },
    { mistake: "VCC on VIN.", fix: "Move VCC to 3V3. On VIN the I2C lines sit at 5 V." },
  ],
  usedIn: uses(
    [5, "Shows the local status of the cabinet: the temperature, the door and the alarm state."],
    [6, "Shows the room state (Empty, Entering, Present, Lingering) and the timer."],
  ),
  recognitionHints:
    "A very small module about 27 x 27 mm, usually a blue or black PCB with a black glass rectangle of about 0.96 inch (128 x 64 pixels) that glows white, blue or yellow and blue when on. A 4-pin header along one edge labelled GND, VCC, SCL, SDA. A thin ribbon joins the glass to the board. Easily confused with a 16x2 character LCD (much bigger, 16 pins) and a 1.3 inch OLED.",
};
