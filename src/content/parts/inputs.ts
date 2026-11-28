import { PART_NAMES, PART_SHORT, type PartGuide } from "../part-types";
import { pg } from "../../lib/wiring/guide-helpers";
import { uses } from "./core";

// Pin plan: RC522 on the default SPI pins (SS 5, SCK 18, MISO 19, MOSI 23) with RST on 22.
// Keypad rows 16, 17, 21, 25 and columns 26, 27, 32, 33.

export const rc522: PartGuide = {
  id: "rc522",
  name: PART_NAMES.rc522,
  short: PART_SHORT.rc522,
  aliases: ["rfid", "rc522", "mfrc522", "card reader", "nfc", "tag reader", "mifare", "rfid reader"],
  category: "input",
  tagline: "Reads the number of a card or tag held a few centimetres away.",
  what: "The RC522 is a 13.56 MHz RFID reader. Its printed coil powers a card or tag without a battery and reads the unique number inside it (the UID). The kit has two tags, usually a card and a key fob, and each one has its own UID.",
  why: "A card tap is a fast and familiar way to say who you are. Tracks 3 and 4 use the UID to check people in and to build a two-person rule.",
  how: [
    "Power is 3.3 V only. Wire the pin marked 3.3V on the RC522 to the ESP32 3V3 pin. 5 V can destroy the chip.",
    "Wire the SPI pins: SCK to GPIO 18, MISO to GPIO 19, MOSI to GPIO 23 and SDA to GPIO 5. On this board SDA is the chip-select pin of SPI. It is not an I2C pin.",
    "Wire RST to GPIO 22 and GND to GND. Leave IRQ empty.",
    "Install the MFRC522 library from the Library Manager.",
    "Upload the first sketch, then hold a card flat 1 to 3 cm above the printed coil.",
    "Write down the UID of each tag. You will compare it with a list in your code.",
  ],
  tryThis: [
    { title: "Read a UID", task: "Print the UID of both tags in hex. Which number belongs to which tag?" },
    { title: "Guest list", task: "Store one UID in your code. Print WELCOME for that tag and DENIED for the other one." },
    { title: "No double taps", task: "Ignore the same tag for 2 seconds after a good read, so a card held in place counts once." },
  ],
  specs: [
    { label: "Frequency", value: "13.56 MHz, MIFARE and other ISO 14443A cards" },
    { label: "Supply", value: "3.3 V only" },
    { label: "Link", value: "SPI, up to 10 Mbit/s" },
    { label: "Read range", value: "About 3 cm, up to about 5 cm" },
    { label: "Current", value: "About 13 to 26 mA" },
    { label: "Tags in the kit", value: "2 (usually one card and one key fob)" },
  ],
  pins: [
    pg("rc522", "3V3", "power-3v3", "Power. The RC522 chip runs on 3.3 V only.", "3V3 (never VIN)", "5 V can destroy the reader."),
    pg("rc522", "RST", "gpio-out", "Reset line. Your code uses it to restart the reader.", "Any output GPIO, for example GPIO 22"),
    pg("rc522", "GND", "ground", "Ground, the return path for the current.", "Any GND pin"),
    pg("rc522", "IRQ", "gpio-in", "Interrupt line. Most projects do not use it.", "Leave it unconnected", "Optional."),
    pg("rc522", "MISO", "spi-miso", "Data from the reader to the ESP32.", "GPIO 19, the default SPI pin"),
    pg("rc522", "MOSI", "spi-mosi", "Data from the ESP32 to the reader.", "GPIO 23, the default SPI pin"),
    pg("rc522", "SCK", "spi-sck", "The SPI clock.", "GPIO 18, the default SPI pin"),
    pg("rc522", "SDA", "spi-ss", "Chip select, also called SS. It picks this reader out on the SPI wires.", "GPIO 5, the default SPI pin", "On this board SDA is not I2C. It is the SPI chip select."),
  ],
  wiringOptions: [],
  wiring: [
    {
      id: "basic",
      title: "RC522 on 3.3 V and the default SPI pins",
      connections: { "3V3": "3V3", RST: "GPIO22", GND: "GND", MISO: "GPIO19", MOSI: "GPIO23", SCK: "GPIO18", SDA: "GPIO5" },
      notes: [
        "Use short wires and press the header pins in firmly. A loose wire is the most common reason a reader is not found.",
        "Leave IRQ empty.",
      ],
    },
  ],
  code: [
    {
      id: "uid",
      title: "Read the UID of a card",
      filename: "rc522_uid.ino",
      libraries: ["MFRC522"],
      code: `#include <SPI.h>
#include <MFRC522.h>

const int SS_PIN = 5;
const int RST_PIN = 22;
const int SCK_PIN = 18;
const int MISO_PIN = 19;
const int MOSI_PIN = 23;

MFRC522 reader(SS_PIN, RST_PIN);

void setup() {
  Serial.begin(115200);
  SPI.begin(SCK_PIN, MISO_PIN, MOSI_PIN, SS_PIN);
  reader.PCD_Init();
  Serial.println("Hold a card over the reader");
}

void loop() {
  if (!reader.PICC_IsNewCardPresent() || !reader.PICC_ReadCardSerial()) return;
  Serial.print("UID:");
  for (byte i = 0; i < reader.uid.size; i++) {
    Serial.print(reader.uid.uidByte[i] < 0x10 ? " 0" : " ");
    Serial.print(reader.uid.uidByte[i], HEX);
  }
  Serial.println();
  reader.PICC_HaltA();           // stop talking to this card
  reader.PCD_StopCrypto1();
}
`,
      explain: ["SPI.begin gives the four SPI pins to the hardware.", "PICC_IsNewCardPresent and PICC_ReadCardSerial wait for a card and read its number.", "The for loop prints each byte of the UID in hex.", "PICC_HaltA tells the card we are done, so the next tap is read as a new card."],
    },
    {
      id: "guest-list",
      title: "Guest list with a 2 second lock-out",
      filename: "rc522_guest_list.ino",
      libraries: ["MFRC522"],
      code: `#include <SPI.h>
#include <MFRC522.h>

const int SS_PIN = 5;
const int RST_PIN = 22;
const byte GUEST[4] = {0xDE, 0xAD, 0xBE, 0xEF};   // replace with the UID of your own tag
const unsigned long LOCKOUT_MS = 2000;

MFRC522 reader(SS_PIN, RST_PIN);
unsigned long lastRead = 0;

bool isGuest() {
  if (reader.uid.size != 4) return false;
  for (byte i = 0; i < 4; i++) {
    if (reader.uid.uidByte[i] != GUEST[i]) return false;
  }
  return true;
}

void setup() {
  Serial.begin(115200);
  SPI.begin(18, 19, 23, SS_PIN);
  reader.PCD_Init();
}

void loop() {
  if (!reader.PICC_IsNewCardPresent() || !reader.PICC_ReadCardSerial()) return;
  if (millis() - lastRead > LOCKOUT_MS) {       // ignore a card that is held in place
    Serial.println(isGuest() ? "WELCOME" : "DENIED");
    lastRead = millis();
  }
  reader.PICC_HaltA();
  reader.PCD_StopCrypto1();
}
`,
      explain: ["GUEST is the UID of the tag that is allowed. Replace it with the number from the first sketch.", "isGuest compares the card's bytes with the list.", "LOCKOUT_MS stops a card held over the reader from counting again and again."],
    },
  ],
  safety: [
    "Use 3.3 V only. Check the wire on 3V3 before you plug in the USB cable.",
    "Switch the USB cable off before you change a wire.",
    "Do not read or copy someone's real access, bank or travel card. Use the tags from your kit.",
    "Collect only what you need. The UID is enough, so do not store names with it unless the project needs them.",
  ],
  mistakes: [
    { mistake: "The reader is powered from VIN (5 V).", fix: "Move the 3.3V wire to the ESP32 3V3 pin at once. 5 V can destroy the chip." },
    { mistake: "SDA treated as an I2C pin.", fix: "On this board SDA is the SPI chip select. Wire it to GPIO 5." },
    { mistake: "MOSI and MISO swapped.", fix: "MOSI goes to GPIO 23 and MISO goes to GPIO 19." },
    { mistake: "The reader is not found or the UID is all zeros.", fix: "Check the wires one by one. Press the pins in firmly or use short jumpers." },
    { mistake: "The card does not read.", fix: "Hold it flat, 1 to 3 cm above the printed coil. Metal behind the card blocks it." },
    { mistake: "A college ID card does not read.", fix: "Many ID cards use other technology. Test with the tags from the kit first." },
  ],
  usedIn: uses(
    [3, "Reads a tag number. A registered tag opens the latch for 3 seconds, and an unknown tag gets a long beep."],
    [4, "Two different authorised tags within 10 seconds unlock the cabinet. The 2 supplied tags stand in for two staff members."],
  ),
  recognitionHints:
    "A blue or red PCB about 6 x 4 cm with a printed square coil (a white rectangle outline) covering most of the front, a small silver crystal and a chip, and an 8-pin header along one edge labelled SDA, SCK, MOSI, MISO, IRQ, GND, RST and 3.3V. It comes with a white credit-card-sized card and a key fob (often blue). Easily confused with a PN532 NFC board.",
};

