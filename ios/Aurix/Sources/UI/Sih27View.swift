import AurixCore
import Combine
import SwiftUI

public enum SihSectionTab: String, CaseIterable, Identifiable {
    case landscape = "Landscape"
    case platform = "Platform"
    case ideas = "8 Ideas"
    case teams = "Teams"
    case playbooks = "Playbooks"
    case buying = "Buying & Risk"
    public var id: String { rawValue }
}

public struct Sih27View: View {
    @Environment(\.aurix) private var c
    public let store: AurixStore
    @State private var tab: SihSectionTab = .landscape

    public init(store: AurixStore) { self.store = store }

    public var body: some View {
        let data = store.content.sih27
        VStack(spacing: 0) {
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: 6) {
                    ForEach(SihSectionTab.allCases) { t in
                        Button(t.rawValue) {
                            hapticTap()
                            tab = t
                        }
                        .font(.caption.bold())
                        .padding(.horizontal, 12)
                        .padding(.vertical, 7)
                        .background(tab == t ? c.accent : c.paper2)
                        .foregroundStyle(tab == t ? .white : c.soft)
                        .clipShape(Capsule())
                        .overlay(Capsule().stroke(c.line, lineWidth: 1))
                    }
                }
                .padding(.horizontal, 14)
                .padding(.vertical, 10)
            }
            Divider().background(c.line)

            ScrollView {
                VStack(alignment: .leading, spacing: 14) {
                    SectionHeading(data.meta.title, subtitle: "\(data.meta.date) • \(data.meta.author)")
                    switch tab {
                    case .landscape: SihLandscapeSection(data: data)
                    case .platform: SihPlatformSection(data: data)
                    case .ideas: SihIdeasSection(data: data)
                    case .teams: SihTeamsSection(data: data)
                    case .playbooks: SihPlaybooksSection(data: data)
                    case .buying: SihBuyingRiskSection(store: store, data: data)
                    }
                }
                .padding(16)
            }
        }
        .background(c.paper.ignoresSafeArea())
    }
}

private struct SihLandscapeSection: View {
    @Environment(\.aurix) private var c
    let data: Sih27Data

    var body: some View {
        let land = data.problemLandscape
        let maxCount = max(1, land.categoryShifts.compactMap(\.toCount).max() ?? 10)

        AurixCard(accentBar: c.accent) {
            Text(land.intro).font(.subheadline).foregroundStyle(c.fg)
            Text(land.corpusNote).font(.caption).foregroundStyle(c.muted)
            HStack(spacing: 8) {
                AurixBadge("\(land.totals.totalReviewed) Total", tone: .blue)
                AurixBadge("\(land.totals.devicePoolTotal) Device Pool", tone: .neutral)
                AurixBadge("\(land.totals.deviceProblems2026) in 2026", tone: .yellow)
                AurixBadge("\(land.totals.answered2026FullOrPart)/38 Covered", tone: .green)
            }
            .padding(.top, 4)
        }

        SectionHeading("2023 -> 2026 Problem Category Shifts")
        ForEach(land.categoryShifts) { m in
            AurixCard {
                HStack {
                    Text(m.label).font(.headline).foregroundStyle(c.fg)
                    Spacer()
                    AurixBadge(m.summary, tone: toneFromString(m.tone))
                }
                if let to = m.toCount {
                    GeometryReader { geo in
                        ZStack(alignment: .leading) {
                            RoundedRectangle(cornerRadius: 4).fill(c.paper3).frame(height: 8)
                            RoundedRectangle(cornerRadius: 4)
                                .fill(barColor(m.tone))
                                .frame(width: geo.size.width * CGFloat(max(0.06, Double(to) / Double(maxCount))), height: 8)
                        }
                    }
                    .frame(height: 8)
                }
                Text(m.detail).font(.caption).foregroundStyle(c.soft)
            }
        }

        SectionHeading("2026 Requirements & Crucial Details")
        AurixCard {
            ForEach(land.shareMetrics2026) { s in
                HStack {
                    Text(s.label).font(.caption.bold()).foregroundStyle(c.fg)
                    Spacer()
                    Text("\(s.ratio) (\(s.pct)%)").font(.system(size: 12, weight: .bold, design: .monospaced)).foregroundStyle(c.blueText)
                }
            }
        }

        ForEach(land.crucialDetails) { d in
            AurixCard {
                HStack {
                    Text(d.title).font(.headline).foregroundStyle(c.fg)
                    Spacer()
                    AurixBadge(d.headlineStat, tone: .blue)
                }
                Text(d.summary).font(.caption).foregroundStyle(c.soft)
                if let boards = d.boards {
                    ForEach(boards) { b in
                        Text("• \(b.name): \(b.count)x (\(b.problems.joined(separator: ", ")))").font(.caption2).foregroundStyle(c.muted)
                    }
                }
            }
        }

        AurixCard(accentBar: c.green) {
            Text("Build Order").font(.headline).foregroundStyle(c.greenText)
            Text(land.buildOrder).font(.subheadline).foregroundStyle(c.fg)
        }
    }

