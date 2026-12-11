import AurixCore
import SwiftUI

public enum HostSection: String, CaseIterable, Identifiable {
    case overview = "Overview"
    case parts = "Parts Desk"
    case attendance = "Attendance"
    case teams = "Teams"
    case doubts = "Doubts"
    case reviews = "Reviews"
    case scoring = "Scoring"
    case report = "Notice & CSV"
    public var id: String { rawValue }
}

public struct HostConsoleView: View {
    @Environment(\.aurix) private var c
    public let store: AurixStore
    public let host: HostRecord

    @State private var section: HostSection = .overview
    @State private var selectedTeamId = ""
    @State private var selectedPartId = "esp32"
    @State private var issueNote = ""
    @State private var attendanceQuery = ""
    @State private var replyText: [String: String] = [:]
    @State private var reviewNote: [String: String] = [:]
    @State private var scoreTeamId = ""
    @State private var marksDraft: [String: Int] = [:]
    @State private var scoreComment = ""
    @State private var annTitle = ""
    @State private var annBody = ""
    @State private var annPinned = false

    public init(store: AurixStore, host: HostRecord) {
        self.store = store
        self.host = host
    }

    private var visibleSections: [HostSection] {
        HostSection.allCases.filter { sec in
            switch sec {
            case .overview: true
            case .parts: PermissionEngine.can(host.level, .issueManage) || PermissionEngine.can(host.level, .stockView)
            case .attendance: PermissionEngine.can(host.level, .attendanceMark)
            case .teams: PermissionEngine.can(host.level, .teamsView)
            case .doubts: PermissionEngine.can(host.level, .doubtsManage)
            case .reviews: PermissionEngine.can(host.level, .submissionsReview)
            case .scoring: PermissionEngine.can(host.level, .scoringManage)
            case .report: PermissionEngine.can(host.level, .reportsView) || PermissionEngine.can(host.level, .announcementsManage) || PermissionEngine.can(host.level, .hostsManage)
            }
        }
    }

