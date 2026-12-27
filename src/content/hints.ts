// Pre-made three-step hint ladders for every `tryThis` exercise across all 19 part guides.
// All items carry `reviewed: false` until mentors sign off in docs/REVIEW.md.
import type { PartId } from "./part-types";

export interface HintLadder {
  taskTitle: string;
  hints: readonly [string, string, string]; // [nudge, pointer, near-answer]
  reviewed: false;
}

export const PART_HINTS: Record<PartId, readonly HintLadder[]> = {
  esp32: [
    {
      taskTitle: "Blink the on-board LED",
      hints: [
        "Check which pin controls the built-in blue LED on this DevKit.",
        "The on-board LED is wired to GPIO2 and needs pinMode(2, OUTPUT) in setup().",
        "Inside loop(), call digitalWrite(2, HIGH); delay(500); digitalWrite(2, LOW); delay(500);",
      ],
      reviewed: false,
    },
    {
      taskTitle: "Read a button",
      hints: [
        "A floating input flips randomly when nothing is pressed.",
        "Use INPUT_PULLUP so the pin reads HIGH at rest and LOW when pressed to GND.",
        "Connect one button leg to GPIO18 and the other to GND; check digitalRead(18) == LOW.",
      ],
      reviewed: false,
    },
    {
      taskTitle: "Go online",
      hints: [
        "The ESP32 radio only connects to 2.4 GHz networks, not 5 GHz-only hotspots.",
        "Print WiFi.status() dots in Serial at 115200 baud while connecting so you see progress.",
        "Call WiFi.begin(ssid, pass); wait until WiFi.status() == WL_CONNECTED, then print WiFi.localIP().",
      ],
      reviewed: false,
    },
  ],
  breadboard: [
    {
      taskTitle: "Map the rows",
      hints: [
        "Remember which holes share metal clips under the plastic.",
        "Five holes labeled a–e on one side of the center gap are joined together; f–j are separate.",
        "Put one multimeter probe in 10a and test 10e (beeps), then 10f (silent) and 11a (silent).",
      ],
      reviewed: false,
    },
    {
      taskTitle: "Check the rails",
      hints: [
        "Some 830-point breadboards split the side power rails in half.",
        "Look at the red and blue stripe along the edge; a gap in the printed line means a split rail.",
        "Test continuity from hole 1 to hole 50 on the red rail; add a short jumper across the gap if silent.",
      ],
      reviewed: false,
    },
    {
      taskTitle: "Build a tidy layout",
      hints: [
        "Keep power rails clearly assigned before adding signals.",
        "Run 3V3/VIN to red, GND to blue, and keep signal jumpers short and flat against the board.",
        "Place the ESP32 straddling the center gap, power sensors on one side, and colour-code GND black/brown.",
      ],
      reviewed: false,
    },
  ],
  jumpers: [
    {
      taskTitle: "Test every wire",
      hints: [
        "Cheap jumpers sometimes fail invisibly inside the crimped collar.",
        "Set your multimeter to continuity (beep) mode and probe both metal ends.",
        "Touch the probes together first to confirm the beep, then gently wiggle each wire while testing it.",
      ],
      reviewed: false,
    },
    {
      taskTitle: "Colour code a circuit",
      hints: [
        "Consistent colours catch reversed power wires before you plug in USB.",
        "Reserve red for power, black or brown for GND, and distinct colours for data lines.",
        "Keep red on 3V3/VIN, black on GND, yellow/blue on I2C SDA/SCL, and orange/green on sensor signals.",
      ],
      reviewed: false,
    },
    {
      taskTitle: "Cut the clutter",
      hints: [
        "Tall looping wires snag easily and pull out loose headers.",
        "Use male-to-male wires on the breadboard and female-to-male only to off-board headers.",
        "Bundle signal runs flat along the board edge and pull wires out by the black plastic housing, not the wire.",
      ],
      reviewed: false,
    },
  ],
  "usb-cable": [
    {
      taskTitle: "Tell data from power-only",
      hints: [
        "Charging cables light the red LED on the ESP32 but never show a COM port.",
        "Open Device Manager / port list before and after plugging in the board.",
        "If no new USB serial port appears after trying another USB slot, swap to a known data cable.",
      ],
      reviewed: false,
    },
    {
      taskTitle: "Power bank test",
      hints: [
        "Many power banks shut off automatically when current draw is very small.",
        "Watch the ESP32 power LED for 30 seconds after unplugging from the laptop.",
        "Run the board on USB from your laptop during debugging, and verify a power bank stays awake when idle.",
      ],
      reviewed: false,
    },
    {
      taskTitle: "Find the brown-out",
      hints: [
        "Check Serial Monitor when the board suddenly restarts while Wi-Fi or a servo starts.",
        "A message saying 'Brownout detector was triggered' points to voltage sagging under peak load.",
        "Try a shorter thicker USB data cable and keep servos off the 3V3 rail (power them from 5 V VIN).",
      ],
      reviewed: false,
    },
  ],
  hcsr04: [
    {
      taskTitle: "Ruler test",
      hints: [
        "Hold a flat hard book perpendicular to the two metal transducers.",
        "Compare Serial distance readings against a ruler at 10 cm, 25 cm, and 50 cm.",
        "Sound travels ~0.0343 cm/µs round-trip, so divide pulseIn(ECHO, HIGH) * 0.0343 by 2.0.",
      ],
      reviewed: false,
    },
    {
      taskTitle: "Median filter",
      hints: [
        "Single ultrasonic echoes sometimes jump sharply on angled surfaces.",
        "Take five quick readings, sort them, and pick the middle value instead of averaging spikes.",
        "Store 5 readings in an array, wait 60 ms between pings, sort ascending, and return samples[2].",
      ],
      reviewed: false,
    },
    {
      taskTitle: "Closer means faster",
      hints: [
        "Link the measured distance to an alert interval.",
        "Map shorter distances to shorter delays between buzzer chirps (avoid blocking forever with huge delays).",
        "If distance < 50 cm, set interval = map(dist, 5, 50, 80, 600) and beep when millis() passes lastBeep + interval.",
      ],
      reviewed: false,
    },
  ],
  "ir-obstacle": [
    {
      taskTitle: "Find the range",
      hints: [
        "Remember the small blue potentiometer adjusts detection sensitivity.",
        "Test against a white card versus a dark matte cloth at different distances.",
        "Turn the trimmer slowly while watching the second green indicator LED switch on and off at your target gap.",
      ],
      reviewed: false,
    },
    {
      taskTitle: "Count the passes",
      hints: [
        "Counting whenever OUT == LOW counts the same hand hundreds of times per second.",
        "Count only the transition edge from HIGH (clear) to LOW (blocked).",
        "Track lastState = HIGH; increment count only when curState == LOW && lastState == HIGH, then wait 30 ms.",
      ],
      reviewed: false,
    },
    {
      taskTitle: "Which way?",
      hints: [
        "One sensor tells you someone passed, not their direction.",
        "Place two IR modules a few centimetres apart in a row along the doorway.",
        "If sensor A triggers before sensor B, count an entry; if B triggers before A, count an exit.",
      ],
      reviewed: false,
    },
  ],
  sg90: [
    {
      taskTitle: "Sweep",
      hints: [
        "Check your servo wire colours: brown is GND, red is 5 V (VIN), orange is signal.",
        "Attach the ESP32Servo library to a safe PWM pin and step the angle smoothly.",
        "Loop angle from 0 to 180 and back with servo.write(angle); delay(15);",
      ],
      reviewed: false,
    },
    {
      taskTitle: "Barrier arm",
      hints: [
        "Real arms rarely need the full 0–180° swing and can jam against the box.",
        "Limit angles to a safe range like 10° (closed) and 95° (open).",
        "Start closed in setup(), open to 95° when triggered, and return to 10° after a clear delay.",
      ],
      reviewed: false,
    },
    {
      taskTitle: "Timed latch",
      hints: [
        "Avoid delay(5000) so buttons and sensors stay responsive while the arm is open.",
        "Store the timestamp when you opened the gate using millis().",
        "Check if (isOpen && millis() - openedAt >= 3000) { servo.write(CLOSED_ANGLE); isOpen = false; }",
      ],
      reviewed: false,
    },
  ],
  buzzer: [
    {
      taskTitle: "Three beeps",
      hints: [
        "Active buzzers make a tone from plain digital HIGH/LOW; passive buzzers need a frequency.",
        "Loop three times toggling the signal pin with short on and off waits.",
        "for (int i = 0; i < 3; i++) { digitalWrite(PIN, HIGH); delay(120); digitalWrite(PIN, LOW); delay(120); }",
      ],
      reviewed: false,
    },
    {
      taskTitle: "Closer means faster",
      hints: [
        "Pair a distance or threshold check with a changing pause between chirps.",
        "Use millis() to trigger short beeps faster as the object nears.",
        "Beep for 60 ms every map(constrain(dist, 5, 50), 5, 50, 80, 500) ms.",
      ],
      reviewed: false,
    },
    {
      taskTitle: "Confirm and reject",
      hints: [
        "Users distinguish success from failure faster by rhythm than by looking at a screen.",
        "Use one crisp short beep for accepted and two longer low beeps for rejected.",
        "Write confirmBeep() (1×100 ms) and rejectBeep() (2×250 ms with a 100 ms gap), or use tone() on a passive buzzer.",
      ],
      reviewed: false,
    },
  ],
  rc522: [
    {
      taskTitle: "Read a UID",
      hints: [
        "Double-check the supply rail FIRST: RC522 is strictly 3.3 V.",
        "Use default VSPI pins (SCK 18, MISO 19, MOSI 23, SDA/SS 5) and RST on GPIO22.",
        "Call mfrc522.PICC_IsNewCardPresent() && mfrc522.PICC_ReadCardSerial(), then print mfrc522.uid.uidByte in hex.",
      ],
      reviewed: false,
    },
    {
      taskTitle: "Guest list",
      hints: [
        "Compare the scanned UID string against a small array of allowed card IDs.",
        "Format each byte as two uppercase hex digits so leading zeros match reliably.",
        "Store allowed tags like const char* ALLOWED[] = {\"A1B2C3D4\"}; and loop with strcmp() to grant or deny.",
      ],
      reviewed: false,
    },
    {
      taskTitle: "No double taps",
      hints: [
        "Holding a card against the reader triggers repeated reads every loop cycle.",
        "Remember the last UID and when it was scanned, or halt the card after reading.",
        "Call mfrc522.PICC_HaltA() and ignore the same UID for 2000 ms using millis().",
      ],
      reviewed: false,
    },
  ],
  keypad4x4: [
    {
      taskTitle: "Key echo",
      hints: [
        "Avoid input-only pins (34–39) on row pins that need internal pull-ups or output drive.",
        "Verify all 4 row pins and 4 column pins in your Keypad library arrays match your physical header order.",
        "Call char k = keypad.getKey(); and if (k) Serial.println(k);",
      ],
      reviewed: false,
    },
    {
      taskTitle: "PIN entry",
      hints: [
        "Collect digits into a String buffer until the user presses the submit key (like '#').",
        "Use '*' to clear the buffer if someone makes a typo.",
        "On digit keys append to entered (max length 4); on '#' compare entered == \"1234\" and clear entered.",
      ],
      reviewed: false,
    },
    {
      taskTitle: "Three strikes",
      hints: [
        "Count consecutive wrong PIN attempts and reset the count on a valid PIN.",
        "When strikes reach 3, ignore keypad input until a cooldown window finishes.",
        "Store lockUntil = millis() + 10000; while (millis() < lockUntil) skip accepting '#'.",
      ],
      reviewed: false,
    },
  ],
  pir: [
    {
      taskTitle: "Find the range",
      hints: [
        "Wait ~30–60 seconds after powering the PIR so it calibrates to the room.",
        "Keep the module still and face it away from direct sunlight or warm air vents.",
        "Walk across its dome laterally (side-to-side works best) and note the distance where OUT turns HIGH.",
      ],
      reviewed: false,
    },
    {
      taskTitle: "Sit still",
      hints: [
        "PIR sensors detect changes in heat, not stationary people.",
        "Notice how long OUT stays HIGH after motion stops (controlled by the time trimmer).",
        "Time the hold period in Serial when you sit perfectly still after waving your hand.",
      ],
      reviewed: false,
    },
    {
      taskTitle: "Wake and sleep",
      hints: [
        "Hold an LED or OLED awake for a grace window after the last motion trigger.",
        "Record lastMotion = millis() whenever digitalRead(PIR_PIN) == HIGH.",
        "Keep the display awake while millis() - lastMotion < 15000, then clear or sleep it.",
      ],
      reviewed: false,
    },
  ],
  dht11: [
    {
      taskTitle: "Breath test",
      hints: [
        "DHT11 updates slowly — never poll it faster than once every 1–2 seconds.",
        "Check for isnan(temp) || isnan(hum) before printing so wiring glitches show clearly.",
        "Print temperature and humidity every 2000 ms, then gently exhale near the blue grille to see humidity jump.",
      ],
      reviewed: false,
    },
    {
      taskTitle: "Check it against a thermometer",
      hints: [
        "Low-cost DHT11 sensors typically differ by ±1–2 °C from a reference reading.",
        "Leave both sensors side-by-side away from your laptop exhaust for two minutes.",
        "Write down Expected (reference), Measured (DHT11), and Error = Measured - Expected in your test log.",
      ],
      reviewed: false,
    },
    {
      taskTitle: "Fan with a gap",
      hints: [
        "Switching on and off at one exact number makes relays chatter loudly.",
        "Use hysteresis: a higher threshold to turn on and a lower threshold to turn off.",
        "Turn ON when temp >= 30.0 and turn OFF only when temp <= 28.0.",
      ],
      reviewed: false,
    },
  ],
  ldr: [
    {
      taskTitle: "Light meter",
      hints: [
        "Use an ADC1 pin (GPIO32, 33, 34, 35, 36, or 39) if Wi-Fi will be enabled.",
        "Print raw analogRead() values in bright room light and while covering the LDR with your palm.",
        "Record both numbers to pick a midpoint threshold halfway between bright and dark.",
      ],
      reviewed: false,
    },
    {
      taskTitle: "Door detector",
      hints: [
        "Check whether your module reads higher or lower when light drops.",
        "Most LDR modules trigger a sharp drop or rise inside a closed box or cabinet.",
        "Flag door-open when the light reading crosses your measured dark midpoint for more than 200 ms.",
      ],
      reviewed: false,
    },
    {
      taskTitle: "Smooth it",
      hints: [
        "Room lights flicker slightly and make raw readings bounce.",
        "Average the last 8–10 samples before comparing against your threshold.",
        "Keep a running sum or use ema = 0.8 * ema + 0.2 * analogRead(PIN) every 100 ms.",
      ],
      reviewed: false,
    },
  ],
  mq2: [
    {
      taskTitle: "Find your baseline",
      hints: [
        "The internal heater needs warm-up time before readings settle.",
        "Power VCC from 5 V (VIN) and ALWAYS put a voltage divider on AO/DO before entering an ESP32 pin.",
        "Read clean-air values every 5 seconds for 2–3 minutes and note the steady baseline.",
      ],
      reviewed: false,
    },
    {
      taskTitle: "Smoke test",
      hints: [
        "Never use open flame near the breadboard; use a blown-out incense stick or alcohol wipe vapour.",
        "Watch both the raw AO number and the DO LED as vapour passes nearby.",
        "Record baseline, peak reading, and recovery time back to baseline in your test log.",
      ],
      reviewed: false,
    },
    {
      taskTitle: "Alarm with a gap",
      hints: [
        "Gas readings drift slightly around a single trigger point.",
        "Trigger the alarm well above baseline, and silence it only after reading drops lower.",
        "Sound alarm when value > baseline + 250; clear alarm when value < baseline + 120.",
      ],
      reviewed: false,
    },
  ],
  relay: [
    {
      taskTitle: "Click test",
      hints: [
        "Test only the low-voltage click and indicator LED first — keep COM/NO/NC completely empty.",
        "Many 5 V relay boards are active-LOW (LOW clicks on, HIGH turns off).",
        "Toggle the IN pin every 2 seconds and listen for a crisp click as the LED alternates.",
      ],
      reviewed: false,
    },
    {
      taskTitle: "Fan on a timer",
      hints: [
        "Use a small 5 V DC USB fan or LED test load — NEVER mains AC power.",
        "Track the start time with millis() instead of blocking inside delay().",
        "Set IN to the ON level, save startedAt = millis(), and switch OFF when millis() - startedAt >= 5000.",
      ],
      reviewed: false,
    },
    {
      taskTitle: "Safe start",
      hints: [
        "Avoid boot-strapping pins that glitch briefly when the ESP32 resets.",
        "Write the OFF state to the output pin BEFORE or right as you call pinMode(PIN, OUTPUT).",
        "Use digitalWrite(RELAY_PIN, HIGH); pinMode(RELAY_PIN, OUTPUT); on an active-LOW relay so it stays off at boot.",
      ],
      reviewed: false,
    },
  ],
  oled: [
    {
      taskTitle: "Hello",
      hints: [
        "Verify I2C wires: SDA to GPIO21 and SCL to GPIO22, and power from 3V3.",
        "Run the I2C address finder sketch if the screen stays black (usually 0x3C).",
        "Call display.begin(SSD1306_SWITCHCAPVCC, 0x3C), clearDisplay(), println(\"Hello\"), and display().",
      ],
      reviewed: false,
    },
    {
      taskTitle: "Live number",
      hints: [
        "Drawing new text on top of old text turns into a solid white block.",
        "Call display.clearDisplay() before printing each updated frame.",
        "Update only every 250 ms or when the number changes, ending every update with display.display().",
      ],
      reviewed: false,
    },
    {
      taskTitle: "Status screen",
      hints: [
        "Reserve the top 16 pixels (often yellow on dual-colour panels) for a clean header.",
        "Split the screen into title, main reading, and one short status/alert line.",
        "Draw cursor (0,0) text size 1 for header, (0,20) size 2 for the reading, and (0,48) size 1 for state.",
      ],
      reviewed: false,
    },
  ],
  "storage-box": [
    {
      taskTitle: "Check the list",
      hints: [
        "Tick off every module against your track kit sheet before leaving the desk.",
        "Check small loose parts (tags, buzzer, jumper bundles) first.",
        "Verify the ESP32, USB data cable, breadboard, and multimeter are all accounted for in writing.",
      ],
      reviewed: false,
    },
    {
      taskTitle: "Plan the layout",
      hints: [
        "Keep sharp header pins away from screens and flexible sensor domes.",
        "Put heavy items on the bottom and delicate displays in their foam or small zip bag.",
        "Separate ESP32/OLED in anti-static sleeve or corner compartment from loose resistors and wires.",
      ],
      reviewed: false,
    },
    {
      taskTitle: "Pack for Demo Day",
      hints: [
        "Think about what breaks during a live 3-minute demo.",
        "Include a short flat screwdriver (for relay/trimmers), label tape, and your printed pin map.",
        "Test power-up right out of the box once packed so you know nothing snagged.",
      ],
      reviewed: false,
    },
  ],
  "basic-kit": [
    {
      taskTitle: "Read the bands",
      hints: [
        "Read starting from the end opposite the gold or silver tolerance band.",
        "Use the Workzone resistor decoder to double-check colours under bright light.",
        "Confirm ohm values with the multimeter resistance setting before putting a resistor in a divider.",
      ],
      reviewed: false,
    },
    {
      taskTitle: "Make a divider",
      hints: [
        "Two resistors reduce a 5 V signal down safely near 3.3 V for an ESP32 input.",
        "Place R1 (1 kΩ) from 5 V signal to the junction and R2 (2 kΩ) from junction to GND.",
        "Measure junction-to-GND with your multimeter: 5.0 × 2 / (1 + 2) ≈ 3.33 V.",
      ],
      reviewed: false,
    },
    {
      taskTitle: "Button and LED",
      hints: [
        "An LED needs a series resistor (220 Ω or 330 Ω) so it does not burn out or overload the pin.",
        "Long LED leg is positive (anode -> resistor -> GPIO); short flat edge is negative (cathode -> GND).",
        "Wire button between GPIO18 and GND using INPUT_PULLUP; turn LED on whenever digitalRead(18) == LOW.",
      ],
      reviewed: false,
    },
  ],
  multimeter: [
    {
      taskTitle: "Measure the rails",
      hints: [
        "Set the dial to DC Voltage (V with straight/dashed line, 20 V range).",
        "Put the black probe in COM and hold it firmly on any GND pin.",
        "Touch the red probe to 3V3 (expect ~3.2–3.4 V) and VIN (expect ~4.7–5.2 V on USB).",
      ],
      reviewed: false,
    },
    {
      taskTitle: "Check a divider",
      hints: [
        "Always check divider output voltage BEFORE wiring the junction to an ESP32 GPIO.",
        "Keep black probe on GND and measure the middle point between R1 and R2.",
        "Confirm the reading is ≤ 3.35 V before connecting that node to your board.",
      ],
      reviewed: false,
    },
    {
      taskTitle: "Trace a fault",
      hints: [
        "Unplug USB before switching the multimeter to continuity (beep) mode.",
        "Check for accidental shorts between 3V3/VIN and GND first.",
        "Then test each wire end-to-end from the sensor pin to the ESP32 header pin to spot broken jumpers.",
      ],
      reviewed: false,
    },
  ],
};