    private func barColor(_ tone: String) -> Color {
        switch tone {
        case "green": c.green
        case "red": c.red
        case "yellow": c.yellow
        default: c.accent
        }
    }

    private func toneFromString(_ tone: String) -> BadgeTone {
        switch tone {
        case "green": .green
        case "red": .red
        case "yellow": .yellow
        default: .blue
        }
    }
}

private struct SihPlatformSection: View {
    @Environment(\.aurix) private var c
    let data: Sih27Data
    @State private var bat = BatteryBudgetInput()

    var body: some View {
        let batRes = Sih27Engine.estimateBatteryDays(bat)

        SectionHeading("Five Rules Every Node Follows")
        ForEach(data.platformRules) { r in
            AurixCard(accentBar: c.accent) {
                Text("\(r.number). \(r.title)").font(.headline).foregroundStyle(c.fg)
                Text(r.body).font(.caption).foregroundStyle(c.soft)
            }
        }

        SectionHeading("Shared Hardware Tiers (0 to 3)")
        ForEach(data.platformTiers) { t in
            AurixCard {
                HStack {
                    Text("Tier \(t.tier): \(t.name)").font(.headline).foregroundStyle(c.fg)
                    Spacer()
                    AurixBadge(t.costLabel, tone: .green)
                }
                Text(t.whatItAdds).font(.caption).foregroundStyle(c.soft)
                Text("Parts: \(t.parts)").font(.caption2).foregroundStyle(c.muted)
            }
        }

        SectionHeading("18650 Battery Duty-Cycle Calculator")
        AurixCard(accentBar: c.yellow) {
            Text("Average: \(String(format: "%.2f", batRes.averageMa)) mA  •  Paper: \(String(format: "%.1f", batRes.paperDays)) days  •  Field (0.5x): \(String(format: "%.1f", batRes.fieldDays)) days")
                .font(.system(size: 13, weight: .bold, design: .monospaced))
                .foregroundStyle(c.yellowText)

            Text("Awake: \(String(format: "%.1f", bat.awakeSec)) s @ \(Int(bat.awakeMa)) mA").font(.caption2).foregroundStyle(c.muted)
            Slider(value: $bat.awakeSec, in: 0.5...20.0, step: 0.5)
            Text("Interval: \(Int(bat.intervalMin)) min • Sleep: \(String(format: "%.1f", bat.sleepMa)) mA").font(.caption2).foregroundStyle(c.muted)
            Slider(value: $bat.intervalMin, in: 1...30, step: 1)
            Text("Cell Capacity: \(Int(bat.capacityMah)) mAh").font(.caption2).foregroundStyle(c.muted)
            Slider(value: $bat.capacityMah, in: 1000...6000, step: 200)
        }

        SectionHeading("Core Node Subsystems & Edge AI Ladder")
        ForEach(data.coreSubsystems) { s in
            AurixCard {
                HStack {
                    Text(s.title).font(.headline).foregroundStyle(c.fg)
                    Spacer()
                    AurixBadge(s.keyBadge, tone: .blue)
                }
                Text(s.summary).font(.caption).foregroundStyle(c.soft)
                ForEach(s.specs, id: \.self) { sp in
                    Text("• \(sp)").font(.caption2).foregroundStyle(c.muted)
                }
                if let w = s.watchout {
                    Text("Watchout: \(w)").font(.caption2.bold()).foregroundStyle(c.yellowText)
                }
            }
        }

        AurixCard(accentBar: c.purple) {
            Text("Edge AI 3-Level Ladder").font(.headline).foregroundStyle(c.fg)
            Text(data.edgeAiTier.intro).font(.caption).foregroundStyle(c.soft)
            ForEach(data.edgeAiTier.levels) { l in
                Text("L\(l.level) \(l.target): \(l.useCases)").font(.caption2).foregroundStyle(c.muted)
            }
            Text(data.edgeAiTier.confidenceRule).font(.caption2.bold()).foregroundStyle(c.greenText)
        }
    }
}