    public var body: some View {
        let activeTeamId = selectedTeamId.isEmpty ? (store.state.teams.first?.id ?? "") : selectedTeamId
        let activeScoreTeamId = scoreTeamId.isEmpty ? (store.state.teams.first?.id ?? "") : scoreTeamId

        VStack(spacing: 0) {
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: 6) {
                    ForEach(visibleSections) { sec in
                        Button(sec.rawValue) {
                            hapticTap()
                            section = sec
                        }
                        .font(.caption.bold())
                        .padding(.horizontal, 12)
                        .padding(.vertical, 7)
                        .background(section == sec ? c.accent : c.paper2)
                        .foregroundStyle(section == sec ? .white : c.soft)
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
                    switch section {
                    case .overview:
                        overviewSection
                    case .parts:
                        partsDeskSection(activeTeamId: activeTeamId)
                    case .attendance:
                        attendanceSection
                    case .teams:
                        teamsSection
                    case .doubts:
                        doubtsSection
                    case .reviews:
                        reviewsSection
                    case .scoring:
                        scoringSection(activeScoreTeamId: activeScoreTeamId)
                    case .report:
                        reportSection
                    }
                }
                .padding(16)
            }
        }
        .background(c.paper.ignoresSafeArea())
    }

    @ViewBuilder
    private var overviewSection: some View {
        SectionHeading("Organiser Console • \(host.level.label)", subtitle: host.level.help)
        let openDoubts = store.state.doubts.filter { !$0.resolved }.count
        let pendingSubs = store.state.submissions.filter { $0.status == "pending" }.count

        HStack(spacing: 10) {
            AurixCard(accentBar: c.accent) {
                Text("Teams").font(.caption).foregroundStyle(c.muted)
                Text("\(store.state.teams.count)").font(.title2.bold()).foregroundStyle(c.fg)
            }
            AurixCard(accentBar: c.green) {
                Text("Members").font(.caption).foregroundStyle(c.muted)
                Text("\(store.state.members.count)").font(.title2.bold()).foregroundStyle(c.greenText)
            }
        }
        HStack(spacing: 10) {
            AurixCard(accentBar: c.yellow) {
                Text("Open Doubts").font(.caption).foregroundStyle(c.muted)
                Text("\(openDoubts)").font(.title2.bold()).foregroundStyle(c.yellowText)
            }
            AurixCard(accentBar: c.purple) {
                Text("Pending Reviews").font(.caption).foregroundStyle(c.muted)
                Text("\(pendingSubs)").font(.title2.bold()).foregroundStyle(c.fg)
            }
        }

        if PermissionEngine.can(host.level, .tracksManage) {
            AurixCard {
                Text("Track Self-Selection Mode").font(.headline).foregroundStyle(c.fg)
                Picker("Track Mode", selection: Binding(
                    get: { store.state.trackPickMode },
                    set: { store.setTrackPickMode($0) }
                )) {
                    Text("Closed").tag("closed")
                    Text("Open").tag("open")
                    Text("Locked").tag("locked")
                }
                .pickerStyle(.segmented)
            }
        }

        SectionHeading("Recent Activity")
        AurixCard {
            ForEach(Array(store.state.activity.prefix(12).enumerated()), id: \.offset) { _, line in
                Text("• \(line)").font(.caption).foregroundStyle(c.soft)
            }
        }
    }

    @ViewBuilder
    private func partsDeskSection(activeTeamId: String) -> some View {
        SectionHeading("Hardware Issue & Return Desk")
        if PermissionEngine.can(host.level, .issueManage) {
            AurixCard(accentBar: c.accent) {
                Picker("Team", selection: $selectedTeamId) {
                    ForEach(store.state.teams) { t in
                        Text(t.name).tag(t.id)
                    }
                }
                .pickerStyle(.menu)

                Picker("Part", selection: $selectedPartId) {
                    ForEach(Array(store.state.stock.keys.sorted()), id: \.self) { pid in
                        let qty = store.state.stock[pid] ?? 0
                        Text("\(store.content.partShort[pid] ?? pid) (\(qty) in stock)").tag(pid)
                    }
                }
                .pickerStyle(.menu)

                TextField("Desk note (optional)", text: $issueNote).textFieldStyle(.roundedBorder)

                HStack {
                    Button("-1 Return") {
                        store.issueOrReturnPart(teamId: activeTeamId, partId: selectedPartId, delta: -1, note: issueNote, actorName: host.name)
                        issueNote = ""
                    }.buttonStyle(.bordered)
                    Button("+1 Issue") {
                        store.issueOrReturnPart(teamId: activeTeamId, partId: selectedPartId, delta: 1, note: issueNote, actorName: host.name)
                        issueNote = ""
                    }.buttonStyle(.borderedProminent)
                    Button("+5 Kit") {
                        store.issueOrReturnPart(teamId: activeTeamId, partId: selectedPartId, delta: 5, note: issueNote, actorName: host.name)
                        issueNote = ""
                    }.buttonStyle(.bordered)
                }
            }
        }

        SectionHeading("Lab Stock Inventory")
        ForEach(Array(store.state.stock.keys.sorted()), id: \.self) { pid in
            AurixCard {
                HStack {
                    Text(store.content.partNames[pid] ?? pid).font(.subheadline.bold()).foregroundStyle(c.fg)
                    Spacer()
                    AurixBadge("\(store.state.stock[pid] ?? 0) left", tone: (store.state.stock[pid] ?? 0) < 3 ? .red : .green)
                }
            }
        }

        SectionHeading("Recent Ledger")
        ForEach(store.state.ledger.prefix(12)) { entry in
            AurixCard {
                HStack {
                    Text("\(entry.teamName) • \(entry.partId)").font(.caption.bold()).foregroundStyle(c.fg)
                    Spacer()
                    AurixBadge(entry.delta > 0 ? "+\(entry.delta)" : "\(entry.delta)", tone: entry.delta > 0 ? .blue : .green)
                }
                Text("\(entry.note) — by \(entry.actorName)").font(.caption2).foregroundStyle(c.muted)
            }
        }
    }

    @ViewBuilder
    private var attendanceSection: some View {
        let q = attendanceQuery.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        let filtered = store.state.members.filter {
            q.isEmpty || $0.name.lowercased().contains(q) || $0.regNo.lowercased().contains(q)
        }
        SectionHeading("Session Attendance Check-In")
        TextField("Search name or reg no...", text: $attendanceQuery).textFieldStyle(.roundedBorder)
        ForEach(filtered) { m in
            AurixCard {
                HStack {
                    VStack(alignment: .leading, spacing: 2) {
                        Text(m.name).font(.headline).foregroundStyle(c.fg)
                        Text("\(m.regNo) • \(m.branch) • Present: \(m.presentCount) (Streak \(m.streak))").font(.caption).foregroundStyle(c.muted)
                    }
                    Spacer()
                    Button("+1 Check In") {
                        hapticTap()
                        store.toggleAttendance(memberEmail: m.email)
                    }
                    .buttonStyle(.borderedProminent)
                }
            }
        }
    }

    @ViewBuilder
    private var teamsSection: some View {
        SectionHeading("Registered Teams (\(store.state.teams.count))")
        ForEach(store.state.teams) { t in
            AurixCard(accentBar: c.accent) {
                HStack {
                    Text(t.name).font(.headline).foregroundStyle(c.fg)
                    Spacer()
                    AurixBadge("Track \(t.trackId ?? 0)", tone: t.trackId != nil ? .blue : .yellow)
                }
                Text("Code: \(t.code) • \(t.memberEmails.count) members • \(t.heldParts.values.reduce(0, +)) kit pcs")
                    .font(.caption).foregroundStyle(c.muted)
            }
        }
    }

    @ViewBuilder
    private var doubtsSection: some View {
        SectionHeading("Doubt Queue (\(store.state.doubts.count))")
        ForEach(store.state.doubts) { d in
            AurixCard(accentBar: d.resolved ? c.green : c.yellow) {
                HStack {
                    Text(d.title).font(.headline).foregroundStyle(c.fg)
                    Spacer()
                    AurixBadge(d.resolved ? "Resolved" : "Open", tone: d.resolved ? .green : .yellow)
                }
                Text("\(d.teamName) • \(d.authorName)").font(.caption).foregroundStyle(c.muted)
                Text(d.body).font(.caption).foregroundStyle(c.soft)
                TextField("Mentor reply...", text: Binding(
                    get: { replyText[d.id] ?? (d.reply ?? "") },
                    set: { replyText[d.id] = $0 }
                )).textFieldStyle(.roundedBorder)
                HStack {
                    Button("Save & Resolve") {
                        store.replyDoubt(doubtId: d.id, reply: replyText[d.id] ?? (d.reply ?? ""), resolve: true, actorName: host.name)
                    }.buttonStyle(.borderedProminent)
                    Button("Save Open") {
                        store.replyDoubt(doubtId: d.id, reply: replyText[d.id] ?? (d.reply ?? ""), resolve: false, actorName: host.name)
                    }.buttonStyle(.bordered)
                }
            }
        }
    }

    @ViewBuilder
    private var reviewsSection: some View {
        SectionHeading("Milestone Submissions (\(store.state.submissions.count))")
        ForEach(store.state.submissions) { sub in
            AurixCard(accentBar: sub.status == "approved" ? c.green : c.yellow) {
                HStack {
                    Text("\(sub.teamName) • \(sub.milestoneId.uppercased())").font(.headline).foregroundStyle(c.fg)
                    Spacer()
                    AurixBadge(sub.status.uppercased(), tone: sub.status == "approved" ? .green : (sub.status == "changes" ? .red : .yellow))
                }
                ForEach(Array(sub.links.keys.sorted()), id: \.self) { k in
                    Text("\(k): \(sub.links[k] ?? "")").font(.caption2).foregroundStyle(c.blueText)
                }
                TextField("Reviewer feedback", text: Binding(
                    get: { reviewNote[sub.id] ?? (sub.reviewerNote ?? "") },
                    set: { reviewNote[sub.id] = $0 }
                )).textFieldStyle(.roundedBorder)
                HStack {
                    Button("Approve") {
                        store.reviewSubmission(subId: sub.id, status: "approved", note: reviewNote[sub.id] ?? "")
                    }.buttonStyle(.borderedProminent)
                    Button("Request Changes") {
                        store.reviewSubmission(subId: sub.id, status: "changes", note: reviewNote[sub.id] ?? "")
                    }.buttonStyle(.bordered)
                }
            }
        }
    }

    @ViewBuilder
    private func scoringSection(activeScoreTeamId: String) -> some View {
        let teamName = store.state.teams.first(where: { $0.id == activeScoreTeamId })?.name ?? "Team"
        let total = marksDraft.values.reduce(0, +)

        SectionHeading("Rubric Scoring (/\(store.content.rubric.total))")
        AurixCard(accentBar: c.accent) {
            Picker("Team to Score", selection: $scoreTeamId) {
                ForEach(store.state.teams) { t in Text(t.name).tag(t.id) }
            }
            .pickerStyle(.menu)
            .onChange(of: scoreTeamId) { _, newId in
                if let sc = store.state.scores.first(where: { $0.teamId == newId }) {
                    marksDraft = sc.teamMarks
                    scoreComment = sc.comment
                } else {
                    marksDraft = [:]
                    scoreComment = ""
                }
            }

            ForEach(store.content.rubric.team) { item in
                let val = marksDraft[item.key] ?? 0
                VStack(alignment: .leading, spacing: 2) {
                    HStack {
                        Text(item.label).font(.caption.bold()).foregroundStyle(c.fg)
                        Spacer()
                        Text("\(val) / \(item.max)").font(.system(size: 12, weight: .bold, design: .monospaced)).foregroundStyle(c.blueText)
                    }
                    Stepper("", value: Binding(
                        get: { marksDraft[item.key] ?? 0 },
                        set: { marksDraft[item.key] = min(item.max, max(0, $0)) }
                    ), in: 0...item.max)
                    .labelsHidden()
                }
                .padding(.vertical, 2)
            }

            TextField("Judge comment", text: $scoreComment).textFieldStyle(.roundedBorder)
            HStack {
                Text("Team Score: \(total)").font(.headline).foregroundStyle(c.greenText)
                Spacer()
                Button("Save Score") {
                    store.saveTeamScore(teamId: activeScoreTeamId, teamName: teamName, marks: marksDraft, comment: scoreComment)
                }
                .buttonStyle(.borderedProminent)
            }
        }
    }

    @ViewBuilder
    private var reportSection: some View {
        let csv = store.exportCsvReport()
        if PermissionEngine.can(host.level, .announcementsManage) {
            SectionHeading("Post Event Announcement")
            AurixCard {
                TextField("Announcement title", text: $annTitle).textFieldStyle(.roundedBorder)
                TextField("Message body", text: $annBody, axis: .vertical).textFieldStyle(.roundedBorder)
                Toggle("Pin to top", isOn: $annPinned).font(.caption)
                Button("Publish Announcement") {
                    store.postAnnouncement(title: annTitle, body: annBody, author: host.name, pinned: annPinned)
                    annTitle = ""; annBody = ""
                }
                .buttonStyle(.borderedProminent)
                .disabled(annTitle.isEmpty || annBody.isEmpty)
            }
        }

        SectionHeading("Export CSV & Lab Controls")
        AurixCard {
            HStack {
                Text("Team Results CSV").font(.headline).foregroundStyle(c.fg)
                Spacer()
                ShareLink(item: csv) {
                    Label("Export CSV", systemImage: "square.and.arrow.up")
                        .font(.caption.bold())
                }
            }
            Text(csv)
                .font(.system(size: 10, design: .monospaced))
                .foregroundStyle(c.soft)
                .padding(8)
                .background(c.paper)
                .clipShape(RoundedRectangle(cornerRadius: 8))

            if PermissionEngine.can(host.level, .hostsManage) {
                Button("Reset Offline Demo Dataset", role: .destructive) {
                    store.resetDemoData()
                }
                .buttonStyle(.bordered)
                .padding(.top, 6)
            }
        }
    }
}

