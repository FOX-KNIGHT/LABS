import Foundation

public enum WiringSeverity: String, Codable, Sendable, Comparable {
    case error
    case warning
    case info

    private var rank: Int {
        switch self {
        case .error: 0
        case .warning: 1
        case .info: 2
        }
    }

    public static func < (lhs: WiringSeverity, rhs: WiringSeverity) -> Bool {
        lhs.rank < rhs.rank
    }
}

public enum PinStatus: String, Codable, Sendable {
    case ok
    case warn
    case error
    case unset
}

public enum WiringVerdict: String, Codable, Sendable {
    case ok
    case warnings
    case errors
    case incomplete
}

public struct WiringFinding: Identifiable, Codable, Sendable, Hashable {
    public var id: String { "\(code):\(pinId ?? ""):\(esp32Pin ?? ""):\(title)" }
    public let code: String
    public let severity: WiringSeverity
    public let pinId: String?
    public let esp32Pin: String?
    public let title: String
    public let detail: String
    public let fix: String?
}

public struct WiringResult: Codable, Sendable {
    public let findings: [WiringFinding]
    public let pinStatus: [String: PinStatus]
    public let verdict: WiringVerdict
}

public enum GpioEngine {
    public static func gpioNumber(_ ref: String) -> Int? {
        guard ref.hasPrefix("GPIO"), let n = Int(ref.dropFirst(4)) else { return nil }
        return n
    }

    public static func describeRef(_ ref: String, content: AurixContentBundle) -> String {
        switch ref {
        case "3V3": return "3V3 pin: safe 3.3 V supply for 3.3 V parts."
        case "VIN": return "VIN pin: 5 V straight from USB. Never connect directly to a GPIO."
        case "GND": return "GND pin: 0 V ground reference (both GND pins are joined)."
        case "EN": return "EN pin: reset input. Pulling LOW restarts the chip."
        default: break
        }
        guard let n = gpioNumber(ref) else { return "\(ref): unknown ESP32 pin." }
        guard let g = content.gpioInfo.first(where: { $0.gpio == n }) else {
            return "GPIO \(n): not present on the ESP32-WROOM-32."
        }
        if g.flash { return "GPIO \(n): SPI flash pin, never use." }
        var bits: [String] = []
        if g.inputOnly { bits.append("input-only, no internal pull-up") }
        if g.uart0 { bits.append(n == 1 ? "USB serial TX, avoid" : "USB serial RX, avoid") }
        if g.strapping { bits.append(n == 12 ? "boot strapping pin, avoid" : "boot strapping pin") }
        if let i2c = g.i2cDefault { bits.append(i2c == "sda" ? "default I2C SDA" : "default I2C SCL") }
        if let vspi = g.vspi { bits.append("default VSPI \(vspi.uppercased())") }
        if let adc = g.adc {
            bits.append(adc.unit == 1 ? "ADC1 ch \(adc.channel)" : "ADC2 ch \(adc.channel), blocked by Wi-Fi")
        }
        return "GPIO \(n): \(bits.isEmpty ? "general purpose pin" : bits.joined(separator: ", "))."
    }
}

public enum WiringChecker {
    private static let optionalPinsMap: [String: [String]] = ["rc522": ["IRQ"]]
    private static let anyOfMap: [String: [[String]]] = ["ldr": [["AO", "DO"]], "mq2": [["AO", "DO"]]]
    private static let followsVccMap: [String: [String]] = [
        "ir-obstacle": ["OUT"],
        "dht11": ["DATA"],
        "ldr": ["DO", "AO"],
        "oled": ["SDA", "SCL"],
    ]
    private static let followsWhyMap: [String: String] = [
        "ir-obstacle": "The IR module's output is pulled up to its own supply, so it swings to 5 V when the module runs on VIN.",
        "dht11": "The DHT11 module has a pull-up resistor to its own supply, so DATA sits at 5 V when powered from VIN.",
        "ldr": "The LDR module outputs follow its own supply, so they reach 5 V on VIN.",
        "oled": "The OLED module has pull-ups on SDA and SCL to its own supply, so both lines sit at 5 V on VIN.",
    ]
    private static let underPoweredMap: [String: String] = [
        "hcsr04": "The HC-SR04 is built for 5 V. On 3.3 V it often misses echoes.",
        "sg90": "The SG90 servo needs ~5 V. On 3.3 V it jitters or stalls.",
        "pir": "The PIR sensor needs 5 V on VCC (OUT remains 3.3 V safe).",
        "mq2": "The MQ-2 heater requires 5 V; on 3.3 V it under-reads gas.",
        "relay": "A 5 V relay coil needs 5 V to latch reliably.",
    ]

