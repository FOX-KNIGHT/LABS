import { ESP32_BOARD, PART_NAMES, PART_SHORT, type PartGuide, type TrackId, type TrackUse } from "../part-types";
import { describeRef } from "../esp32";
import { pg } from "../../lib/wiring/guide-helpers";

export const uses = (...e: [TrackId, string][]): TrackUse[] => e.map(([trackId, role]) => ({ trackId, role }));
const everyTrack = (role: string): TrackUse[] => ([1, 2, 3, 4, 5, 6] as TrackId[]).map((trackId) => ({ trackId, role }));

export const esp32: PartGuide = {
  id: "esp32",
  name: PART_NAMES.esp32,
  short: PART_SHORT.esp32,
  aliases: ["esp32", "devkit", "microcontroller", "wifi board", "esp-32"],
  category: "controller",
  tagline: "The brain of every AURIX project: a small Wi-Fi computer on a board.",
  what: "The ESP32 DevKit is a small computer on a board. It runs the program you upload, reads sensors and switches outputs on and off. Wi-Fi and Bluetooth are built in.",
  why: "Every track uses one ESP32. It has plenty of pins, it runs at 3.3 V and it sends your readings to a dashboard over Wi-Fi.",
  how: [
    "Install Arduino IDE, then add the board package: Boards Manager, search for esp32 by Espressif Systems, install it.",
    "Plug the board into your computer with a USB data cable.",
    "Choose Tools, Board, ESP32 Dev Module, then pick the new port under Tools, Port.",
    "Open the Blink sketch below and press Upload.",
    "If the upload stops at 'Connecting......', hold the BOOT button on the board until the upload starts.",
    "Open the Serial Monitor at 115200 baud to read the messages your program prints.",
  ],
  tryThis: [
    { title: "Blink the on-board LED", task: "Make the blue LED on GPIO 2 blink once a second, then twice as fast." },
    { title: "Read a button", task: "Print a message in the Serial Monitor each time you press the BOOT button." },
    { title: "Go online", task: "Connect to your Wi-Fi and print the IP address the router gave your board." },
  ],
  specs: [
    { label: "Chip", value: "ESP32-WROOM-32, dual core, 240 MHz" },
    { label: "Logic level", value: "3.3 V only. Pins are not 5 V tolerant" },
    { label: "Pins", value: "30 header pins, about 25 usable GPIOs" },
    { label: "Wi-Fi", value: "2.4 GHz, 802.11 b/g/n, plus Bluetooth" },
    { label: "Power", value: "5 V from the USB socket (also on the VIN pin)" },
    { label: "Current per pin", value: "12 mA recommended, 40 mA absolute maximum" },
    { label: "USB chip", value: "CP2102 or CH340 (some PCs need a driver)" },
  ],
  pins: [...ESP32_BOARD.left, ...ESP32_BOARD.right].map((p) => pg("esp32", p.id, "none", describeRef(p.ref), "n/a")),
  wiringOptions: [],
  wiring: [],
  code: [
    {
      id: "blink",
      title: "Blink the on-board LED",
      filename: "blink.ino",
      libraries: [],
      code: `// Blink the blue LED that is built into the board (GPIO 2).
const int LED_PIN = 2;

void setup() {
  pinMode(LED_PIN, OUTPUT);
}

void loop() {
  digitalWrite(LED_PIN, HIGH);  // LED on
  delay(500);                   // wait half a second
  digitalWrite(LED_PIN, LOW);   // LED off
  delay(500);
}
`,
      explain: ["LED_PIN is the number of the pin the LED is wired to.", "setup() runs once. It makes the pin an output.", "loop() runs again and again. HIGH turns the LED on and LOW turns it off.", "delay(500) waits 500 milliseconds."],
    },
    {
      id: "button",
      title: "Read the BOOT button",
      filename: "button.ino",
      libraries: [],
      code: `// The BOOT button is wired to GPIO 0 and reads LOW when pressed.
const int BUTTON_PIN = 0;

void setup() {
  Serial.begin(115200);
  pinMode(BUTTON_PIN, INPUT_PULLUP);  // the pin reads HIGH until the button pulls it LOW
}

void loop() {
  if (digitalRead(BUTTON_PIN) == LOW) {
    Serial.println("Button pressed");
    delay(300);                       // wait so one press prints one line
  }
}
`,
      explain: ["INPUT_PULLUP turns on a small resistor inside the chip that holds the pin HIGH.", "Pressing the button connects the pin to GND, so it reads LOW.", "The short delay stops one press from printing many lines."],
    },
    {
      id: "wifi",
      title: "Connect to Wi-Fi",
      filename: "wifi_connect.ino",
      libraries: [],
      code: `#include <WiFi.h>

const char* WIFI_NAME = "YOUR_WIFI_NAME";          // type your own network name
const char* WIFI_PASSWORD = "YOUR_WIFI_PASSWORD";  // and your password

void setup() {
  Serial.begin(115200);
  WiFi.begin(WIFI_NAME, WIFI_PASSWORD);
  Serial.print("Connecting");
  while (WiFi.status() != WL_CONNECTED) {
    delay(500);
    Serial.print(".");
  }
  Serial.println();
  Serial.print("Connected. IP address: ");
  Serial.println(WiFi.localIP());
}

void loop() {
}
`,
      explain: ["WiFi.begin starts the connection.", "The loop waits and prints a dot every half second until the board is connected.", "WiFi.localIP() is the address your router gave the board.", "The ESP32 only joins 2.4 GHz networks."],
    },
    {
      id: "mqtt",
      title: "Publish a reading over MQTT",
      filename: "mqtt_publish.ino",
      libraries: ["PubSubClient"],
      code: `#include <WiFi.h>
#include <PubSubClient.h>

const char* WIFI_NAME = "YOUR_WIFI_NAME";
const char* WIFI_PASSWORD = "YOUR_WIFI_PASSWORD";
const char* MQTT_HOST = "YOUR_BROKER_HOST";     // the broker your mentor gives you
const int MQTT_PORT = 1883;
const char* TOPIC = "aurix/YOUR_TEAM/uptime";   // use your own team name in the topic

WiFiClient net;
PubSubClient mqtt(net);

void connectWifi() {
  WiFi.begin(WIFI_NAME, WIFI_PASSWORD);
  while (WiFi.status() != WL_CONNECTED) delay(500);
}

void connectMqtt() {
  while (!mqtt.connected()) {
    if (!mqtt.connect("aurix-YOUR_TEAM")) delay(2000);   // try again in 2 seconds
  }
}

void setup() {
  Serial.begin(115200);
  connectWifi();
  mqtt.setServer(MQTT_HOST, MQTT_PORT);
}

void loop() {
  if (!mqtt.connected()) connectMqtt();
  mqtt.loop();

  static unsigned long last = 0;
  if (millis() - last > 5000) {          // every 5 seconds
    last = millis();
    char msg[24];
    snprintf(msg, sizeof(msg), "%lu", millis() / 1000);
    mqtt.publish(TOPIC, msg);
    Serial.println(msg);
  }
}
`,
      explain: ["MQTT sends small messages to a topic on a broker. Your dashboard reads the same topic.", "connectWifi and connectMqtt keep the board online, even after a drop.", "Every 5 seconds the board publishes how long it has been running.", "Do not send personal data. Pick a topic name that is unique to your team."],
    },
  ],
  safety: [
    "Never connect 5 V to a GPIO pin. The ESP32 works at 3.3 V only.",
    "Power off before you change any wiring.",
    "Take no more than about 12 mA from a single pin. Use a module or a transistor for bigger loads.",
    "Use a good USB cable and port. A weak supply makes the board reset when a servo moves.",
  ],
  mistakes: [
    { mistake: "The upload fails with 'Connecting......'", fix: "Hold the BOOT button while it connects, check the cable carries data, and pick the right port." },
    { mistake: "Reading analog values on GPIO 25, 26 or 27 while Wi-Fi is on", fix: "Use the ADC1 pins instead: GPIO 32, 33, 34, 35, 36 or 39." },
    { mistake: "Wiring a part to GPIO 12", fix: "Avoid it. A part that pulls it HIGH at start-up can stop the board from booting." },
    { mistake: "Powering a servo or relay from the 3V3 pin", fix: "Use the VIN pin (5 V) for 5 V parts." },
  ],
  usedIn: everyTrack("The controller that reads the sensors, makes the decisions, drives the outputs and sends data over Wi-Fi."),
  recognitionHints:
    "A black rectangular board about 5 cm by 2.8 cm. One end has a silver metal shield (the WROOM-32 module) with a printed zigzag antenna strip beyond it. The other end has a micro-USB socket and two small push buttons marked EN and BOOT. Two rows of 15 pin holes are labelled D2, D4, VIN, 3V3, GND and so on. Do not confuse it with an Arduino Uno (bigger, with a full-size USB-B socket) or a NodeMCU ESP8266 (similar shape, but it says NodeMCU and has a smaller metal shield).",
};

