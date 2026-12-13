import AurixCore
import Foundation
import Observation

public enum ActiveIdentity: Sendable {
    case signedOut
    case unregistered(email: String, name: String)
    case member(member: MemberRecord, team: TeamRecord?)
    case host(host: HostRecord)
}

public struct CommandSearchItem: Identifiable, Sendable, Hashable {
    public let id: String
    public let group: String
    public let title: String
    public let subtitle: String
    public let destination: String
}

private struct PersistedBlob: Codable {
    var state: EventState
    var snapshots: [SavedBenchSnapshot]
    var sihBought: [String: Bool]
    var sihScores: [String: Int]?
    var sihProblemTitle: String?
}

@Observable
@MainActor
public final class AurixStore {
    public let content: AurixContentBundle
    public var darkTheme: Bool {
        didSet { UserDefaults.standard.set(darkTheme, forKey: "aurix-dark-theme") }
    }
    public var sessionEmail: String? {
        didSet { UserDefaults.standard.set(sessionEmail ?? "", forKey: "aurix-session-email") }
    }
    public var state: EventState
    public var snapshots: [SavedBenchSnapshot]
    public var sihBought: [String: Bool]
    public var sihScores: [String: Int]
    public var sihProblemTitle: String
    public var geminiApiKey: String {
        didSet { UserDefaults.standard.set(geminiApiKey, forKey: "aurix-gemini-key") }
    }

    public var hasFirebaseConfig: Bool {
        Bundle.main.path(forResource: "GoogleService-Info", ofType: "plist") != nil
    }

    private let storeFileUrl: URL

    public init() {
        let loaded = (try? AurixContentBundle.loadFromBundle()) ?? AurixContentBundle.emptyFallback()
        self.content = loaded
        if UserDefaults.standard.object(forKey: "aurix-dark-theme") != nil {
            self.darkTheme = UserDefaults.standard.bool(forKey: "aurix-dark-theme")
        } else {
            self.darkTheme = true
        }
        let savedEmail = UserDefaults.standard.string(forKey: "aurix-session-email")
        if let savedEmail {
            self.sessionEmail = savedEmail.isEmpty ? nil : savedEmail
        } else {
            self.sessionEmail = "aarav@demo.aurix.test"
        }
        self.geminiApiKey = UserDefaults.standard.string(forKey: "aurix-gemini-key") ?? ""

        let appSupport = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask).first
            ?? FileManager.default.temporaryDirectory
        try? FileManager.default.createDirectory(at: appSupport, withIntermediateDirectories: true)
        self.storeFileUrl = appSupport.appendingPathComponent("aurix-offline-store.json")