    private static let needsOutput: Set<String> = ["gpio-out", "pwm", "spi-sck", "spi-mosi", "spi-ss", "i2c-sda", "i2c-scl"]
    private static let powerRoles: Set<String> = ["power-3v3", "power-5v", "power-3v3-or-5v"]
    private static let sharedRefs: Set<String> = ["GND", "3V3", "VIN"]

    private static let fiveVDetails: [String: (opt: String, title: String, detail: String, fix: String, divider: String)] = [
        "hcsr04.ECHO": ("echoDivider", "ECHO sends 5 V into the ESP32", "The HC-SR04 outputs a 5 V echo pulse. ESP32 GPIOs are 3.3 V only.", "Add a divider (1 kOhm from ECHO to GPIO, 2 kOhm from GPIO to GND).", "Divider on ECHO: 1 kOhm + 2 kOhm keeps GPIO at ~3.3 V."),
        "mq2.AO": ("aoDivider", "AO can reach ~5 V", "MQ-2 heater runs on 5 V so AO can exceed 3.3 V on the ADC pin.", "Add a 10 kOhm + 20 kOhm divider before the ADC1 pin.", "Divider on AO keeps the ADC1 input <= 3.3 V."),
        "mq2.DO": ("doDivider", "DO sends 5 V into the ESP32", "With MQ-2 on 5 V, DO swings to 5 V. Use a 3.3 V divider.", "Add a 10 kOhm + 20 kOhm divider before the GPIO.", "Divider on DO keeps the GPIO input <= 3.3 V."),
    ]

    public static func requiredPins(for part: PartGuide) -> [String] {
        var skip = Set(optionalPinsMap[part.id] ?? [])
        for grp in anyOfMap[part.id] ?? [] {
            skip.formUnion(grp)
        }
        return part.pins
            .filter { $0.role != "none" && $0.role != "contact" && !skip.contains($0.id) }
            .map(\.id)
    }

