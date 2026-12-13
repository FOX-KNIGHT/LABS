import AurixCore
import SwiftUI

private enum SihSectionTab: String, CaseIterable, Identifiable {
    case landscape = "Landscape"
    case platform = "Platform"
    case ideas = "8 Ideas"
    case teams = "Teams"
    case playbooks = "Playbooks"
    case buying = "Buying & Risk"
    var id: String { rawValue }
}

public struct Sih27View: View {
    @Environment(\.aurix) private var c
    public let store: AurixStore
    public var onOpenPart: ((String) -> Void)?
    public var onOpenBench: (() -> Void)?
    @State private var tab: SihSectionTab = .landscape

    public init(store: AurixStore, onOpenPart: ((String) -> Void)? = nil, onOpenBench: (() -> Void)? = nil) {
        self.store = store
        self.onOpenPart = onOpenPart
        self.onOpenBench = onOpenBench
    }

    public var body: some View {
        let data = store.content.sih27
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                AurixCard {
                    HStack(alignment: .top) {
                        VStack(alignment: .leading, spacing: 4) {
                            AurixPill(text: data.meta.label, tint: c.accent)
                            Text(data.meta.title)
                                .font(.title2.weight(.bold))
                            Text("\(data.meta.date) • \(data.meta.author)")
                                .font(.caption)
                                .foregroundStyle(c.muted)
                        }
                        Spacer()
                        if let onOpenBench {
                            Button {
                                onOpenBench()
                            } label: {
                                Label("3D Bench", systemImage: "cube.transparent")
                                    .font(.caption.weight(.bold))
                            }
                            .buttonStyle(.borderedProminent)
                        }
                    }
                    HStack(spacing: 8) {
                        ForEach(data.meta.sources, id: \.label) { src in
                            if let url = URL(string: src.href) {
                                Link(destination: url) {
                                    Label(src.label, systemImage: "arrow.up.right.square")
                                        .font(.caption.weight(.semibold))
                                        .padding(.horizontal, 10)
                                        .padding(.vertical, 5)
                                        .background(c.blue.opacity(0.14), in: Capsule())
                                }
                            }
                        }
                    }
                }

                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 8) {
                        ForEach(SihSectionTab.allCases) { s in
                            Button {
                                tab = s
                            } label: {
                                Text(s.rawValue)
                                    .font(.caption.weight(.bold))
                                    .padding(.horizontal, 12)
                                    .padding(.vertical, 8)
                                    .foregroundStyle(tab == s ? .white : c.soft)
                                    .background(tab == s ? c.blue : c.surfaceElevated, in: Capsule())
                            }
                            .buttonStyle(.plain)
                        }
                    }
                }

                switch tab {
                case .landscape: SihLandscapeSection(data: data)
                case .platform: SihPlatformSection(data: data)
                case .ideas: SihIdeasSection(store: store, data: data, onOpenPart: onOpenPart)
                case .teams: SihTeamsSection(data: data)
                case .playbooks: SihPlaybooksSection(store: store, data: data)
                case .buying: SihBuyingRiskSection(store: store, data: data)
                }
            }
            .padding(16)
        }
        .background(c.bg)
        .navigationTitle("SIH'27 Plan")
    }
}

private struct SihLandscapeSection: View {
    @Environment(\.aurix) private var c
    let data: Sih27Data

