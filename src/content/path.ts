import type { PartId, TrackId } from "./part-types";
import { MILESTONES, WEEKS, type MilestoneId } from "./schedule";
import { TRACKS, getTrack } from "./tracks";

/** One thing a team ticks off. `partIds` link to the Workzone guides. */
export interface PathStep {
  id: string;
  title: string;
  why: string;
  how: string;
  partIds: PartId[];
  milestone?: MilestoneId;
}
export interface PathWeek {
  week: 1 | 2 | 3 | 4;
  name: string;
  goal: string;
  steps: PathStep[];
}

const GOALS: Record<number, string> = {
  1: "Know your parts and prove that each one works.",
  2: "Get a full loop running and reporting over Wi-Fi.",
  3: "Mount everything and make it survive faults.",
  4: "Prove it with measurements and show it live.",
};

/** [title, why, how, parts] */
type S = [string, string, string, PartId[]?];
interface TrackSteps {
  w1: [S, S];
  w2: [S, S];
  /** plan, mount, fail-safe */
  w3: [S, S, S];
}

const TRACK_STEPS: Record<TrackId, TrackSteps> = {
  1: {
    w1: [
      ["Bench-test both ultrasonic sensors", "The distance map depends on two sensors that agree with a ruler.", "Place an object at 30, 100 and 200 cm from each sensor, one sensor at a time, and log what each one reads.", ["hcsr04"]],
      ["Bench-test both IR sensors", "The drop sensor decides whether the user steps off an edge.", "Hold a surface in front of each sensor, then pull it away. Log what each sensor reports in both cases.", ["ir-obstacle"]],
    ],
    w2: [
      ["Make the servo sweep and the buzzer beep on command", "Both outputs must obey your code before a sensor can drive them.", "Sweep the servo left, centre and right, and play one, two and three short beeps. If the board resets when the servo moves, power the servo separately.", ["sg90", "buzzer"]],
      ["Beep faster as an obstacle gets closer", "This is your first complete sense, decide and act loop.", "Read one ultrasonic sensor and shorten the gap between beeps as the distance falls. Filter the readings with a moving median.", ["hcsr04", "buzzer"]],
    ],
    w3: [
      ["Plan where each part sits on the stick", "A layout drawn first saves holes and rework.", "Sketch the stick: the sweeping sensor on the servo at the front, the upward sensor above it, one IR sensor pointing down and one pointing sideways. Mark the board and the power bank.", ["hcsr04", "ir-obstacle", "sg90"]],
      ["Mount the sensors, servo and board on the stick", "Loose parts give false readings.", "Fix every part so it cannot swing. Check that the two ultrasonic sensors do not face each other and that nothing blocks the sweep.", ["hcsr04", "sg90"]],
      ["Warn the user when a sensor goes quiet", "A silent stick is more dangerous than a noisy one.", "If a sensor gives no echo or stops answering, play a distinct warning pattern instead of staying silent.", ["buzzer", "hcsr04"]],
    ],
  },
  2: {
    w1: [
      ["Bench-test both IR beams", "Direction depends on seeing which beam breaks first.", "Pass a hand across each beam slowly and quickly. Log what each sensor reports and tune its sensitivity.", ["ir-obstacle"]],
      ["Bench-test the ultrasonic sensor", "It confirms that a body, not a bag, crossed the door.", "Log the distance to the opposite door edge, then again with a person standing in the gap.", ["hcsr04"]],
    ],
    w2: [
      ["Raise and lower the barrier from code", "The servo arm is your capacity barrier.", "Move the servo between raised and lowered and add a beep. Use a light, stiff arm so it does not jam.", ["sg90", "buzzer"]],
      ["Count people in and out", "The order in which the beams break gives the direction.", "Write a state machine: beam A then beam B means entering, B then A means leaving. Handle a person who turns back.", ["ir-obstacle"]],
    ],
    w3: [
      ["Plan the doorway layout", "Beam spacing decides how well two people walking close together are separated.", "Sketch the doorway with the two beams about 15 cm apart, the ultrasonic sensor across the width and the barrier arm beside it.", ["ir-obstacle", "hcsr04", "sg90"]],
      ["Mount the beams, sensor and barrier arm", "Sunlight and loose mounts make IR sensors misfire.", "Fix both beams at the same height and shield them from sunlight. Mount the arm so it moves freely.", ["ir-obstacle", "sg90"]],
      ["Keep the count right after a reset or a stuck beam", "A count that drifts is worse than no count.", "Save the count so a restart does not lose it, and raise an alert if a beam stays blocked for too long.", ["ir-obstacle"]],
    ],
  },
  3: {
    w1: [
      ["Read a card and log its number", "Everything else starts from a clean tag read.", "Power the RC522 from 3.3 V only. Tap each supplied tag at 1, 3 and 5 cm and log the numbers and how often it reads.", ["rc522"]],
      ["Test every keypad key", "The keypad is the fallback for a forgotten card.", "Press all 16 keys and log what the board prints. Note any key that bounces or sticks.", ["keypad4x4"]],
    ],
    w2: [
      ["Open the latch and confirm with the buzzer", "A valid tag must open the latch for 3 seconds and an unknown one must not.", "Drive the servo open for 3 seconds, then closed. Give one short beep for a valid tag and a long beep for an unknown one.", ["sg90", "buzzer"]],
      ["Check people in with a card or a PIN", "This is your first complete sense, decide and act loop.", "Compare the tag number with a registered list. Add a lock-out timer so a card held in place is not logged twice.", ["rc522", "keypad4x4"]],
    ],
    w3: [
      ["Plan the kiosk layout", "People must reach the reader and keypad easily.", "Sketch the front panel with the reader, keypad and buzzer facing out and the board and wiring hidden behind. Place the PIR where it sees people approach.", ["rc522", "keypad4x4", "pir"]],
      ["Mount the reader, keypad and latch", "Loose SPI wires cause random read failures.", "Fix the parts firmly, keep the RC522 wires short and check that the latch holds and releases every time.", ["rc522", "sg90"]],
      ["Wake the kiosk when someone approaches", "The PIR saves power and shows the unit is alive.", "Use the PIR to wake the LED or display when it sees motion and sleep after a quiet period. Keep working if the PIR fails.", ["pir"]],
    ],
  },
  4: {
    w1: [
      ["Read your two cards and log their numbers", "The two-person rule needs two different, reliable tags.", "Power the RC522 from 3.3 V only. Tap each tag several times and log the numbers and any failed reads.", ["rc522"]],
      ["Test the keypad and the PIR", "The keypad is a second credential and the PIR logs anyone who lingers.", "Press every key and log the result. Wave a hand in front of the PIR and log how long it stays active.", ["keypad4x4", "pir"]],
    ],
    w2: [
      ["Drive the latch bolt and the buzzer", "The lock must move on command before any logic can use it.", "Move the servo between locked and unlocked and add a beep for each state. The bolt, not the servo, must carry any pulling force.", ["sg90", "buzzer"]],
      ["Unlock only for two different people in time", "This is the heart of the two-person rule.", "Open only when two different valid tags are tapped within 10 seconds. One tag, the same tag twice or an unknown tag must stay locked.", ["rc522", "sg90"]],
    ],
    w3: [
      ["Plan the cabinet and the latch lever", "A small servo has little torque.", "Sketch the bolt and lever so the bolt holds against pulling and the servo only moves it. Keep the reader and wiring inside the cabinet.", ["sg90", "rc522"]],
      ["Mount the latch, reader and keypad", "The mechanism decides whether the lock really holds.", "Fix the parts, then pull on the closed door by hand. Power the RC522 from 3.3 V only.", ["sg90", "rc522", "keypad4x4"]],
      ["Stay locked after a power cut", "A lock must fail secure.", "Cut the power in the middle of an unlock. The latch must end locked and earlier log entries must be intact. Add a manual release for the owner.", ["sg90"]],
    ],
  },
  5: {
    w1: [
      ["Read temperature and humidity", "Heat is the first thing the guardian watches.", "Log five DHT11 readings and compare them with a reference thermometer. The DHT11 works only from 0 to 50 °C.", ["dht11"]],
      ["Check the smoke and light sensors", "These two catch smoke and a door opening.", "Let the MQ-2 warm up and log its clean-air value, then test with a small supervised smoke source such as incense. Log the LDR in the dark and in the light.", ["mq2", "ldr"]],
    ],
    w2: [
      ["Switch the relay and sound the buzzer", "The fan and the alarm contact both go through the relay.", "Switch the relay on and off from code with a 5 V fan on the low-voltage side and add a beep. Never connect it to mains or to a real fire alarm panel.", ["relay", "buzzer"]],
      ["Raise an alert when a limit is crossed", "This is your first complete sense, decide and act loop.", "Turn the fan on above a temperature with hysteresis, raise an alert on smoke or on door open plus movement, and show the status on the OLED.", ["dht11", "mq2", "pir", "relay", "oled"]],
    ],
    w3: [
      ["Plan where every sensor sits in the cabinet", "Position changes what a sensor reads.", "Sketch the cabinet: the LDR inside in the dark, the DHT11 away from the fan and heat sources, the PIR facing the inside.", ["ldr", "dht11", "pir"]],
      ["Mount the sensors, relay and fan", "Loose wiring fails when it gets hot.", "Fix everything inside the cabinet and keep the relay wiring low voltage. Check your readings again after mounting.", ["relay", "dht11", "mq2"]],
      ["Send a heartbeat and keep events offline", "Silence is an alarm.", "Send a heartbeat every 5 minutes. Save events to flash when the network drops and upload them when it returns.", ["esp32"]],
    ],
  },
  6: {
    w1: [
      ["Read the motion and light sensors", "Presence and darkness decide the lights.", "Log the PIR while you walk past, sit still and leave. Log the LDR in the light and in the dark.", ["pir", "ldr"]],
      ["Read temperature and humidity", "Temperature decides the fan.", "Log five DHT11 readings and compare them with a reference thermometer.", ["dht11"]],
    ],
    w2: [
      ["Switch the load on and off from code", "The relay switches your 5 V fan or lamp.", "Switch the relay on and off and show its state on the OLED. If the board resets when the relay clicks, power the load separately.", ["relay", "oled"]],
      ["Turn the load off when the room is empty", "This is your first complete sense, decide and act loop.", "Build the states Empty, Entering, Present and Lingering. Play a short warning beep before switching off, and let any motion reset the timer.", ["pir", "buzzer", "relay"]],
    ],
    w3: [
      ["Plan where the sensors sit in the room", "The PIR's view decides whether a seated person is seen.", "Pick a spot where the PIR sees the whole seating area and the LDR is not shaded by the unit itself.", ["pir", "ldr"]],
      ["Mount the sensors, relay and display", "A stable mount stops false triggers.", "Fix the board, sensors, OLED and relay. Keep the fan or lamp wiring low voltage and tidy.", ["pir", "relay", "oled"]],
      ["Choose a safe state for a failed sensor", "A broken sensor must never leave the load on for ever.", "Decide what the light and fan do if the PIR or DHT11 stops answering, then unplug each sensor to test it.", ["pir", "dht11"]],
    ],
  },
};

