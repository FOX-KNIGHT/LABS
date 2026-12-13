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
    public var via: String
    public var addedBy: String
    public var addedAtIso: String

    public init(email: String, name: String, level: HostLevel, active: Bool, via: String = "list", addedBy: String = "", addedAtIso: String = "") {
        self.email = email
        self.name = name
        self.level = level
        self.active = active
        self.via = via
        self.addedBy = addedBy
        self.addedAtIso = addedAtIso
    }

    public init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        email = try c.decode(String.self, forKey: .email)
        name = try c.decode(String.self, forKey: .name)
        level = try c.decode(HostLevel.self, forKey: .level)
        active = try c.decode(Bool.self, forKey: .active)
        via = try c.decodeIfPresent(String.self, forKey: .via) ?? "list"
        addedBy = try c.decodeIfPresent(String.self, forKey: .addedBy) ?? ""
        addedAtIso = try c.decodeIfPresent(String.self, forKey: .addedAtIso) ?? ""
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
    public var trackPickedAtIso: String?
    public var heldParts: [String: Int]
    public var pathDone: [String: Bool]
    public var source: String // seed | self | host | import

    public init(
        id: String,
        name: String,
        code: String,
        memberEmails: [String],
        roles: [String: String],
        section: String?,
        trackId: Int?,
        heldParts: [String: Int],
        pathDone: [String: Bool],
        trackPickedAtIso: String? = nil,
        source: String = "seed"
    ) {
        self.id = id
        self.name = name
        self.code = code
        self.memberEmails = memberEmails
        self.roles = roles
        self.section = section
        self.trackId = trackId
        self.trackPickedAtIso = trackPickedAtIso
        self.heldParts = heldParts
        self.pathDone = pathDone
        self.source = source
    }

    public init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        id = try c.decode(String.self, forKey: .id)
        name = try c.decode(String.self, forKey: .name)
        code = try c.decode(String.self, forKey: .code)
        memberEmails = try c.decode([String].self, forKey: .memberEmails)
        roles = try c.decode([String: String].self, forKey: .roles)
        section = try c.decodeIfPresent(String.self, forKey: .section)
        trackId = try c.decodeIfPresent(Int.self, forKey: .trackId)
        trackPickedAtIso = try c.decodeIfPresent(String.self, forKey: .trackPickedAtIso)
        heldParts = try c.decode([String: Int].self, forKey: .heldParts)
        pathDone = try c.decode([String: Bool].self, forKey: .pathDone)
        source = try c.decodeIfPresent(String.self, forKey: .source) ?? "seed"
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

public struct DoubtReply: Identifiable, Codable, Sendable, Hashable {
    public let id: String
    public var by: String
    public var byName: String
    public let side: String // member | host
    public let text: String
    public let atIso: String

    public init(id: String, by: String, byName: String, side: String, text: String, atIso: String) {
        self.id = id
        self.by = by
        self.byName = byName
        self.side = side
        self.text = text
        self.atIso = atIso
    }
}

public struct DoubtRecord: Identifiable, Codable, Sendable, Hashable {
    public let id: String
    public let teamId: String
    public let teamName: String
    public var trackId: Int?
    public var authorEmail: String
    public var authorName: String
    public let title: String
    public let body: String
    public let category: String // wiring | code | parts | other
    public let partId: String?
    public var resolved: Bool
    public var status: String // open | answered | resolved
    public var isPublic: Bool
    public var reply: String?
    public var replyBy: String?
    public var replies: [DoubtReply]
    public let createdAtIso: String
    public var updatedAtIso: String