export const breadboard: PartGuide = {
  id: "breadboard",
  name: PART_NAMES.breadboard,
  short: PART_SHORT.breadboard,
  aliases: ["breadboard", "protoboard", "solderless board", "830 point"],
  category: "prototyping",
  tagline: "Build and change a circuit without any soldering.",
  what: "A breadboard is a plastic board full of small holes. Metal strips under the holes join them in groups. You push parts and jumper wires into the holes to build a circuit.",
  why: "Every prototype starts here. You can move a wire in seconds, so you can test ideas quickly and fix mistakes.",
  how: [
    "Put the board with the red and blue lines along the long edges. These are the power rails.",
    "Know the groups: the five holes in one short row (a to e, or f to j) are joined. The two halves are not joined to each other.",
    "Use the rails for power: red line for 3.3 V or 5 V, blue line for GND. Join a rail to the ESP32 with one jumper wire.",
    "Push each part's pin into its own row, then use jumper wires to join rows together.",
    "Place the ESP32 so the pins have a free hole beside them. If your board covers every hole, put it on its own breadboard.",
    "Check the whole circuit once more, then connect the USB cable.",
  ],
  tryThis: [
    { title: "Map the rows", task: "Use the multimeter in continuity mode to find which holes are joined." },
    { title: "Check the rails", task: "Find out whether the power rails run the full length or split in the middle." },
    { title: "Build a tidy layout", task: "Wire an LED with a resistor and a button using only short, colour-coded wires." },
  ],
  specs: [
    { label: "Tie points", value: "830" },
    { label: "Hole spacing", value: "2.54 mm (0.1 inch)" },
    { label: "Size", value: "about 165 x 55 mm" },
    { label: "Power rails", value: "2 on each long edge" },
    { label: "Wire size", value: "22 AWG solid core wire fits best" },
  ],
  pins: [],
  wiringOptions: [],
  wiring: [],
  code: [],
  safety: ["Power off before you move a wire or a part.", "Never force a thick lead into a hole. It can spread the clip and make the hole loose.", "Keep drinks away from your circuit."],
  mistakes: [
    { mistake: "Plugging a part into the rail holes by mistake", fix: "Keep part pins in the numbered rows and use the rails only for power and GND." },
    { mistake: "Both legs of a part sit in the same five-hole row", fix: "Put each leg in a different row, or the part is shorted out." },
    { mistake: "Assuming the rails run the full length", fix: "On many boards the rail is split in the middle. Test it with the multimeter or bridge the gap with a wire." },
    { mistake: "A loose wire that works only when you touch it", fix: "Push it in fully, or replace the wire. Use the wiggle test before you blame the code." },
  ],
  usedIn: everyTrack("The base for the circuit and for the wires between parts."),
  recognitionHints:
    "A white or ivory plastic rectangle about 16.5 cm by 5.5 cm covered with a grid of small square holes, with a groove down the middle and red and blue lines along the long edges. It has numbers and letters printed on the sides. Do not confuse it with a protoboard (a green PCB with copper pads and no groove).",
};

