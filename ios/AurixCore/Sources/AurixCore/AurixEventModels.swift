import Foundation

public enum HostLevel: String, Codable, Sendable, CaseIterable {
    case lead
    case mentor
    case volunteer

    public var label: String {
        switch self {
        case .lead: "Lead host"
        case .mentor: "Mentor"
        case .volunteer: "Lab volunteer"
        }
    }

    public var help: String {
        switch self {
        case .lead: "Everything: teams, tracks, scoring, reports and hosts."
        case .mentor: "Answers doubts, reviews submissions and marks attendance."
        case .volunteer: "Issues and returns parts and marks attendance at the lab desk."
        }
    }
}

public enum Capability: String, Codable, Sendable, CaseIterable {
    case issueManage = "issue.manage"
    case stockView = "stock.view"
    case teamsView = "teams.view"
    case teamsManage = "teams.manage"
    case tracksManage = "tracks.manage"
    case doubtsManage = "doubts.manage"
    case submissionsReview = "submissions.review"
    case announcementsManage = "announcements.manage"
    case scoringManage = "scoring.manage"
    case reportsView = "reports.view"
    case activityView = "activity.view"
    case hostsManage = "hosts.manage"
    case attendanceMark = "attendance.mark"
}

public enum PermissionEngine {
    private static let map: [HostLevel: Set<Capability>] = [
        .lead: Set(Capability.allCases),
        .mentor: [.stockView, .teamsView, .doubtsManage, .submissionsReview, .announcementsManage, .scoringManage, .reportsView, .activityView, .attendanceMark],
        .volunteer: [.issueManage, .stockView, .teamsView, .attendanceMark],
    ]

    public static func can(_ level: HostLevel, _ capability: Capability) -> Bool {
        map[level]?.contains(capability) ?? false
    }
}

public struct Persona: Identifiable, Codable, Sendable, Hashable {
    public var id: String { email }
    public let email: String
    public let name: String
    public let blurb: String
    public let group: String
}

public enum DemoPersonas {
    public static let eventCode = "DEMO2026"
    public static let all: [Persona] = [
        Persona(email: "lead@demo.aurix.test", name: "Demo Lead", blurb: "Lead host: everything", group: "Host console"),
        Persona(email: "mentor@demo.aurix.test", name: "Demo Mentor", blurb: "Mentor: doubts and submissions", group: "Host console"),
        Persona(email: "volunteer@demo.aurix.test", name: "Demo Volunteer", blurb: "Lab volunteer: issue and return parts", group: "Host console"),
        Persona(email: "aarav@demo.aurix.test", name: "Aarav Nanda", blurb: "Team Nova, Track 1, full kit, M1 approved", group: "Participant"),
        Persona(email: "diya@demo.aurix.test", name: "Diya Mishra", blurb: "Team Pulse, Track 1, partial kit", group: "Participant"),
        Persona(email: "kabir@demo.aurix.test", name: "Kabir Das", blurb: "Team Vector, Track 3, nothing issued yet", group: "Participant"),
        Persona(email: "meera@demo.aurix.test", name: "Meera Rath", blurb: "Team Helix, no track yet, can pick", group: "Participant"),
        Persona(email: "newcomer@demo.aurix.test", name: "Newcomer", blurb: "Not registered: sees the join screen. Event code: DEMO2026", group: "Participant"),
    ]
}

public struct HostRecord: Identifiable, Codable, Sendable, Hashable {
    public var id: String { email }
    public let email: String
    public let name: String
    public let level: HostLevel
    public var active: Bool

    public init(email: String, name: String, level: HostLevel, active: Bool) {
        self.email = email
        self.name = name
        self.level = level
        self.active = active
    }
}

public struct MemberRecord: Identifiable, Codable, Sendable, Hashable {
    public var id: String { email }
    public let email: String
    public let name: String
    public let regNo: String
    public let branch: String
    public var teamId: String?
    public var status: String // invited | active
    public var presentCount: Int
    public var streak: Int

    public init(email: String, name: String, regNo: String, branch: String, teamId: String?, status: String, presentCount: Int, streak: Int) {
        self.email = email
        self.name = name
        self.regNo = regNo
        self.branch = branch
        self.teamId = teamId
        self.status = status
        self.presentCount = presentCount
        self.streak = streak
    }
}

