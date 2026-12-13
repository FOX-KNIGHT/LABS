import AurixCore
import SwiftUI
import UIKit

// MARK: - Member Home
public struct MemberHomeView: View {
    @Environment(\.aurix) private var c
    public let store: AurixStore
    public let member: MemberRecord
    public let team: TeamRecord?
    public let onNavigate: (String) -> Void
    public var onOpenPart: ((String) -> Void)?

    public init(store: AurixStore, member: MemberRecord, team: TeamRecord?, onNavigate: @escaping (String) -> Void, onOpenPart: ((String) -> Void)? = nil) {
        self.store = store
        self.member = member
        self.team = team
        self.onNavigate = onNavigate
        self.onOpenPart = onOpenPart
    }

    public var body: some View {
        let track = team?.trackId.flatMap { tid in store.content.tracks.first { $0.id == tid } }
        let att = store.state.attendance.filter { $0.email.lowercased() == member.email.lowercased() }
        let attSum = AttendanceEngine.summarize(att)
        let badges = BadgesEngine.evaluate(member: member, team: team, state: store.state, content: store.content)
        let earnedCount = badges.filter(\.earned).count
        let kitLines = team.map { store.kitLinesForTeam($0) } ?? []
        let kitReady = kitLines.filter { $0.held >= $0.required }.count
        let notices = store.state.announcements
            .filter { $0.trackId == nil || $0.trackId == team?.trackId }
            .sorted { ($0.pinned ? 0 : 1, $1.createdAtIso) < ($1.pinned ? 0 : 1, $0.createdAtIso) }

        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                if store.state.eventPaused {
                    AurixCard {
                        HStack {
                            Image(systemName: "moon.stars.fill").foregroundStyle(c.yellow)
                            Text("Workshop is in resting mode between live sessions — read-only study materials remain open.").font(.caption).foregroundStyle(c.yellow)
                        }
                    }
                }

                AurixCard {
                    HStack {
                        VStack(alignment: .leading, spacing: 2) {
                            Text("Welcome back, \(member.name)").font(.title3.weight(.bold))
                            Text("\(team?.name ?? "No team") • \(track?.name ?? "No track picked yet")")
                                .font(.caption).foregroundStyle(c.muted)
                        }
                        Spacer()
                        if let pct = attSum.percent {
                            AurixPill(text: "\(pct)% Att.", tint: pct >= 75 ? c.green : c.yellow)
                        }
                    }
                    HStack(spacing: 8) {
                        Button("Open 3D Bench") { onNavigate("bench") }.buttonStyle(.borderedProminent)
                        Button(team?.trackId == nil ? "Pick Track ->" : "Submissions") {
                            onNavigate(team?.trackId == nil ? "team" : "submit")
                        }
                        .buttonStyle(.bordered)
                    }
                }

                AurixCard {
                    Text("This Week & Next Action").font(.headline)
                    if team?.trackId == nil {
                        Text("Next step: choose one of the 6 tracks in Team & Track Roster so you can collect your kit and unlock your 4-week path.")
                            .font(.caption).foregroundStyle(c.yellow)
                    } else if let openMs = store.content.milestones.first(where: { store.state.milestoneOpen[$0.id] == true }) {
                        Text("Active window: \(openMs.code) — \(openMs.title) (due \(store.state.milestoneDue[openMs.id] ?? "TBD")).")
                            .font(.caption).foregroundStyle(c.soft)
                    }
                    HStack(spacing: 8) {
                        statTile("Badges", "\(earnedCount)/\(badges.count)")
                        statTile("Kit lines", kitLines.isEmpty ? "—" : "\(kitReady)/\(kitLines.count)")
                        statTile("Attendance", attSum.percent.map { "\($0)%" } ?? "—")
                    }
                }

                if !kitLines.isEmpty {
                    AurixCard {
                        Text("Team Kit Readiness").font(.headline)
                        ScrollView(.horizontal, showsIndicators: false) {
                            HStack(spacing: 8) {
                                ForEach(kitLines) { line in
                                    Button {
                                        onOpenPart?(line.partId)
                                    } label: {
                                        VStack(alignment: .leading, spacing: 2) {
                                            Text(store.content.partShort[line.partId] ?? line.name).font(.caption2.weight(.bold))
                                            Text("\(line.held)/\(line.required)").font(.caption2.monospacedDigit())
                                                .foregroundStyle(line.held >= line.required ? c.green : c.yellow)
                                        }
                                        .padding(8)
                                        .background(c.surfaceElevated, in: RoundedRectangle(cornerRadius: 8))
                                    }
                                    .buttonStyle(.plain)
                                }
                            }
                        }
                    }
                }

                AurixCard {
                    Text("Announcements").font(.headline)
                    if notices.isEmpty {
                        Text("No notices yet.").font(.caption).foregroundStyle(c.muted)
                    } else {
                        ForEach(notices.prefix(5)) { n in
                            VStack(alignment: .leading, spacing: 3) {
                                HStack {
                                    Text(n.title).font(.subheadline.weight(.bold))
                                    if n.pinned { AurixPill(text: "Pinned", tint: c.accent) }
                                    if let tid = n.trackId { AurixPill(text: "Track \(tid)", tint: c.blue) }
                                }
                                Text(n.body).font(.caption).foregroundStyle(c.soft)
                            }
                            .padding(.vertical, 3)
                        }
                    }
                }
            }
            .padding(16)
        }
        .background(c.bg)
    }

    private func statTile(_ title: String, _ val: String) -> some View {
        VStack(spacing: 2) {
            Text(val).font(.headline.monospacedDigit())
            Text(title).font(.caption2).foregroundStyle(c.muted)
        }
        .frame(maxWidth: .infinity)
        .padding(8)
        .background(c.surfaceElevated, in: RoundedRectangle(cornerRadius: 8))
    }
}

