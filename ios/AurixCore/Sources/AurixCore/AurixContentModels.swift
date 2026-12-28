import Foundation

public struct AurixContentBundle: Codable, Sendable {
    public let schemaVersion: Int
    public let esp32Board: Esp32BoardLayout
    public let gpioInfo: [GpioInfo]
    public let pinOptions: [PinOption]
    public let partNames: [String: String]
    public let partShort: [String: String]
    public let categoryLabels: [String: String]
    public let partPins: [String: [PinDef]]
    public let parts: [PartGuide]
    public let hotspots: [String: [PartHotspot]]
    public let familyIds: [String]
    public let families: [FamilyDef]
    public let tracks: [TrackDef]
    public let globalRules: [RuleItem]
    public let familyKit: [String: [String: Int]]
    public let sharedItems: [String]
    public let labStock: [String: Int]
    public let milestones: [MilestoneDef]
    public let sessions: [SessionDef]
    public let weeks: [WeekLabel]
    public let pathStepsByTrack: [String: [PathWeek]]
    public let rubric: RubricDef
    public let roles: [RoleDef]
    public let assessmentBlurb: [AssessmentItem]
    public let badges: [BadgeDef]
    public let pinPlans: [TrackPinPlan]
    public let legal: LegalInfo
    public let sih27: Sih27Data
    public let hints: [String: [HintLadder]]
    public let quizzes: [String: [QuizQuestion]]
    public let simpleGuides: [String: SimpleGuide]
    public let errorPatterns: [ErrorPattern]
    public let powerCheckItems: [String: PowerCheckItem]
    public let translationNote: String
    public let localizedGuides: [String: LocalizedGuidePack]

    enum CodingKeys: String, CodingKey {
        case schemaVersion, esp32Board, gpioInfo, pinOptions, partNames, partShort, categoryLabels, partPins
        case parts, hotspots, familyIds, families, tracks, globalRules, familyKit, sharedItems, labStock
        case milestones, sessions, weeks, pathStepsByTrack, rubric, roles, assessmentBlurb, badges, pinPlans
        case legal, sih27, hints, quizzes, simpleGuides, errorPatterns, powerCheckItems, translationNote, localizedGuides
    }