const step = (track: TrackId, week: number, n: number, s: S): PathStep => ({ id: `t${track}-w${week}-${String(n).padStart(2, "0")}`, title: s[0], why: s[1], how: s[2], partIds: s[3] ?? [] });

function milestoneStep(track: TrackId, week: 1 | 2 | 3 | 4, n: number): PathStep {
  const m = MILESTONES[week - 1];
  const need = m.fields.filter((f) => f.required).map((f) => f.label.toLowerCase());
  return { id: `t${track}-w${week}-${String(n).padStart(2, "0")}`, title: `Submit your ${m.code} links`, why: m.goal, how: `Open Submit and add: ${need.join("; ")}. Check that every link opens without signing in.`, partIds: [], milestone: m.id };
}

function build(track: TrackId): PathWeek[] {
  const t = TRACK_STEPS[track];
  const pass = (getTrack(track)?.pass ?? []).slice(0, 3).join(" ");
  const w1: S[] = [
    ["Read the safety rules as a team", "Most damage in week one comes from a wrong power connection.", "Open the Safety tab of the ESP32 guide and read it together. Never wire or change a circuit while it is powered.", ["esp32"]],
    ["Check every part against your kit list", "A missing or bent part is easier to fix now than on Demo Day.", "Lay the whole kit out, tick each part against the list and tell a lab volunteer about anything missing or damaged."],
    ["Blink the on-board LED", "It proves your laptop, cable and ESP32 work together.", "Upload the blink starter code from the ESP32 guide. The LED should flash once a second.", ["esp32", "usb-cable"]],
    ...t.w1,
  ];
  const w2: S[] = [
    ...t.w2,
    ["Connect the ESP32 to Wi-Fi", "Your dashboard needs the board online.", "Use the Wi-Fi starter code. If the lab network blocks the board, use a phone hotspot.", ["esp32"]],
    ["Send a reading to a dashboard", "A live dashboard is one of your final deliverables.", "Publish one sensor value over MQTT or HTTP and watch it appear on a dashboard page.", ["esp32"]],
    ["Put your code in a repository", "Your final submission needs a link to your firmware.", "Create a GitHub repository, push your sketch and write two lines in the README about what it does."],
  ];
  const w3: S[] = [
    t.w3[0],
    t.w3[1],
    ["Draw the circuit diagram with pin numbers", "A draft now catches wiring mistakes, and the final diagram is a deliverable.", "Draw every connection with its pin number, by hand or in Fritzing. Check it against the wiring check in the Workzone.", ["esp32", "breadboard"]],
    t.w3[2],
    ["Run three fault tests", "A fault found now takes minutes to fix. On Demo Day it loses marks.", "Cut the power, unplug a sensor and feed the unit noisy input. Write down what it does each time."],
  ];
  const w4: S[] = [
    ["Run your measured trials", "Demo Day is judged on measurements, not on looks.", `Run each trial and write the result down. Your targets: ${pass} The full list is on your track page.`],
    ["Write the test log", "It is the proof behind every pass or fail claim.", "Record each trial in one table: date, set-up, measured value and pass or fail."],
    ["Finish the circuit diagram and the mounted-unit photo", "They are two of the five deliverables.", "Update the diagram so it matches what is really wired. Take a clear photo of the mounted unit in place.", ["esp32"]],
    ["Record the two-minute physical demo", "Judges want to see the physical test, not only the screen.", "Film the real test from start to finish in one take and explain each step out loud."],
    ["Rehearse Demo Day and the viva", "Every member explains their own role, so everyone must be ready.", "Run the demo twice against a timer. Each member practises explaining what they built and why."],
  ];
  const weeks: [1 | 2 | 3 | 4, S[]][] = [[1, w1], [2, w2], [3, w3], [4, w4]];
  return weeks.map(([week, list]) => ({
    week,
    name: WEEKS[week - 1].name,
    goal: GOALS[week],
    steps: [...list.map((s, i) => step(track, week, i + 1, s)), milestoneStep(track, week, list.length + 1)],
  }));
}

const CACHE = Object.fromEntries(TRACKS.map((t) => [t.id, build(t.id)])) as Record<TrackId, PathWeek[]>;

/** The four weeks of steps for a track. */
export function stepsFor(trackId: TrackId | number | null | undefined): PathWeek[] {
  return trackId != null && CACHE[trackId as TrackId] ? CACHE[trackId as TrackId] : [];
}
export function allSteps(trackId: TrackId | number | null | undefined): PathStep[] {
  return stepsFor(trackId).flatMap((w) => w.steps);
}
export function allStepIds(trackId: TrackId | number | null | undefined): string[] {
  return allSteps(trackId).map((s) => s.id);
}
