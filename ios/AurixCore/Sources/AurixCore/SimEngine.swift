import Foundation

public enum RfidReadState: String, Sendable, Equatable {
    case reads
    case flaky
    case none
}

public enum LedVerdict: String, Sendable, Equatable {
    case off
    case dim
    case good
    case high
}

public struct DemoCard: Identifiable, Sendable, Hashable {
    public let id: String
    public let label: String
    public let uid: [Int]
    public let registered: Bool

    public init(id: String, label: String, uid: [Int], registered: Bool) {
        self.id = id
        self.label = label
        self.uid = uid
        self.registered = registered
    }
}

public enum SimEngine {
    public static let demoCards: [DemoCard] = [
        DemoCard(id: "card", label: "White card", uid: [0xA3, 0x4F, 0x12, 0x9C], registered: true),
        DemoCard(id: "fob", label: "Blue keyfob", uid: [0x29, 0xD1, 0x8B, 0x04], registered: false),
    ]

    public static let keypadLayout: [[String]] = [
        ["1", "2", "3", "A"],
        ["4", "5", "6", "B"],
        ["7", "8", "9", "C"],
        ["*", "0", "#", "D"],
    ]

    public static let supportedPartIds: Set<String> = [
        "esp32", "breadboard", "hcsr04", "ir-obstacle", "sg90", "buzzer",
        "rc522", "keypad4x4", "pir", "dht11", "ldr", "mq2", "relay", "oled", "basic-kit",
    ]

    public static func hasSim(_ partId: String) -> Bool {
        supportedPartIds.contains(partId)
    }

    // MARK: - Servo
    public static func servoPulseUs(angle: Int) -> Int {
        let clamped = min(max(angle, 0), 180)
        return Int((500.0 + (Double(clamped) / 180.0) * 2000.0).rounded())
    }

    public static func servoDutyPercent(pulseUs: Int) -> Double {
        let pct = (Double(pulseUs) / 20000.0) * 100.0
        return (pct * 10.0).rounded() / 10.0
    }

    // MARK: - Ultrasonic (HC-SR04)
    public static func echoMicros(cm: Double) -> Double {
        let raw = (cm * 2.0) / 0.0343
        return raw.rounded()
    }

    public static func cmFromEcho(micros: Double) -> Double {
        let cm = (micros * 0.0343) / 2.0
        return (cm * 10.0).rounded() / 10.0
    }

    public static func ultrasonicSees(cm: Double) -> Bool {
        cm >= 2.0 && cm <= 400.0
    }

    // MARK: - IR Obstacle
    public static func irOutput(distanceCm: Double, thresholdCm: Double, darkSurface: Bool) -> (detected: Bool, outLevel: String, effectiveRangeCm: Double) {
        let eff = darkSurface ? thresholdCm * 0.45 : thresholdCm
        let seen = distanceCm <= eff
        return (seen, seen ? "LOW" : "HIGH", (eff * 10.0).rounded() / 10.0)
    }

    // MARK: - PIR
    public static func pirStep(moving: Bool, distM: Double, rangeM: Double, holdS: Int) -> (out: Bool, holdLeftMs: Int, inRange: Bool) {
        let inRange = moving && distM <= rangeM
        return (inRange, inRange ? holdS * 1000 : 0, inRange)
    }

    // MARK: - DHT11
    public static func dht11Frame(temp: Int, hum: Int) -> [Int] {
        let h = min(max(hum, 0), 100)
        let t = min(max(temp, -20), 80)
        let chk = (h + t) & 0xFF
        return [h, 0, t, 0, chk]
    }

    public static func dht11Valid(bytes: [Int]) -> Bool {
        guard bytes.count == 5 else { return false }
        return ((bytes[0] + bytes[1] + bytes[2] + bytes[3]) & 0xFF) == bytes[4]
    }

    // MARK: - ADC & Divider
    public static func adc12(volts: Double) -> Int {
        let clamped = min(max(volts, 0.0), 3.3)
        return min(4095, max(0, Int(((clamped / 3.3) * 4095.0).rounded())))
    }

    public static func divider(vin: Double, r1Ohms: Double, r2Ohms: Double) -> Double {
        guard (r1Ohms + r2Ohms) > 0 else { return 0 }
        return ((vin * (r2Ohms / (r1Ohms + r2Ohms))) * 100.0).rounded() / 100.0
    }