    var body: some View {
        let land = data.problemLandscape
        let maxCount = max(1, land.categoryShifts.compactMap { max($0.fromCount ?? 0, $0.toCount ?? 0) }.max() ?? 10)
        VStack(alignment: .leading, spacing: 12) {
            AurixCard {
                Text(land.intro).font(.subheadline).foregroundStyle(c.soft)
                Text(land.corpusNote).font(.caption).foregroundStyle(c.muted)
                LazyVGrid(columns: [GridItem(.flexible()), GridItem(.flexible()), GridItem(.flexible())], spacing: 8) {
                    statBox("Reviewed", "\(land.totals.totalReviewed)")
                    statBox("2026 Devices", "\(land.totals.deviceProblems2026)")
                    statBox("Answered", "\(land.totals.answered2026FullOrPart)")
                }
            }

            AurixCard {
                Text("Hardware Category Shifts (2023 -> 2026)").font(.headline)
                ForEach(land.categoryShifts) { m in
                    VStack(alignment: .leading, spacing: 5) {
                        HStack {
                            Text(m.label).font(.subheadline.weight(.semibold))
                            Spacer()
                            if let from = m.fromCount, let to = m.toCount {
                                Text("\(m.fromYear ?? "2023"): \(from) -> \(m.toYear ?? "2026"): \(to)")
                                    .font(.caption.weight(.bold))
                                    .foregroundStyle(toneColor(m.tone))
                            }
                        }
                        if let from = m.fromCount, let to = m.toCount {
                            VStack(spacing: 3) {
                                GeometryReader { geo in
                                    Capsule().fill(c.muted.opacity(0.45))
                                        .frame(width: max(6, geo.size.width * CGFloat(from) / CGFloat(maxCount)), height: 5)
                                }
                                .frame(height: 5)
                                GeometryReader { geo in
                                    Capsule().fill(toneColor(m.tone))
                                        .frame(width: max(6, geo.size.width * CGFloat(to) / CGFloat(maxCount)), height: 7)
                                }
                                .frame(height: 7)
                            }
                        }
                        Text(m.detail).font(.caption).foregroundStyle(c.muted)
                    }
                    .padding(.vertical, 4)
                }
            }

            AurixCard {
                Text("2026 Device Design Reality").font(.headline)
                ForEach(land.shareMetrics2026) { sh in
                    HStack {
                        Text(sh.label).font(.subheadline)
                        Spacer()
                        Text("\(sh.ratio) (\(sh.pct)%)").font(.caption.weight(.bold)).foregroundStyle(c.accent)
                    }
                    ProgressView(value: Double(sh.pct) / 100.0).tint(c.accent)
                }
                Text(land.buildOrder).font(.caption.weight(.semibold)).foregroundStyle(c.soft).padding(.top, 4)
            }

            ForEach(land.crucialDetails) { d in
                AurixCard {
                    HStack {
                        Text(d.title).font(.headline)
                        Spacer()
                        AurixPill(text: d.headlineStat, tint: c.blue)
                    }
                    Text(d.summary).font(.caption).foregroundStyle(c.soft)
                    if let boards = d.boards {
                        ForEach(boards) { b in
                            Text("• \(b.name) (\(b.count)): \(b.problems.joined(separator: ", "))")
                                .font(.caption2).foregroundStyle(c.muted)
                        }
                    }
                    if let note = d.note {
                        Text(note).font(.caption2).foregroundStyle(c.yellow)
                    }
                }
            }
        }
    }

    private func statBox(_ title: String, _ val: String) -> some View {
        VStack(spacing: 2) {
            Text(val).font(.headline.monospacedDigit())
            Text(title).font(.caption2).foregroundStyle(c.muted)
        }
        .frame(maxWidth: .infinity)
        .padding(8)
        .background(c.surfaceElevated, in: RoundedRectangle(cornerRadius: 8))
    }

    private func toneColor(_ tone: String) -> Color {
        switch tone {
        case "green": c.green
        case "red": c.red
        case "yellow": c.yellow
        default: c.blue
        }
    }
}

private struct SihPlatformSection: View {
    @Environment(\.aurix) private var c
    let data: Sih27Data
    @State private var bat = BatteryBudgetInput()