export const jumpers: PartGuide = {
  id: "jumpers",
  name: PART_NAMES.jumpers,
  short: PART_SHORT.jumpers,
  aliases: ["jumper wires", "dupont", "wires", "jumper"],
  category: "cable",
  tagline: "Coloured wires that join your parts together.",
  what: "Jumper wires are short wires with a metal pin (male) or a small socket (female) at each end. The set has male to male, male to female and female to female wires.",
  why: "They link the ESP32, the breadboard and your sensors without soldering. Short, tidy wires also make your circuit easier to debug.",
  how: [
    "Pick male to male wires to go from breadboard to breadboard or breadboard to ESP32 pins.",
    "Pick male to female wires to go from a module's pins to the breadboard.",
    "Use a colour habit: red for 3.3 V or 5 V, black for GND, other colours for signals.",
    "Grip the plastic end, not the wire, when you pull a jumper out.",
    "Keep wires as short as possible. Long loose wires pick up noise and come loose.",
    "Label the end of important wires with a small strip of tape.",
  ],
  tryThis: [
    { title: "Test every wire", task: "Check each jumper with the multimeter in continuity mode and set aside any that beep intermittently." },
    { title: "Colour code a circuit", task: "Rewire a small circuit so every power wire is red and every GND wire is black." },
    { title: "Cut the clutter", task: "Rebuild a circuit with the shortest wires you can and compare how tidy it looks." },
  ],
  specs: [
    { label: "Types", value: "male-male, male-female, female-female" },
    { label: "Pin spacing", value: "2.54 mm" },
    { label: "Length", value: "about 10 to 20 cm" },
    { label: "Current", value: "fine for signals and small loads" },
  ],
  pins: [],
  wiringOptions: [],
  wiring: [],
  code: [],
  safety: ["Power off before you change wires.", "Never pull on the wire itself. Hold the plastic end.", "Throw away wires with a bent pin or a bare, cracked cover."],
  mistakes: [
    { mistake: "A wire looks connected but is not", fix: "Wires can break inside the cover. Test with continuity." },
    { mistake: "A bent pin pushed into the breadboard", fix: "Straighten it with pliers or use another wire." },
    { mistake: "Same colour for everything", fix: "Keep red for power and black for GND so a quick look finds mistakes." },
  ],
  usedIn: everyTrack("Joins the ESP32, the breadboard and every sensor or output."),
  recognitionHints:
    "A bundle of thin coloured wires (red, black, yellow, green and more) about 10 to 20 cm long, each with a small black plastic housing at the ends. Male ends show a metal pin, female ends show a small square socket. Sold as a ribbon or a loose set.",
};

