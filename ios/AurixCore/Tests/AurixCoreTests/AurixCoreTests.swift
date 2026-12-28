import Foundation
import Testing
@testable import AurixCore

private func loadRepoContent() throws -> AurixContentBundle {
    let here = URL(fileURLWithPath: #filePath)
    let jsonUrl = here
        .deletingLastPathComponent() // AurixCoreTests
        .deletingLastPathComponent() // Tests
        .deletingLastPathComponent() // AurixCore
        .deletingLastPathComponent() // ios
        .appendingPathComponent("Aurix/Resources/aurix-content.json")
    let data = try Data(contentsOf: jsonUrl)
    return try AurixContentBundle.load(from: data)
}

@Test func bundleLoadsAllPartsTracksAndSih27Data() throws {
    let c = try loadRepoContent()
    #expect(c.parts.count == 19)
    #expect(c.gpioInfo.count == 34)
    #expect(c.tracks.count == 6)
    #expect(c.pinPlans.count == 6)
    #expect(c.sih27.ideas.count == 8)
    #expect(c.sih27.problemLandscape.totals.totalReviewed == 156)
}

@Test func allTrackPinPlansAnalyzeCleanlyWithoutErrors() throws {
    let c = try loadRepoContent()
    for plan in c.pinPlans {
        let instances = SystemBenchEngine.createTrackPreset(trackId: plan.trackId, content: c)
        let res = SystemBenchEngine.analyze(parts: instances, env: SystemEnvironment(wifiOn: true, powerSource: .usb5v), content: c)
        let errors = res.findings.filter { $0.severity == .error }
        #expect(errors.isEmpty, "Track \(plan.trackId) unexpected errors: \(errors.map(\.title))")
    }
}

@Test func wiringSafetyRulesAndAutoRouteWorkAccurately() throws {
    let c = try loadRepoContent()
    let rc522 = c.parts.first { $0.id == "rc522" }!
    let rc522Bad = WiringChecker.check(
        part: rc522,
        connections: ["3V3": "VIN", "GND": "GND", "RST": "GPIO22", "SDA": "GPIO5", "SCK": "GPIO18", "MOSI": "GPIO23", "MISO": "GPIO19"],
        content: c
    )
    #expect(rc522Bad.verdict == .errors)
    #expect(rc522Bad.findings.contains { $0.code == "rc522.vcc-5v" })

    let conflicting = [
        SystemPartInstance(id: "u1", partId: "hcsr04", label: "Sonar A", connections: ["VCC": "VIN", "GND": "GND", "TRIG": "GPIO25", "ECHO": "GPIO26"], options: ["echoDivider": true]),
        SystemPartInstance(id: "u2", partId: "buzzer", label: "Buzzer", connections: ["POS": "GPIO25", "NEG": "GND"]),
    ]
    let broken = SystemBenchEngine.analyze(parts: conflicting, env: SystemEnvironment(), content: c)
    #expect(broken.findings.contains { $0.scope == "conflict" && $0.esp32Pin == "GPIO25" })

    let fixed = SystemBenchEngine.autoRoute(parts: conflicting, env: SystemEnvironment(), content: c)
    let clean = SystemBenchEngine.analyze(parts: fixed, env: SystemEnvironment(), content: c)
    #expect(clean.verdict == .ok || clean.verdict == .warnings)
    #expect(!clean.findings.contains { $0.severity == .error })
}

@Test func resistorAndDividerMathMatchesBench() {
    let decoded = ResistorEngine.decode(band1: "brown", band2: "black", multiplier: "red", tolerance: "gold")
    #expect(decoded.ohms == 1000.0)
    #expect(decoded.formatted == "1 kOhm")

    let safeDiv = ResistorEngine.computeDivider(vin: 5.0, r1Ohms: 1000, r2Ohms: 2000)
    #expect(safeDiv.vout > 3.3 && safeDiv.vout < 3.35)
    #expect(safeDiv.safeForEsp32)
}

@Test func sih27CalculatorFiltersAndDemoSeeder() throws {
    let c = try loadRepoContent()
    let bat = Sih27Engine.estimateBatteryDays(BatteryBudgetInput())
    #expect(bat.averageMa > 2.1 && bat.averageMa < 2.25)
    #expect(bat.paperDays > 55.0)
    #expect(bat.fieldDays > 27.0)

    let filtered = Sih27Engine.filterIdeas(c.sih27.ideas, filter: SihIdeaFilter(query: "26178"))
    #expect(filtered.map(\.id) == ["hazard-net"])

    let demo = DemoSeeder.createDefaultState(content: c)
    #expect(demo.teams.count == 8)
    #expect(PermissionEngine.can(.lead, .hostsManage))
    #expect(!PermissionEngine.can(.volunteer, .scoringManage))
}

@Test func parityEnginesSimulatorsCodePinsSerialBlueprintReportsBadges() throws {
    let c = try loadRepoContent()
    #expect((c.legal.sections?.count ?? 0) >= 4)

    // Simulators
    #expect(SimEngine.servoPulseUs(angle: 90) == 1500)
    #expect(SimEngine.servoDutyPercent(pulseUs: 1500) == 7.5)
    let frame = SimEngine.dht11Frame(temp: 27, hum: 60)
    #expect(SimEngine.dht11Valid(bytes: frame))
    #expect(!SimEngine.dht11Valid(bytes: [frame[0] ^ 1, frame[1], frame[2], frame[3], frame[4]]))
    #expect(SimEngine.adc12(volts: 3.3) == 4095)
    #expect(SimEngine.oledLines(text: "AURIX\nLine2", size: 2).count == 2)
    #expect(SimEngine.resistorBands(ohms: 220) == ["red", "red", "brown", "gold"])
    #expect(SimEngine.ledVerdict(SimEngine.ledCurrentMa(supplyV: 3.3, forwardV: 2.0, ohms: 220)) == .good)
    #expect(SimEngine.breadboardNet(col: 8, row: "c") == SimEngine.breadboardNet(col: 8, row: "e"))
    #expect(SimEngine.breadboardNet(col: 8, row: "c") != SimEngine.breadboardNet(col: 8, row: "f"))

    // Code pins + mistake demos + auto-fix
    let hc = c.parts.first { $0.id == "hcsr04" }!
    if let ex = hc.wiring.first, let sample = hc.code.first {
        let remapped = CodePinEngine.codeForWiring(
            code: sample.code,
            example: ex.connections,
            mine: ["VCC": "VIN", "GND": "GND", "TRIG": "GPIO32", "ECHO": "GPIO33"]
        )
        #expect(!remapped.changed.isEmpty)
        #expect(remapped.code.contains("32"))
    }
    let mistakes = WiringAssistEngine.mistakeDemos(part: hc, content: c)
    #expect(!mistakes.isEmpty)
    let badRes = WiringChecker.check(part: hc, connections: ["VCC": "VIN", "GND": "GND", "TRIG": "GPIO34", "ECHO": "GPIO26"], content: c)
    if let errFinding = badRes.findings.first(where: { $0.severity == .error }) {
        let fix = WiringAssistEngine.suggestFix(part: hc, connections: ["VCC": "VIN", "GND": "GND", "TRIG": "GPIO34", "ECHO": "GPIO26"], options: [:], finding: errFinding, content: c)
        #expect(fix != nil)
    }

    // Serial decoder & Blueprint codec & Dividers
    let issues = SerialAnalyzer.detectIssues(lines: ["Brownout detector was triggered", "Guru Meditation Error: Core 1 panic'ed"])
    #expect(issues.count == 2)
    let preset = SystemBenchEngine.createTrackPreset(trackId: 1, content: c)
    let token = BlueprintCodec.encodeToken(parts: preset, env: SystemEnvironment(wifiOn: true, powerSource: .usb5v))
    let decoded = BlueprintCodec.decode(token)
    #expect(decoded?.parts.count == preset.count)
    let jsonDecoded = BlueprintCodec.decode(BlueprintCodec.exportPrettyJson(parts: preset, env: SystemEnvironment()))
    #expect(jsonDecoded?.parts.count == preset.count)
    #expect(!DividerSpecEngine.activeDividers(for: preset).isEmpty)

    // Badges, Attendance, Reports, Roster CSV
    let demo = DemoSeeder.createDefaultState(content: c)
    let aarav = demo.members.first { $0.email == "aarav@demo.aurix.test" }!
    let nova = demo.teams.first { $0.id == "t-nova" }!
    let badges = BadgesEngine.evaluate(member: aarav, team: nova, state: demo, content: c)
    #expect(badges.contains { $0.def.id == "m1-cleared" && $0.earned })
    #expect(ReportsEngine.allDefs.count == 11)
    for def in ReportsEngine.allDefs {
        #expect(!ReportsEngine.buildReport(id: def.id, state: demo, content: c).isEmpty)
    }
    let parsed = ReportsEngine.parseRosterCsv("Name,Email,Team\nRiya,riya@soa.ac.in,Team Orion")
    #expect(parsed.error == nil)
    #expect(parsed.rows.first?.email == "riya@soa.ac.in")
}

@Test func tierAContentAndNextStepsMatchSharedFixtures() throws {
    let c = try loadRepoContent()
    #expect(c.hints.count == 19)
    #expect(c.quizzes.count == 19)
    #expect(c.simpleGuides.count == 19)
    #expect(c.localizedGuides["hi"]?.parts.count == 19)
    #expect(c.localizedGuides["or"]?.parts.count == 19)
    #expect(c.localizedGuides["hi"]?.machineAssisted == true)
    #expect(c.localizedGuides["or"]?.reviewed == false)
    #expect(c.errorPatterns.count >= 25)
    #expect(c.powerCheckItems["no-mains"] != nil)
    #expect(TierAEngines.matchErrorPattern("Brownout detector was triggered", content: c)?.id == "serial-brownout")
    #expect(TierAEngines.powerChecklistForPart("relay", content: c).contains { $0.id == "no-mains" })

    struct FixtureCase: Decodable {
        let name: String
        let input: NextStepsInput
        let expectedReasons: [String]
    }
    let here = URL(fileURLWithPath: #filePath)
    let fixtureUrl = here
        .deletingLastPathComponent() // AurixCoreTests
        .deletingLastPathComponent() // Tests
        .deletingLastPathComponent() // AurixCore
        .deletingLastPathComponent() // ios
        .deletingLastPathComponent() // repo root
        .appendingPathComponent("tests/fixtures/next-steps.json")
    let cases = try JSONDecoder().decode([FixtureCase].self, from: Data(contentsOf: fixtureUrl))
    for fx in cases {
        let got = TierAEngines.nextSteps(fx.input).map(\.reason)
        #expect(got == fx.expectedReasons, "Fixture \(fx.name) mismatch: \(got) != \(fx.expectedReasons)")
    }
}