    var body: some View {
        let batRes = Sih27Engine.estimateBatteryDays(bat)
        VStack(alignment: .leading, spacing: 12) {
            AurixCard {
                Text(data.platformSummary).font(.subheadline.weight(.semibold))
                Text(data.platformPriceCaveat).font(.caption).foregroundStyle(c.yellow)
                Divider()
                Text("5 Non-Negotiable Rules").font(.headline)
                ForEach(data.platformRules) { r in
                    VStack(alignment: .leading, spacing: 2) {
                        Text("\(r.number). \(r.title)").font(.subheadline.weight(.bold))
                        Text(r.body).font(.caption).foregroundStyle(c.muted)
                    }
                }
            }

            AurixCard {
                Text("Hardware Platform Tiers").font(.headline)
                ForEach(data.platformTiers) { t in
                    VStack(alignment: .leading, spacing: 4) {
                        HStack {
                            Text("Tier \(t.tier): \(t.name)").font(.subheadline.weight(.bold))
                            Spacer()
                            AurixPill(text: t.costLabel, tint: c.accent)
                        }
                        Text(t.whatItAdds).font(.caption)
                        Text("Parts: \(t.parts)").font(.caption2).foregroundStyle(c.muted)
                        if let note = t.optionalNote {
                            Text(note).font(.caption2).foregroundStyle(c.yellow)
                        }
                    }
                    .padding(10)
                    .background(c.surfaceElevated, in: RoundedRectangle(cornerRadius: 10))
                }
            }

            AurixCard {
                Text("Edge AI 3-Level Tier").font(.headline)
                Text(data.edgeAiTier.intro).font(.caption).foregroundStyle(c.soft)
                ForEach(data.edgeAiTier.levels) { lvl in
                    VStack(alignment: .leading, spacing: 2) {
                        Text("Level \(lvl.level): \(lvl.target)").font(.caption.weight(.bold)).foregroundStyle(c.blue)
                        Text(lvl.useCases).font(.caption2).foregroundStyle(c.muted)
                    }
                }
                Text("UNO Q note: \(data.edgeAiTier.unoQNote)").font(.caption2).foregroundStyle(c.muted)
                Text(data.edgeAiTier.confidenceRule).font(.caption.weight(.bold)).foregroundStyle(c.yellow)
            }

            AurixCard {
                HStack {
                    VStack(alignment: .leading, spacing: 2) {
                        Text("Interactive Battery Budget Calculator").font(.headline)
                        Text("Size ESP32-S3 sleep vs awake current budget").font(.caption).foregroundStyle(c.muted)
                    }
                    Spacer()
                    Button("Reset") { bat = BatteryBudgetInput() }
                        .font(.caption.bold())
                }
                VStack(alignment: .leading, spacing: 8) {
                    Text("Awake duration: \(Int(bat.awakeSec)) s @ \(Int(bat.awakeMa)) mA")
                        .font(.caption.weight(.semibold))
                    Slider(value: $bat.awakeSec, in: 1...30, step: 1)
                    Slider(value: $bat.awakeMa, in: 40...350, step: 5)
                    Text("Sleep current: \(String(format: "%.1f", bat.sleepMa)) mA • Interval: \(Int(bat.intervalMin)) min")
                        .font(.caption.weight(.semibold))
                    Slider(value: $bat.sleepMa, in: 0.1...5.0, step: 0.1)
                    Slider(value: $bat.intervalMin, in: 1...30, step: 1)
                    Text("18650 Capacity: \(Int(bat.capacityMah)) mAh")
                        .font(.caption.weight(.semibold))
                    Slider(value: $bat.capacityMah, in: 1200...6000, step: 100)
                }
                HStack(spacing: 10) {
                    metricBox("Avg draw", "\(String(format: "%.2f", batRes.averageMa)) mA")
                    metricBox("Paper life", "\(String(format: "%.1f", batRes.paperDays)) d")
                    metricBox("Field (~50%)", "\(String(format: "%.1f", batRes.fieldDays)) d")
                }
            }

            ForEach(data.coreSubsystems) { s in
                AurixCard {
                    HStack {
                        Text(s.title).font(.headline)
                        Spacer()
                        AurixPill(text: s.keyBadge, tint: c.blue)
                    }
                    Text(s.summary).font(.caption).foregroundStyle(c.soft)
                    ForEach(s.specs, id: \.self) { sp in
                        Text("• \(sp)").font(.caption2).foregroundStyle(c.muted)
                    }
                    if let w = s.watchout {
                        Text("Watchout: \(w)").font(.caption2.weight(.semibold)).foregroundStyle(c.yellow)
                    }
                }
            }
        }
    }

    private func metricBox(_ title: String, _ val: String) -> some View {
        VStack(spacing: 2) {
            Text(val).font(.headline.monospacedDigit()).foregroundStyle(c.green)
            Text(title).font(.caption2).foregroundStyle(c.muted)
        }
        .frame(maxWidth: .infinity)
        .padding(8)
        .background(c.surfaceElevated, in: RoundedRectangle(cornerRadius: 8))
    }
}

