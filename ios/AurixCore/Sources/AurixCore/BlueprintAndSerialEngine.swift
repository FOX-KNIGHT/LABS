import Foundation

public struct SerialIssue: Identifiable, Sendable, Hashable {
    public let id: String
    public let title: String
    public let detail: String
    public let fix: String
    public let severity: String // error | warning | info
    public let matchedLine: String

    public init(id: String, title: String, detail: String, fix: String, severity: String, matchedLine: String) {
        self.id = id
        self.title = title
        self.detail = detail
        self.fix = fix
        self.severity = severity
        self.matchedLine = matchedLine
    }
}

public struct BenchBlueprintPayload: Codable, Sendable {
    public let v: Int
    public let env: SystemEnvironment
    public let parts: [SystemPartInstance]

    public init(v: Int = 1, env: SystemEnvironment, parts: [SystemPartInstance]) {
        self.v = v
        self.env = env
        self.parts = parts
    }
}

public struct SystemResistor3D: Identifiable, Sendable, Hashable {
    public let id: String
    public let instanceId: String
    public let label: String
    public let ohmsTop: Double
    public let ohmsBottom: Double
    public let esp32Pin: String
    public let partPin: String

    public init(id: String, instanceId: String, label: String, ohmsTop: Double, ohmsBottom: Double, esp32Pin: String, partPin: String) {
        self.id = id
        self.instanceId = instanceId
        self.label = label
        self.ohmsTop = ohmsTop
        self.ohmsBottom = ohmsBottom
        self.esp32Pin = esp32Pin
        self.partPin = partPin
    }
}

public enum SerialAnalyzer {
    private struct PatternRule {
        let id: String
        let title: String
        let severity: String
        let patterns: [String]
        let detail: String
        let fix: String
    }

    private static let rules: [PatternRule] = [
        PatternRule(
            id: "brownout",
            title: "Brownout detector triggered",
            severity: "error",
            patterns: ["brownout detector was triggered", "rst:0xf (browout", "brownout"],
            detail: "Supply voltage dropped below ~2.4 V when Wi-Fi or high-draw actuators pulsed.",
            fix: "Switch to a thicker USB data cable, add a 470 uF capacitor across VIN/GND, or move high-draw servos/relays onto an external 5 V supply."
        ),
        PatternRule(
            id: "panic",
            title: "Guru Meditation / Core panic",
            severity: "error",
            patterns: ["guru meditation error", "loadprohibited", "storeprohibited", "instrfetcheprohibited", "backtrace:"],
            detail: "Firmware crashed due to null pointer dereference, out-of-bounds array, or ISR using un-attributed functions.",
            fix: "Check null guards on display/sensor objects, ensure ISRs carry IRAM_ATTR, and verify stack/buffer bounds."
        ),
        PatternRule(
            id: "flash-wdt",
            title: "Strapping pin or Watchdog reboot",
            severity: "error",
            patterns: ["rst:0x10 (rtc_wdt", "rst:0x8 (tg1wdt", "invalid header: 0xffffffff", "flash read err", "boot:0x"],
            detail: "SPI flash pin GPIO6-11 conflict or strapping pin (GPIO0/2/12/15) pulled during boot.",
            fix: "Disconnect peripherals from GPIO6-11 and GPIO12, and keep GPIO0 free during reset."
        ),
        PatternRule(
            id: "i2c-fail",
            title: "I2C bus NACK / device not found",
            severity: "warning",
            patterns: ["ssd1306 allocation failed", "i2c", "nack", "0x3c", "no device found"],
            detail: "OLED or I2C sensor did not acknowledge on SDA/SCL.",
            fix: "Ensure SDA is on GPIO21 and SCL on GPIO22, and confirm 3V3 and GND share a clean reference."
        ),
        PatternRule(
            id: "wifi-adc2",
            title: "ADC2 disabled while Wi-Fi is active",
            severity: "warning",
            patterns: ["adc2", "wifi started", "analogread failed", "mq2 ao = 0"],
            detail: "ESP32 locks ADC2 (GPIO0, 2, 4, 12-15, 25-27) whenever the Wi-Fi radio is enabled.",
            fix: "Move analog sensor wires (LDR, MQ-2 AO) to ADC1 pins: GPIO32, GPIO33, GPIO34, GPIO35, GPIO36, or GPIO39."
        ),
        PatternRule(
            id: "dht-nan",
            title: "DHT checksum / NaN read failure",
            severity: "warning",
            patterns: ["failed to read from dht", "nan", "checksum error", "dht11"],
            detail: "Single-wire timing missed or noisy breadboard contact.",
            fix: "Poll at least 2000 ms apart, seat DATA firmly, and add a 4.7k-10k pull-up to 3.3 V if using a bare sensor."
        ),
        PatternRule(
            id: "rfid-spi",
            title: "RC522 SPI communication failure (0x00 / 0xFF)",
            severity: "warning",
            patterns: ["0xff", "0x00", "communication failure", "mfrc522", "are you sure it is connected"],
            detail: "MFRC522 firmware version register returned 0x00 or 0xFF.",
            fix: "Power RC522 from 3V3 ONLY (never VIN), check SCK=GPIO18, MISO=GPIO19, MOSI=GPIO23, SDA=GPIO5."
        ),
    ]