    public init(
        id: String,
        teamId: String,
        teamName: String,
        authorEmail: String,
        authorName: String,
        title: String,
        body: String,
        partId: String?,
        resolved: Bool,
        reply: String?,
        replyBy: String?,
        createdAtIso: String,
        trackId: Int? = nil,
        category: String = "wiring",
        status: String? = nil,
        isPublic: Bool = false,
        replies: [DoubtReply]? = nil,
        updatedAtIso: String? = nil
    ) {
        self.id = id
        self.teamId = teamId
        self.teamName = teamName
        self.trackId = trackId
        self.authorEmail = authorEmail
        self.authorName = authorName
        self.title = title
        self.body = body
        self.category = category
        self.partId = partId
        self.resolved = resolved
        self.status = status ?? (resolved ? "resolved" : (reply != nil ? "answered" : "open"))
        self.isPublic = isPublic
        self.reply = reply
        self.replyBy = replyBy
        if let replies {
            self.replies = replies
        } else if let reply, !reply.isEmpty {
            self.replies = [DoubtReply(id: "\(id)-r1", by: "mentor@aurix", byName: replyBy ?? "Mentor", side: "host", text: reply, atIso: createdAtIso)]
        } else {
            self.replies = []
        }
        self.createdAtIso = createdAtIso
        self.updatedAtIso = updatedAtIso ?? createdAtIso
    }

    public init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        id = try c.decode(String.self, forKey: .id)
        teamId = try c.decode(String.self, forKey: .teamId)
        teamName = try c.decode(String.self, forKey: .teamName)
        trackId = try c.decodeIfPresent(Int.self, forKey: .trackId)
        authorEmail = try c.decode(String.self, forKey: .authorEmail)
        authorName = try c.decode(String.self, forKey: .authorName)
        title = try c.decode(String.self, forKey: .title)
        body = try c.decode(String.self, forKey: .body)
        category = try c.decodeIfPresent(String.self, forKey: .category) ?? "wiring"
        partId = try c.decodeIfPresent(String.self, forKey: .partId)
        resolved = try c.decode(Bool.self, forKey: .resolved)
        reply = try c.decodeIfPresent(String.self, forKey: .reply)
        replyBy = try c.decodeIfPresent(String.self, forKey: .replyBy)
        isPublic = try c.decodeIfPresent(Bool.self, forKey: .isPublic) ?? false
        createdAtIso = try c.decode(String.self, forKey: .createdAtIso)
        updatedAtIso = try c.decodeIfPresent(String.self, forKey: .updatedAtIso) ?? createdAtIso
        if let r = try c.decodeIfPresent([DoubtReply].self, forKey: .replies) {
            replies = r
        } else if let reply, !reply.isEmpty {
            replies = [DoubtReply(id: "\(id)-r1", by: "mentor@aurix", byName: replyBy ?? "Mentor", side: "host", text: reply, atIso: createdAtIso)]
        } else {
            replies = []
        }
        status = try c.decodeIfPresent(String.self, forKey: .status) ?? (resolved ? "resolved" : (replies.contains { $0.side == "host" } ? "answered" : "open"))
    }
}

public struct SubmissionRecord: Identifiable, Codable, Sendable, Hashable {
    public let id: String
    public let teamId: String
    public let teamName: String
    public let milestoneId: String
    public var links: [String: String]
    public var note: String
    public var status: String // pending | approved | changes
    public var version: Int
    public var submittedBy: String?
    public var reviewerNote: String?
    public var reviewedBy: String?
    public var reviewedAtIso: String?
    public var updatedAtIso: String

    public init(
        id: String,
        teamId: String,
        teamName: String,
        milestoneId: String,
        links: [String: String],
        status: String,
        reviewerNote: String?,
        updatedAtIso: String,
        note: String = "",
        version: Int = 1,
        submittedBy: String? = nil,
        reviewedBy: String? = nil,
        reviewedAtIso: String? = nil
    ) {
        self.id = id
        self.teamId = teamId
        self.teamName = teamName
        self.milestoneId = milestoneId
        self.links = links
        self.note = note
        self.status = status
        self.version = version
        self.submittedBy = submittedBy
        self.reviewerNote = reviewerNote
        self.reviewedBy = reviewedBy
        self.reviewedAtIso = reviewedAtIso
        self.updatedAtIso = updatedAtIso
    }