// MARK: - Build Path
public struct PathView: View {
    @Environment(\.aurix) private var c
    public let store: AurixStore
    public let team: TeamRecord?
    public var onOpenPart: ((String) -> Void)?
    public var onOpenBench: (() -> Void)?

    public init(store: AurixStore, team: TeamRecord?, onOpenPart: ((String) -> Void)? = nil, onOpenBench: (() -> Void)? = nil) {
        self.store = store
        self.team = team
        self.onOpenPart = onOpenPart
        self.onOpenBench = onOpenBench
    }

    public var body: some View {
        let trackId = team?.trackId
        let weeks = trackId.flatMap { store.content.pathStepsByTrack["\($0)"] } ?? []
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                AurixCard {
                    HStack {
                        VStack(alignment: .leading, spacing: 3) {
                            Text(trackId.map { "Track \($0) Build Path" } ?? "Choose Your Track First").font(.headline)
                            Text(trackId == nil ? "Once your team picks a track in Team, Weeks 1-4 unlock here with part links and step sign-offs." : "Tick steps as your team completes them on the bench.")
                                .font(.caption).foregroundStyle(c.muted)
                        }
                        Spacer()
                        if let onOpenBench {
                            Button("3D Bench") { onOpenBench() }.buttonStyle(.borderedProminent)
                        }
                    }
                }

                ForEach(weeks) { wk in
                    AurixCard {
                        Text("Week \(wk.week): \(wk.name)").font(.headline)
                        Text(wk.goal).font(.caption).foregroundStyle(c.muted)
                        ForEach(wk.steps) { step in
                            let done = team?.pathDone[step.id] ?? false
                            VStack(alignment: .leading, spacing: 4) {
                                Button {
                                    if let tid = team?.id { store.togglePathStep(teamId: tid, stepId: step.id) }
                                } label: {
                                    HStack(alignment: .top, spacing: 10) {
                                        Image(systemName: done ? "checkmark.circle.fill" : "circle")
                                            .foregroundStyle(done ? c.green : c.muted)
                                        VStack(alignment: .leading, spacing: 2) {
                                            Text(step.title).font(.subheadline.weight(.bold)).foregroundStyle(c.text)
                                            Text(step.why).font(.caption).foregroundStyle(c.soft)
                                            Text(step.how).font(.caption2).foregroundStyle(c.muted)
                                        }
                                        Spacer()
                                    }
                                }
                                .buttonStyle(.plain)

                                if !step.partIds.isEmpty {
                                    ScrollView(.horizontal, showsIndicators: false) {
                                        HStack(spacing: 6) {
                                            ForEach(step.partIds, id: \.self) { pid in
                                                Button {
                                                    onOpenPart?(pid)
                                                } label: {
                                                    Label(store.content.partShort[pid] ?? pid, systemImage: "cube.transparent")
                                                        .font(.caption2.weight(.bold))
                                                        .padding(.horizontal, 8).padding(.vertical, 4)
                                                        .background(c.blue.opacity(0.16), in: Capsule())
                                                }
                                                .buttonStyle(.plain)
                                            }
                                        }
                                    }
                                    .padding(.leading, 28)
                                }
                            }
                            .padding(.vertical, 4)
                        }
                    }
                }
            }
            .padding(16)
        }
        .background(c.bg)
        .navigationTitle("Build Path")
    }
}

// MARK: - Team, Track Pick, Role Assign & Swaps
public struct TeamView: View {
    @Environment(\.aurix) private var c
    public let store: AurixStore
    public let team: TeamRecord?

    @State private var newName = ""
    @State private var swapKind = "move"
    @State private var swapWithEmail = ""
    @State private var swapToTeamId = ""
    @State private var swapReason = ""
    @State private var msg: String?
    @State private var err: String?

    public init(store: AurixStore, team: TeamRecord?) {
        self.store = store
        self.team = team
    }