export const usbCable: PartGuide = {
  id: "usb-cable",
  name: PART_NAMES["usb-cable"],
  short: PART_SHORT["usb-cable"],
  aliases: ["usb cable", "micro usb", "data cable", "usb"],
  category: "cable",
  tagline: "Power and programming link between your PC and the ESP32.",
  what: "A USB cable with a flat USB-A plug at one end and a micro-USB plug at the other. A data cable carries both power and data.",
  why: "You upload code and read the Serial Monitor through it. It is also the 5 V supply for the ESP32 and the parts on VIN.",
  how: [
    "Plug the micro-USB end into the ESP32 and the flat end into your PC or a power bank.",
    "Wait for the new port to appear in the Arduino IDE under Tools, Port.",
    "If no port appears, try another cable. Some cables carry power only.",
    "If still nothing appears, install the CP2102 or CH340 driver for your board.",
    "Run a power bank test: unplug from the PC and power the board from a power bank.",
    "Keep the cable short and not tightly bent.",
  ],
  tryThis: [
    { title: "Tell data from power-only", task: "Plug in each cable. The ones that make a port appear are data cables. Mark the others with tape." },
    { title: "Power bank test", task: "Run your sketch from a power bank and check it does not switch off after a few seconds." },
    { title: "Find the brown-out", task: "Move a servo while on a weak cable and watch whether the board resets." },
  ],
  specs: [
    { label: "Plugs", value: "USB-A to micro-USB" },
    { label: "Supply", value: "5 V from the USB port" },
    { label: "Data", value: "yes (a power-only cable has no data wires)" },
    { label: "Good length", value: "under 1 m for stable power" },
  ],
  pins: [],
  wiringOptions: [],
  wiring: [],
  code: [],
  safety: ["Use only the supplied cable or a good quality one.", "Unplug before changing wires on the board.", "Do not bend the plug sideways while it is in the socket."],
  mistakes: [
    { mistake: "No port shows up", fix: "The cable is probably power-only. Swap it and check the driver." },
    { mistake: "The board resets when the servo moves", fix: "Use a shorter cable, a better port or a power bank and keep the servo wires short." },
    { mistake: "The plug is loose", fix: "Replace the cable. Loose plugs cause random resets." },
  ],
  usedIn: everyTrack("Powers the board and uploads your code."),
  recognitionHints:
    "A black or white cable about 0.5 to 1 m long with a flat rectangular USB-A plug at one end and a small trapezoid micro-USB plug at the other. Do not confuse it with a USB-C cable (smaller, oval plug) or a power-only charging lead (looks identical, so the port test is the only way to tell).",
};