    public init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        id = try c.decode(String.self, forKey: .id)
        teamId = try c.decode(String.self, forKey: .teamId)
        teamName = try c.decode(String.self, forKey: .teamName)
        milestoneId = try c.decode(String.self, forKey: .milestoneId)
        links = try c.decode([String: String].self, forKey: .links)
        note = try c.decodeIfPresent(String.self, forKey: .note) ?? ""
        status = try c.decode(String.self, forKey: .status)
        version = try c.decodeIfPresent(Int.self, forKey: .version) ?? 1
        submittedBy = try c.decodeIfPresent(String.self, forKey: .submittedBy)
        reviewerNote = try c.decodeIfPresent(String.self, forKey: .reviewerNote)
        reviewedBy = try c.decodeIfPresent(String.self, forKey: .reviewedBy)
        reviewedAtIso = try c.decodeIfPresent(String.self, forKey: .reviewedAtIso)
        updatedAtIso = try c.decode(String.self, forKey: .updatedAtIso)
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

    public func teamTotal(rubric: RubricDef) -> Int {
        rubric.team.reduce(0) { $0 + (teamMarks[$1.key] ?? 0) }
    }

    public func vivaAverage() -> Double? {
        guard !vivaMarks.isEmpty else { return nil }
        let sum = vivaMarks.values.reduce(0, +)
        return Double(sum) / Double(vivaMarks.count)
    }

    public func overallTotal(rubric: RubricDef) -> Double {
        let base = Double(teamTotal(rubric: rubric))
        let viva = vivaAverage() ?? 0.0
        return ((base + viva) * 10.0).rounded() / 10.0
    }
}

public struct AnnouncementRecord: Identifiable, Codable, Sendable, Hashable {
    public let id: String
    public let title: String
    public let body: String
    public let author: String
    public var pinned: Bool
    public var trackId: Int?
    public let createdAtIso: String

    public init(id: String, title: String, body: String, author: String, pinned: Bool, createdAtIso: String, trackId: Int? = nil) {
        self.id = id
        self.title = title
        self.body = body
        self.author = author
        self.pinned = pinned
        self.trackId = trackId
        self.createdAtIso = createdAtIso
    }

    public init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        id = try c.decode(String.self, forKey: .id)
        title = try c.decode(String.self, forKey: .title)
        body = try c.decode(String.self, forKey: .body)
        author = try c.decode(String.self, forKey: .author)
        pinned = try c.decode(Bool.self, forKey: .pinned)
        trackId = try c.decodeIfPresent(Int.self, forKey: .trackId)
        createdAtIso = try c.decode(String.self, forKey: .createdAtIso)
    }
}

public enum AttendanceStatus: String, Codable, Sendable, CaseIterable {
    case present
    case late
    case absent
    case excused

    public var label: String {
        switch self {
        case .present: "Present"
        case .late: "Late"
        case .absent: "Absent"
        case .excused: "Excused"
        }
    }
}

public struct AttendanceRecord: Identifiable, Codable, Sendable, Hashable {
    public let id: String
    public let session: Int
    public let email: String
    public let name: String
    public var teamId: String?
    public var status: AttendanceStatus
    public var note: String
    public var markedBy: String
    public var markedByName: String
    public var markedAtIso: String

    public init(
        session: Int,
        email: String,
        name: String,
        teamId: String?,
        status: AttendanceStatus,
        note: String = "",
        markedBy: String,
        markedByName: String,
        markedAtIso: String
    ) {
        self.id = "\(session)__\(email)"
        self.session = session
        self.email = email
        self.name = name
        self.teamId = teamId
        self.status = status
        self.note = note
        self.markedBy = markedBy
        self.markedByName = markedByName
        self.markedAtIso = markedAtIso
    }
}

