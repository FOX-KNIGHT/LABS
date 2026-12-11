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
