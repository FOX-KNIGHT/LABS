import Foundation

public struct SystemPartInstance: Identifiable, Codable, Sendable, Hashable {
    public let id: String
    public let partId: String
    public var label: String
    public var connections: [String: String]
    public var options: [String: Bool]

    public init(id: String, partId: String, label: String, connections: [String: String] = [:], options: [String: Bool] = [:]) {
        self.id = id
        self.partId = partId
        self.label = label
        self.connections = connections
        self.options = options
    }
}

public enum BenchPowerSource: String, Codable, Sendable {
    case usb5v = "usb-5v"
    case external5v = "external-5v"
}

public struct SystemEnvironment: Codable, Sendable, Hashable {
    public var wifiOn: Bool
    public var powerSource: BenchPowerSource

    public init(wifiOn: Bool = true, powerSource: BenchPowerSource = .usb5v) {
        self.wifiOn = wifiOn
        self.powerSource = powerSource
    }
}

public struct SystemPinClaim: Sendable, Hashable {
    public let instanceId: String
    public let partId: String
    public let label: String
    public let pinId: String
    public let pinLabel: String
    public let role: String
    public let ref: String
}

public struct SystemFinding: Identifiable, Sendable, Hashable {
    public let id: String
    public let scope: String
    public let severity: WiringSeverity
    public let instanceId: String?
    public let pinId: String?
    public let esp32Pin: String?
    public let title: String
    public let detail: String
    public let fix: String?
}

public struct SystemPowerBreakdown: Identifiable, Sendable, Hashable {
    public var id: String { instanceId }
    public let instanceId: String
    public let label: String
    public let rail: String
    public let ma: Int
}

public struct SystemPowerBudget: Sendable {
    public let esp32Ma: Int
    public let fiveVoltMa: Int
    public let threeThreeVoltMa: Int
    public let usbLimitMa: Int
    public let regulator3v3LimitMa: Int
    public let usbOverloaded: Bool
    public let regulatorOverloaded: Bool
    public let perPart: [SystemPowerBreakdown]
}

public struct HardwareBom: Sendable {
    public let modules: [(partId: String, label: String, count: Int)]
    public let signalWires: Int
    public let powerGroundWires: Int
    public var totalJumperWires: Int { signalWires + powerGroundWires }
    public let resistorPairs: [(partLabel: String, description: String)]
    public let needsBreadboardRails: Bool
    public let needsExternal5vSupply: Bool
}

public struct SavedBenchSnapshot: Identifiable, Codable, Sendable, Hashable {
    public let id: String
    public var name: String
    public var parts: [SystemPartInstance]
    public var env: SystemEnvironment
    public var savedAtIso: String

    public init(id: String, name: String, parts: [SystemPartInstance], env: SystemEnvironment, savedAtIso: String) {
        self.id = id
        self.name = name
        self.parts = parts
        self.env = env
        self.savedAtIso = savedAtIso
    }
}

public struct SystemResult: Sendable {
    public let verdict: WiringVerdict
    public let findings: [SystemFinding]
    public let pinClaims: [String: [SystemPinClaim]]
    public let partResults: [String: WiringResult]
    public let power: SystemPowerBudget
    public let usableGpioCount: Int
    public let usedGpios: [String]
    public let freeGpios: [String]
    public let starterCode: String
}

public enum SystemBenchEngine {
    public static let benchPartIds: [String] = [
        "hcsr04", "ir-obstacle", "sg90", "buzzer", "rc522", "keypad4x4",
        "pir", "dht11", "ldr", "mq2", "relay", "oled",
    ]

    private static let sharedRails: Set<String> = ["GND", "3V3", "VIN"]
    private static let spiSharedRoles: Set<String> = ["spi-sck", "spi-miso", "spi-mosi"]

    private static let estMa: [String: (rail: String, ma: Int)] = [
        "esp32": ("NONE", 240), "hcsr04": ("VIN", 15), "ir-obstacle": ("3V3", 20),
        "sg90": ("VIN", 250), "buzzer": ("VIN", 30), "rc522": ("3V3", 26),
        "keypad4x4": ("NONE", 1), "pir": ("VIN", 15), "dht11": ("3V3", 2),
        "ldr": ("3V3", 5), "mq2": ("VIN", 160), "relay": ("VIN", 75), "oled": ("3V3", 20),
    ]