export const storageBox: PartGuide = {
  id: "storage-box",
  name: PART_NAMES["storage-box"],
  short: PART_SHORT["storage-box"],
  aliases: ["storage box", "box", "organiser", "kit box"],
  category: "storage",
  tagline: "Your team's box for the kit and the finished unit.",
  what: "A plastic box with small compartments. It keeps your parts together, labelled and safe.",
  why: "Loose parts get lost and bent. A tidy box also holds your mounted prototype safely between sessions.",
  how: [
    "Write your team name on the lid.",
    "Put each type of part in its own compartment.",
    "Keep a printed kit list inside the lid and tick parts off when you return them.",
    "Keep sensors in anti-static bags or foam.",
    "Never leave the box on the lab floor.",
    "Return the box at the end of the cycle.",
  ],
  tryThis: [
    { title: "Check the list", task: "Lay the parts out and check them against your kit list with a volunteer." },
    { title: "Plan the layout", task: "Decide which compartment holds sensors, wires and tools, and label them." },
    { title: "Pack for Demo Day", task: "Pack the box so your unit and your test parts travel without damage." },
  ],
  specs: [
    { label: "Type", value: "plastic compartment organiser with a lid" },
    { label: "One per team", value: "yes" },
    { label: "Use", value: "kit parts and the finished unit" },
  ],
  pins: [],
  wiringOptions: [],
  wiring: [],
  code: [],
  safety: ["Keep the box closed when you are away from the bench.", "Do not store wet parts in it.", "Do not stack heavy items on the box."],
  mistakes: [
    { mistake: "Mixing small parts in one compartment", fix: "Give each part type its own compartment." },
    { mistake: "Forgetting to list what you took out", fix: "Tell the lab volunteer when you take or return anything." },
    { mistake: "Leaving the lid open", fix: "Small parts fall out and static dust gets in. Close it." },
  ],
  usedIn: everyTrack("Keeps the team's kit safe and holds the finished unit."),
  recognitionHints:
    "A clear or light grey plastic box with a hinged lid and many small compartments inside, about the size of a paperback book. Often used for screws or fishing tackle.",
};

