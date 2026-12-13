import AurixCore
import Foundation

public struct KitLineStatus: Identifiable, Sendable, Hashable {
    public var id: String { partId }
    public let partId: String
    public let name: String
    public let required: Int
    public let held: Int
    public let uses: Int
    public var status: String { held >= required ? "issued" : (held > 0 ? "partial" : "pending") }
}

extension AurixStore {
    static func isoNow() -> String {
        ISO8601DateFormatter().string(from: Date())
    }

    static func cleanStr(_ s: String, _ maxLen: Int) -> String {
        String(s.trimmingCharacters(in: .whitespacesAndNewlines).prefix(maxLen))
    }

    // MARK: - SIH'27 Persisted Scorer
    public func setSihProblemTitle(_ title: String) {
        sihProblemTitle = String(title.prefix(120))
        persist()
    }

    public func setSihCriterionScore(id: String, value: Int) {
        sihScores[id] = min(max(value, 0), 2)
        persist()
    }

    public func resetSihScorer() {
        sihProblemTitle = ""
        sihScores = [:]
        persist()
    }

    // MARK: - Member Actions
    public func renameTeam(teamId: String, newName: String) -> String? {
        let clean = Self.cleanStr(newName, 50)
        guard clean.count >= 2 else { return "Team name needs at least 2 characters." }
        if state.teams.contains(where: { $0.id != teamId && $0.name.caseInsensitiveCompare(clean) == .orderedSame }) {
            return "A team with that name already exists."
        }
        guard let idx = state.teams.firstIndex(where: { $0.id == teamId }) else { return "Team not found." }
        let old = state.teams[idx].name
        state.teams[idx].name = clean
        state.activity.insert("Renamed \(old) to \(clean)", at: 0)
        persist()
        return nil
    }

    public func leaveTeam(memberEmail: String) -> String? {
        let cleanEmail = memberEmail.lowercased()
        guard let mIdx = state.members.firstIndex(where: { $0.email.lowercased() == cleanEmail }),
              let tid = state.members[mIdx].teamId,
              let tIdx = state.teams.firstIndex(where: { $0.id == tid }) else {
            return "You are not in a team."
        }
        let team = state.teams[tIdx]
        if team.trackId != nil {
            return "Your team has already picked a track. Ask the organisers to move you."
        }
        if !state.selfFormation || team.source != "self" {
            return "Ask the organisers to move you to another team."
        }
        state.teams[tIdx].memberEmails.removeAll { $0.lowercased() == cleanEmail }
        state.teams[tIdx].roles.removeValue(forKey: cleanEmail)
        if state.teams[tIdx].memberEmails.isEmpty {
            state.teams.remove(at: tIdx)
        }
        state.members[mIdx].teamId = nil
        state.activity.insert("\(state.members[mIdx].name) left \(team.name)", at: 0)
        persist()
        return nil
    }

    public func joinExtended(
        email: String,
        name: String,
        regNo: String,
        branch: String,
        teamName: String,
        inviteCode: String,
        eventCode: String
    ) -> String? {
        let cleanEmail = email.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        let cleanName = Self.cleanStr(name, 60)
        guard cleanName.count >= 2 else { return "Enter your full name." }

        let enteredCode = inviteCode.trimmingCharacters(in: .whitespacesAndNewlines).uppercased()
        if let hIdx = state.hostCodes.firstIndex(where: { $0.code.uppercased() == enteredCode && !$0.revoked && $0.uses < $0.maxUses }) {
            let hc = state.hostCodes[hIdx]
            let newHost = HostRecord(email: cleanEmail, name: cleanName, level: hc.level, active: true, via: "code", addedBy: hc.createdBy, addedAtIso: Self.isoNow())
            state.hosts.removeAll { $0.email.lowercased() == cleanEmail }
            state.hosts.append(newHost)
            state.hostCodes[hIdx].uses += 1
            state.hostCodes[hIdx].usedBy.append(cleanEmail)
            state.activity.insert("\(cleanName) joined as \(hc.level.label) with host invite code", at: 0)
            persist()
            return nil
        }

        // Check team invite code or event access rule
        if !enteredCode.isEmpty,
           let tIdx = state.teams.firstIndex(where: { $0.code.uppercased() == enteredCode }) {
            if !state.selfFormation { return "Joining by team code is closed right now." }
            if state.teams[tIdx].memberEmails.count >= state.maxTeamSize {
                return "\(state.teams[tIdx].name) already has \(state.maxTeamSize) members."
            }
            let tid = state.teams[tIdx].id
            state.teams[tIdx].memberEmails.append(cleanEmail)
            upsertMember(email: cleanEmail, name: cleanName, regNo: regNo, branch: branch, teamId: tid)
            state.activity.insert("\(cleanName) joined \(state.teams[tIdx].name) with team code", at: 0)
            persist()
            return nil
        }

        switch state.joinMode {
        case "domain":
            let domain = cleanEmail.split(separator: "@").last.map { String($0).lowercased() } ?? ""
            guard state.allowedDomains.isEmpty || state.allowedDomains.contains(domain) else {
                return "Your email domain (@\(domain)) is not on the allowed list."
            }
        case "roster":
            guard state.members.contains(where: { $0.email.lowercased() == cleanEmail }) else {
                return "Roster mode is active — ask a host to add \(cleanEmail) first."
            }
        default:
            guard eventCode.trimmingCharacters(in: .whitespacesAndNewlines).caseInsensitiveCompare(state.joinCode) == .orderedSame else {
                return "Event code did not match (\(state.joinCode) in offline mode)."
            }
        }

        let cleanTeam = Self.cleanStr(teamName, 50)
        guard cleanTeam.count >= 2 else { return "Enter a team name or a team/host invite code." }
        if !state.selfFormation { return "Self-formation is closed. Ask an organiser to assign your team." }
        if state.teams.contains(where: { $0.name.caseInsensitiveCompare(cleanTeam) == .orderedSame }) {
            return "A team named \(cleanTeam) already exists. Use its team code to join it."
        }
        let tid = "t-\(UUID().uuidString.prefix(6).lowercased())"
        let code = String(UUID().uuidString.replacingOccurrences(of: "-", with: "").prefix(6)).uppercased()
        state.teams.append(TeamRecord(
            id: tid, name: cleanTeam, code: code, memberEmails: [cleanEmail],
            roles: [cleanEmail: "Hardware lead"], section: "A", trackId: nil, heldParts: [:], pathDone: [:], source: "self"
        ))
        state.pickOrder.append(tid)
        upsertMember(email: cleanEmail, name: cleanName, regNo: regNo, branch: branch, teamId: tid)
        state.activity.insert("\(cleanName) created team \(cleanTeam)", at: 0)
        persist()
        return nil
    }