    public var body: some View {
        let meEmail: String? = if case .member(let m, _) = store.identity { m.email } else { nil }
        let nextTurn = store.nextTurnTeamId()
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                if let team {
                    let members = store.state.members.filter { team.memberEmails.contains($0.email) }
                    let mySwaps = store.state.swaps.filter { $0.requester.lowercased() == (meEmail ?? "").lowercased() && $0.status == "pending" }
                    let kitLines = store.kitLinesForTeam(team)
                    let ledger = store.state.ledger.filter { $0.teamId == team.id }

                    AurixCard {
                        HStack {
                            VStack(alignment: .leading, spacing: 2) {
                                Text(team.name).font(.title3.weight(.bold))
                                Text("Code: \(team.code) • Section \(team.section ?? "—")").font(.caption).foregroundStyle(c.muted)
                            }
                            Spacer()
                            Button("Copy Code") {
                                UIPasteboard.general.string = team.code
                                msg = "Copied \(team.code)"
                            }
                            .buttonStyle(.bordered)
                        }

                        HStack {
                            TextField("Rename team...", text: $newName).textFieldStyle(.roundedBorder)
                            Button("Rename") {
                                if let e = store.renameTeam(teamId: team.id, newName: newName) { err = e }
                                else { msg = "Team renamed."; err = nil; newName = "" }
                            }
                            .buttonStyle(.borderedProminent)
                        }

                        if let meEmail, team.trackId == nil, store.state.selfFormation, team.source == "self" {
                            Button("Leave Self-Formed Team", role: .destructive) {
                                if let e = store.leaveTeam(memberEmail: meEmail) { err = e }
                            }
                            .font(.caption.bold())
                        }
                    }

                    AurixCard {
                        Text("Roster & Roles (\(members.count)/\(store.state.maxTeamSize))").font(.headline)
                        ForEach(members) { m in
                            HStack {
                                VStack(alignment: .leading, spacing: 1) {
                                    Text(m.name).font(.subheadline.weight(.bold))
                                    Text("\(m.regNo.isEmpty ? "No RegNo" : m.regNo) • \(m.branch.isEmpty ? "Branch —" : m.branch)")
                                        .font(.caption2).foregroundStyle(c.muted)
                                }
                                Spacer()
                                Picker("Role", selection: Binding(
                                    get: { team.roles[m.email] ?? "Integrator" },
                                    set: { store.assignMemberRole(teamId: team.id, email: m.email, role: $0) }
                                )) {
                                    ForEach(store.content.roles, id: \.name) { r in
                                        Text(r.name).tag(r.name)
                                    }
                                }
                                .pickerStyle(.menu)
                            }
                        }
                    }

                    AurixCard {
                        HStack {
                            Text("Track Selection (\(store.state.trackPickMode.uppercased()))").font(.headline)
                            Spacer()
                            if store.state.trackPickMode == "turns", let nextTurn {
                                let name = store.state.teams.first { $0.id == nextTurn }?.name ?? nextTurn
                                AurixPill(text: "Turn: \(name)", tint: nextTurn == team.id ? c.green : c.yellow)
                            }
                        }
                        ForEach(store.content.tracks) { tr in
                            let taken = store.state.teams.filter { $0.trackId == tr.id }.count
                            let mine = team.trackId == tr.id
                            HStack {
                                VStack(alignment: .leading, spacing: 2) {
                                    Text("Track \(tr.id): \(tr.name)").font(.caption.weight(.bold))
                                    Text("\(taken)/\(store.state.seatsPerTrack) seats • \(tr.tagline)").font(.caption2).foregroundStyle(c.muted)
                                }
                                Spacer()
                                if mine {
                                    AurixPill(text: "Your Track", tint: c.green)
                                } else if team.trackId == nil {
                                    Button("Pick") {
                                        if let e = store.pickTrackStrict(teamId: team.id, trackId: tr.id, actorRole: "member") {
                                            err = e
                                        } else {
                                            msg = "Picked Track \(tr.id)"
                                            err = nil
                                        }
                                    }
                                    .buttonStyle(.borderedProminent)
                                    .disabled(taken >= store.state.seatsPerTrack)
                                }
                            }
                            .padding(8)
                            .background(c.surfaceElevated, in: RoundedRectangle(cornerRadius: 8))
                        }
                    }

                    if !kitLines.isEmpty {
                        AurixCard {
                            Text("Kit & Borrow Ledger").font(.headline)
                            ForEach(kitLines) { line in
                                HStack {
                                    Text(line.name).font(.caption)
                                    Spacer()
                                    Text("\(line.held)/\(line.required)").font(.caption.bold())
                                        .foregroundStyle(line.held >= line.required ? c.green : c.yellow)
                                }
                            }
                            if !ledger.isEmpty {
                                Divider()
                                ForEach(ledger.prefix(6)) { l in
                                    Text("\(l.delta > 0 ? "+" : "")\(l.delta) \(store.content.partShort[l.partId] ?? l.partId) — \(l.note)")
                                        .font(.caption2).foregroundStyle(c.muted)
                                }
                            }
                        }
                    }

                    if store.state.swapRequestsEnabled, let meEmail {
                        AurixCard {
                            Text("Team Swap / Move Request").font(.headline)
                            ForEach(mySwaps) { sw in
                                HStack {
                                    VStack(alignment: .leading) {
                                        Text("Pending \(sw.kind): \(sw.withName ?? sw.toTeamName ?? "")").font(.caption.weight(.bold))
                                        Text(sw.reason).font(.caption2).foregroundStyle(c.muted)
                                    }
                                    Spacer()
                                    Button("Cancel") { store.cancelSwap(id: sw.id) }.font(.caption.bold()).foregroundStyle(c.red)
                                }
                                .padding(8)
                                .background(c.yellow.opacity(0.12), in: RoundedRectangle(cornerRadius: 8))
                            }

                            Picker("Request", selection: $swapKind) {
                                Text("Move to another team").tag("move")
                                Text("1-to-1 Swap with peer").tag("swap")
                            }
                            .pickerStyle(.segmented)

                            if swapKind == "move" {
                                Picker("Target team", selection: $swapToTeamId) {
                                    Text("Select team...").tag("")
                                    ForEach(store.state.teams.filter { $0.id != team.id }) { t in
                                        Text("\(t.name) (\(t.memberEmails.count)/\(store.state.maxTeamSize))").tag(t.id)
                                    }
                                }
                            } else {
                                Picker("Swap with member", selection: $swapWithEmail) {
                                    Text("Select peer...").tag("")
                                    ForEach(store.state.members.filter { $0.teamId != nil && $0.teamId != team.id }) { m in
                                        Text("\(m.name) (\(m.email))").tag(m.email)
                                    }
                                }
                            }

                            TextField("Reason for swap/move...", text: $swapReason).textFieldStyle(.roundedBorder)
                            Button("Submit Request to Organisers") {
                                if let e = store.requestSwap(memberEmail: meEmail, kind: swapKind, withEmail: swapWithEmail, toTeamId: swapToTeamId, reason: swapReason) {
                                    err = e
                                } else {
                                    msg = "Request submitted to organisers."
                                    err = nil
                                    swapReason = ""
                                }
                            }
                            .buttonStyle(.borderedProminent)
                        }
                    }

                    if let msg { Text(msg).font(.caption.weight(.semibold)).foregroundStyle(c.green) }
                    if let err { Text(err).font(.caption.weight(.semibold)).foregroundStyle(c.red) }
                } else {
                    AurixCard {
                        Text("You are not in a team yet.").font(.headline)
                    }
                }
            }
            .padding(16)
        }
        .background(c.bg)
        .navigationTitle("Team")
    }
}

