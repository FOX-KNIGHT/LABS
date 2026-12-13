import Foundation

public struct AttendanceSummary: Sendable, Hashable {
    public let present: Int
    public let late: Int
    public let absent: Int
    public let excused: Int
    public let marked: Int
    public let counted: Int
    public let percent: Int?

    public init(present: Int, late: Int, absent: Int, excused: Int, marked: Int, counted: Int, percent: Int?) {
        self.present = present
        self.late = late
        self.absent = absent
        self.excused = excused
        self.marked = marked
        self.counted = counted
        self.percent = percent
    }
}

public struct EarnedBadgeRecord: Identifiable, Sendable, Hashable {
    public var id: String { def.id }
    public let def: BadgeDef
    public let earned: Bool
    public let earnedAtIso: String?

    public init(def: BadgeDef, earned: Bool, earnedAtIso: String?) {
        self.def = def
        self.earned = earned
        self.earnedAtIso = earnedAtIso
    }
}

public struct ReportExportDef: Identifiable, Sendable, Hashable {
    public let id: String
    public let title: String
    public let subtitle: String
    public let filename: String
    public let isJson: Bool

    public init(id: String, title: String, subtitle: String, filename: String, isJson: Bool = false) {
        self.id = id
        self.title = title
        self.subtitle = subtitle
        self.filename = filename
        self.isJson = isJson
    }
}

public struct RosterRow: Sendable, Hashable {
    public var name: String
    public var email: String
    public var regNo: String
    public var branch: String
    public var team: String
    public var section: String

    public init(name: String = "", email: String = "", regNo: String = "", branch: String = "", team: String = "", section: String = "") {
        self.name = name
        self.email = email
        self.regNo = regNo
        self.branch = branch
        self.team = team
        self.section = section
    }
}

public enum AttendanceEngine {
    public static func summarize(_ records: [AttendanceRecord]) -> AttendanceSummary {
        let present = records.filter { $0.status == .present }.count
        let late = records.filter { $0.status == .late }.count
        let absent = records.filter { $0.status == .absent }.count
        let excused = records.filter { $0.status == .excused }.count
        let counted = present + late + absent
        let percent = counted > 0 ? Int(((Double(present + late) / Double(counted)) * 100.0).rounded()) : nil
        return AttendanceSummary(present: present, late: late, absent: absent, excused: excused, marked: records.count, counted: counted, percent: percent)
    }

    public static func longestStreak(_ records: [AttendanceRecord]) -> Int {
        var best = 0
        var run = 0
        for rec in records.sorted(by: { $0.session < $1.session }) {
            switch rec.status {
            case .present, .late:
                run += 1
                best = max(best, run)
            case .absent:
                run = 0
            case .excused:
                continue
            }
        }
        return best
    }
}

public enum BadgesEngine {
    public static func evaluate(
        member: MemberRecord,
        team: TeamRecord?,
        state: EventState,
        content: AurixContentBundle
    ) -> [EarnedBadgeRecord] {
        var earnedDates: [String: String?] = [:]
        func give(_ id: String, _ ok: Bool, _ at: String? = nil) {
            if ok { earnedDates[id] = at }
        }

        give("team-up", team != nil, nil)
        give("full-crew", (team?.memberEmails.count ?? 0) >= state.maxTeamSize)
        give("track-chosen", team?.trackId != nil, team?.trackPickedAtIso)

        var kitComplete = false
        if let team, let tid = team.trackId, let track = content.tracks.first(where: { $0.id == tid }) {
            let req = content.familyKit[track.family] ?? [:]
            kitComplete = !req.isEmpty && req.allSatisfy { pid, need in (team.heldParts[pid] ?? 0) >= need }
        }
        give("kit-collected", kitComplete)

        let teamDoubts = team.map { t in state.doubts.filter { $0.teamId == t.id } } ?? []
        let myDoubts = teamDoubts.filter { $0.authorEmail == member.email }
        give("first-doubt", !myDoubts.isEmpty, myDoubts.map(\.createdAtIso).sorted().first)
        give("unstuck", teamDoubts.contains { $0.resolved || $0.status == "resolved" })

        let subs = team.map { t in state.submissions.filter { $0.teamId == t.id } } ?? []
        give("first-handin", !subs.isEmpty, subs.map(\.updatedAtIso).sorted().first)
        for m in content.milestones {
            let approved = subs.first { $0.milestoneId == m.id && $0.status == "approved" }
            give("\(m.id)-cleared", approved != nil, approved?.reviewedAtIso)
        }

        let att = state.attendance.filter { $0.email == member.email }
        let sum = AttendanceEngine.summarize(att)
        let attended = att.filter { $0.status == .present || $0.status == .late }
        give("showing-up", !attended.isEmpty, attended.map(\.markedAtIso).sorted().first)
        give("never-missed", sum.counted >= 2 && sum.absent == 0)
        give("on-a-roll", AttendanceEngine.longestStreak(att) >= 3)

        let stepsDone = team?.pathDone.values.filter { $0 }.count ?? 0
        give("on-the-path", stepsDone >= 5)
        give("pathfinder", stepsDone >= 15)

        return content.badges.map { def in
            let isEarned = earnedDates.keys.contains(def.id)
            return EarnedBadgeRecord(def: def, earned: isEarned, earnedAtIso: earnedDates[def.id] ?? nil)
        }
    }
}