    public init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        schemaVersion = try c.decode(Int.self, forKey: .schemaVersion)
        esp32Board = try c.decode(Esp32BoardLayout.self, forKey: .esp32Board)
        gpioInfo = try c.decode([GpioInfo].self, forKey: .gpioInfo)
        pinOptions = try c.decode([PinOption].self, forKey: .pinOptions)
        partNames = try c.decode([String: String].self, forKey: .partNames)
        partShort = try c.decode([String: String].self, forKey: .partShort)
        categoryLabels = try c.decode([String: String].self, forKey: .categoryLabels)
        partPins = try c.decode([String: [PinDef]].self, forKey: .partPins)
        parts = try c.decode([PartGuide].self, forKey: .parts)
        hotspots = try c.decode([String: [PartHotspot]].self, forKey: .hotspots)
        familyIds = try c.decode([String].self, forKey: .familyIds)
        families = try c.decode([FamilyDef].self, forKey: .families)
        tracks = try c.decode([TrackDef].self, forKey: .tracks)
        globalRules = try c.decode([RuleItem].self, forKey: .globalRules)
        familyKit = try c.decode([String: [String: Int]].self, forKey: .familyKit)
        sharedItems = try c.decode([String].self, forKey: .sharedItems)
        labStock = try c.decode([String: Int].self, forKey: .labStock)
        milestones = try c.decode([MilestoneDef].self, forKey: .milestones)
        sessions = try c.decode([SessionDef].self, forKey: .sessions)
        weeks = try c.decode([WeekLabel].self, forKey: .weeks)
        pathStepsByTrack = try c.decode([String: [PathWeek]].self, forKey: .pathStepsByTrack)
        rubric = try c.decode(RubricDef.self, forKey: .rubric)
        roles = try c.decode([RoleDef].self, forKey: .roles)
        assessmentBlurb = try c.decode([AssessmentItem].self, forKey: .assessmentBlurb)
        badges = try c.decode([BadgeDef].self, forKey: .badges)
        pinPlans = try c.decode([TrackPinPlan].self, forKey: .pinPlans)
        legal = try c.decode(LegalInfo.self, forKey: .legal)
        sih27 = try c.decode(Sih27Data.self, forKey: .sih27)
        hints = try c.decodeIfPresent([String: [HintLadder]].self, forKey: .hints) ?? [:]
        quizzes = try c.decodeIfPresent([String: [QuizQuestion]].self, forKey: .quizzes) ?? [:]
        simpleGuides = try c.decodeIfPresent([String: SimpleGuide].self, forKey: .simpleGuides) ?? [:]
        errorPatterns = try c.decodeIfPresent([ErrorPattern].self, forKey: .errorPatterns) ?? []
        powerCheckItems = try c.decodeIfPresent([String: PowerCheckItem].self, forKey: .powerCheckItems) ?? [:]
        translationNote = try c.decodeIfPresent(String.self, forKey: .translationNote) ?? "Translated with AI help. Tell a host if something reads wrong."
        localizedGuides = try c.decodeIfPresent([String: LocalizedGuidePack].self, forKey: .localizedGuides) ?? [:]
    }

    public init(
        schemaVersion: Int, esp32Board: Esp32BoardLayout, gpioInfo: [GpioInfo], pinOptions: [PinOption],
        partNames: [String: String], partShort: [String: String], categoryLabels: [String: String],
        partPins: [String: [PinDef]], parts: [PartGuide], hotspots: [String: [PartHotspot]],
        familyIds: [String], families: [FamilyDef], tracks: [TrackDef], globalRules: [RuleItem],
        familyKit: [String: [String: Int]], sharedItems: [String], labStock: [String: Int],
        milestones: [MilestoneDef], sessions: [SessionDef], weeks: [WeekLabel],
        pathStepsByTrack: [String: [PathWeek]], rubric: RubricDef, roles: [RoleDef],
        assessmentBlurb: [AssessmentItem], badges: [BadgeDef], pinPlans: [TrackPinPlan],
        legal: LegalInfo, sih27: Sih27Data,
        hints: [String: [HintLadder]] = [:], quizzes: [String: [QuizQuestion]] = [:],
        simpleGuides: [String: SimpleGuide] = [:], errorPatterns: [ErrorPattern] = [],
        powerCheckItems: [String: PowerCheckItem] = [:],
        translationNote: String = "Translated with AI help. Tell a host if something reads wrong.",
        localizedGuides: [String: LocalizedGuidePack] = [:]
    ) {
        self.schemaVersion = schemaVersion; self.esp32Board = esp32Board; self.gpioInfo = gpioInfo
        self.pinOptions = pinOptions; self.partNames = partNames; self.partShort = partShort
        self.categoryLabels = categoryLabels; self.partPins = partPins; self.parts = parts
        self.hotspots = hotspots; self.familyIds = familyIds; self.families = families
        self.tracks = tracks; self.globalRules = globalRules; self.familyKit = familyKit
        self.sharedItems = sharedItems; self.labStock = labStock; self.milestones = milestones
        self.sessions = sessions; self.weeks = weeks; self.pathStepsByTrack = pathStepsByTrack
        self.rubric = rubric; self.roles = roles; self.assessmentBlurb = assessmentBlurb
        self.badges = badges; self.pinPlans = pinPlans; self.legal = legal; self.sih27 = sih27
        self.hints = hints; self.quizzes = quizzes; self.simpleGuides = simpleGuides
        self.errorPatterns = errorPatterns; self.powerCheckItems = powerCheckItems
        self.translationNote = translationNote; self.localizedGuides = localizedGuides
    }

    public static func load(from data: Data) throws -> AurixContentBundle {
        try JSONDecoder().decode(AurixContentBundle.self, from: data)
    }

    public static func loadFromBundle(_ bundle: Bundle = .main) throws -> AurixContentBundle {
        guard let url = bundle.url(forResource: "aurix-content", withExtension: "json") else {
            throw NSError(domain: "AurixCore", code: 404, userInfo: [NSLocalizedDescriptionKey: "aurix-content.json not found in bundle"])
        }
        let data = try Data(contentsOf: url)
        return try load(from: data)
    }

    public static func emptyFallback() -> AurixContentBundle {
        let emptyLandscape = SihProblemLandscape(
            intro: "", corpusNote: "",
            totals: SihTrendTotals(totalReviewed: 0, kindsCount: 0, nonDeviceExcluded: 0, devicePoolTotal: 0, deviceProblems2026: 0, answered2026FullOrPart: 0, outside2026: 0),
            categoryShifts: [], shareMetrics2026: [], crucialDetails: [], buildOrder: ""
        )
        let emptySih = Sih27Data(
            meta: Sih27Meta(label: "SIH'27 plan", title: "SIH'27", date: "", author: "", sources: []),
            problemLandscape: emptyLandscape,
            platformRules: [], platformTiers: [], platformPriceCaveat: "", platformSummary: "", coreSubsystems: [],
            edgeAiTier: SihEdgeAiTier(intro: "", levels: [], unoQNote: "", confidenceRule: ""),
            ideasNotes: SihIdeasNotes(coverageSummary: "", rankingRule: "", costAndHourNotes: [], outside22: SihOutside22(count: 0, total2026: 0, summary: "", examples: [])),
            ideas: [],
            iterTeam: SihIterTeam(summary: "", seats: [], fullPath: SihPathOption(totalHours: 0, weeklyRate: "", breakdown: []), fallbackPath: SihPathOption(totalHours: 0, weeklyRate: "", breakdown: []), whyTheseFive: ""),
            gdgocWorkshopPairs: [], chapterOperations: [],
            playbooks: SihPlaybooks(runwayNote: "", mapInThreeDays: [], passCriteriaFirst: "", cutInOrder: [], neverCut: [], threeMinuteDemo: [], demoBackupRule: "", judgeQuestions: [], drill36hNote: "", drill36h: []),
            stagedPurchasing: [],
            buyingNotes: SihBuyingNotes(teamTotals: "", waitBeforeBuying: []),
            riskRegister: [], trustCaveats: []
        )
        return AurixContentBundle(
            schemaVersion: 1,
            esp32Board: Esp32BoardLayout(left: [], right: []),
            gpioInfo: [], pinOptions: [], partNames: [:], partShort: [:], categoryLabels: [:], partPins: [:],
            parts: [], hotspots: [:], familyIds: [], families: [], tracks: [], globalRules: [],
            familyKit: [:], sharedItems: [], labStock: [:], milestones: [], sessions: [], weeks: [],
            pathStepsByTrack: [:], rubric: RubricDef(total: 100, team: [], viva: RubricVivaItem(key: "viva", label: "", note: "", max: 20)),
            roles: [], assessmentBlurb: [], badges: [], pinPlans: [],
            legal: LegalInfo(updated: "", retention: "", replyWithin: "", sections: []),
            sih27: emptySih
        )
    }
}