private struct SihIdeasSection: View {
    @Environment(\.aurix) private var c
    let store: AurixStore
    let data: Sih27Data
    let onOpenPart: ((String) -> Void)?
    @State private var filter = SihIdeaFilter()
    @State private var expandedIds: Set<String> = []
    @State private var showComparisonTable = true

    var body: some View {
        let filtered = Sih27Engine.filterIdeas(data.ideas, filter: filter)
        VStack(alignment: .leading, spacing: 12) {
            AurixCard {
                Text(data.ideasNotes.coverageSummary).font(.caption).foregroundStyle(c.soft)
                TextField("Search idea, problem ID (e.g. 26178), or part", text: $filter.query)
                    .textFieldStyle(.roundedBorder)

                Picker("Tier", selection: $filter.tier) {
                    Text("All Tiers").tag("all")
                    Text("Tier 1").tag("tier-1")
                    Text("Tier 1+2").tag("tier-1-2")
                    Text("Tier 3").tag("tier-3")
                    Text("Code").tag("code")
                }
                .pickerStyle(.segmented)

                Picker("Odds", selection: $filter.odds) {
                    Text("All Odds").tag("all")
                    Text("Very likely").tag("Very likely")
                    Text("Likely").tag("Likely")
                    Text("Possible").tag("Possible")
                }
                .pickerStyle(.segmented)

                Picker("Team", selection: $filter.owner) {
                    Text("All Owners").tag("all")
                    Text("ITER").tag("iter")
                    Text("GDGoC").tag("gdgoc")
                }
                .pickerStyle(.segmented)

                HStack {
                    Button(expandedIds.count == filtered.count ? "Collapse all" : "Expand all") {
                        if expandedIds.count == filtered.count { expandedIds.removeAll() }
                        else { expandedIds = Set(filtered.map(\.id)) }
                    }
                    .font(.caption.bold())
                    Spacer()
                    Toggle("Ranked table", isOn: $showComparisonTable)
                        .labelsHidden()
                    Text("Ranked table").font(.caption2).foregroundStyle(c.muted)
                }
            }

            if showComparisonTable {
                AurixCard {
                    Text("Ranked 8 Ideas Comparison").font(.headline)
                    ForEach(filtered) { idea in
                        HStack {
                            Text("#\(idea.rank)").font(.caption.bold()).foregroundStyle(c.muted).frame(width: 24, alignment: .leading)
                            Text(idea.name).font(.caption.weight(.bold))
                            Spacer()
                            Text(idea.bestOdds).font(.caption2).foregroundStyle(c.green)
                            Text(idea.costLabel).font(.caption2.monospacedDigit()).foregroundStyle(c.accent)
                            Text("\(idea.buildHours)h").font(.caption2.monospacedDigit()).foregroundStyle(c.muted)
                        }
                        .padding(.vertical, 3)
                    }
                }
            }

            ForEach(filtered) { idea in
                let expanded = expandedIds.contains(idea.id)
                AurixCard {
                    Button {
                        if expanded { expandedIds.remove(idea.id) }
                        else { expandedIds.insert(idea.id) }
                    } label: {
                        HStack(alignment: .top) {
                            VStack(alignment: .leading, spacing: 3) {
                                HStack {
                                    Text("#\(idea.rank) \(idea.name)").font(.headline).foregroundStyle(c.text)
                                    AurixPill(text: idea.platform, tint: c.blue)
                                }
                                Text(idea.tagline).font(.caption).foregroundStyle(c.soft)
                                Text("Answers: \(idea.answersSummary) • \(idea.costLabel) • \(idea.buildHours) h")
                                    .font(.caption2).foregroundStyle(c.muted)
                            }
                            Spacer()
                            Image(systemName: expanded ? "chevron.up" : "chevron.down")
                                .foregroundStyle(c.muted)
                        }
                    }
                    .buttonStyle(.plain)

                    if expanded {
                        Divider()
                        VStack(alignment: .leading, spacing: 6) {
                            if !idea.aurixParts.isEmpty {
                                ScrollView(.horizontal, showsIndicators: false) {
                                    HStack(spacing: 6) {
                                        ForEach(idea.aurixParts, id: \.self) { pid in
                                            Button {
                                                onOpenPart?(pid)
                                            } label: {
                                                Label(store.content.partShort[pid] ?? pid, systemImage: "cube.transparent")
                                                    .font(.caption2.weight(.bold))
                                                    .padding(.horizontal, 8)
                                                    .padding(.vertical, 4)
                                                    .background(c.blue.opacity(0.16), in: Capsule())
                                            }
                                            .buttonStyle(.plain)
                                        }
                                    }
                                }
                            }
                            detailRow("Summary", idea.summary)
                            detailRow("Fits", idea.fits)
                            detailRow("Parts & cost", idea.partsAndCost)
                            detailRow("Demo script", idea.demo)
                            detailRow("Limits & risks", idea.limits)
                        }
                        .font(.caption)
                    }
                }
            }

            AurixCard {
                Text("What the 8 Ideas Do NOT Cover (\(data.ideasNotes.outside22.count) of \(data.ideasNotes.outside22.total2026))")
                    .font(.headline)
                Text(data.ideasNotes.outside22.summary).font(.caption).foregroundStyle(c.soft)
                ForEach(data.ideasNotes.outside22.examples) { ex in
                    Text("• \(ex.category): \(ex.problems.joined(separator: ", "))")
                        .font(.caption2).foregroundStyle(c.muted)
                }
            }
        }
    }