public struct SwapRequestRecord: Identifiable, Codable, Sendable, Hashable {
    public let id: String
    public var requester: String
    public var requesterName: String
    public let teamId: String
    public let teamName: String
    public let kind: String // swap | move
    public var withEmail: String?
    public var withName: String?
    public let toTeamId: String?
    public let toTeamName: String?
    public var reason: String
    public var status: String // pending | approved | rejected | cancelled
    public let createdAtIso: String
    public var decidedBy: String?
    public var decidedAtIso: String?
    public var decisionNote: String

    public init(
        id: String,
        requester: String,
        requesterName: String,
        teamId: String,
        teamName: String,
        kind: String,
        withEmail: String? = nil,
        withName: String? = nil,
        toTeamId: String? = nil,
        toTeamName: String? = nil,
        reason: String,
        status: String = "pending",
        createdAtIso: String,
        decidedBy: String? = nil,
        decidedAtIso: String? = nil,
        decisionNote: String = ""
    ) {
        self.id = id
        self.requester = requester
        self.requesterName = requesterName
        self.teamId = teamId
        self.teamName = teamName
        self.kind = kind
        self.withEmail = withEmail
        self.withName = withName
        self.toTeamId = toTeamId
        self.toTeamName = toTeamName
        self.reason = reason
        self.status = status
        self.createdAtIso = createdAtIso
        self.decidedBy = decidedBy
        self.decidedAtIso = decidedAtIso
        self.decisionNote = decisionNote
    }
}

public struct HostCodeRecord: Identifiable, Codable, Sendable, Hashable {
    public var id: String { code }
    public let code: String
    public let level: HostLevel
    public let maxUses: Int
    public var uses: Int
    public var usedBy: [String]
    public let expiresAtIso: String
    public var revoked: Bool
    public let note: String
    public let createdBy: String
    public let createdAtIso: String

    public init(
        code: String,
        level: HostLevel,
        maxUses: Int,
        uses: Int = 0,
        usedBy: [String] = [],
        expiresAtIso: String,
        revoked: Bool = false,
        note: String,
        createdBy: String,
        createdAtIso: String
    ) {
        self.code = code
        self.level = level
        self.maxUses = maxUses
        self.uses = uses
        self.usedBy = usedBy
        self.expiresAtIso = expiresAtIso
        self.revoked = revoked
        self.note = note
        self.createdBy = createdBy
        self.createdAtIso = createdAtIso
    }
}

public struct EventState: Codable, Sendable {
    public var editionName: String
    public var joinCode: String
    public var joinMode: String // code | domain | roster
    public var allowedDomains: [String]
    public var trackPickMode: String // closed | turns | open | locked
    public var seatsPerTrack: Int
    public var maxTeamSize: Int
    public var scanLimit: Int
    public var scannerOn: Bool
    public var scannerLaptop: Bool
    public var selfFormation: Bool
    public var swapRequestsEnabled: Bool
    public var showLeaderboard: Bool
    public var liveRefresh: Bool
    public var eventPaused: Bool
    public var startDateIso: String
    public var milestoneOpen: [String: Bool]
    public var milestoneDue: [String: String]
    public var pickOrder: [String]
    public var hosts: [HostRecord]
    public var hostCodes: [HostCodeRecord]
    public var members: [MemberRecord]
    public var teams: [TeamRecord]
    public var swaps: [SwapRequestRecord]
    public var attendance: [AttendanceRecord]
    public var stock: [String: Int]
    public var stockWrittenOff: [String: Int]
    public var ledger: [LedgerEntry]
    public var doubts: [DoubtRecord]
    public var submissions: [SubmissionRecord]
    public var scores: [ScoreRecord]
    public var announcements: [AnnouncementRecord]
    public var activity: [String]

