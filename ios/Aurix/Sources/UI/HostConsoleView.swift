import AurixCore
import SwiftUI

public enum HostSection: String, CaseIterable, Identifiable {
    case overview = "Overview"
    case desk = "Desk & Stock"
    case attendance = "Attend"
    case submissions = "Subs"
    case doubts = "Doubts"
    case scoring = "Score"
    case teams = "Teams & CSV"
    case tracks = "Tracks"
    case announcements = "Notices"
    case hosts = "Hosts"
    case settings = "Settings"
    case reports = "Reports"
    case activity = "Activity"
    public var id: String { rawValue }
}

public struct HostConsoleView: View {
    @Environment(\.aurix) private var c
    public let store: AurixStore
    public let host: HostRecord

    @State private var section: HostSection = .overview
    @State private var selectedSession = 1
    @State private var selectedTeamId = ""
    @State private var selectedPartId = "esp32"
    @State private var qty = 1
    @State private var returnCondition = "return"
    @State private var deskNote = ""
    @State private var deskTab = "handout"

    @State private var subFilter = "all"
    @State private var reviewNote = ""
    @State private var doubtFilter = "all"
    @State private var replyText = ""

    @State private var scoreTeamId = ""
    @State private var markM1 = 6
    @State private var markM2 = 5
    @State private var markM3 = 6
    @State private var markProto = 28
    @State private var markDoc = 15
    @State private var vivaInputs: [String: Int] = [:]
    @State private var scoreComment = ""

    @State private var noticeTitle = ""
    @State private var noticeBody = ""
    @State private var noticePinned = false
    @State private var noticeTrackId: Int? = nil
    @State private var banner: String?

    public init(store: AurixStore, host: HostRecord) {
        self.store = store
        self.host = host
    }