// MARK: - Submissions (M1-M3 with checks, reviewerNote, lock, note & HTTPS check)
public struct SubmissionView: View {
    @Environment(\.aurix) private var c
    public let store: AurixStore
    public let team: TeamRecord?

    @State private var inputs: [String: [String: String]] = [:]
    @State private var notes: [String: String] = [:]
    @State private var statusBanner: String?
    @State private var errBanner: String?

    public init(store: AurixStore, team: TeamRecord?) {
        self.store = store
        self.team = team
    }

    public var body: some View {
        let meEmail: String = if case .member(let m, _) = store.identity { m.email } else { "member@aurix" }
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                if let statusBanner { Text(statusBanner).font(.caption.bold()).foregroundStyle(c.green) }
                if let errBanner { Text(errBanner).font(.caption.bold()).foregroundStyle(c.red) }

                ForEach(store.content.milestones) { ms in
                    MilestoneSubmissionCard(
                        store: store,
                        team: team,
                        ms: ms,
                        meEmail: meEmail,
                        draftLinks: Binding(
                            get: { inputs[ms.id] ?? [:] },
                            set: { inputs[ms.id] = $0 }
                        ),
                        draftNote: Binding(
                            get: { notes[ms.id] ?? "" },
                            set: { notes[ms.id] = $0 }
                        ),
                        onSuccess: { msg in statusBanner = msg; errBanner = nil },
                        onError: { err in errBanner = err; statusBanner = nil }
                    )
                }
            }
            .padding(16)
        }
        .background(c.bg)
        .navigationTitle("Submissions")
    }
}

private struct MilestoneSubmissionCard: View {
    @Environment(\.aurix) private var c
    let store: AurixStore
    let team: TeamRecord?
    let ms: MilestoneDef
    let meEmail: String
    @Binding var draftLinks: [String: String]
    @Binding var draftNote: String
    let onSuccess: (String) -> Void
    let onError: (String) -> Void