export const basicKit: PartGuide = {
  id: "basic-kit",
  name: PART_NAMES["basic-kit"],
  short: PART_SHORT["basic-kit"],
  aliases: ["resistor kit", "led kit", "button", "resistors", "leds", "basic kit"],
  category: "prototyping",
  tagline: "Resistors, LEDs and buttons shared by a whole family of teams.",
  what: "A small tray of everyday parts: resistors of several values, 5 mm LEDs in different colours and push buttons. They are the small parts that tie the bigger modules together.",
  why: "You need resistors for the voltage dividers (HC-SR04 ECHO, MQ-2), LEDs for quick status lights and buttons for calibration. One kit is shared, so borrow it and return it.",
  how: [
    "Borrow the kit from the lab desk and return it when you are done.",
    "Read a resistor with its colour bands: 220 ohm is red red brown, 1 kilo-ohm is brown black red, 2 kilo-ohm is red black red, 10 kilo-ohm is brown black orange, 20 kilo-ohm is red black orange.",
    "An LED has a long leg (plus, anode) and a short leg (minus, cathode). Always put a 220 ohm resistor in series.",
    "Wire an LED: GPIO, 220 ohm resistor, LED long leg to short leg, GND.",
    "A push button joins its legs when pressed. Wire one leg to a GPIO set to INPUT_PULLUP and the other to GND.",
    "Check a resistor with the multimeter before you use it in a divider.",
  ],
  tryThis: [
    { title: "Read the bands", task: "Pick five resistors, read their colour bands and confirm each with the multimeter." },
    { title: "Make a divider", task: "Build a 1 kilo-ohm and 2 kilo-ohm divider from 5 V and measure the middle point." },
    { title: "Button and LED", task: "Make an LED switch on only while a button is pressed, using INPUT_PULLUP." },
  ],
  specs: [
    { label: "LEDs", value: "5 mm, red, green, yellow, blue" },
    { label: "Resistors", value: "220 ohm, 1k, 2k, 10k, 20k and more" },
    { label: "Buttons", value: "tactile push buttons" },
    { label: "Shared", value: "one kit per family of teams" },
  ],
  pins: [],
  wiringOptions: [],
  wiring: [],
  code: [],
  safety: ["Never connect an LED without a resistor. It can burn out the LED or the pin.", "Power off before wiring.", "Do not bend LED legs close to the body."],
  mistakes: [
    { mistake: "An LED that never lights", fix: "It is probably the wrong way round. Swap the legs." },
    { mistake: "A divider with the wrong resistor values", fix: "Read the bands again and measure the resistors with the multimeter." },
    { mistake: "Keeping the shared kit all week", fix: "Return it at the end of each session so other teams can use it." },
  ],
  usedIn: [],
  recognitionHints:
    "A small tray or bag with 5 mm LEDs in red, green, yellow and blue, many small beige resistors with coloured bands, and small black square push buttons with four legs. Not to be confused with the sensor modules: these parts have no board, only legs.",
};

export const multimeter: PartGuide = {
  id: "multimeter",
  name: PART_NAMES.multimeter,
  short: PART_SHORT.multimeter,
  aliases: ["multimeter", "dmm", "meter", "voltmeter"],
  category: "tool",
  tagline: "Check voltage, continuity and resistance before and after you build.",
  what: "A handheld meter with a dial, a small screen and two probes. It measures voltage, resistance and whether two points are connected.",
  why: "It finds loose wires, wrong voltages and wrong resistors in minutes. It is the main debugging instrument of the lab and it is shared by all teams.",
  how: [
    "Plug the black probe into COM and the red probe into the jack marked V and ohm.",
    "For continuity, turn the dial to the beep symbol and touch the two ends. A beep means they are joined.",
    "For DC voltage, turn the dial to V with a straight line, touch black to GND and red to the point you want to measure.",
    "For resistance, switch the circuit off, turn the dial to ohm and touch both ends of the part.",
    "Read the screen. A 3V3 pin should read about 3.3 V and VIN about 5 V.",
    "Turn the dial to OFF and return the meter when you are done.",
  ],
  tryThis: [
    { title: "Measure the rails", task: "Measure 3V3 and VIN on your ESP32 and write the values in your log." },
    { title: "Check a divider", task: "Measure the output of the ECHO divider before you connect the sensor." },
    { title: "Trace a fault", task: "Use continuity to find which wire in a circuit is broken." },
  ],
  specs: [
    { label: "Modes", value: "DC volts, resistance, continuity" },
    { label: "Probes", value: "red and black" },
    { label: "Shared", value: "one for the whole lab" },
  ],
  pins: [],
  wiringOptions: [],
  wiring: [],
  code: [],
  safety: [
    "Never measure mains voltage in this lab.",
    "Never use the current (A) jacks on a live board.",
    "Switch the circuit off before you measure resistance or continuity.",
    "Turn the dial to OFF when you finish so the battery lasts.",
  ],
  mistakes: [
    { mistake: "Measuring resistance on a powered circuit", fix: "Switch off first, or the reading is wrong and the meter can be damaged." },
    { mistake: "Red probe in the current jack", fix: "Keep it in the V and ohm jack unless a mentor tells you otherwise." },
    { mistake: "Dial on the wrong range", fix: "Start at the highest DC range and step down." },
  ],
  usedIn: [],
  recognitionHints:
    "A handheld digital multimeter: a yellow or black plastic body with a small LCD screen, a large round dial with a ring of symbols and three input sockets at the bottom, with a red and a black cable ending in pointed probes.",
};