public struct Esp32BoardLayout: Codable, Sendable {
    public let left: [BoardPin]
    public let right: [BoardPin]
}

public struct BoardPin: Codable, Sendable, Identifiable, Hashable {
    public let id: String
    public let label: String
    public let ref: String
}

public struct AdcSpec: Codable, Sendable, Hashable {
    public let unit: Int
    public let channel: Int
}

public struct GpioInfo: Codable, Sendable, Identifiable, Hashable {
    public var id: Int { gpio }
    public let gpio: Int
    public let outputOk: Bool
    public let inputOk: Bool
    public let inputOnly: Bool
    public let noInternalPull: Bool
    public let adc: AdcSpec?
    public let touch: Int?
    public let strapping: Bool
    public let flash: Bool
    public let uart0: Bool
    public let i2cDefault: String?
    public let vspi: String?
    public let notes: [String]
}

public struct PinOption: Codable, Sendable, Identifiable, Hashable {
    public var id: String { ref }
    public let ref: String
    public let label: String
    public let group: String
    public let hint: String?
    public let flags: [String]
}

public struct PinDef: Codable, Sendable, Identifiable, Hashable {
    public let id: String
    public let label: String
}

public struct PartTryExercise: Codable, Sendable, Hashable {
    public let title: String
    public let task: String
}

public struct PartSpec: Codable, Sendable, Hashable {
    public let label: String
    public let value: String
}

public struct PinGuide: Codable, Sendable, Identifiable, Hashable {
    public let id: String
    public let label: String
    public let role: String
    public let does: String
    public let connectTo: String
    public let note: String?
}

public struct WiringOption: Codable, Sendable, Identifiable, Hashable {
    public let id: String
    public let label: String
    public let help: String
    public let `default`: Bool?
}

public struct WiringExample: Codable, Sendable, Identifiable, Hashable {
    public let id: String
    public let title: String
    public let connections: [String: String]
    public let options: [String: Bool]?
    public let extraParts: [String]?
    public let notes: [String]
}