    var body: some View {
        let sub = team.flatMap { t in store.state.submissions.first { $0.teamId == t.id && $0.milestoneId == ms.id } }
        let isOpen = store.state.milestoneOpen[ms.id] ?? false
        let isApproved = sub?.status == "approved"
        let due = store.state.milestoneDue[ms.id] ?? ""
        let pillText = (sub?.status ?? (isOpen ? "open" : "closed")).uppercased()
        let pillTint = isApproved ? c.green : (sub?.status == "changes" ? c.red : (isOpen ? c.blue : c.muted))

        AurixCard {
            HStack {
                VStack(alignment: .leading, spacing: 2) {
                    Text("\(ms.code): \(ms.title)").font(.headline)
                    Text(due.isEmpty ? "Week \(ms.week)" : "Week \(ms.week) • Due \(due)")
                        .font(.caption2).foregroundStyle(c.muted)
                }
                Spacer()
                AurixPill(text: pillText, tint: pillTint)
            }
            Text(ms.goal).font(.caption).foregroundStyle(c.soft)

            if !ms.checks.isEmpty {
                VStack(alignment: .leading, spacing: 2) {
                    Text("Submission Checklist").font(.caption2.bold()).foregroundStyle(c.accent)
                    ForEach(ms.checks, id: \.self) { chk in
                        Text("• \(chk)").font(.caption2).foregroundStyle(c.muted)
                    }
                }
            }

            if let fb = sub?.reviewerNote, !fb.isEmpty {
                Text("Mentor note: \(fb)").font(.caption.weight(.semibold))
                    .foregroundStyle(isApproved ? c.green : c.yellow)
            }

            ForEach(ms.fields, id: \.key) { f in
                VStack(alignment: .leading, spacing: 2) {
                    Text("\(f.label)\(f.required ? " *" : "")").font(.caption2.bold())
                    TextField(f.hint, text: Binding(
                        get: { draftLinks[f.key] ?? sub?.links[f.key] ?? "" },
                        set: { draftLinks[f.key] = $0 }
                    ))
                    .textFieldStyle(.roundedBorder)
                    .textInputAutocapitalization(.never)
                    .disabled(isApproved || !isOpen)
                }
            }

            TextField("Note to mentor (optional)...", text: Binding(
                get: { draftNote.isEmpty ? (sub?.note ?? "") : draftNote },
                set: { draftNote = $0 }
            ))
            .textFieldStyle(.roundedBorder)
            .disabled(isApproved || !isOpen)

            if isApproved {
                Text("Approved and locked. Ask a mentor to reopen if an update is needed.")
                    .font(.caption2).foregroundStyle(c.green)
            } else if !isOpen {
                Text("This milestone window is currently closed by organisers.")
                    .font(.caption2).foregroundStyle(c.muted)
            } else if let team {
                Button("Submit \(ms.code) Links") {
                    var merged = sub?.links ?? [:]
                    for (k, v) in draftLinks { merged[k] = v }
                    let noteVal = draftNote.isEmpty ? (sub?.note ?? "") : draftNote
                    if let e = store.saveSubmissionFull(teamId: team.id, teamName: team.name, milestoneId: ms.id, links: merged, note: noteVal, submittedBy: meEmail) {
                        onError(e)
                    } else {
                        onSuccess("\(ms.code) saved for mentor review.")
                    }
                }
                .buttonStyle(.borderedProminent)
            }
        }
    }
}

// MARK: - Doubts (2-tab Your Doubts + Public Q&A, Category, All 19 parts, Multi-Reply Thread, Resolved)
public struct DoubtsView: View {
    @Environment(\.aurix) private var c
    public let store: AurixStore
    public let member: MemberRecord
    public let team: TeamRecord?

    @State private var tab = "mine"
    @State private var title = ""
    @State private var bodyText = ""
    @State private var category = "wiring"
    @State private var partId = ""
    @State private var replyDrafts: [String: String] = [:]
    @State private var msg: String?
    @State private var err: String?

    public init(store: AurixStore, member: MemberRecord, team: TeamRecord?) {
        self.store = store
        self.member = member
        self.team = team
    }