    public var body: some View {
        let visibleSections = HostSection.allCases.filter { s in
            switch s {
            case .overview: true
            case .desk: PermissionEngine.can(host.level, .issueManage) || PermissionEngine.can(host.level, .stockView)
            case .attendance: PermissionEngine.can(host.level, .attendanceMark)
            case .submissions: PermissionEngine.can(host.level, .submissionsReview)
            case .doubts: PermissionEngine.can(host.level, .doubtsManage)
            case .scoring: PermissionEngine.can(host.level, .scoringManage)
            case .teams: PermissionEngine.can(host.level, .teamsView) || PermissionEngine.can(host.level, .teamsManage)
            case .tracks: PermissionEngine.can(host.level, .tracksManage)
            case .announcements: PermissionEngine.can(host.level, .announcementsManage)
            case .hosts: PermissionEngine.can(host.level, .hostsManage)
            case .settings: PermissionEngine.can(host.level, .hostsManage)
            case .reports: PermissionEngine.can(host.level, .reportsView)
            case .activity: PermissionEngine.can(host.level, .activityView)
            }
        }

        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 8) {
                        ForEach(visibleSections) { sec in
                            Button(sec.rawValue) { section = sec }
                                .font(.caption.weight(.bold))
                                .padding(.horizontal, 12).padding(.vertical, 8)
                                .foregroundStyle(section == sec ? .white : c.soft)
                                .background(section == sec ? c.blue : c.surfaceElevated, in: Capsule())
                                .buttonStyle(.plain)
                        }
                    }
                }

                if let banner {
                    Text(banner).font(.caption.bold()).foregroundStyle(c.accent)
                }

                switch section {
                case .overview: overviewSection
                case .desk: deskSection
                case .attendance: attendanceSection
                case .submissions: submissionsSection
                case .doubts: doubtsSection
                case .scoring: scoringSection
                case .teams: HostTeamsAndRosterSection(store: store, host: host)
                case .tracks: HostGovernanceSections(store: store, host: host, mode: "tracks")
                case .announcements: announcementsSection
                case .hosts: HostGovernanceSections(store: store, host: host, mode: "hosts")
                case .settings: HostGovernanceSections(store: store, host: host, mode: "settings")
                case .reports: HostGovernanceSections(store: store, host: host, mode: "reports")
                case .activity: HostGovernanceSections(store: store, host: host, mode: "activity")
                }
            }
            .padding(16)
        }
        .background(c.bg)
        .navigationTitle("Host Console")
        .onAppear {
            if selectedTeamId.isEmpty { selectedTeamId = store.state.teams.first?.id ?? "" }
            if scoreTeamId.isEmpty, let first = store.state.teams.first {
                scoreTeamId = first.id
                loadScoreDraft(teamId: first.id)
            }
        }
    }

    private var overviewSection: some View {
        let openDoubts = store.state.doubts.filter { !$0.resolved }.count
        let pendingSubs = store.state.submissions.filter { $0.status == "pending" }.count
        let pendingSwaps = store.state.swaps.filter { $0.status == "pending" }.count
        return VStack(alignment: .leading, spacing: 12) {
            AurixCard {
                Text("\(host.name) • \(host.level.label)").font(.headline)
                Text(host.level.help).font(.caption).foregroundStyle(c.muted)
                LazyVGrid(columns: [GridItem(.flexible()), GridItem(.flexible())], spacing: 8) {
                    kpiBtn("Open Doubts", "\(openDoubts)", .doubts)
                    kpiBtn("Pending Subs", "\(pendingSubs)", .submissions)
                    kpiBtn("Pending Swaps", "\(pendingSwaps)", .teams)
                    kpiBtn("Teams", "\(store.state.teams.count)", .teams)
                }
            }
            AurixCard {
                Text("Recent Activity").font(.headline)
                ForEach(Array(store.state.activity.prefix(8).enumerated()), id: \.offset) { _, line in
                    Text("• \(line)").font(.caption2).foregroundStyle(c.soft)
                }
            }
        }
    }

    private func kpiBtn(_ title: String, _ value: String, _ target: HostSection) -> some View {
        Button { section = target } label: {
            VStack(spacing: 2) {
                Text(value).font(.title2.bold().monospacedDigit()).foregroundStyle(c.accent)
                Text(title).font(.caption2).foregroundStyle(c.muted)
            }
            .frame(maxWidth: .infinity)
            .padding(10)
            .background(c.surfaceElevated, in: RoundedRectangle(cornerRadius: 10))
        }
        .buttonStyle(.plain)
    }

    private var deskSection: some View {
        let team = store.state.teams.first { $0.id == selectedTeamId }
        let kitLines = team.map { store.kitLinesForTeam($0) } ?? []
        return VStack(alignment: .leading, spacing: 12) {
            Picker("Desk Tab", selection: $deskTab) {
                Text("Handout & Return").tag("handout")
                Text("Lab Stock").tag("stock")
                Text("Ledger Log").tag("log")
            }
            .pickerStyle(.segmented)

            if deskTab == "handout" {
                AurixCard {
                    Picker("Team", selection: $selectedTeamId) {
                        ForEach(store.state.teams) { t in Text(t.name).tag(t.id) }
                    }
                    if let team {
                        HStack {
                            Button("Issue Full Missing Kit") {
                                banner = store.issueFullKit(teamId: team.id, actorName: host.name)
                            }
                            .buttonStyle(.borderedProminent)
                            Button("Return All", role: .destructive) {
                                banner = store.returnAllForTeam(teamId: team.id, actorName: host.name)
                            }
                            .buttonStyle(.bordered)
                        }
                        .font(.caption2.bold())

                        ForEach(kitLines) { line in
                            HStack {
                                Text(line.name).font(.caption)
                                Spacer()
                                Text("\(line.held)/\(line.required)").font(.caption.bold())
                                    .foregroundStyle(line.held >= line.required ? c.green : c.yellow)
                            }
                        }

                        Divider()
                        Picker("Part", selection: $selectedPartId) {
                            ForEach(store.content.parts) { p in Text(p.name).tag(p.id) }
                        }
                        Stepper("Qty: \(qty)", value: $qty, in: 1...10)
                        Picker("Action", selection: $returnCondition) {
                            Text("Issue (+)").tag("issue")
                            Text("Return Good (-)").tag("return")
                            Text("Damaged Write-Off").tag("damaged")
                            Text("Lost Write-Off").tag("lost")
                        }
                        .pickerStyle(.segmented)
                        TextField("Note...", text: $deskNote).textFieldStyle(.roundedBorder)
                        Button("Apply Transaction") {
                            if returnCondition == "issue" {
                                store.issueOrReturnPart(teamId: team.id, partId: selectedPartId, delta: qty, note: deskNote.isEmpty ? "Desk issue" : deskNote, actorName: host.name)
                                banner = "Issued \(qty)x \(selectedPartId)."
                            } else {
                                banner = store.returnPartWithCondition(teamId: team.id, partId: selectedPartId, qty: qty, condition: returnCondition, note: deskNote, actorName: host.name) ?? "Recorded return/write-off."
                            }
                            deskNote = ""
                        }
                        .buttonStyle(.borderedProminent)
                    }
                }
            } else if deskTab == "stock" {
                AurixCard {
                    ForEach(store.state.stock.keys.sorted(), id: \.self) { pid in
                        let tot = store.state.stock[pid] ?? 0
                        let avail = store.availableStock(partId: pid)
                        let wo = store.state.stockWrittenOff[pid] ?? 0
                        HStack {
                            Text(store.content.partShort[pid] ?? pid).font(.caption.bold())
                            Spacer()
                            Text("Avail \(avail)/\(tot) • WriteOff \(wo)").font(.caption2).foregroundStyle(c.muted)
                        }
                    }
                }
            } else {
                AurixCard {
                    ForEach(store.state.ledger.prefix(40)) { l in
                        Text("\(l.teamName): \(l.delta > 0 ? "+" : "")\(l.delta) \(l.partId) — \(l.note) (\(l.actorName))")
                            .font(.caption2).foregroundStyle(c.soft)
                    }
                }
            }
        }
    }

    private var attendanceSection: some View {
        VStack(alignment: .leading, spacing: 12) {
            AurixCard {
                Picker("Session", selection: $selectedSession) {
                    ForEach(store.content.sessions) { s in
                        Text("S\(s.n): \(s.title)").tag(s.n)
                    }
                }
                HStack {
                    Button("Mark Team Present") {
                        let count = store.markTeamAttendanceSession(session: selectedSession, teamId: selectedTeamId, status: .present, onlyUnmarked: true, actorEmail: host.email, actorName: host.name)
                        banner = "Marked \(count) members present."
                    }
                    .buttonStyle(.borderedProminent)
                    Picker("Team", selection: $selectedTeamId) {
                        ForEach(store.state.teams) { t in Text(t.name).tag(t.id) }
                    }
                }
            }
            ForEach(store.state.members) { m in
                let rec = store.state.attendance.first { $0.session == selectedSession && $0.email.lowercased() == m.email.lowercased() }
                AurixCard {
                    HStack {
                        VStack(alignment: .leading) {
                            Text(m.name).font(.caption.weight(.bold))
                            Text(m.teamId ?? "No team").font(.caption2).foregroundStyle(c.muted)
                        }
                        Spacer()
                        HStack(spacing: 4) {
                            ForEach(AttendanceStatus.allCases, id: \.self) { st in
                                Button(String(st.label.prefix(1))) {
                                    store.markAttendanceSession(session: selectedSession, email: m.email, status: st, actorEmail: host.email, actorName: host.name)
                                }
                                .font(.caption2.bold())
                                .padding(6)
                                .background(rec?.status == st ? c.green : c.surfaceElevated, in: Circle())
                                .foregroundStyle(rec?.status == st ? .white : c.text)
                            }
                            if rec != nil {
                                Button("Undo") {
                                    store.markAttendanceSession(session: selectedSession, email: m.email, status: nil, actorEmail: host.email, actorName: host.name)
                                }
                                .font(.caption2).foregroundStyle(c.red)
                            }
                        }
                    }
                }
            }
        }
    }

    private var submissionsSection: some View {
        let list = store.state.submissions.filter { subFilter == "all" || $0.status == subFilter }
        return VStack(alignment: .leading, spacing: 12) {
            Picker("Filter", selection: $subFilter) {
                Text("All").tag("all"); Text("Pending").tag("pending")
                Text("Approved").tag("approved"); Text("Changes").tag("changes")
            }
            .pickerStyle(.segmented)
            ForEach(list) { s in
                AurixCard {
                    HStack {
                        Text("\(s.teamName) • \(s.milestoneId.uppercased())").font(.headline)
                        Spacer()
                        AurixPill(text: s.status.uppercased(), tint: s.status == "approved" ? c.green : (s.status == "changes" ? c.red : c.yellow))
                    }
                    TextField("Reviewer note...", text: $reviewNote).textFieldStyle(.roundedBorder)
                    HStack {
                        Button("Approve") { store.reviewSubmission(subId: s.id, status: "approved", note: reviewNote) }
                            .buttonStyle(.borderedProminent)
                        Button("Request Changes") { store.reviewSubmission(subId: s.id, status: "changes", note: reviewNote) }
                            .buttonStyle(.bordered).tint(.red)
                        if s.status == "approved" {
                            Button("Reopen") { store.reopenSubmission(subId: s.id) }.buttonStyle(.bordered)
                        }
                    }
                }
            }
        }
    }

    private var doubtsSection: some View {
        let list = store.state.doubts.filter { doubtFilter == "all" || ($doubtFilter.wrappedValue == "open" ? !$0.resolved : $0.resolved) }
        return VStack(alignment: .leading, spacing: 12) {
            Picker("Filter", selection: $doubtFilter) {
                Text("All").tag("all"); Text("Open").tag("open"); Text("Resolved").tag("resolved")
            }
            .pickerStyle(.segmented)
            ForEach(list) { d in
                AurixCard {
                    HStack {
                        Text("\(d.title) (\(d.teamName))").font(.headline)
                        Spacer()
                        AurixPill(text: d.isPublic ? "Public" : d.status.uppercased(), tint: d.resolved ? c.green : c.yellow)
                    }
                    Text(d.body).font(.caption).foregroundStyle(c.soft)
                    TextField("Mentor reply...", text: $replyText).textFieldStyle(.roundedBorder)
                    HStack {
                        Button("Reply") {
                            _ = store.appendDoubtReply(doubtId: d.id, by: host.email, byName: host.name, side: "host", text: replyText)
                            replyText = ""
                        }
                        .buttonStyle(.borderedProminent)
                        Button(d.isPublic ? "Make Private" : "Share Publicly") {
                            banner = store.setDoubtPublicExtended(doubtId: d.id, isPublic: !d.isPublic) ?? "Updated visibility."
                        }
                        .buttonStyle(.bordered)
                    }
                }
            }
        }
    }

    private func loadScoreDraft(teamId: String) {
        let sc = store.state.scores.first { $0.teamId == teamId }
        markM1 = sc?.teamMarks["m1"] ?? 6
        markM2 = sc?.teamMarks["m2"] ?? 5
        markM3 = sc?.teamMarks["m3"] ?? 6
        markProto = sc?.teamMarks["prototype"] ?? 28
        markDoc = sc?.teamMarks["documentation"] ?? 15
        vivaInputs = sc?.vivaMarks ?? [:]
        scoreComment = sc?.comment ?? ""
    }

    private var scoringSection: some View {
        let team = store.state.teams.first { $0.id == scoreTeamId }
        let teamMembers = team.map { t in store.state.members.filter { t.memberEmails.contains($0.email) } } ?? []
        return VStack(alignment: .leading, spacing: 12) {
            AurixCard {
                Picker("Team", selection: $scoreTeamId) {
                    ForEach(store.state.teams) { t in Text(t.name).tag(t.id) }
                }
                .onChange(of: scoreTeamId) { _, newId in loadScoreDraft(teamId: newId) }

                Stepper("M1 (0..10): \(markM1)", value: $markM1, in: 0...10)
                Stepper("M2 (0..10): \(markM2)", value: $markM2, in: 0...10)
                Stepper("M3 (0..10): \(markM3)", value: $markM3, in: 0...10)
                Stepper("Prototype (0..35): \(markProto)", value: $markProto, in: 0...35)
                Stepper("Docs (0..15): \(markDoc)", value: $markDoc, in: 0...15)

                Divider()
                Text("Individual Viva (/20)").font(.caption.bold())
                ForEach(teamMembers) { m in
                    Stepper("\(m.name): \(vivaInputs[m.email] ?? 15) / 20", value: Binding(
                        get: { vivaInputs[m.email] ?? 15 },
                        set: { vivaInputs[m.email] = $0 }
                    ), in: 0...20)
                }

                TextField("Judge comment", text: $scoreComment).textFieldStyle(.roundedBorder)
                if let team {
                    Button("Save Rubric (/80) + Viva (/20)") {
                        store.saveFullTeamScore(
                            teamId: team.id,
                            teamName: team.name,
                            teamMarks: ["m1": markM1, "m2": markM2, "m3": markM3, "prototype": markProto, "documentation": markDoc],
                            vivaMarks: vivaInputs,
                            comment: scoreComment
                        )
                        banner = "Saved scores for \(team.name)."
                    }
                    .buttonStyle(.borderedProminent)
                }
            }
        }
    }

    private var announcementsSection: some View {
        VStack(alignment: .leading, spacing: 12) {
            AurixCard {
                Text("Post Announcement").font(.headline)
                TextField("Title", text: $noticeTitle).textFieldStyle(.roundedBorder)
                TextEditor(text: $noticeBody).frame(height: 70).overlay(RoundedRectangle(cornerRadius: 8).stroke(c.border))
                Picker("Target Audience", selection: $noticeTrackId) {
                    Text("Everyone (Global)").tag(Optional<Int>.none)
                    ForEach(store.content.tracks) { t in Text("Track \(t.id): \(t.name)").tag(Optional(t.id)) }
                }
                Toggle("Pin to Home (max 5)", isOn: $noticePinned)
                Button("Publish Notice") {
                    if let e = store.postAnnouncementFull(title: noticeTitle, body: noticeBody, author: host.name, pinned: noticePinned, trackId: noticeTrackId) {
                        banner = e
                    } else {
                        noticeTitle = ""; noticeBody = ""; banner = "Announcement published."
                    }
                }
                .buttonStyle(.borderedProminent)
            }
            ForEach(store.state.announcements) { n in
                AurixCard {
                    HStack {
                        Text(n.title).font(.caption.weight(.bold))
                        Spacer()
                        Button(n.pinned ? "Unpin" : "Pin") { banner = store.togglePinAnnouncement(id: n.id) }.font(.caption2.bold())
                        Button("Delete") { store.deleteAnnouncement(id: n.id) }.font(.caption2).foregroundStyle(c.red)
                    }
                    Text(n.body).font(.caption2).foregroundStyle(c.soft)
                }
            }
        }
    }
}