public struct CodeSample: Codable, Sendable, Identifiable, Hashable {
    public let id: String
    public let title: String
    public let filename: String
    public let libraries: [String]
    public let code: String
    public let explain: [String]
}

public struct PartMistake: Codable, Sendable, Hashable {
    public let mistake: String
    public let fix: String
}

public struct TrackUse: Codable, Sendable, Hashable {
    public let trackId: Int
    public let role: String
}

public struct PartGuide: Codable, Sendable, Identifiable, Hashable {
    public let id: String
    public let name: String
    public let short: String
    public let aliases: [String]
    public let category: String
    public let tagline: String
    public let what: String
    public let why: String
    public let how: [String]
    public let tryThis: [PartTryExercise]
    public let specs: [PartSpec]
    public let pins: [PinGuide]
    public let wiringOptions: [WiringOption]
    public let wiring: [WiringExample]
    public let code: [CodeSample]
    public let safety: [String]
    public let mistakes: [PartMistake]
    public let usedIn: [TrackUse]
}

public struct PartHotspot: Codable, Sendable, Identifiable, Hashable {
    public let id: String
    public let label: String
    public let text: String
    public let pos: [Double]
    public let n: [Double]?
    public let zoom: Double?
    public let tone: String?
}

public struct FamilyDef: Codable, Sendable, Identifiable, Hashable {
    public let id: String
    public let name: String
    public let blurb: String
    public let tracks: [Int]
    public let accent: String
}

public struct TrackDef: Codable, Sendable, Identifiable, Hashable {
    public let id: Int
    public let name: String
    public let family: String
    public let tagline: String
    public let problem: String
    public let build: [String]
    public let watch: [String]
    public let pass: [String]
    public let global: String
    public let safety: String
    public let note: String?
    public let uses: [String: Int]
}

public struct RuleItem: Codable, Sendable, Hashable {
    public let title: String
    public let text: String
}

public struct SubmissionFieldDef: Codable, Sendable, Hashable {
    public let key: String
    public let label: String
    public let hint: String
    public let required: Bool
    public let kind: String
}

public struct MilestoneDef: Codable, Sendable, Identifiable, Hashable {
    public let id: String
    public let week: Int
    public let code: String
    public let title: String
    public let goal: String
    public let checks: [String]
    public let fields: [SubmissionFieldDef]
}

public struct SessionDef: Codable, Sendable, Identifiable, Hashable {
    public var id: Int { n }
    public let n: Int
    public let week: Int
    public let kind: String
    public let title: String
}

public struct WeekLabel: Codable, Sendable, Identifiable, Hashable {
    public var id: Int { week }
    public let week: Int
    public let name: String
}

public struct PathStep: Codable, Sendable, Identifiable, Hashable {
    public let id: String
    public let title: String
    public let why: String
    public let how: String
    public let partIds: [String]
    public let milestone: String?
}

public struct PathWeek: Codable, Sendable, Identifiable, Hashable {
    public var id: Int { week }
    public let week: Int
    public let name: String
    public let goal: String
    public let steps: [PathStep]
}

public struct RubricTeamItem: Codable, Sendable, Identifiable, Hashable {
    public var id: String { key }
    public let key: String
    public let label: String
    public let note: String
    public let max: Int
    public let group: String
}

public struct RubricVivaItem: Codable, Sendable, Hashable {
    public let key: String
    public let label: String
    public let note: String
    public let max: Int
}

public struct RubricDef: Codable, Sendable {
    public let total: Int
    public let team: [RubricTeamItem]
    public let viva: RubricVivaItem
}

public struct RoleDef: Codable, Sendable, Hashable {
    public let name: String
    public let does: String
}

public struct AssessmentItem: Codable, Sendable, Hashable {
    public let label: String
    public let marks: Int
    public let text: String
}

public struct BadgeDef: Codable, Sendable, Identifiable, Hashable {
    public let id: String
    public let name: String
    public let how: String
    public let icon: String
    public let tone: String
}

public struct PlanPartDef: Codable, Sendable, Identifiable, Hashable {
    public var id: String { "\(partId):\(label)" }
    public let partId: String
    public let label: String
    public let connections: [String: String]
    public let options: [String: Bool]?
}

public struct TrackPinPlan: Codable, Sendable, Identifiable, Hashable {
    public var id: Int { trackId }
    public let trackId: Int
    public let parts: [PlanPartDef]
    public let notes: [String]
}

public struct LegalSectionDoc: Codable, Sendable, Identifiable, Hashable {
    public var id: String { "\(doc):\(title)" }
    public let doc: String
    public let title: String
    public let body: String