    public static func detectIssues(lines: [String]) -> [SerialIssue] {
        var found: [SerialIssue] = []
        var seenIds = Set<String>()
        for line in lines {
            let lower = line.lowercased()
            for r in rules where !seenIds.contains(r.id) {
                if r.patterns.contains(where: { lower.contains($0) }) {
                    seenIds.insert(r.id)
                    found.append(SerialIssue(
                        id: r.id,
                        title: r.title,
                        detail: r.detail,
                        fix: r.fix,
                        severity: r.severity,
                        matchedLine: line
                    ))
                }
            }
        }
        return found
    }
}

public enum BlueprintCodec {
    public static func encodeToken(parts: [SystemPartInstance], env: SystemEnvironment) -> String {
        let payload = BenchBlueprintPayload(v: 1, env: env, parts: parts)
        let encoder = JSONEncoder()
        guard let data = try? encoder.encode(payload) else { return "" }
        return data.base64EncodedString()
            .replacingOccurrences(of: "+", with: "-")
            .replacingOccurrences(of: "/", with: "_")
            .replacingOccurrences(of: "=", with: "")
    }

    public static func exportPrettyJson(parts: [SystemPartInstance], env: SystemEnvironment) -> String {
        let payload = BenchBlueprintPayload(v: 1, env: env, parts: parts)
        let encoder = JSONEncoder()
        encoder.outputFormatting = [.prettyPrinted, .sortedKeys]
        guard let data = try? encoder.encode(payload),
              let text = String(data: data, encoding: .utf8) else { return "{}" }
        return text
    }

    public static func decode(_ rawInput: String) -> (parts: [SystemPartInstance], env: SystemEnvironment)? {
        let trimmed = rawInput.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty else { return nil }

        // 1. Try URL extraction if user pasted full share URL (?bp=...)
        var candidate = trimmed
        if let range = trimmed.range(of: "bp=") {
            let after = String(trimmed[range.upperBound...])
            candidate = after.components(separatedBy: CharacterSet(charactersIn: "&# ")).first ?? after
        }

        let decoder = JSONDecoder()
        // 2. Try raw JSON directly
        if candidate.hasPrefix("{"), let jsonData = candidate.data(using: .utf8) {
            if let payload = try? decoder.decode(BenchBlueprintPayload.self, from: jsonData) {
                return (payload.parts, payload.env)
            }
        }

        // 3. Try Base64URL token
        var base64 = candidate
            .replacingOccurrences(of: "-", with: "+")
            .replacingOccurrences(of: "_", with: "/")
        while base64.count % 4 != 0 {
            base64.append("=")
        }
        guard let data = Data(base64Encoded: base64),
              let payload = try? decoder.decode(BenchBlueprintPayload.self, from: data) else {
            return nil
        }
        return (payload.parts, payload.env)
    }
}

public enum DividerSpecEngine {
    public static func activeDividers(for parts: [SystemPartInstance]) -> [SystemResistor3D] {
        var list: [SystemResistor3D] = []
        for p in parts {
            if p.partId == "hcsr04",
               p.options["echoDivider"] == true,
               let gpio = p.connections["ECHO"], gpio.hasPrefix("GPIO") {
                list.append(SystemResistor3D(
                    id: "\(p.id):ECHO",
                    instanceId: p.id,
                    label: "1k + 2k divider",
                    ohmsTop: 1000,
                    ohmsBottom: 2000,
                    esp32Pin: gpio,
                    partPin: "ECHO"
                ))
            }
            if p.partId == "mq2" {
                if let ao = p.connections["AO"], ao.hasPrefix("GPIO"),
                   p.options["aoDivider"] != false {
                    list.append(SystemResistor3D(
                        id: "\(p.id):AO",
                        instanceId: p.id,
                        label: "10k + 20k AO",
                        ohmsTop: 10000,
                        ohmsBottom: 20000,
                        esp32Pin: ao,
                        partPin: "AO"
                    ))
                }
                if let dOut = p.connections["DO"], dOut.hasPrefix("GPIO"),
                   p.options["doDivider"] == true {
                    list.append(SystemResistor3D(
                        id: "\(p.id):DO",
                        instanceId: p.id,
                        label: "10k + 20k DO",
                        ohmsTop: 10000,
                        ohmsBottom: 20000,
                        esp32Pin: dOut,
                        partPin: "DO"
                    ))
                }
            }
        }
        return list
    }
}