    // MARK: - LDR
    public static func ldrOhms(lightPercent: Double) -> Double {
        let clamped = min(max(lightPercent, 0.0), 100.0) / 100.0
        let raw = 100_000.0 * pow(0.005, clamped)
        return raw.rounded()
    }

    public static func ldrVolts(lightPercent: Double, risesWithLight: Bool) -> Double {
        let p = min(max(lightPercent, 0.0), 100.0) / 100.0
        let v = risesWithLight ? (0.25 + p * 2.85) : (3.10 - p * 2.85)
        return (v * 100.0).rounded() / 100.0
    }

    // MARK: - MQ-2
    public static func mq2Analog(levelPercent: Double) -> Double {
        let p = min(max(levelPercent, 0.0), 100.0) / 100.0
        let v = 0.65 + p * 4.15
        return (v * 100.0).rounded() / 100.0
    }

    public static func mq2Digital(levelPercent: Double, tripPercent: Double) -> String {
        levelPercent >= tripPercent ? "LOW" : "HIGH"
    }

    // MARK: - Relay
    public static func relayEnergised(inLevel: String, activeLow: Bool) -> Bool {
        activeLow ? (inLevel == "LOW") : (inLevel == "HIGH")
    }

    // MARK: - Buzzer
    public static func beepGapMs(distanceCm: Int) -> Int {
        let d = min(max(distanceCm, 10), 100)
        return Int((80.0 + (Double(d - 10) / 90.0) * (700.0 - 80.0)).rounded())
    }

    // MARK: - RFID
    public static func uidCheck(_ uid: [Int]) -> Int {
        uid.reduce(0, ^) & 0xFF
    }

    public static func rfidRead(cm: Double) -> RfidReadState {
        if cm <= 3.0 { return .reads }
        if cm <= 5.0 { return .flaky }
        return .none
    }

    // MARK: - OLED
    public static func oledLines(text: String, size: Int) -> [String] {
        let cols = size == 1 ? 21 : 10
        let rows = size == 1 ? 8 : 4
        var out: [String] = []
        for raw in text.split(separator: "\n", omittingEmptySubsequences: false) {
            var line = String(raw)
            repeat {
                let end = line.index(line.startIndex, offsetBy: min(cols, line.count))
                out.append(String(line[..<end]))
                line = String(line[end...])
            } while !line.isEmpty
        }
        return Array(out.prefix(rows))
    }

    // MARK: - Resistors & LEDs
    public static let bandColours = ["black", "brown", "red", "orange", "yellow", "green", "blue", "violet", "grey", "white"]

    public static func resistorBands(ohms: Double) -> [String] {
        let clamped = max(10.0, ohms)
        let exp = max(0, Int(floor(log10(clamped))) - 1)
        let sig = Int((clamped / pow(10.0, Double(exp))).rounded())
        let b1 = bandColours[(sig / 10) % 10]
        let b2 = bandColours[sig % 10]
        let mul = bandColours[min(exp, bandColours.count - 1)]
        return [b1, b2, mul, "gold"]
    }

    public static func ledCurrentMa(supplyV: Double, forwardV: Double, ohms: Double) -> Double {
        guard ohms > 0 else { return 0 }
        let mA = max(0.0, ((supplyV - forwardV) / ohms) * 1000.0)
        return (mA * 10.0).rounded() / 10.0
    }

    public static func ledVerdict(_ mA: Double) -> LedVerdict {
        if mA < 0.3 { return .off }
        if mA < 3.0 { return .dim }
        if mA <= 20.0 { return .good }
        return .high
    }

    public static func formatOhms(_ ohms: Double) -> String {
        if ohms >= 1000.0 {
            let k = ((ohms / 1000.0) * 10.0).rounded() / 10.0
            let clean = k.truncatingRemainder(dividingBy: 1) == 0 ? "\(Int(k))" : "\(k)"
            return "\(clean) kOhm"
        }
        return "\(Int(ohms)) Ohm"
    }

    // MARK: - Breadboard
    public static func breadboardNet(col: Int, row: String) -> String {
        let upper = ["a", "b", "c", "d", "e"].contains(row)
        return "col:\(col):\(upper ? "upper" : "lower")"
    }

    public static func breadboardRailNet(_ rail: String) -> String {
        "rail:\(rail)"
    }
}