    private static let preferredSafeGpios = [
        "GPIO25", "GPIO26", "GPIO27", "GPIO14", "GPIO13", "GPIO16", "GPIO17",
        "GPIO32", "GPIO33", "GPIO4", "GPIO23", "GPIO19", "GPIO18", "GPIO21", "GPIO22", "GPIO5",
    ]
    private static let adc1Pins = ["GPIO34", "GPIO35", "GPIO32", "GPIO33", "GPIO36", "GPIO39"]
    private static let inputOnlyPins = ["GPIO34", "GPIO35", "GPIO36", "GPIO39"]

    public static func createTrackPreset(trackId: Int, content: AurixContentBundle) -> [SystemPartInstance] {
        guard let plan = content.pinPlans.first(where: { $0.trackId == trackId }) else { return [] }
        return plan.parts.enumerated().map { idx, part in
            SystemPartInstance(
                id: "\(part.partId)-\(idx + 1)",
                partId: part.partId,
                label: part.label,
                connections: part.connections,
                options: part.options ?? [:]
            )
        }
    }

    public static func createBlankInstance(partId: String, existing: [SystemPartInstance], content: AurixContentBundle) -> SystemPartInstance {
        let count = existing.filter { $0.partId == partId }.count + 1
        let suffix = count > 1 ? " \(count)" : ""
        let short = content.partShort[partId] ?? partId
        var opts: [String: Bool] = [:]
        if let guide = content.parts.first(where: { $0.id == partId }) {
            for o in guide.wiringOptions where o.default == true { opts[o.id] = true }
        }
        return SystemPartInstance(
            id: "\(partId)-\(UUID().uuidString.prefix(6).lowercased())",
            partId: partId,
            label: "\(short)\(suffix)",
            connections: [:],
            options: opts
        )
    }