public struct TeamRecord: Identifiable, Codable, Sendable, Hashable {
    public let id: String
    public var name: String
    public let code: String
    public var memberEmails: [String]
    public var roles: [String: String]
    public var section: String?
    public var trackId: Int?
    public var heldParts: [String: Int]
    public var pathDone: [String: Bool]

    public init(id: String, name: String, code: String, memberEmails: [String], roles: [String: String], section: String?, trackId: Int?, heldParts: [String: Int], pathDone: [String: Bool]) {
        self.id = id
        self.name = name
        self.code = code
        self.memberEmails = memberEmails
        self.roles = roles
        self.section = section
        self.trackId = trackId
        self.heldParts = heldParts
        self.pathDone = pathDone
    }
}

public struct LedgerEntry: Identifiable, Codable, Sendable, Hashable {
    public let id: String
    public let teamId: String
    public let teamName: String
    public let partId: String
    public let delta: Int
    public let note: String
    public let actorName: String
    public let atIso: String

    public init(id: String, teamId: String, teamName: String, partId: String, delta: Int, note: String, actorName: String, atIso: String) {
        self.id = id
        self.teamId = teamId
        self.teamName = teamName
        self.partId = partId
        self.delta = delta
        self.note = note
        self.actorName = actorName
        self.atIso = atIso
    }
}

public struct DoubtRecord: Identifiable, Codable, Sendable, Hashable {
    public let id: String
    public let teamId: String
    public let teamName: String
    public let authorEmail: String
    public let authorName: String
    public let title: String
    public let body: String
    public let partId: String?
    public var resolved: Bool
    public var reply: String?
    public var replyBy: String?
    public let createdAtIso: String

    public init(id: String, teamId: String, teamName: String, authorEmail: String, authorName: String, title: String, body: String, partId: String?, resolved: Bool, reply: String?, replyBy: String?, createdAtIso: String) {
        self.id = id
        self.teamId = teamId
        self.teamName = teamName
        self.authorEmail = authorEmail
        self.authorName = authorName
        self.title = title
        self.body = body
        self.partId = partId
        self.resolved = resolved
        self.reply = reply
        self.replyBy = replyBy
        self.createdAtIso = createdAtIso
    }
}

public struct SubmissionRecord: Identifiable, Codable, Sendable, Hashable {
    public let id: String
    public let teamId: String
    public let teamName: String
    public let milestoneId: String
    public var links: [String: String]
    public var status: String // pending | approved | changes
    public var reviewerNote: String?
    public let updatedAtIso: String

    public init(id: String, teamId: String, teamName: String, milestoneId: String, links: [String: String], status: String, reviewerNote: String?, updatedAtIso: String) {
        self.id = id
        self.teamId = teamId
        self.teamName = teamName
        self.milestoneId = milestoneId
        self.links = links
        self.status = status
        self.reviewerNote = reviewerNote
        self.updatedAtIso = updatedAtIso
    }
}

public struct ScoreRecord: Identifiable, Codable, Sendable, Hashable {
    public var id: String { teamId }
    public let teamId: String
    public let teamName: String
    public var teamMarks: [String: Int]
    public var vivaMarks: [String: Int]
    public var comment: String

    public init(teamId: String, teamName: String, teamMarks: [String: Int], vivaMarks: [String: Int], comment: String) {
        self.teamId = teamId
        self.teamName = teamName
        self.teamMarks = teamMarks
        self.vivaMarks = vivaMarks
        self.comment = comment
    }
}

public struct AnnouncementRecord: Identifiable, Codable, Sendable, Hashable {
    public let id: String
    public let title: String
    public let body: String
    public let author: String
    public var pinned: Bool
    public let createdAtIso: String

    public init(id: String, title: String, body: String, author: String, pinned: Bool, createdAtIso: String) {
        self.id = id
        self.title = title
        self.body = body
        self.author = author
        self.pinned = pinned
        self.createdAtIso = createdAtIso
    }
}

public struct EventState: Codable, Sendable {
    public var editionName: String
    public var joinCode: String
    public var trackPickMode: String // closed | open | locked
    public var hosts: [HostRecord]
    public var members: [MemberRecord]
    public var teams: [TeamRecord]
    public var stock: [String: Int]
    public var ledger: [LedgerEntry]
    public var doubts: [DoubtRecord]
    public var submissions: [SubmissionRecord]
    public var scores: [ScoreRecord]
    public var announcements: [AnnouncementRecord]
    public var activity: [String]
}