    public var body: some View {
        let myDoubts = store.state.doubts.filter { $0.teamId == team?.id }
        let publicDoubts = store.state.doubts.filter(\.isPublic)

        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                Picker("View", selection: $tab) {
                    Text("Your Doubts (\(myDoubts.count))").tag("mine")
                    Text("Public Q&A (\(publicDoubts.count))").tag("public")
                }
                .pickerStyle(.segmented)

                if tab == "mine", let team {
                    AurixCard {
                        Text("Ask a Mentor").font(.headline)
                        TextField("Short title (e.g. MQ-2 AO reads zero with Wi-Fi)", text: $title).textFieldStyle(.roundedBorder)
                        HStack {
                            Picker("Category", selection: $category) {
                                Text("Wiring").tag("wiring")
                                Text("Code").tag("code")
                                Text("Parts").tag("parts")
                                Text("Other").tag("other")
                            }
                            .pickerStyle(.menu)
                            Spacer()
                            Picker("Part", selection: $partId) {
                                Text("General / None").tag("")
                                ForEach(store.content.parts) { p in
                                    Text(p.short).tag(p.id)
                                }
                            }
                            .pickerStyle(.menu)
                        }
                        TextEditor(text: $bodyText)
                            .frame(height: 82)
                            .overlay(RoundedRectangle(cornerRadius: 8).stroke(c.border))
                        Button("Post Doubt") {
                            if let e = store.submitDoubtExtended(teamId: team.id, teamName: team.name, trackId: team.trackId, email: member.email, name: member.name, title: title, body: bodyText, category: category, partId: partId.isEmpty ? nil : partId) {
                                err = e
                            } else {
                                msg = "Doubt sent to mentors."; err = nil; title = ""; bodyText = ""
                            }
                        }
                        .buttonStyle(.borderedProminent)
                        if let msg { Text(msg).font(.caption).foregroundStyle(c.green) }
                        if let err { Text(err).font(.caption).foregroundStyle(c.red) }
                    }
                }

                let shown = tab == "mine" ? myDoubts : publicDoubts
                ForEach(shown) { d in
                    AurixCard {
                        HStack {
                            VStack(alignment: .leading, spacing: 2) {
                                Text(d.title).font(.headline)
                                Text("\(d.teamName) • \(d.authorName) • \(d.category)")
                                    .font(.caption2).foregroundStyle(c.muted)
                            }
                            Spacer()
                            AurixPill(text: d.status.uppercased(), tint: d.resolved ? c.green : (d.status == "answered" ? c.blue : c.yellow))
                        }
                        Text(d.body).font(.caption).foregroundStyle(c.soft)

                        ForEach(d.replies) { r in
                            VStack(alignment: .leading, spacing: 2) {
                                Text("\(r.byName) (\(r.side == "host" ? "Mentor" : "Team"))")
                                    .font(.caption2.bold())
                                    .foregroundStyle(r.side == "host" ? c.accent : c.muted)
                                Text(r.text).font(.caption)
                            }
                            .padding(8)
                            .frame(maxWidth: .infinity, alignment: .leading)
                            .background(c.surfaceElevated, in: RoundedRectangle(cornerRadius: 8))
                        }

                        if d.teamId == team?.id {
                            HStack {
                                TextField("Follow-up reply...", text: Binding(
                                    get: { replyDrafts[d.id] ?? "" },
                                    set: { replyDrafts[d.id] = $0 }
                                ))
                                .textFieldStyle(.roundedBorder)
                                Button("Reply") {
                                    _ = store.appendDoubtReply(doubtId: d.id, by: member.email, byName: member.name, side: "member", text: replyDrafts[d.id] ?? "")
                                    replyDrafts[d.id] = ""
                                }
                                .buttonStyle(.bordered)
                            }
                            Button(d.resolved ? "Reopen Doubt" : "This Solved It") {
                                store.setDoubtStatusExtended(doubtId: d.id, resolved: !d.resolved)
                            }
                            .font(.caption.bold())
                        }
                    }
                }
            }
            .padding(16)
        }
        .background(c.bg)
        .navigationTitle("Doubts & Q&A")
    }
}

// MARK: - Progress, Dynamic Badges & Team+Viva Leaderboard
public struct ProgressAndBadgesView: View {
    @Environment(\.aurix) private var c
    public let store: AurixStore
    public let team: TeamRecord?
    @State private var tab = "attendance"

    public init(store: AurixStore, team: TeamRecord?) {
        self.store = store
        self.team = team
    }

    public var body: some View {
        let member: MemberRecord? = if case .member(let m, _) = store.identity { m } else { nil }
        let attRecs = member.map { m in store.state.attendance.filter { $0.email.lowercased() == m.email.lowercased() } } ?? []
        let attSum = AttendanceEngine.summarize(attRecs)
        let badges = member.map { BadgesEngine.evaluate(member: $0, team: team, state: store.state, content: store.content) } ?? []

        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                Picker("Section", selection: $tab) {
                    Text("Attendance").tag("attendance")
                    Text("Badges (\(badges.filter(\.earned).count)/\(badges.count))").tag("badges")
                    Text("Leaderboard").tag("leaderboard")
                }
                .pickerStyle(.segmented)

                if tab == "attendance" {
                    AurixCard {
                        HStack(spacing: 16) {
                            ZStack {
                                Circle().stroke(c.border, lineWidth: 8).frame(width: 72, height: 72)
                                Circle().trim(from: 0, to: CGFloat(attSum.percent ?? 0) / 100.0)
                                    .stroke(c.green, style: StrokeStyle(lineWidth: 8, lineCap: .round))
                                    .rotationEffect(.degrees(-90))
                                    .frame(width: 72, height: 72)
                                Text(attSum.percent.map { "\($0)%" } ?? "—").font(.headline.bold())
                            }
                            VStack(alignment: .leading, spacing: 3) {
                                Text("Present: \(attSum.present) • Late: \(attSum.late)").font(.caption.bold())
                                Text("Absent: \(attSum.absent) • Excused: \(attSum.excused)").font(.caption).foregroundStyle(c.muted)
                                Text("Longest streak: \(member.map { _ in AttendanceEngine.longestStreak(attRecs) } ?? 0) sessions").font(.caption2).foregroundStyle(c.accent)
                            }
                        }
                        Divider()
                        ForEach(store.content.sessions) { sess in
                            let rec = attRecs.first { $0.session == sess.n }
                            HStack {
                                Text("S\(sess.n) • \(sess.title)").font(.caption)
                                Spacer()
                                AurixPill(
                                    text: rec?.status.label ?? "Unmarked",
                                    tint: rec?.status == .present ? c.green : (rec?.status == .late ? c.yellow : (rec?.status == .absent ? c.red : c.muted))
                                )
                            }
                        }
                    }
                } else if tab == "badges" {
                    ForEach(badges) { b in
                        AurixCard {
                            HStack {
                                Image(systemName: b.earned ? "checkmark.seal.fill" : "seal")
                                    .font(.title2)
                                    .foregroundStyle(b.earned ? c.green : c.muted)
                                VStack(alignment: .leading, spacing: 2) {
                                    Text(b.def.name).font(.headline).foregroundStyle(b.earned ? c.text : c.muted)
                                    Text(b.def.how).font(.caption).foregroundStyle(c.soft)
                                }
                                Spacer()
                                AurixPill(text: b.earned ? "Earned" : "Locked", tint: b.earned ? c.green : c.muted)
                            }
                        }
                    }
                } else {
                    if !store.state.showLeaderboard {
                        AurixCard {
                            Text("The live leaderboard is currently hidden by organisers until demo day.").font(.caption).foregroundStyle(c.muted)
                        }
                    } else {
                        let rows = store.state.teams.map { t in
                            let sc = store.state.scores.first { $0.teamId == t.id }
                            let total = sc?.overallTotal(rubric: store.content.rubric) ?? 0
                            let team80 = sc?.teamTotal(rubric: store.content.rubric) ?? 0
                            let viva = sc?.vivaAverage()
                            return (t, team80, viva, total)
                        }.sorted { $0.3 > $1.3 }

                        ForEach(Array(rows.enumerated()), id: \.offset) { idx, row in
                            AurixCard {
                                HStack {
                                    Text("#\(idx + 1)").font(.headline.monospacedDigit()).frame(width: 30, alignment: .leading)
                                    VStack(alignment: .leading, spacing: 1) {
                                        Text(row.0.name).font(.headline)
                                        Text("Team: \(row.1)/80 • Viva avg: \(row.2.map { String(format: "%.1f", $0) } ?? "—")/20")
                                            .font(.caption2).foregroundStyle(c.muted)
                                    }
                                    Spacer()
                                    AurixPill(text: String(format: "%.1f / 100", row.3), tint: c.accent)
                                }
                            }
                        }
                    }
                }
            }
            .padding(16)
        }
        .background(c.bg)
        .navigationTitle("Progress")
    }
}