    public static func analyze(parts: [SystemPartInstance], env: SystemEnvironment, content: AurixContentBundle) -> SystemResult {
        var pinClaims: [String: [SystemPinClaim]] = [:]
        var partResults: [String: WiringResult] = [:]
        var findings: [SystemFinding] = []
        var incomplete = false
        let partById = Dictionary(uniqueKeysWithValues: content.parts.map { ($0.id, $0) })

        for inst in parts {
            guard let part = partById[inst.partId] else { continue }
            let res = WiringChecker.check(part: part, connections: inst.connections, options: inst.options, content: content)
            partResults[inst.id] = res
            if res.verdict == .incomplete { incomplete = true }

            for f in res.findings {
                var sev = f.severity
                var detail = f.detail
                if f.code == "esp32.adc2-wifi" && !env.wifiOn {
                    sev = .warning
                    detail += " Wi-Fi is off in this test, though switching Wi-Fi on later will block ADC2."
                }
                let scope = f.code == "esp32.adc2-wifi" ? "radio" : ((f.code.hasPrefix("esp32.strapping") || f.code.hasPrefix("esp32.uart0")) ? "boot" : "part")
                findings.append(SystemFinding(
                    id: "\(inst.id):\(f.code):\(f.pinId ?? ""):\(f.esp32Pin ?? "")",
                    scope: scope,
                    severity: f.code.hasPrefix("wiring.not-connected") ? .info : sev,
                    instanceId: inst.id,
                    pinId: f.pinId,
                    esp32Pin: f.esp32Pin,
                    title: "\(inst.label): \(f.title)",
                    detail: detail,
                    fix: f.fix
                ))
            }

            for pin in part.pins {
                if let ref = inst.connections[pin.id]?.trimmingCharacters(in: .whitespacesAndNewlines), !ref.isEmpty {
                    let claim = SystemPinClaim(instanceId: inst.id, partId: inst.partId, label: inst.label, pinId: pin.id, pinLabel: pin.label, role: pin.role, ref: ref)
                    pinClaims[ref, default: []].append(claim)
                }
            }
        }

        for (ref, claims) in pinClaims where !sharedRails.contains(ref) && claims.count >= 2 {
            let distinct = Set(claims.map(\.instanceId))
            guard distinct.count >= 2 else { continue }
            if claims.allSatisfy({ $0.role == "i2c-sda" }) || claims.allSatisfy({ $0.role == "i2c-scl" }) {
                findings.append(SystemFinding(id: "bus:i2c:\(ref)", scope: "bus", severity: .info, instanceId: nil, pinId: nil, esp32Pin: ref, title: "Shared I2C bus on \(ref)", detail: "\(claims.map(\.label).joined(separator: " and ")) share \(ref).", fix: nil))
            } else if claims.allSatisfy({ spiSharedRoles.contains($0.role) }) && Set(claims.map(\.role)).count == 1 {
                findings.append(SystemFinding(id: "bus:spi:\(ref)", scope: "bus", severity: .info, instanceId: nil, pinId: nil, esp32Pin: ref, title: "Shared SPI line on \(ref)", detail: "\(claims.map(\.label).joined(separator: " and ")) share SPI \(ref). Keep distinct SS pins.", fix: nil))
            } else {
                let ssConflict = claims.allSatisfy { $0.role == "spi-ss" }
                findings.append(SystemFinding(
                    id: "conflict:\(ref)",
                    scope: "conflict",
                    severity: .error,
                    instanceId: nil,
                    pinId: nil,
                    esp32Pin: ref,
                    title: ssConflict ? "Two SPI devices share SS on \(ref)" : "GPIO collision on \(ref)",
                    detail: "\(claims.map { "\($0.label) (\($0.pinLabel))" }.joined(separator: ", ")) all claim \(ref).",
                    fix: "Move one signal to a free GPIO or tap Auto-route."
                ))
            }
        }

        if parts.filter({ $0.partId == "oled" }).count > 1 {
            findings.append(SystemFinding(id: "usability:dual-oled", scope: "usability", severity: .warning, instanceId: nil, pinId: nil, esp32Pin: nil, title: "Two OLED displays default to 0x3C", detail: "Two SSD1306 panels on one I2C bus collide unless one is jumped to 0x3D.", fix: "Use one OLED or move 0x3D resistor."))
        }
        let sonars = parts.filter { $0.partId == "hcsr04" }
        if sonars.count > 1 {
            findings.append(SystemFinding(id: "usability:dual-sonar", scope: "usability", severity: .info, instanceId: nil, pinId: nil, esp32Pin: nil, title: "Stagger ultrasonic triggers by 60 ms", detail: "\(sonars.count) HC-SR04 units must alternate readings so echoes do not cross-talk.", fix: nil))
        }

        let power = estimatePower(parts: parts, env: env)
        if power.usbOverloaded {
            findings.append(SystemFinding(id: "power:usb-brownout", scope: "power", severity: .warning, instanceId: nil, pinId: nil, esp32Pin: nil, title: "Peak draw (~\(power.fiveVoltMa) mA) exceeds 500 mA USB budget", detail: "Servos, MQ-2 heaters, and relays can cause laptop USB brownouts.", fix: "Power 5 V actuators from an external 5 V supply with shared GND."))
        }
        if power.regulatorOverloaded {
            findings.append(SystemFinding(id: "power:3v3-ldo", scope: "power", severity: .warning, instanceId: nil, pinId: nil, esp32Pin: nil, title: "High 3.3 V LDO draw (~\(power.threeThreeVoltMa) mA)", detail: "Watch for onboard 3.3 V regulator heat.", fix: "Move 5 V-tolerant modules to VIN or add external 3.3 V supply."))
        }

        findings.sort { $0.severity < $1.severity }
        let boardGpios = (content.esp32Board.left + content.esp32Board.right)
            .map(\.ref)
            .filter { $0.hasPrefix("GPIO") }
        var seen = Set<String>()
        let uniqueBoardGpios = boardGpios.filter { seen.insert($0).inserted }
        let gpioMap = Dictionary(uniqueKeysWithValues: content.gpioInfo.map { ($0.gpio, $0) })

        let usedGpios = uniqueBoardGpios.filter { !(pinClaims[$0]?.isEmpty ?? true) }
        let freeGpios = uniqueBoardGpios.filter { ref in
            guard let n = GpioEngine.gpioNumber(ref), let g = gpioMap[n] else { return false }
            return !g.flash && !g.uart0 && n != 12 && (pinClaims[ref]?.isEmpty ?? true)
        }

        let verdict: WiringVerdict = findings.contains(where: { $0.severity == .error })
            ? .errors
            : (findings.contains(where: { $0.severity == .warning }) ? .warnings : (parts.isEmpty || incomplete ? .incomplete : .ok))

        return SystemResult(
            verdict: verdict,
            findings: findings,
            pinClaims: pinClaims,
            partResults: partResults,
            power: power,
            usableGpioCount: usedGpios.count + freeGpios.count,
            usedGpios: usedGpios,
            freeGpios: freeGpios,
            starterCode: buildStarterCode(parts: parts, env: env, partById: partById)
        )
    }