    public init(doc: String, title: String, body: String) {
        self.doc = doc
        self.title = title
        self.body = body
    }
}

public struct LegalInfo: Codable, Sendable {
    public let updated: String
    public let retention: String
    public let replyWithin: String
    public let sections: [LegalSectionDoc]?

    public init(updated: String, retention: String, replyWithin: String, sections: [LegalSectionDoc]? = nil) {
        self.updated = updated
        self.retention = retention
        self.replyWithin = replyWithin
        self.sections = sections
    }
}

public struct Sih27MetaSource: Codable, Sendable, Hashable {
    public let label: String
    public let href: String
    public let note: String
}

public struct Sih27Meta: Codable, Sendable {
    public let label: String
    public let title: String
    public let date: String
    public let author: String
    public let sources: [Sih27MetaSource]
}

public struct SihTrendTotals: Codable, Sendable {
    public let totalReviewed: Int
    public let kindsCount: Int
    public let nonDeviceExcluded: Int
    public let devicePoolTotal: Int
    public let deviceProblems2026: Int
    public let answered2026FullOrPart: Int
    public let outside2026: Int
}

public struct SihTrendMetric: Codable, Sendable, Identifiable, Hashable {
    public let id: String
    public let label: String
    public let summary: String
    public let fromCount: Int?
    public let toCount: Int?
    public let fromYear: String?
    public let toYear: String?
    public let tone: String
    public let detail: String
}

public struct SihShareMetric: Codable, Sendable, Identifiable, Hashable {
    public var id: String { label }
    public let label: String
    public let ratio: String
    public let pct: Int
}

public struct SihBoardStat: Codable, Sendable, Identifiable, Hashable {
    public var id: String { name }
    public let name: String
    public let count: Int
    public let problems: [String]
}

public struct SihCrucialSignal: Codable, Sendable, Identifiable, Hashable {
    public let id: String
    public let title: String
    public let headlineStat: String
    public let summary: String
    public let problems: [String]
    public let boards: [SihBoardStat]?
    public let note: String?
}

public struct SihProblemLandscape: Codable, Sendable {
    public let intro: String
    public let corpusNote: String
    public let totals: SihTrendTotals
    public let categoryShifts: [SihTrendMetric]
    public let shareMetrics2026: [SihShareMetric]
    public let crucialDetails: [SihCrucialSignal]
    public let buildOrder: String
}

public struct SihPlatformRule: Codable, Sendable, Identifiable, Hashable {
    public var id: Int { number }
    public let number: Int
    public let title: String
    public let body: String
}

public struct SihPlatformTier: Codable, Sendable, Identifiable, Hashable {
    public var id: Int { tier }
    public let tier: Int
    public let name: String
    public let whatItAdds: String
    public let parts: String
    public let costLabel: String
    public let minInr: Int
    public let maxInr: Int
    public let optionalNote: String?
}

public struct SihSubsystemSpec: Codable, Sendable, Identifiable, Hashable {
    public let id: String
    public let title: String
    public let keyBadge: String
    public let summary: String
    public let specs: [String]
    public let watchout: String?
}

public struct SihEdgeAiLevel: Codable, Sendable, Identifiable, Hashable {
    public var id: Int { level }
    public let level: Int
    public let target: String
    public let useCases: String
}

public struct SihEdgeAiTier: Codable, Sendable {
    public let intro: String
    public let levels: [SihEdgeAiLevel]
    public let unoQNote: String
    public let confidenceRule: String
}

public struct SihIdea: Codable, Sendable, Identifiable, Hashable {
    public let rank: Int
    public let id: String
    public let name: String
    public let tagline: String
    public let answersFull: [String]
    public let answersPart: [String]
    public let answersSummary: String
    public let earlierRefs: String
    public let iotLabRef: String?
    public let bestOdds: String
    public let oddsNote: String?
    public let platform: String
    public let tierFilter: String
    public let costLabel: String
    public let minInr: Int
    public let maxInr: Int
    public let addOnOverTier1: String?
    public let buildHours: Int
    public let iterBuilds: Bool
    public let gdgocBuilds: Bool
    public let aurixParts: [String]
    public let summary: String
    public let fits: String
    public let partsAndCost: String
    public let demo: String
    public let limits: String
}

public struct SihOutsideProblem: Codable, Sendable, Identifiable, Hashable {
    public var id: String { category }
    public let category: String
    public let problems: [String]
}