// MARK: - Profile, Programme Guide, Legal & Delete Account
public struct AccountAndAboutView: View {
    @Environment(\.aurix) private var c
    public let store: AurixStore
    public let email: String
    public let name: String
    public let roleLabel: String

    @State private var fullName = ""
    @State private var regNo = ""
    @State private var branch = ""
    @State private var teamRole = ""
    @State private var geminiKey = ""
    @State private var savedBanner: String?
    @State private var showGuide = false
    @State private var showLegal = false
    @State private var showDeleteSheet = false
    @State private var deleteConfirmText = ""
    @State private var deleteError: String?

    public init(store: AurixStore, email: String, name: String, roleLabel: String) {
        self.store = store
        self.email = email
        self.name = name
        self.roleLabel = roleLabel
    }

    public var body: some View {
        let member: MemberRecord? = store.state.members.first { $0.email.lowercased() == email.lowercased() }
        let team: TeamRecord? = member?.teamId.flatMap { tid in store.state.teams.first { $0.id == tid } }

        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                AurixCard {
                    HStack {
                        VStack(alignment: .leading, spacing: 2) {
                            Text(fullName.isEmpty ? name : fullName).font(.title3.weight(.bold))
                            Text(email).font(.caption).foregroundStyle(c.muted)
                        }
                        Spacer()
                        AurixPill(text: roleLabel, tint: c.accent)
                    }

                    TextField("Full Name", text: $fullName).textFieldStyle(.roundedBorder)
                    if member != nil {
                        TextField("Registration Number", text: $regNo).textFieldStyle(.roundedBorder)
                        TextField("Branch (e.g. CSE / ECE)", text: $branch).textFieldStyle(.roundedBorder)
                        if team != nil {
                            Picker("Team Role", selection: $teamRole) {
                                ForEach(store.content.roles, id: \.name) { r in Text(r.name).tag(r.name) }
                            }
                            .pickerStyle(.menu)
                        }
                    }

                    Button("Save Profile") {
                        if member != nil {
                            _ = store.updateMemberProfile(email: email, name: fullName, regNo: regNo, branch: branch, teamRole: teamRole.isEmpty ? nil : teamRole, teamName: nil)
                        } else {
                            _ = store.updateHostProfile(email: email, name: fullName)
                        }
                        savedBanner = "Profile saved."
                    }
                    .buttonStyle(.borderedProminent)
                    if let savedBanner { Text(savedBanner).font(.caption).foregroundStyle(c.green) }
                }

                AurixCard {
                    Text("Gemini AI & Appearance").font(.headline)
                    SecureField("Gemini API key (for live camera & photo wiring review)", text: $geminiKey)
                        .textFieldStyle(.roundedBorder)
                    Button("Save API Key") {
                        store.geminiApiKey = geminiKey.trimmingCharacters(in: .whitespacesAndNewlines)
                        savedBanner = "Gemini key updated."
                    }
                    .buttonStyle(.bordered)
                    Toggle("Dark Theme", isOn: Binding(
                        get: { store.darkTheme },
                        set: { _ in store.toggleTheme() }
                    ))
                }

                AurixCard {
                    Text("Programme & Legal").font(.headline)
                    Button { showGuide = true } label: {
                        Label("Programme Guide & /100 Rubric", systemImage: "book.pages")
                    }
                    .buttonStyle(.bordered)
                    Button { showLegal = true } label: {
                        Label("Privacy Policy & Terms of Use", systemImage: "hand.raised")
                    }
                    .buttonStyle(.bordered)

                    Divider()
                    Button("Sign Out", role: .destructive) { store.signOut() }
                        .buttonStyle(.bordered)
                    if member != nil {
                        Button("Delete My Account Permanently...", role: .destructive) {
                            showDeleteSheet = true
                        }
                        .font(.caption.bold())
                    }
                }
            }
            .padding(16)
        }
        .background(c.bg)
        .navigationTitle("Account")
        .onAppear {
            fullName = member?.name ?? name
            regNo = member?.regNo ?? ""
            branch = member?.branch ?? ""
            teamRole = team?.roles[email] ?? ""
            geminiKey = store.geminiApiKey
        }
        .sheet(isPresented: $showGuide) {
            NavigationStack {
                ProgrammeGuideSheet(content: store.content)
                    .toolbar { ToolbarItem(placement: .topBarTrailing) { Button("Done") { showGuide = false } } }
            }
        }
        .sheet(isPresented: $showLegal) {
            NavigationStack {
                LegalDocsSheet(legal: store.content.legal)
                    .toolbar { ToolbarItem(placement: .topBarTrailing) { Button("Done") { showLegal = false } } }
            }
        }
        .sheet(isPresented: $showDeleteSheet) {
            NavigationStack {
                VStack(alignment: .leading, spacing: 12) {
                    Text("Delete Account").font(.title2.bold())
                    Text("This removes your profile, attendance marks, and viva marks, and anonymises shared team submissions & doubts to 'Former member'. Type DELETE to confirm.")
                        .font(.caption).foregroundStyle(c.soft)
                    TextField("Type DELETE", text: $deleteConfirmText).textFieldStyle(.roundedBorder)
                    if let deleteError { Text(deleteError).font(.caption).foregroundStyle(c.red) }
                    Button("Delete Permanently", role: .destructive) {
                        guard deleteConfirmText == "DELETE" else {
                            deleteError = "Type DELETE in uppercase first."
                            return
                        }
                        if let e = store.deleteMyAccount(email: email) {
                            deleteError = e
                        } else {
                            showDeleteSheet = false
                        }
                    }
                    .buttonStyle(.borderedProminent)
                    Spacer()
                }
                .padding(20)
                .toolbar { ToolbarItem(placement: .topBarTrailing) { Button("Cancel") { showDeleteSheet = false } } }
            }
        }
    }
}