    public static func check(
        part: PartGuide,
        connections: [String: String],
        options: [String: Bool] = [:],
        content: AurixContentBundle
    ) -> WiringResult {
        let checkablePins = part.pins.filter { $0.role != "none" && $0.role != "contact" }
        guard !checkablePins.isEmpty else {
            return WiringResult(findings: [], pinStatus: [:], verdict: .ok)
        }

        let gpioMap = Dictionary(uniqueKeysWithValues: content.gpioInfo.map { ($0.gpio, $0) })
        let boardRefs = Set((content.esp32Board.left + content.esp32Board.right).map(\.ref))

        var refs: [String: String] = [:]
        for p in part.pins {
            if let raw = connections[p.id]?.trimmingCharacters(in: .whitespacesAndNewlines), !raw.isEmpty {
                refs[p.id] = raw
            }
        }

        func optEnabled(_ id: String) -> Bool {
            if let v = options[id] { return v }
            return part.wiringOptions.first(where: { $0.id == id })?.default ?? false
        }

        var findings: [WiringFinding] = []
        func add(_ code: String, _ sev: WiringSeverity, _ pinId: String?, _ esp: String?, _ title: String, _ detail: String, _ fix: String? = nil) {
            findings.append(WiringFinding(code: code, severity: sev, pinId: pinId, esp32Pin: esp, title: title, detail: detail, fix: fix))
        }

        let vccRef = refs["VCC"] ?? refs["3V3"]

        for pin in part.pins {
            guard let raw = refs[pin.id], pin.role != "none" else { continue }
            if pin.role == "contact" {
                add("contact.on-esp32", .error, pin.id, raw, "\(pin.label) must never touch ESP32", "Relay load contacts belong to the external load circuit, never the microcontroller.", "Remove this wire.")
                continue
            }
            if raw == "EN" {
                add("esp32.en-as-signal", .error, pin.id, raw, "EN is the reset pin", "Pulling EN low resets the ESP32.", "Use a regular GPIO pin.")
                continue
            }
            let gpioNum = GpioEngine.gpioNumber(raw)
            let isPowerTarget = raw == "3V3" || raw == "VIN" || raw == "GND"
            if !isPowerTarget && gpioNum == nil {
                add("esp32.unknown-pin", .error, pin.id, nil, "\"\(raw)\" is not an ESP32 pin", "Pick 3V3, VIN, GND or a header GPIO.", "Pick a valid board pin.")
                continue
            }

            if powerRoles.contains(pin.role) {
                let good = pin.role == "power-5v" ? "VIN (5 V from USB)" : "3V3"
                if raw == "GND" {
                    add("power.short-to-gnd", .error, pin.id, raw, "\(pin.label) is shorted to GND", "Power pin wired to GND creates a short circuit.", "Move to \(good).")
                } else if gpioNum != nil {
                    add("power.on-gpio", .error, pin.id, raw, "\(pin.label) wired to GPIO", "GPIOs cannot source module power safely.", "Move to \(good).")
                } else if pin.role == "power-3v3" && raw == "VIN" {
                    add(part.id == "rc522" ? "rc522.vcc-5v" : "power.3v3-part-on-vin", .error, pin.id, raw, "\(part.short) must run on 3.3 V", "VIN supplies 5 V which can permanently damage \(part.short).", "Move wire to ESP32 3V3.")
                } else if pin.role == "power-5v" && raw == "3V3" {
                    add("power.5v-part-on-3v3", .warning, pin.id, raw, "\(part.short) needs 5 V", underPoweredMap[part.id] ?? "\(part.short) expects 5 V.", "Move \(pin.label) to VIN.")
                }
            } else if pin.role == "ground" {
                if raw != "GND" {
                    add("ground.not-gnd", .error, pin.id, raw, "\(pin.label) must go to GND", "Return current requires a real GND pin.", "Move to GND.")
                }
            } else if isPowerTarget {
                add("esp32.signal-on-power-pin", .error, pin.id, raw, "\(pin.label) is a signal pin", "Wiring a signal line to \(raw) locks or shorts it.", "Move to a GPIO pin.")
            } else if let n = gpioNum {
                guard let g = gpioMap[n] else {
                    add("esp32.no-such-gpio", .error, pin.id, raw, "GPIO \(n) does not exist", "The ESP32 has no GPIO \(n).", "Pick a valid header GPIO.")
                    continue
                }
                if g.flash {
                    add("esp32.flash-pin", .error, pin.id, raw, "GPIO \(n) is a flash pin", "GPIOs 6–11 are tied to internal SPI flash and crash the CPU.", "Move to a free safe GPIO.")
                    continue
                }
                if n != 0 && !boardRefs.contains("GPIO\(n)") {
                    add("esp32.not-on-board", .error, pin.id, raw, "GPIO \(n) is not on this board", "The 30-pin DevKit does not expose GPIO \(n).", "Pick a header pin.")
                    continue
                }
                if needsOutput.contains(pin.role) && g.inputOnly {
                    add("esp32.input-only-output", .error, pin.id, raw, "GPIO \(n) cannot output signals", "GPIOs 34–39 are input-only.", "Move to GPIO 13, 14, 25, 26 or 27.")
                }
                if pin.role == "gpio-in-pullup" && g.noInternalPull {
                    add("esp32.no-internal-pullup", .error, pin.id, raw, "GPIO \(n) lacks internal pull-up", "GPIOs 34–39 have no internal pull-up resistor.", "Switch GPIO or add an external 10 kOhm pull-up to 3V3.")
                }
                if g.uart0 {
                    add("esp32.uart0-pin", .warning, pin.id, raw, "GPIO \(n) shares USB serial", "GPIO 1 (TX0) and GPIO 3 (RX0) carry USB Serial Monitor traffic.", "Prefer GPIO 16 or 17.")
                }
                if n == 5 && pin.role != "spi-ss" {
                    add("esp32.gpio5-boot-pin", .info, pin.id, raw, "GPIO 5 is a boot pin", "Pulled HIGH at boot; harmless for most parts and default VSPI SS.", nil)
                } else if g.strapping && n != 5 {
                    let msg = n == 12
                        ? "GPIO 12 selects flash voltage; pulling HIGH stops boot."
                        : "GPIO \(n) is a boot strapping pin; keep unloaded at reset."
                    add("esp32.strapping-pin", .warning, pin.id, raw, "GPIO \(n) is a boot strapping pin", msg, "Prefer a non-strapping GPIO.")
                }
                if pin.role == "adc" || pin.role == "adc-5v" {
                    if let adc = g.adc {
                        if adc.unit == 2 {
                            add("esp32.adc2-wifi", .error, pin.id, raw, "GPIO \(n) uses ADC2 (blocked by Wi-Fi)", "ADC2 fails when the ESP32 Wi-Fi radio is active.", "Move to ADC1 (GPIO 32, 33, 34, 35, 36 or 39).")
                        }
                    } else {
                        add("esp32.not-adc", .error, pin.id, raw, "GPIO \(n) cannot read analog", "No ADC on GPIO \(n).", "Move to ADC1 (GPIO 32–39).")
                    }
                }
                if pin.role == "gpio-in-5v" || pin.role == "adc-5v" {
                    let meta = fiveVDetails["\(part.id).\(pin.id)"]
                    let codePrefix = "\(part.id).\(pin.id.lowercased())"
                    if let m = meta, optEnabled(m.opt) {
                        add("\(codePrefix)-divider", .info, pin.id, raw, "Divider on \(pin.label)", m.divider, "Verify resistor values with multimeter.")
                    } else if vccRef != "3V3" {
                        add("\(codePrefix)-5v", .error, pin.id, raw, meta?.title ?? "\(pin.label) sends 5 V", meta?.detail ?? "5 V signal exceeds 3.3 V GPIO tolerance.", meta?.fix ?? "Insert a 1 kOhm + 2 kOhm voltage divider.")
                    }
                }
            }
        }

        if refs["VCC"] == "VIN" {
            for pid in followsVccMap[part.id] ?? [] {
                guard let raw = refs[pid], GpioEngine.gpioNumber(raw) != nil,
                      let p = part.pins.first(where: { $0.id == pid }) else { continue }
                add("\(part.id).\(pid.lowercased())-5v", .error, pid, raw, "\(p.label) would carry 5 V", "\(followsWhyMap[part.id] ?? "Signal tracks VCC.") ESP32 pins are 3.3 V max.", "Move VCC to 3V3.")
            }
        }

        if let sdaPin = part.pins.first(where: { $0.role == "i2c-sda" }),
           let sclPin = part.pins.first(where: { $0.role == "i2c-scl" }) {
            let sda = refs[sdaPin.id]
            let scl = refs[sclPin.id]
            if sda == "GPIO22" && scl == "GPIO21" {
                add("i2c.swapped", .error, sdaPin.id, sda, "SDA and SCL are swapped", "SDA is on GPIO 22 and SCL is on GPIO 21.", "Put SDA on GPIO 21 and SCL on GPIO 22.")
                add("i2c.swapped", .error, sclPin.id, scl, "SDA and SCL are swapped", "SDA is on GPIO 22 and SCL is on GPIO 21.", "Put SDA on GPIO 21 and SCL on GPIO 22.")
            }
        }

        let misoPin = part.pins.first(where: { $0.role == "spi-miso" })
        let mosiPin = part.pins.first(where: { $0.role == "spi-mosi" })
        if let misoPin, let mosiPin, refs[mosiPin.id] == "GPIO19" && refs[misoPin.id] == "GPIO23" {
            add("spi.mosi-miso-swapped", .error, misoPin.id, refs[misoPin.id], "MOSI and MISO are swapped", "VSPI default is MOSI 23 and MISO 19.", "Swap MOSI to GPIO 23 and MISO to GPIO 19.")
            add("spi.mosi-miso-swapped", .error, mosiPin.id, refs[mosiPin.id], "MOSI and MISO are swapped", "VSPI default is MOSI 23 and MISO 19.", "Swap MOSI to GPIO 23 and MISO to GPIO 19.")
        }

        var byRef: [String: [String]] = [:]
        for p in part.pins {
            if let r = refs[p.id] { byRef[r, default: []].append(p.id) }
        }
        for (ref, ids) in byRef where ids.count >= 2 && !sharedRefs.contains(ref) {
            for pid in ids {
                add("wiring.pin-conflict", .error, pid, ref, "Multiple pins share \(ref)", "One GPIO cannot drive multiple pins of \(part.short).", "Assign distinct GPIOs.")
            }
        }

        var missingCount = 0
        for req in requiredPins(for: part) where refs[req] == nil {
            missingCount += 1
            if let p = part.pins.first(where: { $0.id == req }) {
                add("wiring.not-connected", .info, req, nil, "\(p.label) not connected yet", "Suggested: \(p.connectTo)")
            }
        }
        for group in anyOfMap[part.id] ?? [] where !group.contains(where: { refs[$0] != nil }) {
            missingCount += 1
            add("wiring.not-connected-group", .info, group.first, nil, "\(group.joined(separator: " or ")) not connected", "Connect at least one signal pin.")
        }

        findings.sort { $0.severity < $1.severity }
        var status: [String: PinStatus] = [:]
        for p in part.pins {
            guard refs[p.id] != nil else {
                status[p.id] = .unset
                continue
            }
            let mine = findings.filter { $0.pinId == p.id }
            status[p.id] = mine.contains(where: { $0.severity == .error }) ? .error : (mine.contains(where: { $0.severity == .warning }) ? .warn : .ok)
        }

        let verdict: WiringVerdict = findings.contains(where: { $0.severity == .error }) ? .errors : (findings.contains(where: { $0.severity == .warning }) ? .warnings : (missingCount > 0 ? .incomplete : .ok))
        return WiringResult(findings: findings, pinStatus: status, verdict: verdict)
    }
}