public struct SihOutside22: Codable, Sendable {
    public let count: Int
    public let total2026: Int
    public let summary: String
    public let examples: [SihOutsideProblem]
}

public struct SihIdeasNotes: Codable, Sendable {
    public let coverageSummary: String
    public let rankingRule: String
    public let costAndHourNotes: [String]
    public let outside22: SihOutside22
}

public struct SihIterSeat: Codable, Sendable, Identifiable, Hashable {
    public var id: String { seat }
    public let seat: String
    public let builds: String
    public let hours: Int?
    public let note: String?
}

public struct SihHoursBreakdownItem: Codable, Sendable, Identifiable, Hashable {
    public var id: String { item }
    public let item: String
    public let hours: Int
}

public struct SihPathOption: Codable, Sendable {
    public let totalHours: Int
    public let weeklyRate: String
    public let breakdown: [SihHoursBreakdownItem]
}

public struct SihIterTeam: Codable, Sendable {
    public let summary: String
    public let seats: [SihIterSeat]
    public let fullPath: SihPathOption
    public let fallbackPath: SihPathOption
    public let whyTheseFive: String
}

public struct SihWorkshopPairSplit: Codable, Sendable, Identifiable, Hashable {
    public var id: String { theme }
    public let theme: String
    public let idea: String
    public let split: String
    public let topUp: String
}

public struct SihChapterOperation: Codable, Sendable, Identifiable, Hashable {
    public var id: String { title }
    public let title: String
    public let body: String
}

public struct SihDemoStep: Codable, Sendable, Identifiable, Hashable {
    public var id: Int { step }
    public let step: Int
    public let seconds: Int
    public let label: String
    public let action: String
}

public struct SihJudgeQuestion: Codable, Sendable, Identifiable, Hashable {
    public var id: String { question }
    public let question: String
    public let answerLocation: String
}

public struct SihDrillStep: Codable, Sendable, Identifiable, Hashable {
    public var id: String { window }
    public let window: String
    public let task: String
}

public struct SihPlaybooks: Codable, Sendable {
    public let runwayNote: String
    public let mapInThreeDays: [String]
    public let passCriteriaFirst: String
    public let cutInOrder: [String]
    public let neverCut: [String]
    public let threeMinuteDemo: [SihDemoStep]
    public let demoBackupRule: String
    public let judgeQuestions: [SihJudgeQuestion]
    public let drill36hNote: String
    public let drill36h: [SihDrillStep]
}

public struct SihPurchaseStage: Codable, Sendable, Identifiable, Hashable {
    public let id: String
    public let by: String
    public let buy: String
    public let costLabel: String
    public let minInr: Int
    public let maxInr: Int
    public let isChapterShelf: Bool?
    public let whyThen: String
}

public struct SihWaitBuyingItem: Codable, Sendable, Identifiable, Hashable {
    public var id: String { item }
    public let item: String
    public let cost: String
    public let trigger: String
}

public struct SihBuyingNotes: Codable, Sendable {
    public let teamTotals: String
    public let waitBeforeBuying: [SihWaitBuyingItem]
}

public struct SihRiskEntry: Codable, Sendable, Identifiable, Hashable {
    public var id: String { risk }
    public let risk: String
    public let impact: String
    public let fallback: String
}

public struct SihTrustCaveat: Codable, Sendable, Identifiable, Hashable {
    public var id: String { topic }
    public let topic: String
    public let note: String
}

public struct Sih27Data: Codable, Sendable {
    public let meta: Sih27Meta
    public let problemLandscape: SihProblemLandscape
    public let platformRules: [SihPlatformRule]
    public let platformTiers: [SihPlatformTier]
    public let platformPriceCaveat: String
    public let platformSummary: String
    public let coreSubsystems: [SihSubsystemSpec]
    public let edgeAiTier: SihEdgeAiTier
    public let ideasNotes: SihIdeasNotes
    public let ideas: [SihIdea]
    public let iterTeam: SihIterTeam
    public let gdgocWorkshopPairs: [SihWorkshopPairSplit]
    public let chapterOperations: [SihChapterOperation]
    public let playbooks: SihPlaybooks
    public let stagedPurchasing: [SihPurchaseStage]
    public let buyingNotes: SihBuyingNotes
    public let riskRegister: [SihRiskEntry]
    public let trustCaveats: [SihTrustCaveat]
}