    private func detailRow(_ label: String, _ text: String) -> some View {
        VStack(alignment: .leading, spacing: 1) {
            Text(label).font(.caption2.weight(.bold)).foregroundStyle(c.accent)
            Text(text).foregroundStyle(c.soft)
        }
    }
}

private struct SihTeamsSection: View {
    @Environment(\.aurix) private var c
    let data: Sih27Data
    @State private var useFallback = false

    var body: some View {
        let path = useFallback ? data.iterTeam.fallbackPath : data.iterTeam.fullPath
        VStack(alignment: .leading, spacing: 12) {
            AurixCard {
                Text("ITER Core Team Ownership").font(.headline)
                Text(data.iterTeam.summary).font(.caption).foregroundStyle(c.soft)
                Toggle("Show 165-hr fallback path (exams / tight runway)", isOn: $useFallback)
                Text("\(path.totalHours) hours total • \(path.weeklyRate)").font(.subheadline.weight(.bold)).foregroundStyle(c.accent)
                ForEach(path.breakdown) { b in
                    HStack {
                        Text(b.item).font(.caption)
                        Spacer()
                        Text("\(b.hours) h").font(.caption.monospacedDigit()).foregroundStyle(c.muted)
                    }
                }
                Divider()
                ForEach(data.iterTeam.seats) { s in
                    HStack {
                        Text(s.seat).font(.caption.weight(.bold))
                        Spacer()
                        Text(s.builds).font(.caption).foregroundStyle(c.soft)
                        if let h = s.hours { Text("\(h) h").font(.caption.bold()).foregroundStyle(c.accent) }
                    }
                }
            }

            AurixCard {
                Text("12 GDGoC Workshop Teams (6 Theme Pairs)").font(.headline)
                ForEach(data.gdgocWorkshopPairs) { p in
                    VStack(alignment: .leading, spacing: 2) {
                        HStack {
                            Text(p.theme).font(.caption.weight(.bold))
                            Spacer()
                            AurixPill(text: p.idea, tint: c.blue)
                        }
                        Text(p.split).font(.caption2).foregroundStyle(c.soft)
                        Text("Top-up: \(p.topUp)").font(.caption2).foregroundStyle(c.yellow)
                    }
                    .padding(8)
                    .background(c.surfaceElevated, in: RoundedRectangle(cornerRadius: 8))
                }
            }

            AurixCard {
                Text("Chapter Operations & Gates").font(.headline)
                ForEach(data.chapterOperations) { op in
                    VStack(alignment: .leading, spacing: 2) {
                        Text(op.title).font(.caption.weight(.bold)).foregroundStyle(c.accent)
                        Text(op.body).font(.caption2).foregroundStyle(c.soft)
                    }
                    .padding(.vertical, 2)
                }
            }
        }
    }
}

private struct SihPlaybooksSection: View {
    @Environment(\.aurix) private var c
    let store: AurixStore
    let data: Sih27Data
    @State private var timerRunning = false
    @State private var elapsedSec = 0
    @State private var copiedTemplate = false