private struct SihIdeasSection: View {
    @Environment(\.aurix) private var c
    let data: Sih27Data
    @State private var filter = SihIdeaFilter()
    @State private var expandedId: String?

    var body: some View {
        let filtered = Sih27Engine.filterIdeas(data.ideas, filter: filter)

        AurixCard {
            Text(data.ideasNotes.coverageSummary).font(.caption).foregroundStyle(c.soft)
            TextField("Filter by idea, 26005, LoRa, pH, wearable...", text: $filter.query).textFieldStyle(.roundedBorder)
            HStack {
                Picker("Tier", selection: $filter.tier) {
                    Text("All Tiers").tag("all")
                    Text("Tier 1").tag("t1")
                    Text("Tiers 1+2").tag("t2")
                    Text("Tier 3").tag("t3")
                    Text("Code").tag("code")
                }
                .pickerStyle(.menu)
                Picker("Owner", selection: $filter.owner) {
                    Text("All Owners").tag("all")
                    Text("ITER Team").tag("iter")
                    Text("GDGoC Labs").tag("gdgoc")
                }
                .pickerStyle(.menu)
            }
        }

        ForEach(filtered) { idea in
            let expanded = expandedId == idea.id
            AurixCard(accentBar: idea.iterBuilds ? c.accent : c.paper3) {
                Button {
                    hapticTap()
                    expandedId = expanded ? nil : idea.id
                } label: {
                    HStack {
                        VStack(alignment: .leading, spacing: 2) {
                            Text("#\(idea.rank) \(idea.name)").font(.headline).foregroundStyle(c.fg)
                            Text(idea.tagline).font(.caption).foregroundStyle(c.muted)
                        }
                        Spacer()
                        AurixBadge(idea.costLabel, tone: .green)
                    }
                }
                .buttonStyle(.plain)

                HStack(spacing: 6) {
                    AurixBadge(idea.bestOdds, tone: idea.bestOdds == "Very likely" ? .green : .blue)
                    AurixBadge("\(idea.buildHours)h", tone: .neutral)
                    if idea.iterBuilds { AurixBadge("ITER Build", tone: .blue) }
                    if idea.gdgocBuilds { AurixBadge("GDGoC Pair", tone: .purple) }
                }

                Text(idea.summary).font(.caption).foregroundStyle(c.soft)

                if expanded {
                    Divider().background(c.line)
                    Text("2026 Problems: \(idea.answersSummary)").font(.caption2.bold()).foregroundStyle(c.blueText)
                    Text("Fits: \(idea.fits)").font(.caption2).foregroundStyle(c.soft)
                    Text("Parts: \(idea.partsAndCost)").font(.caption2).foregroundStyle(c.soft)
                    Text("Demo: \(idea.demo)").font(.caption2).foregroundStyle(c.greenText)
                    Text("Limits: \(idea.limits)").font(.caption2).foregroundStyle(c.yellowText)
                }
            }
        }

        AurixCard(accentBar: c.red) {
            Text("Outside the 8 Ideas (\(data.ideasNotes.outside22.count) of \(data.ideasNotes.outside22.total2026))").font(.headline).foregroundStyle(c.redText)
            Text(data.ideasNotes.outside22.summary).font(.caption).foregroundStyle(c.soft)
            ForEach(data.ideasNotes.outside22.examples) { ex in
                Text("• \(ex.category): \(ex.problems.joined(separator: ", "))").font(.caption2).foregroundStyle(c.muted)
            }
        }
    }
}

private struct SihTeamsSection: View {
    @Environment(\.aurix) private var c
    let data: Sih27Data
    @State private var useFallback = false

