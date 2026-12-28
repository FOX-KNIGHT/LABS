// Mock provider responses used strictly in demo mode and automated tests.
// Every handler returns schema-valid output grounded in the request context.

type MockHandler = (req: { system: string; user: string; toolName: string; schema: Record<string, unknown> }) => unknown;

const customHandlers = new Map<string, MockHandler>();

/** Register a test-only mock override for a specific toolName. */
export function setMockHandler(toolName: string, handler: MockHandler | null): void {
  if (handler) customHandlers.set(toolName, handler);
  else customHandlers.delete(toolName);
}

export function clearMockHandlers(): void {
  customHandlers.clear();
}

export function mockText(req: { system: string; user: string }): string {
  if (req.system.toLowerCase().includes("report")) {
    return "# Workshop Summary\n\nAll measured figures come directly from the recorded event aggregates.\n";
  }
  return "Sample AI response for demo mode. Check the guide and rules before relying on it.";
}

export function mockJson(req: { system: string; user: string; toolName: string; schema: Record<string, unknown> }): unknown {
  const custom = customHandlers.get(req.toolName);
  if (custom) return custom(req);

  switch (req.toolName) {
    case "sample_echo":
      return { reply: "Mock response received.", ok: true };
    case "error_explainer":
      return {
        likelyCause: "A pin, board selection, or library mismatch prevented the sketch from completing cleanly.",
        whatToTry: [
          "Confirm the selected board matches ESP32 Dev Module.",
          "Check the USB data cable and press BOOT while uploading if needed.",
          "Verify every library named in the sketch is installed.",
        ],
        relatedPartIds: ["esp32", "usb-cable"],
        confidence: "medium",
      };
    case "ask_guide":
      return {
        hint: "Check the supply voltage and pin section in this guide first.",
        answer: "According to the part guide, match the supply pin carefully and keep a common ground with the ESP32.",
        usedSections: ["how", "pins", "safety"],
        answerable: true,
      };
    case "code_explainer":
      return {
        summary: "This sketch configures the ESP32 pins once in setup() and repeats sensor or output work inside loop().",
        lines: [
          { range: "1-5", explanation: "Starts the board setup and serial output so you can inspect readings." },
          { range: "6-10", explanation: "Repeats the main read or control step with a short pause." },
        ],
        watchOut: [
          "Check that each GPIO number matches your actual wiring.",
          "Keep all experiments at low voltage (3.3 V / 5 V USB). Do not wire mains power.",
        ],
      };
    case "circuit_idea":
      return {
        ideas: [
          {
            title: "Distance alert indicator",
            partIds: ["esp32", "hcsr04", "buzzer"],
            steps: [
              "Connect HC-SR04 VCC to VIN and GND to GND.",
              "Wire TRIG to GPIO5 and ECHO through a voltage divider to GPIO18.",
              "Connect the buzzer positive pin to GPIO19 and negative pin to GND.",
            ],
            pinPlan: [
              { partId: "hcsr04", pin: "VCC", esp32Pin: "VIN" },
              { partId: "hcsr04", pin: "GND", esp32Pin: "GND" },
              { partId: "hcsr04", pin: "TRIG", esp32Pin: "GPIO5" },
              { partId: "hcsr04", pin: "ECHO", esp32Pin: "GPIO18" },
              { partId: "buzzer", pin: "POS", esp32Pin: "GPIO19" },
              { partId: "buzzer", pin: "NEG", esp32Pin: "GND" },
            ],
          },
        ],
      };
    case "debug_coach":
      return {
        nextQuestion: "Does the ESP32 power LED stay lit when you connect the USB cable?",
        options: ["Yes, stays solid", "Blinks or turns off", "No light at all"],
        done: false,
      };
    case "pin_qa":
      return {
        hint: "Look up the safe digital or ADC1 pins in the board table.",
        answer: "GPIO32 and GPIO33 are safe ADC1 pins that keep working when Wi-Fi is turned on.",
        usedGpios: [32, 33],
        answerable: true,
      };
    case "next_step_wording":
      return {
        messages: [
          "Start with the next unfinished path step so your team stays on track for the milestone.",
        ],
      };
    case "doubt_tags":
      return {
        trackId: null,
        partIds: ["esp32"],
        topics: ["wiring", "power"],
      };
    case "doubt_draft":
      return {
        draft: "Check that GND is shared between the ESP32 and the module, and confirm the GPIO number matches the guide pin table.",
        usedSections: ["pins", "safety"],
        answerable: true,
      };
    case "doubt_digest":
      return {
        confusions: [
          {
            topic: "Power rails and common ground",
            summary: "Teams mixed 5 V and 3.3 V pins or left GND disconnected.",
            miniLecture: ["Show the difference between 3V3 and VIN.", "Trace one complete GND return loop.", "Test with a multimeter before powering on."],
          },
        ],
      };
    case "daily_briefing":
      return {
        lines: [
          "Review open doubts and waiting submissions listed in the numbers panel.",
          "Check teams that have no recent path progress.",
          "Confirm issued kit parts match the desk log.",
          "Mark attendance for today's lab session.",
          "Share one short reminder on common ground and voltage limits.",
        ],
      };
    case "followup_draft":
      return {
        message: "Hi [TEAM], we noticed it has been [DAYS] days since your last update. Reply here or stop by the mentor desk if you are stuck.",
      };
    case "scoring_assistant":
      return {
        items: [],
      };
    case "feedback_writer":
      return {
        feedback:
          "Your team documented the main build clearly and showed a steady progression toward the checkpoint goal. One strong area is how clearly the submitted notes connect the chosen hardware to the task requirements. To improve before the next review, add concrete test measurements alongside expected values so any mentor can reproduce your result quickly. As your next step, double-check every wire against the pin plan and record three repeat trials in your test log.",
      };
    case "announcement_drafter":
      return {
        title: "Workshop update",
        body: "Please meet at [PLACE] on [DATE] at [TIME] with your team kit and laptop charged.",
        notification: "Workshop update for [DATE] at [TIME].",
      };
    case "ask_data":
      return {
        reportId: "none",
        params: {},
        summary: "No matching report was selected for that question.",
      };
    case "readme_generator":
      return {
        markdown: "# Project Overview\n\nBuilt by [TEAM MEMBERS].\n\n## Parts\nSee the kit list.\n\n## Setup\nOpen the sketch in Arduino IDE, choose ESP32 Dev Module, and upload.\n",
      };
    case "pitch_coach":
      return {
        structure: [
          { section: "problem", status: "present", tip: "State the concrete user pain in one sentence." },
          { section: "solution", status: "present", tip: "Name what your prototype measures or triggers." },
          { section: "demo", status: "weak", tip: "Plan a live 30-second fallback reading." },
          { section: "impact", status: "weak", tip: "Explain who benefits right on campus." },
          { section: "ask", status: "missing", tip: "End with one clear next step." },
        ],
        estimatedMinutes: 3.0,
        whatToCut: "Trim extra background slides and spend more time on the live demo.",
        likelyQuestions: [
          "How did you verify your sensor reading against a reference?",
          "What happens when power or Wi-Fi drops?",
          "Which single constraint slowed your team down most?",
        ],
      };
    case "pitch_practice":
      return {
        nextQuestion: "How do you know your sensor readings are accurate enough for your demo?",
        done: false,
      };
    case "judging_questions":
      return {
        questions: [
          "Walk through one failure you hit on the bench and how you fixed it.",
          "How did you protect 3.3 V ESP32 pins from higher-voltage signals?",
          "What single test measurement proves your prototype works?",
        ],
      };
    case "sih_planner":
      return {
        summary: "Break the problem into a working single-node prototype first, then layer wireless logging and demo checks.",
        constraints: ["Keep parts within the available lab kit", "Plan offline operation and clear test logs"],
        trackFit: { trackId: 1, reason: "Shares sensors and alert workflow with the workshop kit." },
        milestones: [
          { week: 1, goal: "Wire core sensor and verify readings on serial monitor." },
          { week: 2, goal: "Add rule thresholds and local alert output." },
        ],
        scopeCheck: [
          { item: "Core sensor node", status: "ok", why: "Fits the workshop kit parts." },
        ],
      };
    case "command_pick":
      return { ids: [] };
    case "event_report":
      return { markdown: "# Event Report\n\nAll reported figures match the recorded workshop aggregates.\n" };
    case "feedback_themes":
      return { themes: [] };
    default:
      return { ok: true };
  }
}