    private func upsertMember(email: String, name: String, regNo: String, branch: String, teamId: String?) {
        if let mIdx = state.members.firstIndex(where: { $0.email.lowercased() == email }) {
            state.members[mIdx] = MemberRecord(
                email: email, name: name, regNo: regNo, branch: branch,
                teamId: teamId, status: "active",
                presentCount: state.members[mIdx].presentCount,
                streak: state.members[mIdx].streak
            )
        } else {
            state.members.append(MemberRecord(
                email: email, name: name, regNo: regNo, branch: branch,
                teamId: teamId, status: "active", presentCount: 0, streak: 0
            ))
        }
    }

    public func requestSwap(memberEmail: String, kind: String, withEmail: String?, toTeamId: String?, reason: String) -> String? {
        guard state.swapRequestsEnabled else { return "Swap and move requests are closed." }
        let cleanReason = Self.cleanStr(reason, 300)
        guard cleanReason.count >= 3 else { return "Explain briefly why you need this change." }
        let cleanEmail = memberEmail.lowercased()
        guard let me = state.members.first(where: { $0.email.lowercased() == cleanEmail }),
              let tid = me.teamId,
              let myTeam = state.teams.first(where: { $0.id == tid }) else {
            return "You need a team first."
        }
        if state.swaps.contains(where: { $0.requester.lowercased() == cleanEmail && $0.status == "pending" }) {
            return "You already have a pending swap/move request."
        }
        let now = Self.isoNow()
        if kind == "swap" {
            let targetEmail = (withEmail ?? "").lowercased()
            guard let other = state.members.first(where: { $0.email.lowercased() == targetEmail }),
                  let oTid = other.teamId, oTid != tid else {
                return "Pick a member from a different team."
            }
            let r = SwapRequestRecord(
                id: "sw-\(UUID().uuidString.prefix(6).lowercased())",
                requester: cleanEmail, requesterName: me.name, teamId: tid, teamName: myTeam.name,
                kind: "swap", withEmail: other.email, withName: other.name, reason: cleanReason, createdAtIso: now
            )
            state.swaps.insert(r, at: 0)
        } else {
            guard let targetTeam = state.teams.first(where: { $0.id == toTeamId }), targetTeam.id != tid else {
                return "Pick a different destination team."
            }
            if targetTeam.memberEmails.count >= state.maxTeamSize {
                return "\(targetTeam.name) is already full."
            }
            let r = SwapRequestRecord(
                id: "sw-\(UUID().uuidString.prefix(6).lowercased())",
                requester: cleanEmail, requesterName: me.name, teamId: tid, teamName: myTeam.name,
                kind: "move", toTeamId: targetTeam.id, toTeamName: targetTeam.name, reason: cleanReason, createdAtIso: now
            )
            state.swaps.insert(r, at: 0)
        }
        state.activity.insert("\(me.name) requested a \(kind)", at: 0)
        persist()
        return nil
    }

    public func cancelSwap(id: String) {
        if let idx = state.swaps.firstIndex(where: { $0.id == id && $0.status == "pending" }) {
            state.swaps[idx].status = "cancelled"
            state.swaps[idx].decidedAtIso = Self.isoNow()
            persist()
        }
    }

    public func nextTurnTeamId() -> String? {
        let free = Set(state.teams.filter { $0.trackId == nil }.map(\.id))
        return state.pickOrder.first { free.contains($0) }
    }