public enum ReportsEngine {
    public static let allDefs: [ReportExportDef] = [
        ReportExportDef(id: "teams", title: "Teams CSV", subtitle: "Names, sections, tracks, member counts, codes", filename: "aurix-teams.csv"),
        ReportExportDef(id: "members", title: "Participants CSV", subtitle: "Roster, emails, reg nos, branch, teams, status", filename: "aurix-members.csv"),
        ReportExportDef(id: "tracks", title: "Tracks & seats CSV", subtitle: "All 6 tracks, families, assigned teams vs seat limit", filename: "aurix-tracks.csv"),
        ReportExportDef(id: "kits", title: "Kit holdings CSV", subtitle: "Parts currently held by each team", filename: "aurix-kits.csv"),
        ReportExportDef(id: "ledger", title: "Parts ledger CSV", subtitle: "Every issue, return, and write-off event", filename: "aurix-ledger.csv"),
        ReportExportDef(id: "attendance", title: "Attendance CSV", subtitle: "All session marks with host actor and notes", filename: "aurix-attendance.csv"),
        ReportExportDef(id: "submissions", title: "Submissions CSV", subtitle: "Milestones M1-M3, statuses, links, feedback", filename: "aurix-submissions.csv"),
        ReportExportDef(id: "doubts", title: "Doubts CSV", subtitle: "Questions, categories, visibility, replies", filename: "aurix-doubts.csv"),
        ReportExportDef(id: "scores", title: "Scores & viva CSV", subtitle: "Rubric /80, Viva avg /20, Total /100", filename: "aurix-scores.csv"),
        ReportExportDef(id: "activity", title: "Activity log CSV", subtitle: "Complete workshop audit trail", filename: "aurix-activity.csv"),
        ReportExportDef(id: "json", title: "Full workshop backup (JSON)", subtitle: "Complete state snapshot for archive & restore", filename: "aurix-backup.json", isJson: true),
    ]