private struct ProgrammeGuideSheet: View {
    @Environment(\.aurix) private var c
    let content: AurixContentBundle
    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 12) {
                AurixCard {
                    Text("Assessment Rubric (\(content.rubric.total) Marks)").font(.headline)
                    ForEach(content.rubric.team) { r in
                        HStack {
                            VStack(alignment: .leading) {
                                Text(r.label).font(.caption.bold())
                                Text(r.note).font(.caption2).foregroundStyle(c.muted)
                            }
                            Spacer()
                            AurixPill(text: "\(r.max)", tint: c.blue)
                        }
                    }
                    HStack {
                        VStack(alignment: .leading) {
                            Text(content.rubric.viva.label).font(.caption.bold())
                            Text(content.rubric.viva.note).font(.caption2).foregroundStyle(c.muted)
                        }
                        Spacer()
                        AurixPill(text: "\(content.rubric.viva.max)", tint: c.accent)
                    }
                }
                AurixCard {
                    Text("Team Roles").font(.headline)
                    ForEach(content.roles, id: \.name) { role in
                        Text("• \(role.name): \(role.does)").font(.caption).foregroundStyle(c.soft)
                    }
                }
                AurixCard {
                    Text("Global Lab Rules").font(.headline)
                    ForEach(content.globalRules, id: \.self) { rule in
                        Text("• \(rule)").font(.caption).foregroundStyle(c.soft)
                    }
                }
            }
            .padding(16)
        }
        .navigationTitle("Programme Guide")
    }
}

private struct LegalDocsSheet: View {
    @Environment(\.aurix) private var c
    let legal: LegalInfo
    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 12) {
                AurixCard {
                    Text("Updated \(legal.updated)").font(.caption.bold()).foregroundStyle(c.accent)
                    Text(legal.retention).font(.caption).foregroundStyle(c.soft)
                    Text(legal.replyWithin).font(.caption2).foregroundStyle(c.muted)
                }
                ForEach(legal.sections ?? []) { sec in
                    AurixCard {
                        Text("\(sec.doc.uppercased()) • \(sec.title)").font(.subheadline.weight(.bold))
                        Text(sec.body).font(.caption).foregroundStyle(c.soft)
                    }
                }
            }
            .padding(16)
        }
        .navigationTitle("Privacy & Terms")
    }
}