    private let criteria = [
        ("s1", "Real field sensing/actuation fits platform"),
        ("s2", "Sponsor sensor/stand-in sourceable in 2 weeks"),
        ("s3", "Written numeric bench pass criterion before wiring"),
        ("s4", "Offline alarm + SD logging natural fit"),
        ("s5", "Measurable against a reference instrument"),
        ("s6", "Demo works without live cloud connectivity"),
        ("s7", "Fits ESP32-S3 + LoRa / Pi 5 without 2+ new radios"),
    ]

    var body: some View {
        let pb = data.playbooks
        let passedCount = store.sihScores.values.filter { $0 >= 2 }.count
        let score = Sih27Engine.augustProblemScore(checksPassed: passedCount)
        VStack(alignment: .leading, spacing: 12) {
            AurixCard {
                Text("Problem-to-Demo Method (Map in 3 Days)").font(.headline)
                ForEach(Array(pb.mapInThreeDays.enumerated()), id: \.offset) { idx, line in
                    Text("\(idx + 1). \(line)").font(.caption).foregroundStyle(c.soft)
                }
                Text("Pass criteria rule: \(pb.passCriteriaFirst)").font(.caption.weight(.bold)).foregroundStyle(c.yellow)
                Divider()
                HStack {
                    Text("Cut in Order").font(.caption.bold()).foregroundStyle(c.muted)
                    Spacer()
                }
                ForEach(pb.cutInOrder, id: \.self) { item in Text("− \(item)").font(.caption2).foregroundStyle(c.muted) }
                Text("Never Cut").font(.caption.bold()).foregroundStyle(c.red).padding(.top, 4)
                ForEach(pb.neverCut, id: \.self) { item in Text("✓ \(item)").font(.caption2.bold()).foregroundStyle(c.green) }
            }

            AurixCard {
                HStack {
                    Text("3-Minute Demo Timer").font(.headline)
                    Spacer()
                    Text("\(elapsedSec) / 180 s").font(.title3.monospacedDigit().bold()).foregroundStyle(c.accent)
                }
                ProgressView(value: min(180.0, Double(elapsedSec)) / 180.0).tint(c.accent)
                HStack(spacing: 8) {
                    Button(timerRunning ? "Pause" : "Start Timer") { timerRunning.toggle() }
                        .buttonStyle(.borderedProminent)
                    Button("Next beat") {
                        var cum = 0
                        for step in pb.threeMinuteDemo {
                            cum += step.seconds
                            if cum > elapsedSec { elapsedSec = cum; break }
                        }
                    }
                    .buttonStyle(.bordered)
                    Button("Reset") { timerRunning = false; elapsedSec = 0 }
                        .buttonStyle(.bordered)
                }
                Text(pb.demoBackupRule).font(.caption2).foregroundStyle(c.yellow)
                ForEach(pb.threeMinuteDemo) { step in
                    HStack {
                        Text("\(step.step). \(step.label) (\(step.seconds)s)").font(.caption.weight(.bold))
                        Spacer()
                        Text(step.action).font(.caption2).foregroundStyle(c.muted).multilineTextAlignment(.trailing)
                    }
                }
            }
            .task(id: timerRunning) {
                while timerRunning && elapsedSec < 180 {
                    try? await Task.sleep(nanoseconds: 1_000_000_000)
                    if timerRunning { elapsedSec += 1 }
                }
            }

            AurixCard {
                Text("Judge Q&A Cheat-Sheet").font(.headline)
                ForEach(pb.judgeQuestions) { q in
                    VStack(alignment: .leading, spacing: 2) {
                        Text("Q: \(q.question)").font(.caption.weight(.bold))
                        Text("Answer in: \(q.answerLocation)").font(.caption2).foregroundStyle(c.accent)
                    }
                }
            }

            AurixCard {
                Text("36-Hour Finale Drill").font(.headline)
                Text(pb.drill36hNote).font(.caption2).foregroundStyle(c.soft)
                ForEach(pb.drill36h) { step in
                    HStack(alignment: .top) {
                        Text(step.window).font(.caption2.bold()).foregroundStyle(c.blue).frame(width: 72, alignment: .leading)
                        Text(step.task).font(.caption2).foregroundStyle(c.soft)
                    }
                }
            }

            AurixCard {
                HStack {
                    Text("August Problem Statement Scorer").font(.headline)
                    Spacer()
                    Button("Reset") { store.resetSihScorer() }.font(.caption.bold())
                }
                TextField("Problem Statement Title / PS ID", text: Binding(
                    get: { store.sihProblemTitle },
                    set: { store.setSihProblemTitle($0) }
                ))
                .textFieldStyle(.roundedBorder)

                ForEach(criteria, id: \.0) { cid, label in
                    let val = store.sihScores[cid] ?? 0
                    Toggle(label, isOn: Binding(
                        get: { val >= 2 },
                        set: { store.setSihCriterionScore(id: cid, value: $0 ? 2 : 0) }
                    ))
                    .font(.caption)
                }
                Text("Score: \(passedCount) / 7 (\(score.pct)%) — \(score.recommendation)")
                    .font(.caption.weight(.bold))
                    .foregroundStyle(score.pct >= 70 ? c.green : c.yellow)

                Button {
                    UIPasteboard.general.string = Sih27Engine.testLogCsvTemplate()
                    copiedTemplate = true
                } label: {
                    Label(copiedTemplate ? "Copied Test Log CSV Template" : "Copy Reference Test Log CSV Template", systemImage: "doc.on.doc")
                }
                .buttonStyle(.bordered)
            }
        }
    }
}

