import AurixCore
import SwiftUI

public struct PartSimulatorView: View {
    @Environment(\.aurix) private var c
    public let partId: String

    public init(partId: String) {
        self.partId = partId
    }

    public var body: some View {
        switch partId {
        case "esp32": Esp32BlinkSimView()
        case "breadboard": BreadboardSimView()
        case "hcsr04": UltrasonicSimView()
        case "ir-obstacle": IrObstacleSimView()
        case "sg90": ServoSimView()
        case "buzzer": BuzzerSimView()
        case "rc522": Rc522SimView()
        case "keypad4x4": KeypadSimView()
        case "pir": PirSimView()
        case "dht11": Dht11SimView()
        case "ldr": LdrSimView()
        case "mq2": Mq2SimView()
        case "relay": RelaySimView()
        case "oled": OledSimView()
        case "basic-kit": BasicKitSimView()
        default:
            AurixCard {
                Text("This part is a physical accessory/tool with no electronic logic to simulate. Use its Wiring & Specs tabs or check continuity on the bench.")
                    .font(.caption)
                    .foregroundStyle(c.muted)
            }
        }
    }
}

private struct SimStatsGrid: View {
    @Environment(\.aurix) private var c
    let items: [(String, String, Color?)]
    var body: some View {
        LazyVGrid(columns: [GridItem(.flexible()), GridItem(.flexible())], spacing: 8) {
            ForEach(Array(items.enumerated()), id: \.offset) { _, it in
                VStack(alignment: .leading, spacing: 2) {
                    Text(it.0).font(.caption2).foregroundStyle(c.muted)
                    Text(it.1).font(.subheadline.weight(.bold)).foregroundStyle(it.2 ?? c.text).lineLimit(1)
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding(8)
                .background(c.surfaceElevated, in: RoundedRectangle(cornerRadius: 8))
            }
        }
    }
}

private struct SimCodeCard: View {
    @Environment(\.aurix) private var c
    let lead: String
    let code: String
    let note: String
    var body: some View {
        AurixCard {
            Text(lead).font(.subheadline).foregroundStyle(c.soft)
            Text(code)
                .font(.system(.caption, design: .monospaced))
                .foregroundStyle(c.text)
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding(10)
                .background(c.surfaceElevated, in: RoundedRectangle(cornerRadius: 10))
            Text(note).font(.caption).foregroundStyle(c.muted)
        }
    }
}

// 1. HC-SR04 Ultrasonic
private struct UltrasonicSimView: View {
    @Environment(\.aurix) private var c
    @State private var cm: Double = 45
    var body: some View {
        let us = SimEngine.echoMicros(cm: cm)
        let sees = SimEngine.ultrasonicSees(cm: cm)
        VStack(spacing: 12) {
            AurixCard {
                Text("Distance to target: \(Int(cm)) cm").font(.headline)
                Slider(value: $cm, in: 1...420, step: 1)
                HStack {
                    Rectangle().fill(c.blue).frame(width: 24, height: 34)
                    Rectangle().fill(c.blue.opacity(0.25)).frame(width: CGFloat(min(cm, 300) / 300.0 * 210), height: 4)
                    RoundedRectangle(cornerRadius: 4).fill(sees ? c.green : c.red).frame(width: 14, height: 34)
                    Spacer()
                }
                .padding(.vertical, 6)
                SimStatsGrid(items: [
                    ("Echo pulse", "\(Int(us)) us", nil),
                    ("Reads back", "\(String(format: "%.1f", SimEngine.cmFromEcho(micros: us))) cm", nil),
                    ("Valid range", sees ? "In 2..400 cm" : "Out of range", sees ? c.green : c.yellow),
                    ("ECHO 5V note", "Use 1k+2k divider", c.yellow),
                ])
            }
            SimCodeCard(
                lead: "A 10 us pulse on TRIG makes the sensor emit ultrasound and measure echo travel time.",
                code: "long us = pulseIn(ECHO_PIN, HIGH); // ~\(Int(us)) us\nfloat cm = us * 0.0343 / 2.0;    // \(String(format: "%.1f", cm)) cm",
                note: "Soft cloth absorbs sound; flat hard surfaces bounce best."
            )
        }
    }
}

// 2. IR Obstacle
private struct IrObstacleSimView: View {
    @Environment(\.aurix) private var c
    @State private var dist: Double = 8
    @State private var thresh: Double = 14
    @State private var dark = false
    var body: some View {
        let res = SimEngine.irOutput(distanceCm: dist, thresholdCm: thresh, darkSurface: dark)
        VStack(spacing: 12) {
            AurixCard {
                Text("Object distance: \(Int(dist)) cm").font(.headline)
                Slider(value: $dist, in: 1...30, step: 1)
                Text("Trim pot range: \(Int(thresh)) cm").font(.subheadline)
                Slider(value: $thresh, in: 4...25, step: 1)
                Toggle("Dark matte surface (absorbs IR)", isOn: $dark)
                SimStatsGrid(items: [
                    ("OUT pin", res.outLevel, res.detected ? c.green : c.muted),
                    ("Seen?", res.detected ? "Object detected" : "Clear", res.detected ? c.green : nil),
                    ("Effective range", "\(String(format: "%.1f", res.effectiveRangeCm)) cm", nil),
                    ("Logic", "Active-LOW", c.accent),
                ])
            }
            SimCodeCard(
                lead: "IR reflection pulls OUT LOW when light bounces back cleanly.",
                code: "bool blocked = digitalRead(IR_OUT) == LOW; // \(res.detected)",
                note: "Bright sunlight and flat black tape shrink range sharply."
            )
        }
    }
}

// 3. SG90 Servo
private struct ServoSimView: View {
    @Environment(\.aurix) private var c
    @State private var angle: Double = 90
    var body: some View {
        let deg = Int(angle)
        let us = SimEngine.servoPulseUs(angle: deg)
        let duty = SimEngine.servoDutyPercent(pulseUs: us)
        VStack(spacing: 12) {
            AurixCard {
                Text("Target angle: \(deg) deg").font(.headline)
                ZStack {
                    Circle().stroke(c.border, lineWidth: 3).frame(width: 110, height: 110)
                    Capsule().fill(c.accent).frame(width: 56, height: 10)
                        .offset(x: 24)
                        .rotationEffect(.degrees(angle - 90))
                }
                .frame(height: 124)
                Slider(value: $angle, in: 0...180, step: 1)
                SimStatsGrid(items: [
                    ("PWM high pulse", "\(us) us", c.accent),
                    ("Frame period", "20 ms (50 Hz)", nil),
                    ("Duty cycle", "\(String(format: "%.1f", duty)) %", nil),
                    ("Power warning", "External 5V for 2+ servos", c.yellow),
                ])
            }
            SimCodeCard(
                lead: "A servo reads pulse width between 500 us and 2500 us inside each 20 ms frame.",
                code: "servo.write(\(deg)); // \(us) us pulse at 50 Hz",
                note: "Never stall a servo by hand or draw multiple servos from laptop USB."
            )
        }
    }
}

// 4. PIR Motion
private struct PirSimView: View {
    @Environment(\.aurix) private var c
    @State private var moving = true
    @State private var dist: Double = 3
    @State private var range: Double = 5
    @State private var hold: Double = 8
    var body: some View {
        let step = SimEngine.pirStep(moving: moving, distM: dist, rangeM: range, holdS: Int(hold))
        VStack(spacing: 12) {
            AurixCard {
                Toggle("Someone is moving", isOn: $moving)
                Text("Distance: \(String(format: "%.1f", dist)) m").font(.subheadline)
                Slider(value: $dist, in: 0.5...9.0, step: 0.5)
                Text("Sensitivity knob: \(String(format: "%.1f", range)) m").font(.subheadline)
                Slider(value: $range, in: 3.0...7.0, step: 0.5)
                Text("Hold time knob: \(Int(hold)) s").font(.subheadline)
                Slider(value: $hold, in: 3...30, step: 1)
                SimStatsGrid(items: [
                    ("OUT pin", step.out ? "HIGH" : "LOW", step.out ? c.green : c.muted),
                    ("In cone?", step.inRange ? "Triggered" : "Quiet", step.inRange ? c.green : nil),
                    ("Hold timer", "\(step.holdLeftMs / 1000) s", nil),
                    ("Warm-up", "Needs ~30s after power-up", c.yellow),
                ])
            }
            SimCodeCard(
                lead: "PIR sees warm motion changing across its lens and holds OUT HIGH for the delay knob time.",
                code: "bool motion = digitalRead(PIR_PIN) == HIGH; // \(step.out)",
                note: "PIR ignores someone standing still; it reacts to changing infrared heat."
            )
        }
    }
}

// 5. DHT11
private struct Dht11SimView: View {
    @Environment(\.aurix) private var c
    @State private var temp: Double = 27
    @State private var hum: Double = 60
    @State private var noisy = false
    var body: some View {
        let clean = SimEngine.dht11Frame(temp: Int(temp), hum: Int(hum))
        let bytes = noisy ? [clean[0] ^ 1, clean[1], clean[2], clean[3], clean[4]] : clean
        let valid = SimEngine.dht11Valid(bytes: bytes)
        let labels = ["Humidity", "Hum dec", "Temp C", "Temp dec", "Check byte"]
        VStack(spacing: 12) {
            AurixCard {
                LazyVGrid(columns: [GridItem(.adaptive(minimum: 84))], spacing: 6) {
                    ForEach(0..<5, id: \.self) { i in
                        VStack(spacing: 2) {
                            Text(labels[i]).font(.caption2).foregroundStyle(c.muted)
                            Text("\(bytes[i])").font(.headline.monospacedDigit())
                            Text(String(bytes[i], radix: 2).padding(toLength: 8, withPad: "0", startingAt: 0)).font(.system(.caption2, design: .monospaced))
                        }
                        .padding(6)
                        .frame(maxWidth: .infinity)
                        .background((i == 4 ? (valid ? c.green : c.red) : c.blue).opacity(0.14), in: RoundedRectangle(cornerRadius: 8))
                    }
                }
                Text(valid ? "Checksum matches (\(clean[2]) C, \(clean[0]) %)" : "Checksum mismatch — discard frame and retry")
                    .font(.caption.weight(.bold))
                    .foregroundStyle(valid ? c.green : c.red)
                Text("Temperature: \(Int(temp)) C").font(.subheadline)
                Slider(value: $temp, in: 0...50, step: 1)
                Text("Humidity: \(Int(hum)) %").font(.subheadline)
                Slider(value: $hum, in: 20...90, step: 1)
                Toggle("Simulate noisy jumper bit flip", isOn: $noisy)
            }
            SimCodeCard(
                lead: "Five bytes arrive on one wire; byte 5 must equal the sum of bytes 1..4.",
                code: "if (isnan(t) || isnan(h)) return; // valid=\(valid)",
                note: "Poll DHT11 at most once every 2 seconds."
            )
        }
    }
}

// 6. LDR
private struct LdrSimView: View {
    @Environment(\.aurix) private var c
    @State private var light: Double = 60
    @State private var rises = true
    @State private var limit: Double = 1800
    var body: some View {
        let v = SimEngine.ldrVolts(lightPercent: light, risesWithLight: rises)
        let adc = SimEngine.adc12(volts: v)
        let dark = rises ? adc < Int(limit) : adc > Int(limit)
        VStack(spacing: 12) {
            AurixCard {
                Text("Ambient light: \(Int(light)) %").font(.headline)
                Slider(value: $light, in: 0...100, step: 1)
                Picker("Module polarity", selection: $rises) {
                    Text("Rises in bright light").tag(true)
                    Text("Falls in bright light").tag(false)
                }
                .pickerStyle(.segmented)
                Text("Threshold: \(Int(limit)) / 4095").font(.subheadline)
                Slider(value: $limit, in: 200...3900, step: 50)
                SimStatsGrid(items: [
                    ("LDR ohms", SimEngine.formatOhms(SimEngine.ldrOhms(lightPercent: light)), nil),
                    ("AO voltage", "\(String(format: "%.2f", v)) V", nil),
                    ("analogRead", "\(adc) / 4095", c.accent),
                    ("Rule verdict", dark ? "Dark -> Lamp ON" : "Bright -> Lamp OFF", dark ? c.yellow : c.green),
                ])
            }
            SimCodeCard(
                lead: "ESP32 ADC converts 0..3.3 V into 0..4095.",
                code: "int val = analogRead(34); // \(adc)\nbool dark = val \(rises ? "<" : ">") \(Int(limit)); // \(dark)",
                note: "Always use ADC1 (GPIO32-39) when Wi-Fi is active."
            )
        }
    }
}

// 7. MQ-2 Gas
private struct Mq2SimView: View {
    @Environment(\.aurix) private var c
    @State private var level: Double = 20
    @State private var trip: Double = 55
    var body: some View {
        let ao = SimEngine.mq2Analog(levelPercent: level)
        let safe = ao <= 3.3
        let cut = SimEngine.divider(vin: ao, r1Ohms: 10000, r2Ohms: 20000)
        let dOut = SimEngine.mq2Digital(levelPercent: level, tripPercent: trip)
        VStack(spacing: 12) {
            AurixCard {
                Text("Gas/smoke concentration: \(Int(level)) %").font(.headline)
                Slider(value: $level, in: 0...100, step: 1)
                Text("DO potentiometer threshold: \(Int(trip)) %").font(.subheadline)
                Slider(value: $trip, in: 5...95, step: 1)
                SimStatsGrid(items: [
                    ("AO voltage", "\(String(format: "%.2f", ao)) V", safe ? c.green : c.red),
                    ("Raw ESP32 safe?", safe ? "Yes (<= 3.3 V)" : "NO — over 3.3 V!", safe ? c.green : c.red),
                    ("After 10k+20k div", "\(String(format: "%.2f", cut)) V", c.green),
                    ("DO pin", dOut, dOut == "LOW" ? c.red : c.green),
                ])
            }
            SimCodeCard(
                lead: "Heated tin-oxide element shifts resistance in smoke; AO can swing up to 5 V.",
                code: "int raw = analogRead(34); // after divider: \(SimEngine.adc12(volts: cut))\nbool alarm = digitalRead(DO_PIN) == LOW; // \(dOut)",
                note: "Wire a 10 k + 20 k divider before ADC1 GPIO34 so ESP32 never sees 5 V."
            )
        }
    }
}

// 8. Relay
private struct RelaySimView: View {
    @Environment(\.aurix) private var c
    @State private var inHigh = false
    @State private var activeLow = true
    var body: some View {
        let on = SimEngine.relayEnergised(inLevel: inHigh ? "HIGH" : "LOW", activeLow: activeLow)
        VStack(spacing: 12) {
            AurixCard {
                Picker("Trigger type", selection: $activeLow) {
                    Text("Active-LOW (common)").tag(true)
                    Text("Active-HIGH").tag(false)
                }
                .pickerStyle(.segmented)
                Toggle("ESP32 drives IN = HIGH", isOn: $inHigh)
                SimStatsGrid(items: [
                    ("Coil state", on ? "ENERGISED (click)" : "Idle", on ? c.green : c.muted),
                    ("COM bridged to", on ? "NO (Normally Open)" : "NC", c.accent),
                    ("Test load", on ? "LIT" : "OFF", on ? c.yellow : c.muted),
                    ("Lab rule", "5-12V DC <=1A only", c.red),
                ])
            }
            SimCodeCard(
                lead: "A relay isolates the 3.3 V microcontroller from the load circuit.",
                code: "digitalWrite(RELAY_IN, \(inHigh ? "HIGH" : "LOW")); // coil \(on ? "ON" : "OFF")",
                note: "NEVER wire 230V mains AC in the student lab; test with low-voltage DC lamps only."
            )
        }
    }
}

// 9. Buzzer
private struct BuzzerSimView: View {
    @Environment(\.aurix) private var c
    @State private var mode = 0
    @State private var dist: Double = 60
    @State private var high = false
    var body: some View {
        let gap = SimEngine.beepGapMs(distanceCm: Int(dist))
        VStack(spacing: 12) {
            AurixCard {
                Picker("Pattern", selection: $mode) {
                    Text("Three beeps").tag(0)
                    Text("Long alarm").tag(1)
                    Text("Proximity").tag(2)
                }
                .pickerStyle(.segmented)
                if mode == 2 {
                    Text("Object distance: \(Int(dist)) cm -> \(gap) ms pause").font(.subheadline)
                    Slider(value: $dist, in: 10...100, step: 1)
                }
                Button(high ? "Silence Pin" : "Pulse Test Pattern") {
                    high.toggle()
                }
                .buttonStyle(.borderedProminent)
                SimStatsGrid(items: [
                    ("Buzzer pin", high ? "HIGH (2.7 kHz)" : "LOW", high ? c.red : c.muted),
                    ("Pause interval", "\(gap) ms", c.accent),
                ])
            }
            SimCodeCard(
                lead: "Active buzzers chirp continuously when driven HIGH; encode meaning in pulse cadence.",
                code: mode == 2 ? "int gap = map(cm, 10, 100, 80, 700); // \(gap) ms" : "digitalWrite(BUZZER, HIGH); delay(120); digitalWrite(BUZZER, LOW);",
                note: "Keep buzzer duty brief to avoid browning out a weak USB supply."
            )
        }
    }
}

// 10. Keypad 4x4
private struct KeypadSimView: View {
    @Environment(\.aurix) private var c
    @State private var lastRow: Int?
    @State private var lastCol: Int?
    @State private var typed = ""
    @State private var verdict = "Waiting (try PIN 4271#)"
    var body: some View {
        VStack(spacing: 12) {
            AurixCard {
                VStack(spacing: 6) {
                    ForEach(0..<4, id: \.self) { r in
                        HStack(spacing: 6) {
                            ForEach(0..<4, id: \.self) { col in
                                let key = SimEngine.keypadLayout[r][col]
                                Button(key) {
                                    lastRow = r; lastCol = col
                                    if key == "*" { typed = ""; verdict = "Cleared" }
                                    else if key == "#" {
                                        verdict = typed == "4271" ? "Correct PIN!" : "Wrong PIN"
                                        typed = ""
                                    } else {
                                        typed = String((typed + key).prefix(8))
                                        verdict = "Entering..."
                                    }
                                }
                                .frame(width: 54, height: 42)
                                .background(lastRow == r && lastCol == col ? c.blue : c.surfaceElevated, in: RoundedRectangle(cornerRadius: 8))
                                .foregroundStyle(lastRow == r && lastCol == col ? .white : c.text)
                                .font(.headline.bold())
                            }
                        }
                    }
                }
                SimStatsGrid(items: [
                    ("Row LOW", lastRow.map { "R\($0 + 1)" } ?? "none", nil),
                    ("Column LOW", lastCol.map { "C\($0 + 1)" } ?? "none", nil),
                    ("Masked buffer", typed.isEmpty ? "empty" : String(repeating: "*", count: typed.count), nil),
                    ("Result", verdict, verdict.contains("Correct") ? c.green : (verdict.contains("Wrong") ? c.red : nil)),
                ])
            }
            SimCodeCard(
                lead: "A matrix keypad connects 4 row wires across 4 column switches.",
                code: "char k = keypad.getKey(); // default demo PIN: 4271#",
                note: "Avoid input-only GPIO34-39 for driven row outputs."
            )
        }
    }
}

// 11. RC522 RFID
private struct Rc522SimView: View {
    @Environment(\.aurix) private var c
    @State private var cardId = "card"
    @State private var cm: Double = 2.0
    var body: some View {
        let card = SimEngine.demoCards.first { $0.id == cardId } ?? SimEngine.demoCards[0]
        let state = SimEngine.rfidRead(cm: cm)
        let known = state != .none
        let bcc = SimEngine.uidCheck(card.uid)
        let uidHex = card.uid.map { String(format: "%02X", $0) }.joined(separator: " ")
        VStack(spacing: 12) {
            AurixCard {
                Picker("Tag", selection: $cardId) {
                    ForEach(SimEngine.demoCards) { d in Text(d.label).tag(d.id) }
                }
                .pickerStyle(.segmented)
                Text("Tag distance: \(String(format: "%.1f", cm)) cm").font(.subheadline)
                Slider(value: $cm, in: 0...8, step: 0.5)
                SimStatsGrid(items: [
                    ("RF Link", state.rawValue.uppercased(), state == .reads ? c.green : (state == .flaky ? c.yellow : c.muted)),
                    ("Card UID", known ? uidHex : "none", nil),
                    ("XOR BCC", known ? String(format: "%02X", bcc) : "none", nil),
                    ("Access", known ? (card.registered ? "GRANTED" : "DENIED") : "Waiting", known ? (card.registered ? c.green : c.red) : nil),
                ])
            }
            SimCodeCard(
                lead: "RC522 inductively powers passive MIFARE cards over 13.56 MHz RF.",
                code: "if (mfrc522.PICC_ReadCardSerial()) { /* \(known ? uidHex : "waiting") */ }",
                note: "ALWAYS power RC522 from 3V3 — connecting VCC to VIN 5V permanently damages it."
            )
        }
    }
}

// 12. OLED 128x64
private struct OledSimView: View {
    @Environment(\.aurix) private var c
    @State private var text = "AURIX\nTemp 27 C\nHum 60 %"
    @State private var textSize = 1
    @State private var invert = false
    var body: some View {
        let lines = SimEngine.oledLines(text: text, size: textSize)
        VStack(spacing: 12) {
            AurixCard {
                VStack(alignment: .leading, spacing: 2) {
                    ForEach(Array(lines.enumerated()), id: \.offset) { _, l in
                        Text(l.isEmpty ? " " : l)
                            .font(.system(size: textSize == 1 ? 14 : 22, weight: .bold, design: .monospaced))
                            .foregroundStyle(invert ? .black : Color(red: 0.55, green: 0.88, blue: 1.0))
                    }
                    Spacer(minLength: 0)
                }
                .frame(maxWidth: .infinity, minHeight: 112, alignment: .topLeading)
                .padding(10)
                .background(invert ? Color.white : Color.black, in: RoundedRectangle(cornerRadius: 10))
                .overlay(RoundedRectangle(cornerRadius: 10).stroke(c.border))

                TextEditor(text: $text)
                    .frame(height: 68)
                    .font(.system(.caption, design: .monospaced))
                    .overlay(RoundedRectangle(cornerRadius: 8).stroke(c.border))
                Picker("Text Size", selection: $textSize) {
                    Text("Size 1 (21x8)").tag(1)
                    Text("Size 2 (10x4)").tag(2)
                }
                .pickerStyle(.segmented)
                Toggle("Invert display colours", isOn: $invert)
            }
            SimCodeCard(
                lead: "128x64 pixel I2C display at 0x3C buffers all draw calls until display() pushes the frame.",
                code: "display.setTextSize(\(textSize));\ndisplay.println(\"\(lines.first ?? "")\");\ndisplay.display();",
                note: "SDA=GPIO21, SCL=GPIO22 on 3V3."
            )
        }
    }
}

// 13. ESP32 Blink & Serial
private struct Esp32BlinkSimView: View {
    @Environment(\.aurix) private var c
    @State private var delayMs: Double = 500
    @State private var ledOn = true
    var body: some View {
        VStack(spacing: 12) {
            AurixCard {
                HStack {
                    Text("On-board GPIO2 LED").font(.headline)
                    Spacer()
                    Circle().fill(ledOn ? c.blue : c.muted.opacity(0.3)).frame(width: 22, height: 22)
                }
                Text("delay(\(Int(delayMs))) ms").font(.subheadline)
                Slider(value: $delayMs, in: 100...1500, step: 50)
                Button("Toggle Step Preview") { ledOn.toggle() }
                    .buttonStyle(.borderedProminent)
            }
            SimCodeCard(
                lead: "Toggling GPIO2 HIGH and LOW creates the classic heartbeat blink.",
                code: "digitalWrite(2, \(ledOn ? "HIGH" : "LOW"));\ndelay(\(Int(delayMs)));",
                note: "Switch to millis() non-blocking timers when reading sensors concurrently."
            )
        }
    }
}

// 14. Basic Kit (Resistor + LED current)
private struct BasicKitSimView: View {
    @Environment(\.aurix) private var c
    @State private var ohms: Double = 220
    @State private var vf: Double = 2.0
    @State private var ledLabel = "Red (2.0V)"
    var body: some View {
        let mA = SimEngine.ledCurrentMa(supplyV: 3.3, forwardV: vf, ohms: ohms)
        let verdict = SimEngine.ledVerdict(mA)
        let bands = SimEngine.resistorBands(ohms: ohms)
        VStack(spacing: 12) {
            AurixCard {
                Text("Resistor: \(SimEngine.formatOhms(ohms)) (\(bands.joined(separator: " • ")))").font(.headline)
                Slider(value: $ohms, in: 100...10000, step: 110)
                HStack {
                    ForEach(["Red (2.0V)": 2.0, "Yellow (2.1V)": 2.1, "Green (2.2V)": 2.2, "Blue (3.0V)": 3.0].sorted(by: { $0.value < $1.value }), id: \.key) { pair in
                        Button(pair.key.components(separatedBy: " ").first ?? "") {
                            ledLabel = pair.key
                            vf = pair.value
                        }
                        .buttonStyle(.bordered)
                        .tint(ledLabel == pair.key ? c.blue : c.muted)
                    }
                }
                SimStatsGrid(items: [
                    ("LED current", "\(String(format: "%.1f", mA)) mA", verdict == .good ? c.green : (verdict == .high ? c.red : c.yellow)),
                    ("Brightness", verdict.rawValue.uppercased(), verdict == .good ? c.green : c.yellow),
                    ("Supply / Vf", "3.3 V / \(String(format: "%.1f", vf)) V", nil),
                ])
            }
            SimCodeCard(
                lead: "Current limiting keeps ESP32 GPIO pins safely under 12 mA.",
                code: "// I = (3.3 - \(vf)) / \(Int(ohms)) = \(String(format: "%.1f", mA)) mA\ndigitalWrite(LED_PIN, HIGH);",
                note: "220 Ohm to 470 Ohm is the sweet spot for red, yellow, and green LEDs on 3.3 V."
            )
        }
    }
}

// 15. Breadboard Net Inspector
private struct BreadboardSimView: View {
    @Environment(\.aurix) private var c
    @State private var col = 8
    @State private var row = "c"
    @State private var railMode: String? = nil
    private let rows = ["a","b","c","d","e","f","g","h","i","j"]
    var body: some View {
        let activeNet = railMode.map { SimEngine.breadboardRailNet($0) } ?? SimEngine.breadboardNet(col: col, row: row)
        VStack(spacing: 12) {
            AurixCard {
                Text(railMode != nil ? "Selected: \(railMode!) continuous power rail (25 joined holes)" : "Selected: Column \(col), Row \(row) (5 joined vertical holes)")
                    .font(.subheadline.weight(.bold))
                ScrollView(.horizontal, showsIndicators: false) {
                    VStack(spacing: 4) {
                        HStack(spacing: 4) {
                            Button("+5V Rail") { railMode = "top+" }.font(.caption2.bold())
                                .padding(4).background(railMode == "top+" ? c.red : c.surfaceElevated, in: Capsule())
                            Button("-GND Rail") { railMode = "top-" }.font(.caption2.bold())
                                .padding(4).background(railMode == "top-" ? c.blue : c.surfaceElevated, in: Capsule())
                        }
                        ForEach(rows, id: \.self) { r in
                            HStack(spacing: 3) {
                                Text(r.uppercased()).font(.caption2.monospaced()).frame(width: 14)
                                ForEach(1...15, id: \.self) { cNum in
                                    let net = SimEngine.breadboardNet(col: cNum, row: r)
                                    let lit = net == activeNet
                                    Circle()
                                        .fill(lit ? c.accent : c.muted.opacity(0.35))
                                        .frame(width: 13, height: 13)
                                        .onTapGesture {
                                            railMode = nil
                                            col = cNum
                                            row = r
                                        }
                                }
                            }
                            if r == "e" { Divider().padding(.vertical, 2) }
                        }
                    }
                    .padding(8)
                    .background(c.surfaceElevated, in: RoundedRectangle(cornerRadius: 10))
                }
                Button("Reset to Column 8 / c") { railMode = nil; col = 8; row = "c" }
                    .font(.caption.bold())
            }
        }
    }
}