public enum DemoSeeder {
    public static func createDefaultState(content: AurixContentBundle) -> EventState {
        let now = "2026-12-11T10:00:00Z"
        let hosts = [
            HostRecord(email: "lead@demo.aurix.test", name: "Demo Lead", level: .lead, active: true),
            HostRecord(email: "mentor@demo.aurix.test", name: "Demo Mentor", level: .mentor, active: true),
            HostRecord(email: "volunteer@demo.aurix.test", name: "Demo Volunteer", level: .volunteer, active: true),
        ]

        let defs: [(String, String, String?, [String: Int])] = [
            ("t-nova", "Team Nova", "A", content.familyKit["motion-flow"] ?? [:]),
            ("t-pulse", "Team Pulse", "A", ["esp32": 1, "breadboard": 1, "hcsr04": 1]),
            ("t-orbit", "Team Orbit", "A", content.familyKit["motion-flow"] ?? [:]),
            ("t-vector", "Team Vector", "A", [:]),
            ("t-photon", "Team Photon", "B", content.familyKit["access-trust"] ?? [:]),
            ("t-quanta", "Team Quanta", "B", content.familyKit["environment-safety"] ?? [:]),
            ("t-helix", "Team Helix", "B", ["esp32": 1, "breadboard": 1]),
            ("t-zenith", "Team Zenith", "B", [:]),
        ]
        let trackMap: [String: Int?] = [
            "t-nova": 1, "t-pulse": 1, "t-orbit": 2, "t-vector": 3,
            "t-photon": 3, "t-quanta": 5, "t-helix": nil, "t-zenith": nil,
        ]
        let personaLead: [String: (String, String)] = [
            "t-nova": ("aarav@demo.aurix.test", "Aarav Nanda"),
            "t-pulse": ("diya@demo.aurix.test", "Diya Mishra"),
            "t-vector": ("kabir@demo.aurix.test", "Kabir Das"),
            "t-helix": ("meera@demo.aurix.test", "Meera Rath"),
        ]
        let sampleFirst = ["Ishaan", "Anaya", "Rohan", "Saanvi", "Vihaan", "Tara", "Arjun", "Myra", "Neel", "Riya", "Advait", "Kiara", "Dev", "Pari"]
        let sampleLast = ["Patra", "Sahoo", "Behera", "Mohanty", "Panda", "Swain", "Rath", "Das"]
        let roleNames = ["Hardware lead", "Firmware lead", "Cloud and data lead", "Documentation lead", "Integrator"]

        var members: [MemberRecord] = []
        var teams: [TeamRecord] = []
        var idx = 0
        for (ti, d) in defs.enumerated() {
            var teamEmails: [String] = []
            var roles: [String: String] = [:]
            for seat in 0..<5 {
                let email: String
                let name: String
                if seat == 0, let p = personaLead[d.0] {
                    email = p.0
                    name = p.1
                } else {
                    let f = sampleFirst[idx % sampleFirst.count]
                    let l = sampleLast[(idx * 3) % sampleLast.count]
                    email = "\(f.lowercased()).\(idx)@demo.aurix.test"
                    name = "\(f) \(l)"
                }
                members.append(MemberRecord(
                    email: email,
                    name: name,
                    regNo: "2441\(100 + idx)",
                    branch: seat % 2 == 0 ? "CSE" : "ECE",
                    teamId: d.0,
                    status: "active",
                    presentCount: seat == 0 ? 3 : 2,
                    streak: seat == 0 ? 3 : 1
                ))
                teamEmails.append(email)
                roles[email] = roleNames[seat]
                idx += 1
            }
            var pathDone: [String: Bool] = [:]
            if d.0 == "t-nova" {
                let steps = content.pathStepsByTrack["1"]?.flatMap(\.steps).prefix(6) ?? []
                for st in steps { pathDone[st.id] = true }
            }
            teams.append(TeamRecord(
                id: d.0,
                name: d.1,
                code: "\(d.1.suffix(4).uppercased())\(20 + ti)",
                memberEmails: teamEmails,
                roles: roles,
                section: d.2,
                trackId: trackMap[d.0] ?? nil,
                heldParts: d.3,
                pathDone: pathDone
            ))
        }

        let ledger = [
            LedgerEntry(id: "l-1", teamId: "t-nova", teamName: "Team Nova", partId: "esp32", delta: 1, note: "Track 1 Motion & Flow starter issue", actorName: "Demo Volunteer", atIso: now),
            LedgerEntry(id: "l-2", teamId: "t-nova", teamName: "Team Nova", partId: "hcsr04", delta: 2, note: "Matched ultrasonic pair", actorName: "Demo Volunteer", atIso: now),
            LedgerEntry(id: "l-3", teamId: "t-pulse", teamName: "Team Pulse", partId: "esp32", delta: 1, note: "Partial kit desk handout", actorName: "Demo Volunteer", atIso: now),
        ]

        let doubts = [
            DoubtRecord(id: "d-1", teamId: "t-pulse", teamName: "Team Pulse", authorEmail: "diya@demo.aurix.test", authorName: "Diya Mishra", title: "HC-SR04 ECHO pin into ESP32", body: "Do we really need two resistors on ECHO or can we wire ECHO directly to GPIO26?", partId: "hcsr04", resolved: true, reply: "Always wire the 1 kOhm + 2 kOhm divider on ECHO so GPIO26 stays at ~3.3 V instead of 5 V.", replyBy: "Demo Mentor", createdAtIso: now),
            DoubtRecord(id: "d-2", teamId: "t-quanta", teamName: "Team Quanta", authorEmail: "mentor@demo.aurix.test", authorName: "Demo Mentor", title: "MQ-2 AO reading returns zeros with Wi-Fi", body: "We wired MQ-2 AO to GPIO13 and Wi-Fi broke analogRead.", partId: "mq2", resolved: false, reply: nil, replyBy: nil, createdAtIso: now),
        ]

        let submissions = [
            SubmissionRecord(id: "sub-nova-m1", teamId: "t-nova", teamName: "Team Nova", milestoneId: "m1", links: ["kit-photo": "https://drive.google.com/example-kit", "bench-log": "https://docs.google.com/example-log"], status: "approved", reviewerNote: "Clean 30/100/200 cm ultrasonic log.", updatedAtIso: now),
            SubmissionRecord(id: "sub-quanta-m1", teamId: "t-quanta", teamName: "Team Quanta", milestoneId: "m1", links: ["kit-photo": "https://drive.google.com/example-quanta"], status: "pending", reviewerNote: nil, updatedAtIso: now),
        ]

        let scores = [
            ScoreRecord(teamId: "t-nova", teamName: "Team Nova", teamMarks: ["m1": 6, "m2": 5, "prototype": 31, "documentation": 16], vivaMarks: ["aarav@demo.aurix.test": 17], comment: "Consistent 3D bench documentation and calibrated drop logs."),
            ScoreRecord(teamId: "t-quanta", teamName: "Team Quanta", teamMarks: ["m1": 5, "prototype": 28, "documentation": 14], vivaMarks: [:], comment: "Good OLED readout; move MQ-2 AO to ADC1 GPIO34."),
        ]

        let announcements = [
            AnnouncementRecord(id: "a-1", title: "M1 Checkpoint Open & Divider Rule", body: "All HC-SR04 ECHO and MQ-2 AO lines must pass through a 3.3 V divider before connecting to ESP32 GPIOs.", author: "Demo Lead", pinned: true, createdAtIso: now),
            AnnouncementRecord(id: "a-2", title: "SIH'27 Hardware Platform Preview", body: "Check the SIH'27 plan tab for the ESP32-S3 shared node architecture, power calculator, and 8 project specs.", author: "Demo Mentor", pinned: false, createdAtIso: now),
        ]

        return EventState(
            editionName: "AURIX IoT Lab (offline ready)",
            joinCode: DemoPersonas.eventCode,
            trackPickMode: "open",
            hosts: hosts,
            members: members,
            teams: teams,
            stock: content.labStock,
            ledger: ledger,
            doubts: doubts,
            submissions: submissions,
            scores: scores,
            announcements: announcements,
            activity: ["Seeded offline Week-2 workshop snapshot (\(teams.count) teams, \(members.count) members)"]
        )
    }
}
