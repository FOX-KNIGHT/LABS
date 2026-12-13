import Foundation

public struct CodePin: Sendable, Hashable {
    public let pinId: String
    public let gpio: Int
    public let name: String
    public let line: Int

    public init(pinId: String, gpio: Int, name: String, line: Int) {
        self.pinId = pinId
        self.gpio = gpio
        self.name = name
        self.line = line
    }
}

public struct CodePinChange: Sendable, Hashable, Identifiable {
    public var id: String { "\(name):\(from)->\(to)" }
    public let name: String
    public let from: Int
    public let to: Int

    public init(name: String, from: Int, to: Int) {
        self.name = name
        self.from = from
        self.to = to
    }
}

public struct CodeForWiringResult: Sendable, Hashable {
    public let code: String
    public let changed: [CodePinChange]
    public let unwired: [String]
}

public struct MistakeDemo: Identifiable, Sendable, Hashable {
    public let id: String
    public let title: String
    public let why: String
    public let fix: String
    public let severity: String // error | warning
    public let pinId: String
    public let connections: [String: String]
    public let options: [String: Bool]
}

public struct SuggestedFix: Sendable, Hashable {
    public let label: String
    public let connections: [String: String]
    public let options: [String: Bool]
}

public enum CodePinEngine {
    private static let gpioRegex = try! NSRegularExpression(pattern: #"^GPIO(\d+)$"#)
    private static let scalarRegex = try! NSRegularExpression(
        pattern: #"^(\s*(?:const\s+(?:int|byte|uint8_t|gpio_num_t)|constexpr\s+int|#define)\s+)([A-Za-z_][A-Za-z0-9_]*)(\s*=?\s*)(\d+)(\s*;?.*)$"#
    )
    private static let listRegex = try! NSRegularExpression(
        pattern: #"^(\s*(?:const\s+)?(?:byte|int|uint8_t)\s+([A-Za-z_][A-Za-z0-9_]*)\s*\[[^\]]*\]\s*=\s*\{)([^}]*)(\}.*)$"#
    )
    private static let digitsRegex = try! NSRegularExpression(pattern: #"\d+"#)

    private struct Hit {
        let pinId: String
        let gpio: Int
        let name: String
        let line: Int
        let start: Int
        let end: Int
    }

    private static func gpioNumber(_ ref: String?) -> Int? {
        guard let ref else { return nil }
        let ns = ref as NSString
        guard let m = gpioRegex.firstMatch(in: ref, range: NSRange(location: 0, length: ns.length)) else { return nil }
        return Int(ns.substring(with: m.range(at: 1)))
    }

    private static func byNumber(_ example: [String: String]) -> [Int: String] {
        var out: [Int: String] = [:]
        for (pinId, ref) in example {
            if let g = gpioNumber(ref) { out[g] = pinId }
        }
        return out
    }

    private static func scan(code: String, example: [String: String]) -> [Hit] {
        let numbers = byNumber(example)
        let lines = code.components(separatedBy: "\n")
        var hits: [Hit] = []

        for (lineIdx, text) in lines.enumerated() {
            let ns = text as NSString
            let fullRange = NSRange(location: 0, length: ns.length)

            if let s = scalarRegex.firstMatch(in: text, range: fullRange) {
                let varName = ns.substring(with: s.range(at: 2))
                if varName.range(of: "pin", options: .caseInsensitive) != nil {
                    let numStr = ns.substring(with: s.range(at: 4))
                    if let n = Int(numStr), let pinId = numbers[n] {
                        let start = s.range(at: 4).location
                        hits.append(Hit(pinId: pinId, gpio: n, name: varName, line: lineIdx, start: start, end: start + s.range(at: 4).length))
                    }
                    continue
                }
            }

            if let l = listRegex.firstMatch(in: text, range: fullRange) {
                let listName = ns.substring(with: l.range(at: 2))
                if listName.range(of: "pin", options: .caseInsensitive) != nil {
                    let prefixEnd = l.range(at: 1).location + l.range(at: 1).length
                    let body = ns.substring(with: l.range(at: 3))
                    let items = body.components(separatedBy: ",")
                    var offset = prefixEnd
                    for (i, part) in items.enumerated() {
                        let pNs = part as NSString
                        if let m = digitsRegex.firstMatch(in: part, range: NSRange(location: 0, length: pNs.length)) {
                            let numStr = pNs.substring(with: m.range)
                            if let n = Int(numStr), let pinId = numbers[n] {
                                hits.append(Hit(pinId: pinId, gpio: n, name: "\(listName)[\(i)]", line: lineIdx, start: offset + m.range.location, end: offset + m.range.location + m.range.length))
                            }
                        }
                        offset += pNs.length + 1
                    }
                }
            }
        }
        return hits
    }

    public static func codePins(code: String, example: [String: String]) -> [CodePin] {
        scan(code: code, example: example).map {
            CodePin(pinId: $0.pinId, gpio: $0.gpio, name: $0.name, line: $0.line)
        }
    }

    public static func codeForWiring(code: String, example: [String: String], mine: [String: String]) -> CodeForWiringResult {
        var lines = code.components(separatedBy: "\n")
        var changed: [CodePinChange] = []
        var unwired: [String] = []

        let hits = scan(code: code, example: example).sorted { a, b in
            if a.line == b.line { return a.start > b.start }
            return a.line < b.line
        }

        for h in hits {
            guard let to = gpioNumber(mine[h.pinId]) else {
                if !unwired.contains(h.pinId) { unwired.append(h.pinId) }
                continue
            }
            if to == h.gpio { continue }
            let ns = lines[h.line] as NSString
            let prefix = ns.substring(to: h.start)
            let suffix = ns.substring(from: h.end)
            lines[h.line] = prefix + "\(to)" + suffix
            changed.append(CodePinChange(name: h.name, from: h.gpio, to: to))
        }

        return CodeForWiringResult(code: lines.joined(separator: "\n"), changed: changed, unwired: unwired)
    }
}

public enum WiringAssistEngine {
    private static let freeGpios = ["GPIO13", "GPIO18", "GPIO19", "GPIO23", "GPIO32"]

    private static func findingScore(_ findings: [WiringFinding]) -> Int {
        findings.reduce(0) { n, f in
            n + (f.severity == .error ? 10 : (f.severity == .warning ? 3 : 0))
        }
    }

    public static func recommendedRefs(part: PartGuide, pinId: String, extraPlans: [PlanPartDef] = []) -> [String] {
        var out: [String] = []
        for ex in part.wiring {
            if let r = ex.connections[pinId], !r.isEmpty, !out.contains(r) { out.append(r) }
        }
        for plan in extraPlans {
            if let r = plan.connections[pinId], !r.isEmpty, !out.contains(r) { out.append(r) }
        }
        return out
    }

    public static func suggestFix(
        part: PartGuide,
        connections: [String: String],
        options: [String: Bool],
        finding: WiringFinding,
        content: AurixContentBundle,
        extraPlans: [PlanPartDef] = []
    ) -> SuggestedFix? {
        let base = WiringChecker.check(part: part, connections: connections, options: options, content: content)
        let baseScore = findingScore(base.findings)
        func gone(_ list: [WiringFinding]) -> Bool {
            !list.contains { $0.code == finding.code && $0.pinId == finding.pinId }
        }
        func pinLabel(_ pid: String) -> String {
            part.pins.first { $0.id == pid }?.label ?? pid
        }
        func refText(_ ref: String) -> String {
            ref.hasPrefix("GPIO") ? ref.replacingOccurrences(of: "GPIO", with: "GPIO ") : ref
        }

        let order = (finding.pinId.map { [$0] } ?? []) + part.pins.map(\.id).filter { $0 != finding.pinId }

        for pinId in order {
            for ref in recommendedRefs(part: part, pinId: pinId, extraPlans: extraPlans) {
                if connections[pinId] == ref { continue }
                var trial = connections
                trial[pinId] = ref
                let r = WiringChecker.check(part: part, connections: trial, options: options, content: content)
                if gone(r.findings) && findingScore(r.findings) < baseScore {
                    return SuggestedFix(label: "Move \(pinLabel(pinId)) to \(refText(ref))", connections: trial, options: options)
                }
            }
        }

        for pinId in order {
            guard part.pins.first(where: { $0.id == pinId })?.role == "contact",
                  let cur = connections[pinId], !cur.isEmpty else { continue }
            var trial = connections
            trial[pinId] = ""
            let r = WiringChecker.check(part: part, connections: trial, options: options, content: content)
            if gone(r.findings) && findingScore(r.findings) < baseScore {
                return SuggestedFix(label: "Take \(pinLabel(pinId)) off ESP32", connections: trial, options: options)
            }
        }

        let wired = part.pins.map(\.id).filter { !(connections[$0] ?? "").isEmpty }
        func known(_ pinId: String, _ ref: String?) -> Bool {
            let list = recommendedRefs(part: part, pinId: pinId, extraPlans: extraPlans)
            return list.isEmpty || (ref.map { list.contains($0) } ?? false)
        }
        for i in wired.indices {
            for j in (i + 1)..<wired.count {
                let a = wired[i]
                let b = wired[j]
                if connections[a] == connections[b] || !known(a, connections[b]) || !known(b, connections[a]) { continue }
                var trial = connections
                trial[a] = connections[b]
                trial[b] = connections[a]
                let r = WiringChecker.check(part: part, connections: trial, options: options, content: content)
                if gone(r.findings) && findingScore(r.findings) < baseScore {
                    return SuggestedFix(label: "Swap \(pinLabel(a)) and \(pinLabel(b))", connections: trial, options: options)
                }
            }
        }

        for opt in part.wiringOptions {
            let on = options[opt.id] ?? (opt.default ?? false)
            if on { continue }
            var trialOpts = options
            trialOpts[opt.id] = true
            let r = WiringChecker.check(part: part, connections: connections, options: trialOpts, content: content)
            if gone(r.findings) && findingScore(r.findings) < baseScore {
                let clean = opt.label.replacingOccurrences(of: "I built a ", with: "")
                    .replacingOccurrences(of: "I built an ", with: "")
                    .replacingOccurrences(of: "I built the ", with: "")
                    .replacingOccurrences(of: "I built ", with: "")
                return SuggestedFix(label: "Enable divider: \(clean)", connections: connections, options: trialOpts)
            }
        }
        return nil
    }

    public static func mistakeDemos(part: PartGuide, content: AurixContentBundle, maxCount: Int = 5) -> [MistakeDemo] {
        guard let ex = part.wiring.first else { return [] }
        let base = ex.connections
        let baseOpts = ex.options ?? [:]
        let used = Set(base.values.filter { !$0.isEmpty })
        let free = freeGpios.first { !used.contains($0) } ?? "GPIO13"

        struct Trial {
            let kind: String
            let pinId: String
            let connections: [String: String]
            let options: [String: Bool]
        }

        var trials: [Trial] = []
        func addTrial(_ kind: String, _ pinId: String, _ ref: String) {
            var copy = base
            copy[pinId] = ref
            trials.append(Trial(kind: kind, pinId: pinId, connections: copy, options: baseOpts))
        }

        for p in part.pins {
            guard base[p.id] != nil else { continue }
            switch p.role {
            case "power-3v3":
                addTrial("rail", p.id, "VIN")
                addTrial("short", p.id, "GND")
            case "power-5v":
                addTrial("rail", p.id, "3V3")
                addTrial("short", p.id, "GND")
            case "power-3v3-or-5v":
                addTrial("short", p.id, "GND")
            case "ground":
                addTrial("ground", p.id, "3V3")
                addTrial("ground", p.id, free)
            case "gpio-out", "pwm", "spi-sck", "spi-mosi", "spi-ss", "gpio-in-pullup":
                addTrial("capability", p.id, "GPIO34")
                addTrial("capability", p.id, "GPIO6")
            case "adc", "adc-5v":
                addTrial("capability", p.id, "GPIO4")
            case "gpio-in", "gpio-in-5v", "gpio-any", "spi-miso", "i2c-sda", "i2c-scl":
                addTrial("capability", p.id, "GPIO6")
            default:
                break
            }
            if !p.role.hasPrefix("power") && p.role != "ground" {
                addTrial("signal-on-power", p.id, "3V3")
            }
        }

        for o in part.wiringOptions where baseOpts[o.id] == true {
            var opts = baseOpts
            opts[o.id] = false
            trials.append(Trial(kind: "divider", pinId: "", connections: base, options: opts))
        }

        if let sda = part.pins.first(where: { $0.role == "i2c-sda" }),
           let scl = part.pins.first(where: { $0.role == "i2c-scl" }),
           let v1 = base[sda.id], let v2 = base[scl.id] {
            var copy = base
            copy[sda.id] = v2
            copy[scl.id] = v1
            trials.append(Trial(kind: "swap", pinId: sda.id, connections: copy, options: baseOpts))
        }

        if let miso = part.pins.first(where: { $0.role == "spi-miso" }),
           let mosi = part.pins.first(where: { $0.role == "spi-mosi" }),
           let v1 = base[miso.id], let v2 = base[mosi.id] {
            var copy = base
            copy[miso.id] = v2
            copy[mosi.id] = v1
            trials.append(Trial(kind: "swap", pinId: mosi.id, connections: copy, options: baseOpts))
        }

        let signals = part.pins.filter { !$0.role.hasPrefix("power") && $0.role != "ground" && base[$0.id] != nil }
        if signals.count >= 2, let r0 = base[signals[0].id] {
            var copy = base
            copy[signals[1].id] = r0
            trials.append(Trial(kind: "conflict", pinId: signals[1].id, connections: copy, options: baseOpts))
        }

        for p in part.pins where p.role == "contact" {
            addTrial("contact", p.id, free)
        }

        let priority = ["divider", "swap", "rail", "conflict", "contact", "capability", "short", "ground", "signal-on-power"]
        var candidates: [(kind: String, demo: MistakeDemo)] = []
        var seen = Set<String>()

        for t in trials {
            let r = WiringChecker.check(part: part, connections: t.connections, options: t.options, content: content)
            let bad = r.findings.filter { $0.severity != WiringSeverity.info }
            guard !bad.isEmpty && bad.count <= 3, let f = bad.first, !seen.contains(f.code) else { continue }
            seen.insert(f.code)
            candidates.append((
                kind: t.kind,
                demo: MistakeDemo(
                    id: "",
                    title: f.title,
                    why: f.detail,
                    fix: f.fix ?? "",
                    severity: f.severity == .error ? "error" : "warning",
                    pinId: f.pinId ?? t.pinId,
                    connections: t.connections,
                    options: t.options
                )
            ))
        }

        candidates.sort { (priority.firstIndex(of: $0.kind) ?? 99) < (priority.firstIndex(of: $1.kind) ?? 99) }

        var picked: [MistakeDemo] = []
        var usedKinds = Set<String>()
        var usedIds = Set<String>()
        for (idx, item) in candidates.enumerated() {
            if picked.count < maxCount && !usedKinds.contains(item.kind) {
                usedKinds.insert(item.kind)
                usedIds.insert("\(idx)")
                let d = item.demo
                picked.append(MistakeDemo(id: "\(part.id)-\(picked.count)", title: d.title, why: d.why, fix: d.fix, severity: d.severity, pinId: d.pinId, connections: d.connections, options: d.options))
            }
        }
        for (idx, item) in candidates.enumerated() where picked.count < maxCount && !usedIds.contains("\(idx)") {
            let d = item.demo
            picked.append(MistakeDemo(id: "\(part.id)-\(picked.count)", title: d.title, why: d.why, fix: d.fix, severity: d.severity, pinId: d.pinId, connections: d.connections, options: d.options))
        }
        return picked
    }
}