    public func pickTrackStrict(teamId: String, trackId: Int, actorRole: String) -> String? {
        guard let idx = state.teams.firstIndex(where: { $0.id == teamId }) else { return "Team not found." }
        if state.teams[idx].trackId != nil && actorRole == "member" {
            return "Your team already has a track. Ask a host to change it."
        }
        if actorRole == "member" {
            if state.trackPickMode == "closed" || state.trackPickMode == "locked" {
                return "Track picking is currently \(state.trackPickMode)."
            }
            if state.trackPickMode == "turns" {
                let next = nextTurnTeamId()
                if next != teamId {
                    let who = state.teams.first { $0.id == next }?.name
                    return who.map { "It is \($0)'s turn to pick." } ?? "Your team is not in the drawn pick order yet."
                }
            }
        }
        let taken = state.teams.filter { $0.id != teamId && $0.trackId == trackId }.count
        if taken >= state.seatsPerTrack {
            return "Track \(trackId) is full (\(taken)/\(state.seatsPerTrack) seats)."
        }
        state.teams[idx].trackId = trackId
        state.teams[idx].trackPickedAtIso = Self.isoNow()
        state.activity.insert("\(state.teams[idx].name) picked Track \(trackId)", at: 0)
        persist()
        return nil
    }

    public func saveSubmissionFull(
        teamId: String,
        teamName: String,
        milestoneId: String,
        links: [String: String],
        note: String,
        submittedBy: String
    ) -> String? {
        guard state.milestoneOpen[milestoneId] ?? false else {
            return "\(milestoneId.uppercased()) is closed for submissions right now."
        }
        if let existing = state.submissions.first(where: { $0.teamId == teamId && $0.milestoneId == milestoneId }),
           existing.status == "approved" {
            return "This submission is approved and locked. Ask a mentor to reopen it."
        }
        guard let ms = content.milestones.first(where: { $0.id == milestoneId }) else { return "Unknown milestone." }
        var cleanLinks: [String: String] = [:]
        for field in ms.fields {
            let raw = (links[field.key] ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
            if raw.isEmpty {
                if field.required { return "Add a link for \"\(field.label)\"." }
                continue
            }
            guard ReportsEngine.isValidHttpsUrl(raw) else {
                return "\"\(field.label)\" must be a full https:// URL."
            }
            cleanLinks[field.key] = raw
        }
        let now = Self.isoNow()
        let sid = "sub-\(teamId)-\(milestoneId)"
        let cleanNote = Self.cleanStr(note, 500)
        if let idx = state.submissions.firstIndex(where: { $0.id == sid || ($0.teamId == teamId && $0.milestoneId == milestoneId) }) {
            state.submissions[idx].links = cleanLinks
            state.submissions[idx].note = cleanNote
            state.submissions[idx].status = "pending"
            state.submissions[idx].version += 1
            state.submissions[idx].submittedBy = submittedBy
            state.submissions[idx].updatedAtIso = now
        } else {
            state.submissions.insert(SubmissionRecord(
                id: sid, teamId: teamId, teamName: teamName, milestoneId: milestoneId,
                links: cleanLinks, status: "pending", reviewerNote: nil, updatedAtIso: now,
                note: cleanNote, version: 1, submittedBy: submittedBy
            ), at: 0)
        }
        state.activity.insert("\(teamName) submitted \(ms.code)", at: 0)
        persist()
        return nil
    }

    public func submitDoubtExtended(
        teamId: String,
        teamName: String,
        trackId: Int?,
        email: String,
        name: String,
        title: String,
        body: String,
        category: String,
        partId: String?
    ) -> String? {
        let ct = Self.cleanStr(title, 120)
        let cb = Self.cleanStr(body, 2000)
        guard ct.count >= 4 else { return "Give your doubt a short title (4+ chars)." }
        guard cb.count >= 5 else { return "Describe the doubt so a mentor can help." }
        let now = Self.isoNow()
        let rec = DoubtRecord(
            id: "d-\(UUID().uuidString.prefix(6).lowercased())",
            teamId: teamId, teamName: teamName, authorEmail: email, authorName: name,
            title: ct, body: cb, partId: partId, resolved: false, reply: nil, replyBy: nil,
            createdAtIso: now, trackId: trackId, category: category, status: "open", isPublic: false, replies: []
        )
        state.doubts.insert(rec, at: 0)
        state.activity.insert("\(teamName) asked: \(ct)", at: 0)
        persist()
        return nil
    }

    public func appendDoubtReply(doubtId: String, by: String, byName: String, side: String, text: String) -> String? {
        let clean = Self.cleanStr(text, 2000)
        guard clean.count >= 2 else { return "Write a reply first." }
        guard let idx = state.doubts.firstIndex(where: { $0.id == doubtId }) else { return "Doubt not found." }
        let now = Self.isoNow()
        let rep = DoubtReply(id: "r-\(UUID().uuidString.prefix(6).lowercased())", by: by, byName: byName, side: side, text: clean, atIso: now)
        state.doubts[idx].replies.append(rep)
        if side == "host" {
            state.doubts[idx].reply = clean
            state.doubts[idx].replyBy = byName
            state.doubts[idx].status = "answered"
        } else {
            state.doubts[idx].status = "open"
            state.doubts[idx].resolved = false
        }
        state.doubts[idx].updatedAtIso = now
        state.activity.insert("\(side == "host" ? "Mentor" : byName) replied on \"\(state.doubts[idx].title)\"", at: 0)
        persist()
        return nil
    }

    public func setDoubtStatusExtended(doubtId: String, resolved: Bool) {
        guard let idx = state.doubts.firstIndex(where: { $0.id == doubtId }) else { return }
        state.doubts[idx].resolved = resolved
        state.doubts[idx].status = resolved ? "resolved" : (state.doubts[idx].replies.contains { $0.side == "host" } ? "answered" : "open")
        state.doubts[idx].updatedAtIso = Self.isoNow()
        persist()
    }

    public func setDoubtPublicExtended(doubtId: String, isPublic: Bool) -> String? {
        guard let idx = state.doubts.firstIndex(where: { $0.id == doubtId }) else { return "Doubt not found." }
        if isPublic && !state.doubts[idx].replies.contains(where: { $0.side == "host" }) && (state.doubts[idx].reply ?? "").isEmpty {
            return "Answer the doubt as a mentor before making it public."
        }
        state.doubts[idx].isPublic = isPublic
        persist()
        return nil
    }

    public func deleteMyAccount(email: String) -> String? {
        let cleanEmail = email.lowercased()
        guard let mIdx = state.members.firstIndex(where: { $0.email.lowercased() == cleanEmail }) else {
            return "Only participant profiles can be self-deleted."
        }
        let m = state.members[mIdx]
        let formerName = "Former member"
        let formerEmail = "former.member@aurix.invalid"

        // Scrub doubts & replies
        for i in state.doubts.indices {
            if state.doubts[i].authorEmail.lowercased() == cleanEmail {
                state.doubts[i].authorEmail = formerEmail
                state.doubts[i].authorName = formerName
            }
            for rIdx in state.doubts[i].replies.indices where state.doubts[i].replies[rIdx].by.lowercased() == cleanEmail {
                state.doubts[i].replies[rIdx].by = formerEmail
                state.doubts[i].replies[rIdx].byName = formerName
            }
        }
        for i in state.submissions.indices where state.submissions[i].submittedBy?.lowercased() == cleanEmail {
            state.submissions[i].submittedBy = formerEmail
        }
        for i in state.swaps.indices {
            if state.swaps[i].requester.lowercased() == cleanEmail {
                state.swaps[i].requester = formerEmail
                state.swaps[i].requesterName = formerName
                state.swaps[i].reason = ""
                if state.swaps[i].status == "pending" { state.swaps[i].status = "cancelled" }
            }
            if state.swaps[i].withEmail?.lowercased() == cleanEmail {
                state.swaps[i].withEmail = formerEmail
                state.swaps[i].withName = formerName
                if state.swaps[i].status == "pending" { state.swaps[i].status = "cancelled" }
            }
        }
        state.attendance.removeAll { $0.email.lowercased() == cleanEmail }
        for sIdx in state.scores.indices {
            state.scores[sIdx].vivaMarks.removeValue(forKey: cleanEmail)
        }
        if let tid = m.teamId, let tIdx = state.teams.firstIndex(where: { $0.id == tid }) {
            state.teams[tIdx].memberEmails.removeAll { $0.lowercased() == cleanEmail }
            state.teams[tIdx].roles.removeValue(forKey: cleanEmail)
        }
        state.members.remove(at: mIdx)
        state.activity.insert("\(formerName) deleted their account", at: 0)
        sessionEmail = nil
        persist()
        return nil
    }

    // MARK: - Host Desk, Stock & Ledger
    public func kitLinesForTeam(_ team: TeamRecord) -> [KitLineStatus] {
        guard let tid = team.trackId,
              let track = content.tracks.first(where: { $0.id == tid }),
              let req = content.familyKit[track.family] else {
            return []
        }
        let orderedKeys = Array(req.keys).sorted()
        return orderedKeys.compactMap { pid in
            guard let need = req[pid], need > 0 else { return nil }
            return KitLineStatus(
                partId: pid,
                name: content.partNames[pid] ?? pid,
                required: need,
                held: team.heldParts[pid] ?? 0,
                uses: track.uses[pid] ?? 0
            )
        }
    }

    public func availableStock(partId: String) -> Int {
        let total = state.stock[partId] ?? 0
        let out = state.teams.reduce(0) { $0 + ($1.heldParts[partId] ?? 0) }
        let wo = state.stockWrittenOff[partId] ?? 0
        return max(0, total - out - wo)
    }

    public func issueFullKit(teamId: String, actorName: String) -> String {
        guard let idx = state.teams.firstIndex(where: { $0.id == teamId }) else { return "Team not found." }
        let lines = kitLinesForTeam(state.teams[idx])
        guard !lines.isEmpty else { return "Team has not picked a track yet." }
        var issuedCount = 0
        var shortParts: [String] = []
        let now = Self.isoNow()
        for line in lines {
            let need = max(0, line.required - line.held)
            guard need > 0 else { continue }
            let avail = availableStock(partId: line.partId)
            let give = min(need, avail)
            if give > 0 {
                state.teams[idx].heldParts[line.partId, default: 0] += give
                state.ledger.insert(LedgerEntry(
                    id: "l-\(UUID().uuidString.prefix(6).lowercased())",
                    teamId: teamId, teamName: state.teams[idx].name,
                    partId: line.partId, delta: give, note: "Full kit handout", actorName: actorName, atIso: now
                ), at: 0)
                issuedCount += give
            }
            if give < need { shortParts.append(line.name) }
        }
        if issuedCount > 0 {
            state.activity.insert("Issued \(issuedCount) kit parts to \(state.teams[idx].name)", at: 0)
            persist()
        }
        if !shortParts.isEmpty {
            return "Issued \(issuedCount) items; out of stock: \(shortParts.joined(separator: ", "))."
        }
        return issuedCount > 0 ? "Full kit issued (\(issuedCount) items)." : "Team already holds full kit."
    }

    public func returnPartWithCondition(teamId: String, partId: String, qty: Int, condition: String, note: String, actorName: String) -> String? {
        guard let idx = state.teams.firstIndex(where: { $0.id == teamId }) else { return "Team not found." }
        let held = state.teams[idx].heldParts[partId] ?? 0
        guard held >= qty && qty > 0 else { return "\(state.teams[idx].name) only holds \(held)." }
        state.teams[idx].heldParts[partId] = held - qty
        if condition == "damaged" || condition == "lost" {
            state.stockWrittenOff[partId, default: 0] += qty
        }
        let label = condition == "return" ? "Returned good" : "Write-off (\(condition))"
        state.ledger.insert(LedgerEntry(
            id: "l-\(UUID().uuidString.prefix(6).lowercased())",
            teamId: teamId, teamName: state.teams[idx].name,
            partId: partId, delta: -qty, note: note.isEmpty ? label : "\(label): \(note)", actorName: actorName, atIso: Self.isoNow()
        ), at: 0)
        state.activity.insert("\(label) \(qty)x \(content.partNames[partId] ?? partId) from \(state.teams[idx].name)", at: 0)
        persist()
        return nil
    }

    public func returnAllForTeam(teamId: String, actorName: String) -> String {
        guard let idx = state.teams.firstIndex(where: { $0.id == teamId }) else { return "Team not found." }
        let held = state.teams[idx].heldParts.filter { $0.value > 0 }
        guard !held.isEmpty else { return "Team holds nothing." }
        let now = Self.isoNow()
        var total = 0
        for (pid, qty) in held {
            state.teams[idx].heldParts[pid] = 0
            state.ledger.insert(LedgerEntry(
                id: "l-\(UUID().uuidString.prefix(6).lowercased())",
                teamId: teamId, teamName: state.teams[idx].name,
                partId: pid, delta: -qty, note: "Return all at closing desk", actorName: actorName, atIso: now
            ), at: 0)
            total += qty
        }
        state.activity.insert("Returned all \(total) parts from \(state.teams[idx].name)", at: 0)
        persist()
        return "Returned all \(total) items from \(state.teams[idx].name)."
    }

    // MARK: - Host Attendance Sessions
    public func markAttendanceSession(session: Int, email: String, status: AttendanceStatus?, note: String = "", actorEmail: String, actorName: String) {
        let cleanEmail = email.lowercased()
        guard let m = state.members.first(where: { $0.email.lowercased() == cleanEmail }) else { return }
        let id = "\(session)__\(cleanEmail)"
        state.attendance.removeAll { $0.id == id }
        if let status {
            state.attendance.append(AttendanceRecord(
                session: session, email: cleanEmail, name: m.name, teamId: m.teamId,
                status: status, note: Self.cleanStr(note, 200),
                markedBy: actorEmail, markedByName: actorName, markedAtIso: Self.isoNow()
            ))
            state.activity.insert("Session \(session): marked \(m.name) \(status.label.lowercased())", at: 0)
        } else {
            state.activity.insert("Session \(session): cleared mark for \(m.name)", at: 0)
        }
        recomputeMemberAttendanceCounts(email: cleanEmail)
        persist()
    }

    public func markTeamAttendanceSession(session: Int, teamId: String, status: AttendanceStatus, onlyUnmarked: Bool, actorEmail: String, actorName: String) -> Int {
        guard let team = state.teams.first(where: { $0.id == teamId }) else { return 0 }
        var count = 0
        for email in team.memberEmails {
            let cleanEmail = email.lowercased()
            if onlyUnmarked && state.attendance.contains(where: { $0.session == session && $0.email.lowercased() == cleanEmail }) {
                continue
            }
            guard let m = state.members.first(where: { $0.email.lowercased() == cleanEmail }) else { continue }
            let id = "\(session)__\(cleanEmail)"
            state.attendance.removeAll { $0.id == id }
            state.attendance.append(AttendanceRecord(
                session: session, email: cleanEmail, name: m.name, teamId: teamId,
                status: status, note: "", markedBy: actorEmail, markedByName: actorName, markedAtIso: Self.isoNow()
            ))
            recomputeMemberAttendanceCounts(email: cleanEmail)
            count += 1
        }
        if count > 0 {
            state.activity.insert("Session \(session): marked \(count) in \(team.name) \(status.label.lowercased())", at: 0)
            persist()
        }
        return count
    }

    private func recomputeMemberAttendanceCounts(email: String) {
        guard let mIdx = state.members.firstIndex(where: { $0.email.lowercased() == email }) else { return }
        let recs = state.attendance.filter { $0.email.lowercased() == email }
        state.members[mIdx].presentCount = recs.filter { $0.status == .present || $0.status == .late }.count
        state.members[mIdx].streak = AttendanceEngine.longestStreak(recs)
    }

    // MARK: - Host Submissions, Scoring & Announcements
    public func reopenSubmission(subId: String) {
        if let idx = state.submissions.firstIndex(where: { $0.id == subId }) {
            state.submissions[idx].status = "changes"
            state.submissions[idx].updatedAtIso = Self.isoNow()
            state.activity.insert("Reopened \(state.submissions[idx].milestoneId.uppercased()) for \(state.submissions[idx].teamName)", at: 0)
            persist()
        }
    }

    public func saveFullTeamScore(teamId: String, teamName: String, teamMarks: [String: Int], vivaMarks: [String: Int], comment: String) {
        let rec = ScoreRecord(teamId: teamId, teamName: teamName, teamMarks: teamMarks, vivaMarks: vivaMarks, comment: comment)
        if let idx = state.scores.firstIndex(where: { $0.teamId == teamId }) {
            state.scores[idx] = rec
        } else {
            state.scores.append(rec)
        }
        state.activity.insert("Saved rubric + viva score for \(teamName)", at: 0)
        persist()
    }

    public func togglePinAnnouncement(id: String) -> String? {
        guard let idx = state.announcements.firstIndex(where: { $0.id == id }) else { return nil }
        if !state.announcements[idx].pinned && state.announcements.filter(\.pinned).count >= 5 {
            return "Maximum 5 announcements can be pinned at once. Unpin one first."
        }
        state.announcements[idx].pinned.toggle()
        persist()
        return nil
    }

    public func deleteAnnouncement(id: String) {
        state.announcements.removeAll { $0.id == id }
        state.activity.insert("Deleted an announcement", at: 0)
        persist()
    }

    public func postAnnouncementFull(title: String, body: String, author: String, pinned: Bool, trackId: Int?) -> String? {
        let ct = Self.cleanStr(title, 120)
        let cb = Self.cleanStr(body, 2000)
        guard ct.count >= 3 && cb.count >= 3 else { return "Add a title and message." }
        if pinned && state.announcements.filter(\.pinned).count >= 5 {
            return "Maximum 5 announcements can be pinned. Unpin one first."
        }
        state.announcements.insert(AnnouncementRecord(
            id: "a-\(UUID().uuidString.prefix(6).lowercased())",
            title: ct, body: cb, author: author, pinned: pinned, createdAtIso: Self.isoNow(), trackId: trackId
        ), at: 0)
        state.activity.insert("Posted announcement: \(ct)", at: 0)
        persist()
        return nil
    }

    // MARK: - Host Teams, Roster CSV, Swaps, Tracks & Hosts
    public func createHostTeam(name: String, section: String?) -> String? {
        let clean = Self.cleanStr(name, 50)
        guard clean.count >= 2 else { return "Team name needs 2+ characters." }
        if state.teams.contains(where: { $0.name.caseInsensitiveCompare(clean) == .orderedSame }) {
            return "A team named \(clean) already exists."
        }
        let tid = "t-\(UUID().uuidString.prefix(6).lowercased())"
        let code = String(UUID().uuidString.replacingOccurrences(of: "-", with: "").prefix(6)).uppercased()
        state.teams.append(TeamRecord(
            id: tid, name: clean, code: code, memberEmails: [], roles: [:],
            section: section, trackId: nil, heldParts: [:], pathDone: [:], source: "host"
        ))
        state.pickOrder.append(tid)
        state.activity.insert("Created team \(clean)", at: 0)
        persist()
        return nil
    }

    public func moveMemberToTeam(email: String, teamId: String?, name: String? = nil) -> String? {
        let cleanEmail = email.lowercased().trimmingCharacters(in: .whitespacesAndNewlines)
        guard !cleanEmail.isEmpty && cleanEmail.contains("@") else { return "Enter a valid email." }
        if let tid = teamId {
            guard let tIdx = state.teams.firstIndex(where: { $0.id == tid }) else { return "Team not found." }
            if state.teams[tIdx].memberEmails.count >= state.maxTeamSize && !state.teams[tIdx].memberEmails.contains(cleanEmail) {
                return "\(state.teams[tIdx].name) already has \(state.maxTeamSize) members."
            }
        }
        for i in state.teams.indices {
            state.teams[i].memberEmails.removeAll { $0.lowercased() == cleanEmail }
            state.teams[i].roles.removeValue(forKey: cleanEmail)
        }
        if let tid = teamId, let tIdx = state.teams.firstIndex(where: { $0.id == tid }) {
            state.teams[tIdx].memberEmails.append(cleanEmail)
        }
        if let mIdx = state.members.firstIndex(where: { $0.email.lowercased() == cleanEmail }) {
            state.members[mIdx].teamId = teamId
        } else {
            let fallbackName = Self.cleanStr(name ?? cleanEmail.components(separatedBy: "@").first ?? "Participant", 60)
            state.members.append(MemberRecord(
                email: cleanEmail, name: fallbackName, regNo: "", branch: "",
                teamId: teamId, status: "invited", presentCount: 0, streak: 0
            ))
        }
        state.activity.insert("Moved \(cleanEmail) to \(teamId ?? "unplaced")", at: 0)
        persist()
        return nil
    }

    public func deleteUnplacedMember(email: String) -> String? {
        let cleanEmail = email.lowercased()
        guard let idx = state.members.firstIndex(where: { $0.email.lowercased() == cleanEmail }) else { return "Not found." }
        if state.members[idx].teamId != nil { return "Remove from team first before deleting from roster." }
        let name = state.members[idx].name
        state.members.remove(at: idx)
        state.activity.insert("Removed \(name) from roster", at: 0)
        persist()
        return nil
    }

    public func autoAssignUnplaced() -> Int {
        let unplaced = state.members.filter { $0.teamId == nil }.map(\.email)
        guard !unplaced.isEmpty else { return 0 }
        var placed = 0
        for email in unplaced {
            if let openTeam = state.teams.first(where: { $0.memberEmails.count < state.maxTeamSize }) {
                if moveMemberToTeam(email: email, teamId: openTeam.id) == nil { placed += 1 }
            }
        }
        return placed
    }

    public func importRosterRows(_ rows: [RosterRow]) -> String {
        var created = 0; var updated = 0; var teamsNew = 0; var skipped = 0
        for row in rows {
            let email = row.email.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
            guard email.contains("@") && email.contains(".") else { skipped += 1; continue }
            if state.hosts.contains(where: { $0.email.lowercased() == email }) { skipped += 1; continue }
            let cleanName = Self.cleanStr(row.name.isEmpty ? (email.components(separatedBy: "@").first ?? email) : row.name, 60)
            if let mIdx = state.members.firstIndex(where: { $0.email.lowercased() == email }) {
                state.members[mIdx] = MemberRecord(
                    email: email, name: cleanName,
                    regNo: row.regNo.isEmpty ? state.members[mIdx].regNo : row.regNo,
                    branch: row.branch.isEmpty ? state.members[mIdx].branch : row.branch,
                    teamId: state.members[mIdx].teamId, status: state.members[mIdx].status,
                    presentCount: state.members[mIdx].presentCount, streak: state.members[mIdx].streak
                )
                updated += 1
            } else {
                state.members.append(MemberRecord(email: email, name: cleanName, regNo: row.regNo, branch: row.branch, teamId: nil, status: "invited", presentCount: 0, streak: 0))
                created += 1
            }
            if !row.team.isEmpty {
                var targetTeamId = state.teams.first(where: { $0.name.caseInsensitiveCompare(row.team) == .orderedSame })?.id
                if targetTeamId == nil {
                    _ = createHostTeam(name: row.team, section: row.section.uppercased() == "B" ? "B" : "A")
                    targetTeamId = state.teams.first(where: { $0.name.caseInsensitiveCompare(row.team) == .orderedSame })?.id
                    if targetTeamId != nil { teamsNew += 1 }
                }
                if let tid = targetTeamId {
                    _ = moveMemberToTeam(email: email, teamId: tid, name: cleanName)
                }
            }
        }
        state.activity.insert("Imported roster CSV: \(created) new, \(updated) updated, \(teamsNew) teams created", at: 0)
        persist()
        return "Imported \(created) new, \(updated) updated, \(teamsNew) new teams (\(skipped) skipped)."
    }

    public func decideSwap(id: String, approve: Bool, note: String, actorEmail: String) -> String? {
        guard let idx = state.swaps.firstIndex(where: { $0.id == id && $0.status == "pending" }) else {
            return "Swap request not found or already decided."
        }
        let req = state.swaps[idx]
        if approve {
            if req.kind == "move", let toId = req.toTeamId {
                if let err = moveMemberToTeam(email: req.requester, teamId: toId) { return err }
            } else if req.kind == "swap", let otherEmail = req.withEmail {
                let m1 = state.members.first { $0.email.lowercased() == req.requester.lowercased() }
                let m2 = state.members.first { $0.email.lowercased() == otherEmail.lowercased() }
                guard let t1 = m1?.teamId, let t2 = m2?.teamId else { return "Both members must currently be in teams." }
                _ = moveMemberToTeam(email: req.requester, teamId: t2)
                _ = moveMemberToTeam(email: otherEmail, teamId: t1)
            }
        }
        state.swaps[idx].status = approve ? "approved" : "rejected"
        state.swaps[idx].decidedBy = actorEmail
        state.swaps[idx].decidedAtIso = Self.isoNow()
        state.swaps[idx].decisionNote = Self.cleanStr(note, 200)
        state.activity.insert("\(approve ? "Approved" : "Rejected") \(req.requesterName)'s \(req.kind) request", at: 0)
        persist()
        return nil
    }

    public func assignHostTrack(teamId: String, trackId: Int?) -> String? {
        guard let idx = state.teams.firstIndex(where: { $0.id == teamId }) else { return "Team not found." }
        if let tid = trackId {
            let taken = state.teams.filter { $0.id != teamId && $0.trackId == tid }.count
            if taken >= state.seatsPerTrack { return "Track \(tid) is full." }
        }
        state.teams[idx].trackId = trackId
        state.teams[idx].trackPickedAtIso = trackId == nil ? nil : Self.isoNow()
        state.activity.insert(trackId == nil ? "Cleared track for \(state.teams[idx].name)" : "Assigned \(state.teams[idx].name) to Track \(trackId!)", at: 0)
        persist()
        return nil
    }

    public func drawPickOrder() {
        state.pickOrder = state.teams.map(\.id).shuffled()
        state.activity.insert("Drew random track pick order for \(state.pickOrder.count) teams", at: 0)
        persist()
    }

    public func addHost(email: String, name: String, level: HostLevel) -> String? {
        let cleanEmail = email.lowercased().trimmingCharacters(in: .whitespacesAndNewlines)
        guard cleanEmail.contains("@") && cleanEmail.contains(".") else { return "Enter a valid email." }
        if let m = state.members.first(where: { $0.email.lowercased() == cleanEmail && $0.teamId != nil }) {
            return "\(m.name) is in a team as a participant. Remove them from the team first."
        }
        let cleanName = Self.cleanStr(name.isEmpty ? (cleanEmail.components(separatedBy: "@").first ?? "Host") : name, 60)
        state.hosts.removeAll { $0.email.lowercased() == cleanEmail }
        state.hosts.append(HostRecord(email: cleanEmail, name: cleanName, level: level, active: true, via: "list", addedAtIso: Self.isoNow()))
        state.activity.insert("Added \(cleanName) as \(level.label)", at: 0)
        persist()
        return nil
    }

    public func setHostLevel(email: String, level: HostLevel, myEmail: String = "") -> String? {
        updateHostRoleOrActive(email: email, level: level, active: nil, myEmail: myEmail)
    }

    public func updateHostRoleOrActive(email: String, level: HostLevel? = nil, active: Bool? = nil, myEmail: String) -> String? {
        guard let idx = state.hosts.firstIndex(where: { $0.email.lowercased() == email.lowercased() }) else { return "Host not found." }
        let cur = state.hosts[idx]
        let nextLevel = level ?? cur.level
        let nextActive = active ?? cur.active
        if !nextActive && cur.email.lowercased() == myEmail.lowercased() {
            return "You cannot switch off your own host access."
        }
        if cur.level == .lead && (nextLevel != .lead || !nextActive) {
            let otherLeads = state.hosts.filter { $0.email.lowercased() != cur.email.lowercased() && $0.active && $0.level == .lead }
            if otherLeads.isEmpty { return "At least one active lead host is required." }
        }
        state.hosts[idx] = HostRecord(email: cur.email, name: cur.name, level: nextLevel, active: nextActive, via: cur.via, addedBy: cur.addedBy, addedAtIso: cur.addedAtIso)
        state.activity.insert("Updated host \(cur.name) (\(nextLevel.label), \(nextActive ? "active" : "disabled"))", at: 0)
        persist()
        return nil
    }

    public func createHostCode(level: HostLevel, maxUses: Int, days: Int, note: String, actorEmail: String) -> String {
        let code = "HST-" + String(UUID().uuidString.replacingOccurrences(of: "-", with: "").prefix(8)).uppercased()
        let exp = Date().addingTimeInterval(Double(max(1, days)) * 86400)
        let rec = HostCodeRecord(
            code: code, level: level, maxUses: max(1, min(maxUses, 50)),
            expiresAtIso: ISO8601DateFormatter().string(from: exp),
            note: Self.cleanStr(note, 80), createdBy: actorEmail, createdAtIso: Self.isoNow()
        )
        state.hostCodes.insert(rec, at: 0)
        state.activity.insert("Created \(level.label) invite code \(code)", at: 0)
        persist()
        return code
    }

    public func revokeHostCode(code: String) {
        if let idx = state.hostCodes.firstIndex(where: { $0.code == code }) {
            state.hostCodes[idx].revoked = true
            state.activity.insert("Revoked invite code \(code)", at: 0)
            persist()
        }
    }

    public func updateEventSettings(
        editionName: String,
        joinCode: String,
        joinMode: String,
        allowedDomainsCsv: String,
        seatsPerTrack: Int,
        maxTeamSize: Int,
        scanLimit: Int,
        scannerOn: Bool,
        scannerLaptop: Bool,
        selfFormation: Bool,
        swapRequestsEnabled: Bool,
        showLeaderboard: Bool,
        liveRefresh: Bool,
        eventPaused: Bool,
        startDateIso: String,
        milestoneOpen: [String: Bool],
        milestoneDue: [String: String]
    ) -> String? {
        let name = Self.cleanStr(editionName, 60)
        guard name.count >= 2 else { return "Give the event a name." }
        if let big = state.teams.first(where: { $0.memberEmails.count > maxTeamSize }) {
            return "\(big.name) already has \(big.memberEmails.count) members."
        }
        state.editionName = name
        state.joinCode = Self.cleanStr(joinCode, 20).uppercased()
        state.joinMode = joinMode
        state.allowedDomains = allowedDomainsCsv.split(separator: ",").map { $0.trimmingCharacters(in: .whitespaces).lowercased() }.filter { !$0.isEmpty }
        state.seatsPerTrack = max(1, min(seatsPerTrack, 6))
        state.maxTeamSize = max(2, min(maxTeamSize, 8))
        state.scanLimit = max(0, min(scanLimit, 50))
        state.scannerOn = scannerOn
        state.scannerLaptop = scannerLaptop
        state.selfFormation = selfFormation
        state.swapRequestsEnabled = swapRequestsEnabled
        state.showLeaderboard = showLeaderboard
        state.liveRefresh = liveRefresh
        state.eventPaused = eventPaused
        state.startDateIso = Self.cleanStr(startDateIso, 20)
        state.milestoneOpen = milestoneOpen
        state.milestoneDue = milestoneDue
        state.activity.insert("Updated workshop event settings", at: 0)
        persist()
        return nil
    }
}

private extension Array {
    subscript(safe index: Int) -> Element? {
        indices.contains(index) ? self[index] : nil
    }
}