        if let data = try? Data(contentsOf: storeFileUrl),
           let blob = try? JSONDecoder().decode(PersistedBlob.self, from: data) {
            self.state = blob.state
            self.snapshots = blob.snapshots
            self.sihBought = blob.sihBought
            self.sihScores = blob.sihScores ?? [:]
            self.sihProblemTitle = blob.sihProblemTitle ?? ""
        } else {
            self.state = DemoSeeder.createDefaultState(content: loaded)
            self.snapshots = []
            self.sihBought = [:]
            self.sihScores = [:]
            self.sihProblemTitle = ""
            persist()
        }
    }

    public var identity: ActiveIdentity {
        guard let raw = sessionEmail?.trimmingCharacters(in: .whitespacesAndNewlines).lowercased(), !raw.isEmpty else {
            return .signedOut
        }
        if let h = state.hosts.first(where: { $0.email.lowercased() == raw && $0.active }) {
            return .host(host: h)
        }
        if let m = state.members.first(where: { $0.email.lowercased() == raw }) {
            let team = m.teamId.flatMap { tid in state.teams.first(where: { $0.id == tid }) }
            return .member(member: m, team: team)
        }
        let p = DemoPersonas.all.first(where: { $0.email == raw })
        return .unregistered(email: raw, name: p?.name ?? raw.components(separatedBy: "@").first ?? "Student")
    }

    public func toggleTheme() { darkTheme.toggle() }
    public func signInAs(_ email: String) { sessionEmail = email.trimmingCharacters(in: .whitespacesAndNewlines).lowercased() }
    public func signOut() { sessionEmail = nil }

    public func toggleSihStageBought(_ id: String) {
        sihBought[id] = !(sihBought[id] ?? false)
        persist()
    }

    public func joinWithEventCode(email: String, name: String, regNo: String, branch: String, teamName: String, inviteCode: String, eventCode: String) -> String? {
        guard eventCode.trimmingCharacters(in: .whitespacesAndNewlines).caseInsensitiveCompare(state.joinCode) == .orderedSame else {
            return "Event code did not match (\(state.joinCode) in offline mode)."
        }
        let cleanEmail = email.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        let teamId: String
        if !inviteCode.trimmingCharacters(in: .whitespaces).isEmpty,
           let idx = state.teams.firstIndex(where: { $0.code.caseInsensitiveCompare(inviteCode.trimmingCharacters(in: .whitespaces)) == .orderedSame }) {
            teamId = state.teams[idx].id
            if !state.teams[idx].memberEmails.contains(cleanEmail) {
                state.teams[idx].memberEmails.append(cleanEmail)
            }
        } else {
            let tName = teamName.trimmingCharacters(in: .whitespaces).isEmpty ? "Team \(name.components(separatedBy: " ").first ?? "New")" : teamName.trimmingCharacters(in: .whitespaces)
            teamId = "t-\(Int(Date().timeIntervalSince1970))"
            state.teams.append(TeamRecord(
                id: teamId,
                name: tName,
                code: String(tName.prefix(3)).uppercased() + "\(Int.random(in: 100...999))",
                memberEmails: [cleanEmail],
                roles: [cleanEmail: "Hardware lead"],
                section: "A",
                trackId: nil,
                heldParts: [:],
                pathDone: [:]
            ))
        }
        let member = MemberRecord(
            email: cleanEmail,
            name: name.trimmingCharacters(in: .whitespaces).isEmpty ? "Participant" : name.trimmingCharacters(in: .whitespaces),
            regNo: regNo.isEmpty ? "2441999" : regNo,
            branch: branch.isEmpty ? "CSE" : branch,
            teamId: teamId,
            status: "active",
            presentCount: 1,
            streak: 1
        )
        state.members.removeAll { $0.email.lowercased() == cleanEmail }
        state.members.append(member)
        state.activity.insert("\(member.name) joined offline lab", at: 0)
        persist()
        return nil
    }

    public func togglePathStep(teamId: String, stepId: String) {
        guard let idx = state.teams.firstIndex(where: { $0.id == teamId }) else { return }
        if state.teams[idx].pathDone[stepId] == true {
            state.teams[idx].pathDone.removeValue(forKey: stepId)
        } else {
            state.teams[idx].pathDone[stepId] = true
        }
        persist()
    }

    public func pickTrack(teamId: String, trackId: Int) {
        guard let idx = state.teams.firstIndex(where: { $0.id == teamId }) else { return }
        state.teams[idx].trackId = trackId
        state.activity.insert("\(state.teams[idx].name) picked Track \(trackId)", at: 0)
        persist()
    }

    public func assignMemberRole(teamId: String, email: String, role: String) {
        guard let idx = state.teams.firstIndex(where: { $0.id == teamId }) else { return }
        state.teams[idx].roles[email] = role
        persist()
    }

    public func updateMemberProfile(
        email: String,
        name: String,
        regNo: String,
        branch: String,
        teamRole: String?,
        teamName: String?
    ) {
        let cleanName = name.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !cleanName.isEmpty else { return }
        let cleanReg = regNo.trimmingCharacters(in: .whitespacesAndNewlines)
        let cleanBranch = branch.trimmingCharacters(in: .whitespacesAndNewlines)
        guard let mIdx = state.members.firstIndex(where: { $0.email.lowercased() == email.lowercased() }) else { return }
        let existing = state.members[mIdx]
        state.members[mIdx] = MemberRecord(
            email: existing.email,
            name: cleanName,
            regNo: cleanReg.isEmpty ? existing.regNo : cleanReg,
            branch: cleanBranch.isEmpty ? existing.branch : cleanBranch,
            teamId: existing.teamId,
            status: existing.status,
            presentCount: existing.presentCount,
            streak: existing.streak
        )
        if let tid = existing.teamId, let tIdx = state.teams.firstIndex(where: { $0.id == tid }) {
            if let teamName, !teamName.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
                state.teams[tIdx].name = teamName.trimmingCharacters(in: .whitespacesAndNewlines)
            }
            if let teamRole, !teamRole.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
                state.teams[tIdx].roles[existing.email] = teamRole.trimmingCharacters(in: .whitespacesAndNewlines)
            }
        }
        state.activity.insert("\(cleanName) updated profile", at: 0)
        persist()
    }

    public func updateHostProfile(email: String, name: String) {
        let cleanName = name.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !cleanName.isEmpty else { return }
        guard let hIdx = state.hosts.firstIndex(where: { $0.email.lowercased() == email.lowercased() }) else { return }
        let existing = state.hosts[hIdx]
        state.hosts[hIdx] = HostRecord(
            email: existing.email,
            name: cleanName,
            level: existing.level,
            active: existing.active
        )
        state.activity.insert("\(cleanName) updated host profile", at: 0)
        persist()
    }

    public func submitDoubt(teamId: String, teamName: String, email: String, name: String, title: String, body: String, partId: String?) {
        let item = DoubtRecord(
            id: "d-\(Int(Date().timeIntervalSince1970 * 1000))",
            teamId: teamId,
            teamName: teamName,
            authorEmail: email,
            authorName: name,
            title: title.trimmingCharacters(in: .whitespacesAndNewlines),
            body: body.trimmingCharacters(in: .whitespacesAndNewlines),
            partId: partId,
            resolved: false,
            reply: nil,
            replyBy: nil,
            createdAtIso: ISO8601DateFormatter().string(from: Date())
        )
        state.doubts.insert(item, at: 0)
        state.activity.insert("\(name) asked: \(item.title)", at: 0)
        persist()
    }

    public func saveSubmission(teamId: String, teamName: String, milestoneId: String, links: [String: String]) {
        let id = "sub-\(teamId)-\(milestoneId)"
        let clean = links.filter { !$0.value.trimmingCharacters(in: .whitespaces).isEmpty }
        let rec = SubmissionRecord(id: id, teamId: teamId, teamName: teamName, milestoneId: milestoneId, links: clean, status: "pending", reviewerNote: nil, updatedAtIso: ISO8601DateFormatter().string(from: Date()))
        state.submissions.removeAll { $0.id == id }
        state.submissions.insert(rec, at: 0)
        state.activity.insert("\(teamName) submitted \(milestoneId.uppercased())", at: 0)
        persist()
    }

    public func issueOrReturnPart(teamId: String, partId: String, delta: Int, note: String, actorName: String) {
        guard let tidx = state.teams.firstIndex(where: { $0.id == teamId }) else { return }
        let curStock = state.stock[partId] ?? 0
        if delta > 0 && curStock < delta { return }
        let curHeld = state.teams[tidx].heldParts[partId] ?? 0
        if delta < 0 && curHeld < -delta { return }

        state.stock[partId] = curStock - delta
        let nextHeld = curHeld + delta
        if nextHeld <= 0 { state.teams[tidx].heldParts.removeValue(forKey: partId) }
        else { state.teams[tidx].heldParts[partId] = nextHeld }

        let entry = LedgerEntry(
            id: "l-\(Int(Date().timeIntervalSince1970 * 1000))",
            teamId: teamId,
            teamName: state.teams[tidx].name,
            partId: partId,
            delta: delta,
            note: note.isEmpty ? (delta > 0 ? "Issued at desk" : "Returned to desk") : note,
            actorName: actorName,
            atIso: ISO8601DateFormatter().string(from: Date())
        )
        state.ledger.insert(entry, at: 0)
        state.activity.insert("\(state.teams[tidx].name): \(delta > 0 ? "Issued" : "Returned") \(abs(delta)) \(partId)", at: 0)
        persist()
    }

    public func toggleAttendance(memberEmail: String) {
        guard let idx = state.members.firstIndex(where: { $0.email == memberEmail }) else { return }
        state.members[idx].presentCount += 1
        state.members[idx].streak += 1
        persist()
    }

    public func replyDoubt(doubtId: String, reply: String, resolve: Bool, actorName: String) {
        guard let idx = state.doubts.firstIndex(where: { $0.id == doubtId }) else { return }
        state.doubts[idx].reply = reply.trimmingCharacters(in: .whitespacesAndNewlines)
        state.doubts[idx].replyBy = actorName
        state.doubts[idx].resolved = resolve
        persist()
    }

    public func reviewSubmission(subId: String, status: String, note: String) {
        guard let idx = state.submissions.firstIndex(where: { $0.id == subId }) else { return }
        state.submissions[idx].status = status
        state.submissions[idx].reviewerNote = note.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty ? nil : note
        persist()
    }

    public func saveTeamScore(teamId: String, teamName: String, marks: [String: Int], comment: String) {
        let existing = state.scores.first(where: { $0.teamId == teamId })
        let next = ScoreRecord(teamId: teamId, teamName: teamName, teamMarks: marks, vivaMarks: existing?.vivaMarks ?? [:], comment: comment)
        state.scores.removeAll { $0.teamId == teamId }
        state.scores.insert(next, at: 0)
        persist()
    }

    public func postAnnouncement(title: String, body: String, author: String, pinned: Bool) {
        let item = AnnouncementRecord(
            id: "a-\(Int(Date().timeIntervalSince1970 * 1000))",
            title: title.trimmingCharacters(in: .whitespaces),
            body: body.trimmingCharacters(in: .whitespaces),
            author: author,
            pinned: pinned,
            createdAtIso: ISO8601DateFormatter().string(from: Date())
        )
        state.announcements.insert(item, at: 0)
        persist()
    }

    public func setTrackPickMode(_ mode: String) {
        state.trackPickMode = mode
        persist()
    }

    public func resetDemoData() {
        state = DemoSeeder.createDefaultState(content: content)
        sihBought = [:]
        persist()
    }

    public func saveBenchSnapshot(name: String, parts: [SystemPartInstance], env: SystemEnvironment) {
        let snap = SavedBenchSnapshot(
            id: "snap-\(Int(Date().timeIntervalSince1970 * 1000))",
            name: name.trimmingCharacters(in: .whitespaces).isEmpty ? "Bench \(parts.count) parts" : name,
            parts: parts,
            env: env,
            savedAtIso: ISO8601DateFormatter().string(from: Date())
        )
        snapshots.insert(snap, at: 0)
        persist()
    }

    public func deleteBenchSnapshot(_ id: String) {
        snapshots.removeAll { $0.id == id }
        persist()
    }

    public func exportCsvReport() -> String {
        var rows = ["team,track,members,parts_held,path_done,score"]
        for t in state.teams {
            let held = t.heldParts.values.reduce(0, +)
            let done = t.pathDone.values.filter { $0 }.count
            let sc = state.scores.first(where: { $0.teamId == t.id })?.teamMarks.values.reduce(0, +) ?? 0
            rows.append("\"\(t.name)\",\(t.trackId ?? 0),\(t.memberEmails.count),\(held),\(done),\(sc)")
        }
        return rows.joined(separator: "\n")
    }

    public func buildCommandIndex(isHost: Bool) -> [CommandSearchItem] {
        var items = [
            CommandSearchItem(id: "nav:bench", group: "3D Studio & Tools", title: "3D Multi-Part System Bench", subtitle: "Wire parts & check GPIO usability in 3D", destination: "bench"),
            CommandSearchItem(id: "nav:resistor", group: "3D Studio & Tools", title: "Resistor & 5V->3.3V Divider Lab", subtitle: "4/5-band decoder and divider safety math", destination: "resistor"),
            CommandSearchItem(id: "nav:serial", group: "3D Studio & Tools", title: "BLE & Wi-Fi Serial Monitor", subtitle: "Live ESP32 BLE NUS / TCP telemetry & loopback", destination: "serial"),
            CommandSearchItem(id: "nav:scanner", group: "3D Studio & Tools", title: "Camera Part Scanner", subtitle: "Identify modules with camera or offline matcher", destination: "scanner"),
            CommandSearchItem(id: "nav:sih27", group: "SIH'27", title: "SIH 2027 Hardware Design Plan", subtitle: "156 problems, 4 tiers, 8 ideas, battery & demo tools", destination: "sih27"),
            CommandSearchItem(id: "nav:path", group: "Navigation", title: "Build Path (Weeks 1-4)", subtitle: "Track step-by-step hardware milestones", destination: "path"),
            CommandSearchItem(id: "nav:team", group: "Navigation", title: "Team & Track Roster", subtitle: "Roles, join code, and track kit list", destination: "team"),
            CommandSearchItem(id: "nav:submit", group: "Navigation", title: "Milestone Submissions", subtitle: "Submit M1-M3 URLs, notes & inspect mentor feedback", destination: "submit"),
            CommandSearchItem(id: "nav:doubts", group: "Navigation", title: "Doubts Q&A", subtitle: "Ask mentors or inspect public Q&A threads", destination: "doubts"),
            CommandSearchItem(id: "nav:progress", group: "Navigation", title: "Progress, Badges & Leaderboard", subtitle: "Attendance ring, earned badges & team rankings", destination: "progress"),
            CommandSearchItem(id: "nav:gpio", group: "3D Studio & Tools", title: "ESP32 30-Pin Reference Matrix", subtitle: "Check ADC1 vs ADC2, Flash, Boot & I2C safety pins", destination: "gpio"),
            CommandSearchItem(id: "nav:about", group: "Profile", title: "Programme Guide & Assessment", subtitle: "Rubric /100 breakdown, roles & workshop schedule", destination: "about"),
            CommandSearchItem(id: "nav:account", group: "Profile", title: "Profile, Privacy & Settings", subtitle: "Edit profile, Gemini key, privacy/terms & delete account", destination: "account"),
        ]
        if isHost {
            items.append(CommandSearchItem(id: "host:home", group: "Host Console", title: "Organiser Console", subtitle: "Parts desk, attendance, submissions & scoring", destination: "host"))
        }
        for p in content.parts {
            items.append(CommandSearchItem(id: "part:\(p.id)", group: "Hardware Library", title: p.name, subtitle: p.tagline, destination: "part:\(p.id)"))
        }
        for g in content.gpioInfo {
            var bits: [String] = []
            if g.flash { bits.append("SPI Flash NEVER USE") }
            if let a = g.adc { bits.append("ADC\(a.unit) ch\(a.channel)") }
            if let i2c = g.i2cDefault { bits.append("I2C \(i2c.uppercased())") }
            if let v = g.vspi { bits.append("VSPI \(v.uppercased())") }
            if g.inputOnly { bits.append("Input-only") }
            if g.strapping { bits.append("Boot strapping") }
            items.append(CommandSearchItem(id: "gpio:\(g.gpio)", group: "ESP32 Pin Reference", title: "GPIO \(g.gpio)", subtitle: bits.isEmpty ? "General purpose GPIO" : bits.joined(separator: " • "), destination: "gpio"))
        }
        return items
    }

    func persist() {
        let blob = PersistedBlob(
            state: state,
            snapshots: snapshots,
            sihBought: sihBought,
            sihScores: sihScores,
            sihProblemTitle: sihProblemTitle
        )
        if let data = try? JSONEncoder().encode(blob) {
            try? data.write(to: storeFileUrl, options: [.atomic])
        }
    }
}