    public init(
        editionName: String,
        joinCode: String,
        joinMode: String = "code",
        allowedDomains: [String] = ["soa.ac.in", "iter.soa.ac.in"],
        trackPickMode: String,
        seatsPerTrack: Int = 2,
        maxTeamSize: Int = 5,
        scanLimit: Int = 8,
        scannerOn: Bool = true,
        scannerLaptop: Bool = false,
        selfFormation: Bool = true,
        swapRequestsEnabled: Bool = true,
        showLeaderboard: Bool = true,
        liveRefresh: Bool = true,
        eventPaused: Bool = false,
        startDateIso: String = "2026-12-01",
        milestoneOpen: [String: Bool] = ["m1": true, "m2": true, "m3": false],
        milestoneDue: [String: String] = ["m1": "2026-12-18", "m2": "2027-01-08", "m3": "2027-01-22"],
        pickOrder: [String] = [],
        hosts: [HostRecord],
        hostCodes: [HostCodeRecord] = [],
        members: [MemberRecord],
        teams: [TeamRecord],
        swaps: [SwapRequestRecord] = [],
        attendance: [AttendanceRecord] = [],
        stock: [String: Int],
        stockWrittenOff: [String: Int] = [:],
        ledger: [LedgerEntry],
        doubts: [DoubtRecord],
        submissions: [SubmissionRecord],
        scores: [ScoreRecord],
        announcements: [AnnouncementRecord],
        activity: [String]
    ) {
        self.editionName = editionName
        self.joinCode = joinCode
        self.joinMode = joinMode
        self.allowedDomains = allowedDomains
        self.trackPickMode = trackPickMode
        self.seatsPerTrack = seatsPerTrack
        self.maxTeamSize = maxTeamSize
        self.scanLimit = scanLimit
        self.scannerOn = scannerOn
        self.scannerLaptop = scannerLaptop
        self.selfFormation = selfFormation
        self.swapRequestsEnabled = swapRequestsEnabled
        self.showLeaderboard = showLeaderboard
        self.liveRefresh = liveRefresh
        self.eventPaused = eventPaused
        self.startDateIso = startDateIso
        self.milestoneOpen = milestoneOpen
        self.milestoneDue = milestoneDue
        self.pickOrder = pickOrder
        self.hosts = hosts
        self.hostCodes = hostCodes
        self.members = members
        self.teams = teams
        self.swaps = swaps
        self.attendance = attendance
        self.stock = stock
        self.stockWrittenOff = stockWrittenOff
        self.ledger = ledger
        self.doubts = doubts
        self.submissions = submissions
        self.scores = scores
        self.announcements = announcements
        self.activity = activity
    }