    private static func esc(_ val: String) -> String {
        if val.contains(",") || val.contains("\"") || val.contains("\n") {
            return "\"\(val.replacingOccurrences(of: "\"", with: "\"\""))\""
        }
        return val
    }

    private static func row(_ cells: [String]) -> String {
        cells.map(esc).joined(separator: ",")
    }

    public static func buildReport(id: String, state: EventState, content: AurixContentBundle) -> String {
        switch id {
        case "json":
            let enc = JSONEncoder()
            enc.outputFormatting = [.prettyPrinted, .sortedKeys]
            guard let data = try? enc.encode(state), let s = String(data: data, encoding: .utf8) else { return "{}" }
            return s

        case "teams":
            var lines = [row(["ID", "Team", "Code", "Section", "Track", "Members", "Source"])]
            for t in state.teams {
                let trackName = t.trackId.flatMap { tid in content.tracks.first(where: { $0.id == tid })?.name } ?? ""
                lines.append(row([t.id, t.name, t.code, t.section ?? "", trackName, "\(t.memberEmails.count)", t.source]))
            }
            return lines.joined(separator: "\n")

        case "members":
            var lines = [row(["Name", "Email", "Reg No", "Branch", "Team", "Status", "Present", "Streak"])]
            for m in state.members {
                let tName = m.teamId.flatMap { tid in state.teams.first(where: { $0.id == tid })?.name } ?? ""
                lines.append(row([m.name, m.email, m.regNo, m.branch, tName, m.status, "\(m.presentCount)", "\(m.streak)"]))
            }
            return lines.joined(separator: "\n")

        case "tracks":
            var lines = [row(["Track ID", "Title", "Family", "Seats", "Taken", "Teams"])]
            for tr in content.tracks {
                let assigned = state.teams.filter { $0.trackId == tr.id }
                lines.append(row(["\(tr.id)", tr.name, tr.family, "\(state.seatsPerTrack)", "\(assigned.count)", assigned.map(\.name).joined(separator: "; ")]))
            }
            return lines.joined(separator: "\n")

        case "kits":
            var lines = [row(["Team", "Part ID", "Part", "Held"])]
            for t in state.teams {
                for (pid, qty) in t.heldParts.sorted(by: { $0.key < $1.key }) where qty > 0 {
                    lines.append(row([t.name, pid, content.partNames[pid] ?? pid, "\(qty)"]))
                }
            }
            return lines.joined(separator: "\n")

        case "ledger":
            var lines = [row(["Timestamp", "Team", "Part", "Delta", "Note", "Actor"])]
            for l in state.ledger {
                lines.append(row([l.atIso, l.teamName, content.partNames[l.partId] ?? l.partId, "\(l.delta)", l.note, l.actorName]))
            }
            return lines.joined(separator: "\n")

        case "attendance":
            var lines = [row(["Session", "Name", "Email", "Status", "Note", "Marked By", "Marked At"])]
            for a in state.attendance.sorted(by: { ($0.session, $0.name) < ($1.session, $1.name) }) {
                lines.append(row(["\(a.session)", a.name, a.email, a.status.rawValue, a.note, a.markedByName, a.markedAtIso]))
            }
            return lines.joined(separator: "\n")

        case "submissions":
            var lines = [row(["Team", "Milestone", "Status", "Version", "Submitted By", "Note", "Feedback", "Links", "Updated At"])]
            for s in state.submissions {
                let links = s.links.map { "\($0.key): \($0.value)" }.joined(separator: " | ")
                lines.append(row([s.teamName, s.milestoneId.uppercased(), s.status, "\(s.version)", s.submittedBy ?? "", s.note, s.reviewerNote ?? "", links, s.updatedAtIso]))
            }
            return lines.joined(separator: "\n")

        case "doubts":
            var lines = [row(["Team", "Author", "Category", "Part", "Status", "Public", "Title", "Body", "Replies", "Created At"])]
            for d in state.doubts {
                lines.append(row([d.teamName, d.authorName, d.category, d.partId ?? "", d.status, d.isPublic ? "yes" : "no", d.title, d.body, "\(d.replies.count)", d.createdAtIso]))
            }
            return lines.joined(separator: "\n")

        case "scores":
            var lines = [row(["Team", "M1", "M2", "M3", "Prototype", "Documentation", "Team /80", "Viva avg /20", "Total /100", "Comment"])]
            for sc in state.scores {
                let t80 = sc.teamTotal(rubric: content.rubric)
                let vAvg = sc.vivaAverage().map { String(format: "%.1f", $0) } ?? ""
                let tot = String(format: "%.1f", sc.overallTotal(rubric: content.rubric))
                lines.append(row([
                    sc.teamName,
                    "\(sc.teamMarks["m1"] ?? 0)",
                    "\(sc.teamMarks["m2"] ?? 0)",
                    "\(sc.teamMarks["m3"] ?? 0)",
                    "\(sc.teamMarks["prototype"] ?? 0)",
                    "\(sc.teamMarks["documentation"] ?? 0)",
                    "\(t80)",
                    vAvg,
                    tot,
                    sc.comment,
                ]))
            }
            return lines.joined(separator: "\n")

        case "activity":
            var lines = [row(["Index", "Summary"])]
            for (idx, item) in state.activity.enumerated() {
                lines.append(row(["\(idx + 1)", item]))
            }
            return lines.joined(separator: "\n")

        default:
            return ""
        }
    }

    public static func linkKind(_ rawUrl: String) -> String {
        guard let url = URL(string: rawUrl.trimmingCharacters(in: .whitespacesAndNewlines)),
              let host = url.host?.replacingOccurrences(of: "www.", with: "").lowercased() else {
            return "Link"
        }
        if host.hasSuffix("github.com") { return "GitHub" }
        if host.hasSuffix("gitlab.com") { return "GitLab" }
        if host == "drive.google.com" || host == "docs.google.com" { return "Google Drive" }
        if host.hasSuffix("youtube.com") || host == "youtu.be" { return "YouTube" }
        if host.hasSuffix("loom.com") { return "Loom" }
        if host.hasSuffix("figma.com") { return "Figma" }
        if host.hasSuffix("fritzing.org") || host.hasSuffix("tinkercad.com") { return "Circuit" }
        return host
    }

    public static func isValidHttpsUrl(_ rawUrl: String) -> Bool {
        let trimmed = rawUrl.trimmingCharacters(in: .whitespacesAndNewlines)
        guard trimmed.count <= 600,
              let url = URL(string: trimmed),
              url.scheme?.lowercased() == "https",
              let host = url.host,
              host.contains(".") else {
            return false
        }
        return true
    }

    public static func parseRosterCsv(_ text: String) -> (rows: [RosterRow], error: String?) {
        let clean = text.replacingOccurrences(of: "\u{FEFF}", with: "").trimmingCharacters(in: .whitespacesAndNewlines)
        if clean.isEmpty { return ([], "Paste the roster text first.") }
        if clean.count > 400_000 { return ([], "That text is too big. Split it into smaller batches.") }

        let rawLines = clean.components(separatedBy: .newlines).map { $0.trimmingCharacters(in: .whitespaces) }.filter { !$0.isEmpty }
        if rawLines.isEmpty { return ([], "No rows found.") }

        let firstLine = rawLines[0]
        let sep: Character = firstLine.contains("\t") ? "\t" : (firstLine.contains(";") && !firstLine.contains(",") ? ";" : ",")

        func splitCells(_ line: String) -> [String] {
            var cells: [String] = []
            var cur = ""
            var inQuotes = false
            for ch in line {
                if ch == "\"" { inQuotes.toggle() }
                else if ch == sep && !inQuotes {
                    cells.append(cur.trimmingCharacters(in: .whitespaces))
                    cur = ""
                } else {
                    cur.append(ch)
                }
            }
            cells.append(cur.trimmingCharacters(in: .whitespaces))
            return cells
        }

        let aliases: [String: String] = [
            "name": "name", "fullname": "name", "studentname": "name", "participant": "name", "participantname": "name",
            "email": "email", "emailid": "email", "emailaddress": "email", "mail": "email", "collegeemail": "email", "gmail": "email",
            "regno": "regNo", "registrationno": "regNo", "registrationnumber": "regNo", "registration": "regNo", "rollno": "regNo", "roll": "regNo", "reg": "regNo",
            "branch": "branch", "department": "branch", "dept": "branch", "stream": "branch", "course": "branch",
            "team": "team", "teamname": "team", "group": "team", "groupname": "team",
            "section": "section", "sec": "section", "batch": "section",
        ]

        let firstCells = splitCells(firstLine)
        let mapped = firstCells.map { cell -> String? in
            let norm = cell.lowercased().filter { $0.isLetter || $0.isNumber }
            return aliases[norm]
        }
        let hasHeader = mapped.contains("email") || mapped.contains("name")
        let order: [String?] = hasHeader ? mapped : ["name", "email", "regNo", "branch", "team", "section"]
        let body = hasHeader ? Array(rawLines.dropFirst()) : rawLines
        if hasHeader && !mapped.contains("email") { return ([], "The first row needs an Email column.") }
        if body.isEmpty { return ([], "No people found under the header.") }
        if body.count > 300 { return ([], "Import at most 300 people at a time.") }

        var rows: [RosterRow] = []
        for line in body {
            let cells = splitCells(line)
            var r = RosterRow()
            for (idx, key) in order.enumerated() {
                guard let key, idx < cells.count else { continue }
                let val = cells[idx].trimmingCharacters(in: .whitespaces)
                if val.isEmpty { continue }
                switch key {
                case "name": r.name = val
                case "email": r.email = val
                case "regNo": r.regNo = val
                case "branch": r.branch = val
                case "team": r.team = val
                case "section": r.section = val
                default: break
                }
            }
            rows.append(r)
        }
        return (rows, nil)
    }
}
