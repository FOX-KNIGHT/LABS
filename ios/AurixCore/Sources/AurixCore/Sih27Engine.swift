import Foundation

public struct BatteryBudgetInput: Sendable {
    public var awakeSec: Double
    public var intervalMin: Double
    public var awakeMa: Double
    public var sleepMa: Double
    public var capacityMah: Double

    public init(awakeSec: Double = 3.0, intervalMin: Double = 5.0, awakeMa: Double = 120.0, sleepMa: Double = 1.0, capacityMah: Double = 3000.0) {
        self.awakeSec = awakeSec
        self.intervalMin = intervalMin
        self.awakeMa = awakeMa
        self.sleepMa = sleepMa
        self.capacityMah = capacityMah
    }
}

public struct BatteryBudgetResult: Sendable {
    public let averageMa: Double
    public let paperDays: Double
    public let fieldDays: Double
    public let dutyPct: Double
}

public struct SihIdeaFilter: Sendable {
    public var tier: String = "all"
    public var odds: String = "all"
    public var owner: String = "all"
    public var query: String = ""

    public init(tier: String = "all", odds: String = "all", owner: String = "all", query: String = "") {
        self.tier = tier
        self.odds = odds
        self.owner = owner
        self.query = query
    }
}

public enum Sih27Engine {
    public static func estimateBatteryDays(_ input: BatteryBudgetInput) -> BatteryBudgetResult {
        let intervalSec = max(1.0, input.intervalMin * 60.0)
        let awake = min(intervalSec, max(0.1, input.awakeSec))
        let duty = awake / intervalSec
        let avg = duty * max(0.0, input.awakeMa) + (1.0 - duty) * max(0.0, input.sleepMa)
        let hours = avg > 0 ? max(0.0, input.capacityMah) / avg : 0.0
        let paperDays = hours / 24.0
        return BatteryBudgetResult(
            averageMa: (avg * 100).rounded() / 100,
            paperDays: (paperDays * 10).rounded() / 10,
            fieldDays: (paperDays * 0.5 * 10).rounded() / 10,
            dutyPct: (duty * 10000).rounded() / 100
        )
    }

    public static func filterIdeas(_ ideas: [SihIdea], filter: SihIdeaFilter) -> [SihIdea] {
        let q = filter.query.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        return ideas.filter { idea in
            if filter.tier != "all" && idea.tierFilter != filter.tier { return false }
            if filter.odds != "all" && idea.bestOdds != filter.odds { return false }
            if filter.owner == "iter" && !idea.iterBuilds { return false }
            if filter.owner == "gdgoc" && !idea.gdgocBuilds { return false }
            guard !q.isEmpty else { return true }
            let hay = (
                [idea.name, idea.tagline, idea.answersSummary, idea.platform, idea.fits, idea.partsAndCost, idea.limits]
                + idea.answersFull + idea.answersPart
            ).joined(separator: " ").lowercased()
            return hay.contains(q)
        }
    }

    public static func augustProblemScore(checksPassed: Int, totalChecks: Int = 7) -> (pct: Int, recommendation: String) {
        let clamped = max(0, min(totalChecks, checksPassed))
        if clamped == totalChecks {
            return (100, "Strong hardware target — proceed with Team Vote & bench pass criteria.")
        } else if clamped >= 5 {
            return ((clamped * 100) / totalChecks, "Viable with 1 platform delta — lock pass criteria before buying.")
        } else {
            return ((clamped * 100) / max(1, totalChecks), "High delivery risk — fall back to Software Starter.")
        }
    }

    public static func testLogCsvTemplate() -> String {
        [
            "idea,module,trial,reference_instrument,expected,measured,abs_error,pass_or_fail,notes",
            "Pocket Lab,pH probe + ADS1115,1,Buffer 7.00 pH,7.00,7.04,0.04,PASS,Calibrated before demo",
            "Pocket Lab,pH probe + ADS1115,2,Buffer 4.01 pH,4.01,4.05,0.04,PASS,Two-point slope stored",
            "Chill Watch,DS18B20 #1,1,Reference thermometer,8.0,8.2,0.2,PASS,Delta 17 C below ambient",
        ].joined(separator: "\n")
    }
}