    public init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        editionName = try c.decode(String.self, forKey: .editionName)
        joinCode = try c.decode(String.self, forKey: .joinCode)
        joinMode = try c.decodeIfPresent(String.self, forKey: .joinMode) ?? "code"
        allowedDomains = try c.decodeIfPresent([String].self, forKey: .allowedDomains) ?? ["soa.ac.in", "iter.soa.ac.in"]
        trackPickMode = try c.decode(String.self, forKey: .trackPickMode)
        seatsPerTrack = try c.decodeIfPresent(Int.self, forKey: .seatsPerTrack) ?? 2
        maxTeamSize = try c.decodeIfPresent(Int.self, forKey: .maxTeamSize) ?? 5
        scanLimit = try c.decodeIfPresent(Int.self, forKey: .scanLimit) ?? 8
        scannerOn = try c.decodeIfPresent(Bool.self, forKey: .scannerOn) ?? true
        scannerLaptop = try c.decodeIfPresent(Bool.self, forKey: .scannerLaptop) ?? false
        selfFormation = try c.decodeIfPresent(Bool.self, forKey: .selfFormation) ?? true
        swapRequestsEnabled = try c.decodeIfPresent(Bool.self, forKey: .swapRequestsEnabled) ?? true
        showLeaderboard = try c.decodeIfPresent(Bool.self, forKey: .showLeaderboard) ?? true
        liveRefresh = try c.decodeIfPresent(Bool.self, forKey: .liveRefresh) ?? true
        eventPaused = try c.decodeIfPresent(Bool.self, forKey: .eventPaused) ?? false
        startDateIso = try c.decodeIfPresent(String.self, forKey: .startDateIso) ?? "2026-12-01"
        milestoneOpen = try c.decodeIfPresent([String: Bool].self, forKey: .milestoneOpen) ?? ["m1": true, "m2": true, "m3": false]
        milestoneDue = try c.decodeIfPresent([String: String].self, forKey: .milestoneDue) ?? ["m1": "2026-12-18", "m2": "2027-01-08", "m3": "2027-01-22"]
        pickOrder = try c.decodeIfPresent([String].self, forKey: .pickOrder) ?? []
        hosts = try c.decode([HostRecord].self, forKey: .hosts)
        hostCodes = try c.decodeIfPresent([HostCodeRecord].self, forKey: .hostCodes) ?? []
        members = try c.decode([MemberRecord].self, forKey: .members)
        teams = try c.decode([TeamRecord].self, forKey: .teams)
        swaps = try c.decodeIfPresent([SwapRequestRecord].self, forKey: .swaps) ?? []
        attendance = try c.decodeIfPresent([AttendanceRecord].self, forKey: .attendance) ?? []
        stock = try c.decode([String: Int].self, forKey: .stock)
        stockWrittenOff = try c.decodeIfPresent([String: Int].self, forKey: .stockWrittenOff) ?? [:]
        ledger = try c.decode([LedgerEntry].self, forKey: .ledger)
        doubts = try c.decode([DoubtRecord].self, forKey: .doubts)
        submissions = try c.decode([SubmissionRecord].self, forKey: .submissions)
        scores = try c.decode([ScoreRecord].self, forKey: .scores)
        announcements = try c.decode([AnnouncementRecord].self, forKey: .announcements)
        activity = try c.decode([String].self, forKey: .activity)
    }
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
            DoubtRecord(id: "d-1", teamId: "t-pulse", teamName: "Team Pulse", authorEmail: "diya@demo.aurix.test", authorName: "Diya Mishra", title: "HC-SR04 ECHO pin into ESP32", body: "Do we really need two resistors on ECHO or can we wire ECHO directly to GPIO26?", partId: "hcsr04", resolved: true, reply: "Always wire the 1 kOhm + 2 kOhm divider on ECHO so GPIO26 stays at ~3.3 V instead of 5 V.", replyBy: "Demo Mentor", createdAtIso: now, trackId: 1, category: "wiring", status: "resolved", isPublic: true),
            DoubtRecord(id: "d-2", teamId: "t-quanta", teamName: "Team Quanta", authorEmail: "mentor@demo.aurix.test", authorName: "Demo Mentor", title: "MQ-2 AO reading returns zeros with Wi-Fi", body: "We wired MQ-2 AO to GPIO13 and Wi-Fi broke analogRead.", partId: "mq2", resolved: false, reply: nil, replyBy: nil, createdAtIso: now, trackId: 5, category: "wiring", status: "open", isPublic: false),
        ]

        let submissions = [
            SubmissionRecord(id: "sub-nova-m1", teamId: "t-nova", teamName: "Team Nova", milestoneId: "m1", links: ["kit-photo": "https://drive.google.com/example-kit", "bench-log": "https://docs.google.com/example-log"], status: "approved", reviewerNote: "Clean 30/100/200 cm ultrasonic log.", updatedAtIso: now, note: "Measured with 1 k + 2 k voltage divider on GPIO26.", version: 1, submittedBy: "aarav@demo.aurix.test", reviewedBy: "mentor@demo.aurix.test", reviewedAtIso: now),
            SubmissionRecord(id: "sub-quanta-m1", teamId: "t-quanta", teamName: "Team Quanta", milestoneId: "m1", links: ["kit-photo": "https://drive.google.com/example-quanta"], status: "pending", reviewerNote: nil, updatedAtIso: now, note: "Baseline MQ-2 + OLED bench wiring.", version: 1, submittedBy: "mentor@demo.aurix.test"),
        ]

        let scores = [
            ScoreRecord(teamId: "t-nova", teamName: "Team Nova", teamMarks: ["m1": 6, "m2": 5, "m3": 7, "prototype": 31, "documentation": 16], vivaMarks: ["aarav@demo.aurix.test": 17], comment: "Consistent 3D bench documentation and calibrated drop logs."),
            ScoreRecord(teamId: "t-quanta", teamName: "Team Quanta", teamMarks: ["m1": 5, "prototype": 28, "documentation": 14], vivaMarks: [:], comment: "Good OLED readout; move MQ-2 AO to ADC1 GPIO34."),
        ]

        let announcements = [
            AnnouncementRecord(id: "a-1", title: "M1 Checkpoint Open & Divider Rule", body: "All HC-SR04 ECHO and MQ-2 AO lines must pass through a 3.3 V divider before connecting to ESP32 GPIOs.", author: "Demo Lead", pinned: true, createdAtIso: now),
            AnnouncementRecord(id: "a-2", title: "SIH'27 Hardware Platform Preview", body: "Check the SIH'27 plan tab for the ESP32-S3 shared node architecture, power calculator, and 8 project specs.", author: "Demo Mentor", pinned: false, createdAtIso: now),
        ]

        var attendance: [AttendanceRecord] = []
        for m in members {
            for s in 1...min(3, max(1, m.presentCount)) {
                attendance.append(AttendanceRecord(session: s, email: m.email, name: m.name, teamId: m.teamId, status: .present, note: "", markedBy: "lead@demo.aurix.test", markedByName: "Demo Lead", markedAtIso: now))
            }
        }

        let hostCodes = [
            HostCodeRecord(code: "AURIXMNT2026", level: .mentor, maxUses: 5, uses: 1, usedBy: ["mentor@demo.aurix.test"], expiresAtIso: "2027-08-01T00:00:00Z", revoked: false, note: "Batch 2026 mentor onboarding", createdBy: "lead@demo.aurix.test", createdAtIso: now)
        ]

        let swaps = [
            SwapRequestRecord(id: "sw-1", requester: "kabir@demo.aurix.test", requesterName: "Kabir Das", teamId: "t-vector", teamName: "Team Vector", kind: "move", toTeamId: "t-orbit", toTeamName: "Team Orbit", reason: "Schedule aligns better with Section A morning bench.", status: "pending", createdAtIso: now)
        ]

        return EventState(
            editionName: "AURIX IoT Lab (offline ready)",
            joinCode: DemoPersonas.eventCode,
            joinMode: "code",
            allowedDomains: ["soa.ac.in", "iter.soa.ac.in"],
            trackPickMode: "open",
            seatsPerTrack: 2,
            maxTeamSize: 5,
            scanLimit: 8,
            scannerOn: true,
            scannerLaptop: false,
            selfFormation: true,
            swapRequestsEnabled: true,
            showLeaderboard: true,
            liveRefresh: true,
            eventPaused: false,
            startDateIso: "2026-12-01",
            milestoneOpen: ["m1": true, "m2": true, "m3": false],
            milestoneDue: ["m1": "2026-12-18", "m2": "2027-01-08", "m3": "2027-01-22"],
            pickOrder: teams.map(\.id),
            hosts: hosts,
            hostCodes: hostCodes,
            members: members,
            teams: teams,
            swaps: swaps,
            attendance: attendance,
            stock: content.labStock,
            stockWrittenOff: [:],
            ledger: ledger,
            doubts: doubts,
            submissions: submissions,
            scores: scores,
            announcements: announcements,
            activity: ["Seeded offline Week-2 workshop snapshot (\(teams.count) teams, \(members.count) members)"]
        )
    }
}