    public static func estimatePower(parts: [SystemPartInstance], env: SystemEnvironment) -> SystemPowerBudget {
        let espMa = env.wifiOn ? 240 : 85
        var fiveV = espMa
        var threeThree = 0
        var breakdown: [SystemPowerBreakdown] = []

        for inst in parts {
            let spec = estMa[inst.partId] ?? ("NONE", 10)
            let supply = inst.connections["VCC"] ?? inst.connections["3V3"]
            let rail = supply == "3V3" ? "3V3" : (supply == "VIN" ? "VIN" : spec.rail)
            if rail == "3V3" { threeThree += spec.ma }
            else if rail == "VIN" { fiveV += spec.ma }
            if spec.ma > 0 {
                breakdown.append(SystemPowerBreakdown(instanceId: inst.id, label: inst.label, rail: rail, ma: spec.ma))
            }
        }
        return SystemPowerBudget(
            esp32Ma: espMa,
            fiveVoltMa: fiveV,
            threeThreeVoltMa: threeThree,
            usbLimitMa: 500,
            regulator3v3LimitMa: 300,
            usbOverloaded: env.powerSource == .usb5v && fiveV >= 500,
            regulatorOverloaded: threeThree >= 300,
            perPart: breakdown
        )
    }

    public static func estimateBom(parts: [SystemPartInstance], result: SystemResult, env: SystemEnvironment, content: AurixContentBundle) -> HardwareBom {
        let partById = Dictionary(uniqueKeysWithValues: content.parts.map { ($0.id, $0) })
        var counts: [String: (label: String, count: Int)] = [:]
        var sig = 0
        var pwr = 0
        var dividers: [(String, String)] = []

        for inst in parts {
            let label = content.partShort[inst.partId] ?? inst.partId
            counts[inst.partId] = (label, (counts[inst.partId]?.count ?? 0) + 1)
            for pin in partById[inst.partId]?.pins ?? [] where pin.role != "none" && pin.role != "contact" {
                if let ref = inst.connections[pin.id], !ref.isEmpty {
                    if sharedRails.contains(ref) { pwr += 1 } else { sig += 1 }
                }
            }
            if inst.partId == "hcsr04", !(inst.connections["ECHO"] ?? "").isEmpty {
                dividers.append((inst.label, "1 kOhm + 2 kOhm divider on ECHO (5 V -> 3.3 V)"))
            }
            if inst.partId == "mq2", !(inst.connections["AO"] ?? "").isEmpty || !(inst.connections["DO"] ?? "").isEmpty {
                dividers.append((inst.label, "10 kOhm + 20 kOhm divider on MQ-2 output"))
            }
        }

        let ordered = content.parts.compactMap { p -> (String, String, Int)? in
            guard let c = counts[p.id] else { return nil }
            return (p.id, c.label, c.count)
        }
        return HardwareBom(
            modules: ordered,
            signalWires: sig,
            powerGroundWires: pwr,
            resistorPairs: dividers,
            needsBreadboardRails: parts.count >= 2 && pwr >= 3,
            needsExternal5vSupply: env.powerSource == .external5v || result.power.usbOverloaded
        )
    }