    var body: some View {
        let path = useFallback ? data.iterTeam.fallbackPath : data.iterTeam.fullPath

        SectionHeading("ITER Team Allocation & Hours")
        AurixCard(accentBar: c.accent) {
            Toggle("165h Fallback Path (Busy Weeks / Exams)", isOn: $useFallback).font(.caption.bold())
            Text("\(path.totalHours) hours total • \(path.weeklyRate)").font(.headline).foregroundStyle(c.blueText)
            ForEach(path.breakdown) { item in
                HStack {
                    Text(item.item).font(.caption).foregroundStyle(c.soft)
                    Spacer()
                    Text("\(item.hours) h").font(.system(size: 12, weight: .bold, design: .monospaced)).foregroundStyle(c.fg)
                }
            }
        }

        ForEach(data.iterTeam.seats) { seat in
            AurixCard {
                HStack {
                    Text(seat.seat).font(.headline).foregroundStyle(c.fg)
                    Spacer()
                    if let h = seat.hours { AurixBadge("\(h) h", tone: .blue) }
                }
                Text(seat.builds).font(.caption).foregroundStyle(c.soft)
            }
        }

        SectionHeading("12 GDGoC Workshop Teams")
        ForEach(data.gdgocWorkshopPairs) { p in
            AurixCard {
                HStack {
                    Text(p.idea).font(.headline).foregroundStyle(c.fg)
                    Spacer()
                    AurixBadge("+\(p.topUp)", tone: .yellow)
                }
                Text(p.theme).font(.caption.bold()).foregroundStyle(c.blueText)
                Text(p.split).font(.caption2).foregroundStyle(c.soft)
            }
        }

        SectionHeading("Borrow Shelf, Gates & Branch Discipline")
        ForEach(data.chapterOperations) { op in
            AurixCard {
                Text(op.title).font(.headline).foregroundStyle(c.fg)
                Text(op.body).font(.caption).foregroundStyle(c.soft)
            }
        }
    }
}

private struct SihPlaybooksSection: View {
    @Environment(\.aurix) private var c
    let data: Sih27Data

    @State private var checks: [Bool] = Array(repeating: true, count: 7)
    @State private var timerRunning = false
    @State private var elapsedSeconds = 0
    private let ticker = Timer.publish(every: 1, on: .main, in: .common).autoconnect()

    private let augustLabels = [
        "Fits an existing platform idea (or 1 sensor delta)",
        "Sponsor sensor or stand-in arrives within 2 weeks",
        "Bench-measurable pass criteria can be fixed upfront",
        "Fits safe battery / voltage limits",
        "Works offline + SD log first",
        "Alert carries reading + rule + threshold (Why view)",
        "Fits remaining build hours & spare budget",
    ]