export const keypad4x4: PartGuide = {
  id: "keypad4x4",
  name: PART_NAMES.keypad4x4,
  short: PART_SHORT.keypad4x4,
  aliases: ["keypad", "matrix keypad", "membrane keypad", "numpad", "pin pad", "4x4", "button pad"],
  category: "input",
  tagline: "Sixteen keys on eight wires: type a PIN into your project.",
  what: "A thin plastic keypad with 16 keys: the digits 0 to 9, the letters A to D, a star and a hash. It has 8 wires, 4 for the rows and 4 for the columns. Pressing a key joins one row to one column, and your code works out which pair is joined.",
  why: "A PIN is a good back-up when a person has no card. Tracks 3 and 4 use the keypad for check-in without a card and for the second person's code in a two-person unlock.",
  how: [
    "Find the 8-pin connector at the bottom of the keypad. From left to right the pins are usually Row 1 to Row 4, then Column 1 to Column 4. The order can differ, so test it.",
    "Test with the multimeter in continuity mode. Press key 1 and find the two pins that beep. Then press key 2 to see which pin changes.",
    "Wire the four row pins to GPIO 16, 17, 21 and 25, and the four column pins to GPIO 26, 27, 32 and 33.",
    "Install the Keypad library by Mark Stanley and Alexander Brevig.",
    "Upload the first sketch and press every key. The Serial Monitor should show the matching character.",
    "If the characters are in the wrong places, the order of your pin lists does not match the keypad. Swap the numbers in the lists, not the wires.",
  ],
  tryThis: [
    { title: "Key echo", task: "Print every key you press and check all 16 keys." },
    { title: "PIN entry", task: "Collect up to 8 characters. Press # to enter and * to clear. Print OK for your PIN and WRONG for anything else." },
    { title: "Three strikes", task: "After 3 wrong PINs, lock the keypad for 30 seconds and show a message." },
  ],
  specs: [
    { label: "Keys", value: "16 in a 4 x 4 grid: 0 to 9, A to D, * and #" },
    { label: "Wires", value: "8: four rows (R1 to R4) and four columns (C1 to C4)" },
    { label: "Power", value: "None. It is a set of switches" },
    { label: "Connector", value: "8 pins, 2.54 mm apart" },
    { label: "Rating", value: "About 35 V DC and 100 mA" },
  ],
  pins: [
    pg("keypad4x4", "R1", "gpio-in-pullup", "Row 1 wire. The library reads the rows with the internal pull-up resistor.", "An input GPIO with a pull-up, for example GPIO 16", "Avoid GPIO 34 to 39. They have no internal pull-up."),
    pg("keypad4x4", "R2", "gpio-in-pullup", "Row 2 wire.", "An input GPIO with a pull-up, for example GPIO 17"),
    pg("keypad4x4", "R3", "gpio-in-pullup", "Row 3 wire.", "An input GPIO with a pull-up, for example GPIO 21"),
    pg("keypad4x4", "R4", "gpio-in-pullup", "Row 4 wire.", "An input GPIO with a pull-up, for example GPIO 25"),
    pg("keypad4x4", "C1", "gpio-out", "Column 1 wire. The library pulls one column LOW at a time to scan.", "An output GPIO, for example GPIO 26"),
    pg("keypad4x4", "C2", "gpio-out", "Column 2 wire.", "An output GPIO, for example GPIO 27"),
    pg("keypad4x4", "C3", "gpio-out", "Column 3 wire.", "An output GPIO, for example GPIO 32"),
    pg("keypad4x4", "C4", "gpio-out", "Column 4 wire.", "An output GPIO, for example GPIO 33"),
  ],
  wiringOptions: [],
  wiring: [
    {
      id: "basic",
      title: "Rows on 16, 17, 21, 25 and columns on 26, 27, 32, 33",
      connections: { R1: "GPIO16", R2: "GPIO17", R3: "GPIO21", R4: "GPIO25", C1: "GPIO26", C2: "GPIO27", C3: "GPIO32", C4: "GPIO33" },
      notes: [
        "Eight different GPIOs are needed, so write the pin numbers on a piece of tape on the keypad cable.",
        "Do not use GPIO 12. It can stop the board from starting.",
      ],
    },
  ],
  code: [
    {
      id: "echo",
      title: "Print every key",
      filename: "keypad_echo.ino",
      libraries: ["Keypad"],
      code: `#include <Keypad.h>

const byte ROWS = 4;
const byte COLS = 4;
char keys[ROWS][COLS] = {
  {'1', '2', '3', 'A'},
  {'4', '5', '6', 'B'},
  {'7', '8', '9', 'C'},
  {'*', '0', '#', 'D'}
};
byte rowPins[ROWS] = {16, 17, 21, 25};   // R1 to R4
byte colPins[COLS] = {26, 27, 32, 33};   // C1 to C4

Keypad keypad = Keypad(makeKeymap(keys), rowPins, colPins, ROWS, COLS);

void setup() {
  Serial.begin(115200);
}

void loop() {
  char key = keypad.getKey();
  if (key) {
    Serial.print("Key: ");
    Serial.println(key);
  }
}
`,
      explain: ["keys is a map of what is printed on each key, row by row.", "rowPins and colPins list the GPIOs in the same order as the keypad wires.", "getKey returns the pressed key, or nothing when no key is pressed.", "The library handles bouncing for you."],
    },
    {
      id: "pin",
      title: "PIN entry with three strikes",
      filename: "keypad_pin.ino",
      libraries: ["Keypad"],
      code: `#include <Keypad.h>

const byte ROWS = 4;
const byte COLS = 4;
char keys[ROWS][COLS] = {
  {'1', '2', '3', 'A'},
  {'4', '5', '6', 'B'},
  {'7', '8', '9', 'C'},
  {'*', '0', '#', 'D'}
};
byte rowPins[ROWS] = {16, 17, 21, 25};
byte colPins[COLS] = {26, 27, 32, 33};
Keypad keypad = Keypad(makeKeymap(keys), rowPins, colPins, ROWS, COLS);

const String SECRET = "1234";          // use your own PIN, never share it
String typed = "";
int strikes = 0;
unsigned long lockedUntil = 0;

void setup() {
  Serial.begin(115200);
  Serial.println("Type the PIN. # to enter, * to clear.");
}

void loop() {
  char key = keypad.getKey();
  if (!key) return;
  if (millis() < lockedUntil) {
    Serial.println("Locked. Please wait.");
    return;
  }
  if (key == '*') {
    typed = "";
    Serial.println("Cleared");
  } else if (key == '#') {
    if (typed == SECRET) {
      Serial.println("OK");
      strikes = 0;
    } else {
      strikes++;
      Serial.println("WRONG");
      if (strikes >= 3) {
        lockedUntil = millis() + 30000;      // lock for 30 seconds
        strikes = 0;
        Serial.println("Locked for 30 seconds");
      }
    }
    typed = "";
  } else if (typed.length() < 8) {
    typed += key;
  }
}
`,
      explain: ["typed collects the keys. * clears it and # enters it.", "A wrong PIN adds a strike. Three strikes lock the keypad for 30 seconds.", "Change SECRET to your own PIN. Do not print a real PIN to a shared screen or a dashboard."],
    },
  ],
  safety: [
    "Do not share a real PIN in code you post online. Change the example PIN.",
    "Never send a PIN to a public dashboard or log.",
    "Switch the USB cable off before you change a wire.",
    "Do not pull on the ribbon cable. It tears at the connector.",
  ],
  mistakes: [
    { mistake: "The characters printed are wrong.", fix: "The row and column order of your keypad differs. Test with the multimeter and change the numbers in rowPins and colPins." },
    { mistake: "Rows on GPIO 34 to 39.", fix: "The rows need the internal pull-up, and these pins have none. Use GPIO 16, 17, 21 or 25." },
    { mistake: "Pressing one key prints two or three keys.", fix: "Check for a loose wire or two wires on the same pin. Keep the ribbon straight." },
    { mistake: "One of the 8 pins is not pressed in properly.", fix: "Press the connector flat into the breadboard or use a header strip." },
    { mistake: "A pin on GPIO 12 and the board does not start.", fix: "Use another GPIO. GPIO 12 is a boot pin." },
  ],
  usedIn: uses(
    [3, "Back-up check-in: a participant types a PIN when they forget their card."],
    [4, "Takes the second person's PIN after a card tap in a two-person unlock."],
  ),
  recognitionHints:
    "A flat, thin plastic membrane keypad about 7 x 7 cm with 16 flat keys in a 4 by 4 grid (the digits 0 to 9, the letters A B C D, a star and a hash) and a ribbon cable at the bottom ending in an 8-pin connector. No components on it. Usually it has a sticky back. Easily confused with a calculator or a phone dial pad. This one has the A to D keys and a ribbon cable.",
};