    public static func autoRoute(parts: [SystemPartInstance], env: SystemEnvironment, content: AurixContentBundle) -> [SystemPartInstance] {
        let partById = Dictionary(uniqueKeysWithValues: content.parts.map { ($0.id, $0) })
        let gpioMap = Dictionary(uniqueKeysWithValues: content.gpioInfo.map { ($0.gpio, $0) })
        var claimed = Set<String>()

        let hasI2c = parts.contains { inst in (partById[inst.partId]?.pins ?? []).contains { $0.role == "i2c-sda" || $0.role == "i2c-scl" } }
        let hasSpi = parts.contains { inst in (partById[inst.partId]?.pins ?? []).contains { $0.role.hasPrefix("spi-") } }
        if hasI2c { claimed.formUnion(["GPIO21", "GPIO22"]) }
        if hasSpi { claimed.formUnion(["GPIO18", "GPIO19", "GPIO23"]) }

        func pickSafeGpio(role: String) -> String? {
            switch role {
            case "i2c-sda": return "GPIO21"
            case "i2c-scl": return "GPIO22"
            case "spi-sck": return "GPIO18"
            case "spi-miso": return "GPIO19"
            case "spi-mosi": return "GPIO23"
            case "spi-ss":
                if !claimed.contains("GPIO5") { claimed.insert("GPIO5"); return "GPIO5" }
            case "adc", "adc-5v":
                let pool = env.wifiOn ? adc1Pins : (adc1Pins + preferredSafeGpios)
                for ref in pool {
                    if let n = GpioEngine.gpioNumber(ref), let g = gpioMap[n], g.adc != nil, !(env.wifiOn && g.adc?.unit != 1), !claimed.contains(ref) {
                        claimed.insert(ref)
                        return ref
                    }
                }
            case "gpio-in", "gpio-in-5v":
                for ref in preferredSafeGpios + inputOnlyPins where !claimed.contains(ref) {
                    claimed.insert(ref)
                    return ref
                }
            default: break
            }
            for ref in preferredSafeGpios {
                if let n = GpioEngine.gpioNumber(ref), let g = gpioMap[n], !g.inputOnly, !g.flash, !g.uart0, !claimed.contains(ref) {
                    claimed.insert(ref)
                    return ref
                }
            }
            return nil
        }

        return parts.map { inst in
            guard let part = partById[inst.partId] else { return inst }
            var nextConn: [String: String] = [:]
            var nextOpts = inst.options
            for p in part.pins where p.role != "none" && p.role != "contact" {
                switch p.role {
                case "ground": nextConn[p.id] = "GND"
                case "power-3v3", "power-3v3-or-5v": nextConn[p.id] = "3V3"
                case "power-5v": nextConn[p.id] = "VIN"
                default:
                    if (inst.partId == "ldr" || inst.partId == "mq2") && p.id == "DO" { continue }
                    if inst.partId == "rc522" && p.id == "IRQ" { continue }
                    if let ref = pickSafeGpio(role: p.role) { nextConn[p.id] = ref }
                }
            }
            for o in part.wiringOptions { nextOpts[o.id] = true }
            var copy = inst
            copy.connections = nextConn
            copy.options = nextOpts
            return copy
        }
    }

    private static func buildStarterCode(parts: [SystemPartInstance], env: SystemEnvironment, partById: [String: PartGuide]) -> String {
        guard !parts.isEmpty else { return "// Add modules to generate a conflict-free ESP32 sketch." }
        var lines = [
            "// AURIX native multi-component pin map",
            env.wifiOn ? "#include <WiFi.h>" : "// Wi-Fi disabled in bench configuration",
        ]
        var needsWire = false
        var needsSpi = false
        var defs: [String] = []

        for inst in parts {
            guard let part = partById[inst.partId] else { continue }
            let prefix = inst.label.uppercased().replacingOccurrences(of: "[^A-Z0-9]+", with: "_", options: .regularExpression).trimmingCharacters(in: CharacterSet(charactersIn: "_"))
            defs.append("// \(inst.label) (\(part.name))")
            for p in part.pins where p.role != "none" && p.role != "contact" {
                if p.role == "i2c-sda" || p.role == "i2c-scl" { needsWire = true }
                if p.role.hasPrefix("spi-") { needsSpi = true }
                guard let ref = inst.connections[p.id], !ref.isEmpty else { continue }
                if sharedRails.contains(ref) || ref == "EN" {
                    defs.append("//   \(p.label) -> \(ref)")
                } else if let n = GpioEngine.gpioNumber(ref) {
                    defs.append("const int \(prefix)_\(p.id) = \(n);")
                }
            }
        }
        if needsWire { lines.append("#include <Wire.h>") }
        if needsSpi { lines.append("#include <SPI.h>") }
        lines.append("")
        lines.append(contentsOf: defs)
        lines.append("")
        lines.append("void setup() {")
        lines.append("  Serial.begin(115200);")
        if needsWire { lines.append("  Wire.begin(21, 22);") }
        if needsSpi { lines.append("  SPI.begin();") }
        lines.append("}")
        lines.append("")
        lines.append("void loop() {")
        lines.append("  // Poll sensors safely and stagger ultrasonic triggers.")
        lines.append("}")
        return lines.joined(separator: "\n")
    }
}