private struct SihBuyingRiskSection: View {
    @Environment(\.aurix) private var c
    let store: AurixStore
    let data: Sih27Data

    var body: some View {
        let boughtStages = data.stagedPurchasing.filter { store.sihBought[$0.id] == true }
        let boughtMin = boughtStages.reduce(0) { $0 + $1.minInr }
        let boughtMax = boughtStages.reduce(0) { $0 + $1.maxInr }
        VStack(alignment: .leading, spacing: 12) {
            AurixCard {
                HStack {
                    VStack(alignment: .leading, spacing: 2) {
                        Text("Staged Purchasing Checklist").font(.headline)
                        Text(data.buyingNotes.teamTotals).font(.caption2).foregroundStyle(c.muted)
                    }
                    Spacer()
                    AurixPill(text: "INR \(boughtMin)-\(boughtMax)", tint: c.green)
                }
                ForEach(data.stagedPurchasing) { st in
                    let checked = store.sihBought[st.id] ?? false
                    Button {
                        store.toggleSihStageBought(st.id)
                    } label: {
                        HStack(alignment: .top, spacing: 10) {
                            Image(systemName: checked ? "checkmark.circle.fill" : "circle")
                                .foregroundStyle(checked ? c.green : c.muted)
                            VStack(alignment: .leading, spacing: 2) {
                                HStack {
                                    Text("By \(st.by): \(st.buy)").font(.caption.weight(.bold)).foregroundStyle(c.text)
                                    if st.isChapterShelf == true {
                                        AurixPill(text: "Chapter budget", tint: c.yellow)
                                    }
                                }
                                Text("\(st.costLabel) • \(st.whyThen)").font(.caption2).foregroundStyle(c.muted)
                            }
                            Spacer()
                        }
                    }
                    .buttonStyle(.plain)
                }
                Divider()
                Text("Hold Before Buying").font(.caption.bold()).foregroundStyle(c.yellow)
                ForEach(data.buyingNotes.waitBeforeBuying) { w in
                    Text("• \(w.item) (\(w.cost)) — \(w.trigger)").font(.caption2).foregroundStyle(c.muted)
                }
            }

            AurixCard {
                Text("Risk Register & Mitigations").font(.headline)
                ForEach(data.riskRegister) { r in
                    VStack(alignment: .leading, spacing: 2) {
                        Text(r.risk).font(.caption.weight(.bold)).foregroundStyle(c.red)
                        Text("Impact: \(r.impact)").font(.caption2).foregroundStyle(c.soft)
                        Text("Fallback: \(r.fallback)").font(.caption2).foregroundStyle(c.green)
                    }
                    .padding(.vertical, 3)
                }
                Divider()
                Text("Trust Caveats").font(.caption.bold())
                ForEach(data.trustCaveats) { tc in
                    Text("• \(tc.topic): \(tc.note)").font(.caption2).foregroundStyle(c.muted)
                }
            }
        }
    }
}