    var body: some View {
        let passedCount = checks.filter { $0 }.count
        let score = Sih27Engine.augustProblemScore(checksPassed: passedCount, totalChecks: 7)

        SectionHeading("August Problem Decision Scorer")
        AurixCard(accentBar: score.pct >= 70 ? c.green : c.yellow) {
            Text("\(passedCount)/7 Checks (\(score.pct)%) — \(score.recommendation)")
                .font(.caption.bold())
                .foregroundStyle(score.pct >= 70 ? c.greenText : c.yellowText)
            ForEach(Array(augustLabels.enumerated()), id: \.offset) { idx, lbl in
                Toggle(lbl, isOn: $checks[idx]).font(.caption2)
            }
        }

        let demoWindows: [(step: SihDemoStep, start: Int, end: Int)] = {
            var acc = 0
            return data.playbooks.threeMinuteDemo.map { s in
                let st = acc
                acc += s.seconds
                return (s, st, acc)
            }
        }()

        SectionHeading("3-Minute Demo Rehearsal Timer")
        AurixCard(accentBar: c.accent) {
            let mins = elapsedSeconds / 60
            let secs = elapsedSeconds % 60
            HStack {
                Text(String(format: "%02d:%02d / 03:00", mins, secs))
                    .font(.system(size: 24, weight: .bold, design: .monospaced))
                    .foregroundStyle(elapsedSeconds >= 180 ? c.redText : c.fg)
                Spacer()
                Button(timerRunning ? "Pause" : "Start") {
                    hapticTap()
                    timerRunning.toggle()
                }
                .buttonStyle(.borderedProminent)
                Button("Reset") {
                    timerRunning = false
                    elapsedSeconds = 0
                }
                .buttonStyle(.bordered)
            }

            ForEach(demoWindows, id: \.step.id) { row in
                let isActive = timerRunning && elapsedSeconds >= row.start && elapsedSeconds < row.end
                HStack(alignment: .top) {
                    Text("\(row.step.seconds)s").font(.system(size: 11, weight: .bold, design: .monospaced)).foregroundStyle(isActive ? c.blueText : c.muted)
                    VStack(alignment: .leading) {
                        Text(row.step.label).font(.caption.bold()).foregroundStyle(isActive ? c.fg : c.soft)
                        Text(row.step.action).font(.caption2).foregroundStyle(c.muted)
                    }
                }
                .padding(.vertical, 2)
            }
        }
        .onReceive(ticker) { _ in
            if timerRunning && elapsedSeconds < 180 { elapsedSeconds += 1 }
        }

        AurixCard {
            HStack {
                Text("Test-Log CSV Template").font(.headline).foregroundStyle(c.fg)
                Spacer()
                ShareLink(item: Sih27Engine.testLogCsvTemplate()) {
                    Label("Export CSV", systemImage: "square.and.arrow.up")
                        .font(.caption.bold())
                }
            }
            Text("Cut order: \(data.playbooks.cutInOrder.joined(separator: " -> "))").font(.caption2).foregroundStyle(c.muted)
            Text("Never cut: \(data.playbooks.neverCut.joined(separator: ", "))").font(.caption2.bold()).foregroundStyle(c.greenText)
        }

        SectionHeading("36-Hour Finale Drill & Judge Q&A")
        ForEach(data.playbooks.drill36h) { step in
            AurixCard {
                Text(step.window).font(.caption.bold()).foregroundStyle(c.blueText)
                Text(step.task).font(.caption).foregroundStyle(c.soft)
            }
        }
        ForEach(data.playbooks.judgeQuestions) { q in
            AurixCard {
                Text(q.question).font(.caption.bold()).foregroundStyle(c.fg)
                Text("Answer lives: \(q.answerLocation)").font(.caption2).foregroundStyle(c.greenText)
            }
        }
    }
}

private struct SihBuyingRiskSection: View {
    @Environment(\.aurix) private var c
    public let store: AurixStore
    let data: Sih27Data

    var body: some View {
        let boughtCount = data.stagedPurchasing.filter { store.sihBought[$0.id] == true }.count

        SectionHeading("Staged Procurement Checklist", subtitle: "\(boughtCount)/\(data.stagedPurchasing.count) stages marked bought locally")
        ForEach(data.stagedPurchasing) { st in
            let isBought = store.sihBought[st.id] == true
            AurixCard(accentBar: isBought ? c.green : c.yellow) {
                Toggle(isOn: Binding(
                    get: { isBought },
                    set: { _ in store.toggleSihStageBought(st.id) }
                )) {
                    VStack(alignment: .leading, spacing: 2) {
                        HStack {
                            Text("\(st.by): \(st.buy)").font(.subheadline.bold()).foregroundStyle(c.fg)
                            Spacer()
                            AurixBadge(st.costLabel, tone: isBought ? .green : .neutral)
                        }
                        Text(st.whyThen).font(.caption2).foregroundStyle(c.muted)
                    }
                }
            }
        }

        AurixCard {
            Text(data.buyingNotes.teamTotals).font(.caption.bold()).foregroundStyle(c.soft)
            ForEach(data.buyingNotes.waitBeforeBuying) { w in
                Text("Wait (\(w.item) • \(w.cost)): \(w.trigger)").font(.caption2).foregroundStyle(c.muted)
            }
        }

        SectionHeading("Risk Register & Caveats")
        ForEach(data.riskRegister) { r in
            AurixCard(accentBar: c.red) {
                Text(r.risk).font(.headline).foregroundStyle(c.redText)
                Text("Impact: \(r.impact)").font(.caption2).foregroundStyle(c.soft)
                Text("Fallback: \(r.fallback)").font(.caption2.bold()).foregroundStyle(c.greenText)
            }
        }
        ForEach(data.trustCaveats) { cv in
            AurixCard {
                Text(cv.topic).font(.caption.bold()).foregroundStyle(c.fg)
                Text(cv.note).font(.caption2).foregroundStyle(c.muted)
            }
        }
    }
}
