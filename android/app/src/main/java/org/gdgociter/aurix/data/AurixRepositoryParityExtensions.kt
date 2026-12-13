package org.gdgociter.aurix.data

import org.gdgociter.aurix.domain.AttendanceEngine
import org.gdgociter.aurix.domain.ReportsEngine
import org.gdgociter.aurix.domain.RosterRow
import org.gdgociter.aurix.model.AnnouncementRecord
import org.gdgociter.aurix.model.AttendanceRecord
import org.gdgociter.aurix.model.AttendanceStatus
import org.gdgociter.aurix.model.DoubtRecord
import org.gdgociter.aurix.model.DoubtReply
import org.gdgociter.aurix.model.HostCodeRecord
import org.gdgociter.aurix.model.HostLevel
import org.gdgociter.aurix.model.HostRecord
import org.gdgociter.aurix.model.LedgerEntry
import org.gdgociter.aurix.model.MemberRecord
import org.gdgociter.aurix.model.ScoreRecord
import org.gdgociter.aurix.model.SubmissionRecord
import org.gdgociter.aurix.model.SwapRequestRecord
import org.gdgociter.aurix.model.TeamRecord
import java.time.Instant
import java.util.UUID

data class KitLineStatus(
    val partId: String,
    val name: String,
    val required: Int,
    val held: Int,
    val uses: Int,
) {
    val status: String get() = when {
        held >= required -> "issued"
        held > 0 -> "partial"
        else -> "pending"
    }
}

private fun isoNow(): String = Instant.now().toString()
private fun uid(prefix: String): String = "$prefix-${UUID.randomUUID().toString().take(6).lowercase()}"

// MARK: - SIH'27 Persisted Scorer
fun AurixRepository.setSihProblemTitle(title: String) = setSihProblemTitleInternal(title)
fun AurixRepository.setSihCriterionScore(key: String, value: Int) = setSihCriterionScoreInternal(key, value)
fun AurixRepository.resetSihScorer() = resetSihScorerInternal()

// MARK: - Kit & Stock Helpers
fun AurixRepository.kitLinesForTeam(team: TeamRecord): List<KitLineStatus> {
    val tid = team.trackId ?: return emptyList()
    val track = content.tracks.firstOrNull { it.id == tid } ?: return emptyList()
    val req = content.familyKit[track.family].orEmpty()
    return req.keys.sorted().mapNotNull { pid ->
        val need = req[pid] ?: 0
        if (need <= 0) null else KitLineStatus(pid, content.partNames[pid] ?: pid, need, team.heldParts[pid] ?: 0, track.uses[pid] ?: 0)
    }
}

fun AurixRepository.availableStock(partId: String): Int {
    val s = eventState.value
    val total = s.stock[partId] ?: 0
    val out = s.teams.sumOf { it.heldParts[partId] ?: 0 }
    val wo = s.stockWrittenOff[partId] ?: 0
    return (total - out - wo).coerceAtLeast(0)
}

// MARK: - Extended Member Operations
fun AurixRepository.renameTeam(teamId: String, newName: String): String? {
    val clean = newName.trim().take(50)
    if (clean.length < 2) return "Team name needs at least 2 characters."
    val s = eventState.value
    if (s.teams.any { it.id != teamId && it.name.equals(clean, true) }) return "A team named $clean already exists."
    val old = s.teams.firstOrNull { it.id == teamId } ?: return "Team not found."
    updateState(
        s.copy(
            teams = s.teams.map { if (it.id == teamId) it.copy(name = clean) else it },
            activity = listOf("Renamed ${old.name} to $clean") + s.activity,
        ),
    )
    return null
}

fun AurixRepository.leaveTeam(memberEmail: String): String? {
    val clean = memberEmail.trim().lowercase()
    val s = eventState.value
    val me = s.members.firstOrNull { it.email.equals(clean, true) } ?: return "Member not found."
    val tid = me.teamId ?: return "You are not in a team."
    val team = s.teams.firstOrNull { it.id == tid } ?: return "Team not found."
    if (team.trackId != null) return "Your team already picked a track. Ask an organiser to move you."
    if (!s.selfFormation || team.source != "self") return "Ask the organisers to move you to another team."

    val remaining = team.memberEmails.filterNot { it.equals(clean, true) }
    val nextTeams = if (remaining.isEmpty()) {
        s.teams.filterNot { it.id == tid }
    } else {
        s.teams.map { if (it.id == tid) it.copy(memberEmails = remaining, roles = it.roles - clean) else it }
    }
    updateState(
        s.copy(
            teams = nextTeams,
            members = s.members.map { if (it.email.equals(clean, true)) it.copy(teamId = null) else it },
            activity = listOf("${me.name} left ${team.name}") + s.activity,
        ),
    )
    return null
}

fun AurixRepository.joinExtended(
    email: String,
    name: String,
    regNo: String,
    branch: String,
    teamName: String,
    inviteCode: String,
    eventCode: String,
): String? {
    val s = eventState.value
    val cleanEmail = email.trim().lowercase()
    val cleanName = name.trim().take(60)
    if (cleanName.length < 2) return "Enter your full name."

    val code = inviteCode.trim().uppercase()
    if (code.isNotEmpty()) {
        val hc = s.hostCodes.firstOrNull { it.code.equals(code, true) && !it.revoked && it.uses < it.maxUses }
        if (hc != null) {
            val host = HostRecord(cleanEmail, cleanName, hc.level, true, via = "code", addedBy = hc.createdBy, addedAtIso = isoNow())
            val nextCodes = s.hostCodes.map { if (it.code == hc.code) it.copy(uses = it.uses + 1, usedBy = it.usedBy + cleanEmail) else it }
            updateState(
                s.copy(
                    hosts = s.hosts.filterNot { it.email.equals(cleanEmail, true) } + host,
                    hostCodes = nextCodes,
                    activity = listOf("$cleanName joined as ${hc.level.label} using host code") + s.activity,
                ),
            )
            return null
        }

        val joinTeam = s.teams.firstOrNull { it.code.equals(code, true) }
        if (joinTeam != null) {
            if (!s.selfFormation) return "Joining by team code is closed."
            if (joinTeam.memberEmails.size >= s.maxTeamSize) return "${joinTeam.name} already has ${s.maxTeamSize} members."
            val member = MemberRecord(cleanEmail, cleanName, regNo.trim(), branch.trim(), joinTeam.id, "active", 1, 1)
            updateState(
                s.copy(
                    teams = s.teams.map { if (it.id == joinTeam.id) it.copy(memberEmails = it.memberEmails + cleanEmail) else it },
                    members = s.members.filterNot { it.email.equals(cleanEmail, true) } + member,
                    activity = listOf("$cleanName joined ${joinTeam.name} with team code") + s.activity,
                ),
            )
            return null
        }
    }

    when (s.joinMode) {
        "domain" -> {
            val domain = cleanEmail.substringAfter('@', "").lowercase()
            if (s.allowedDomains.isNotEmpty() && domain !in s.allowedDomains) return "Email domain @$domain is not allowed."
        }
        "roster" -> {
            if (s.members.none { it.email.equals(cleanEmail, true) }) return "Roster mode active — ask an organiser to add $cleanEmail."
        }
        else -> {
            if (!eventCode.trim().equals(s.joinCode, true)) return "Event code did not match (${s.joinCode} in offline mode)."
        }
    }

    val cleanTeam = teamName.trim().take(50)
    if (cleanTeam.length < 2) return "Enter a team name or valid invite code."
    if (!s.selfFormation) return "Self-formation is closed. Ask an organiser to assign your team."
    if (s.teams.any { it.name.equals(cleanTeam, true) }) return "Team '$cleanTeam' already exists. Use its invite code."

    val tid = uid("t")
    val tcode = UUID.randomUUID().toString().replace("-", "").take(6).uppercase()
    val team = TeamRecord(tid, cleanTeam, tcode, listOf(cleanEmail), mapOf(cleanEmail to "Hardware lead"), "A", null, source = "self")
    val member = MemberRecord(cleanEmail, cleanName, regNo.trim(), branch.trim(), tid, "active", 1, 1)
    updateState(
        s.copy(
            teams = s.teams + team,
            pickOrder = s.pickOrder + tid,
            members = s.members.filterNot { it.email.equals(cleanEmail, true) } + member,
            activity = listOf("$cleanName created team $cleanTeam") + s.activity,
        ),
    )
    return null
}

fun AurixRepository.nextTurnTeamId(): String? {
    val s = eventState.value
    val free = s.teams.filter { it.trackId == null }.map { it.id }.toSet()
    return s.pickOrder.firstOrNull { it in free }
}

fun AurixRepository.pickTrackStrict(teamId: String, trackId: Int, actorRole: String): String? {
    val s = eventState.value
    val team = s.teams.firstOrNull { it.id == teamId } ?: return "Team not found."
    if (actorRole == "member") {
        if (team.trackId != null) return "Your team already has a track. Ask a host to change it."
        if (s.trackPickMode == "closed" || s.trackPickMode == "locked") return "Track picking is ${s.trackPickMode}."
        if (s.trackPickMode == "turns") {
            val next = nextTurnTeamId()
            if (next != teamId) {
                val who = s.teams.firstOrNull { it.id == next }?.name
                return if (who != null) "It is $who's turn to pick." else "Your team is not in the pick order yet."
            }
        }
    }
    val taken = s.teams.count { it.id != teamId && it.trackId == trackId }
    if (taken >= s.seatsPerTrack) return "Track $trackId is full ($taken/${s.seatsPerTrack} seats)."
    updateState(
        s.copy(
            teams = s.teams.map { if (it.id == teamId) it.copy(trackId = trackId, trackPickedAtIso = isoNow()) else it },
            activity = listOf("${team.name} picked Track $trackId") + s.activity,
        ),
    )
    return null
}

fun AurixRepository.requestSwap(memberEmail: String, kind: String, withEmail: String?, toTeamId: String?, reason: String): String? {
    val s = eventState.value
    if (!s.swapRequestsEnabled) return "Swap/move requests are closed."
    val cleanReason = reason.trim().take(300)
    if (cleanReason.length < 3) return "Explain why you want the swap or move."
    val cleanEmail = memberEmail.lowercase()
    val me = s.members.firstOrNull { it.email.equals(cleanEmail, true) } ?: return "Member not found."
    val tid = me.teamId ?: return "You are not in a team."
    val myTeam = s.teams.firstOrNull { it.id == tid } ?: return "Team not found."
    if (s.swaps.any { it.requester.equals(cleanEmail, true) && it.status == "pending" }) return "You already have a pending request."

    val req = if (kind == "swap") {
        val other = s.members.firstOrNull { it.email.equals(withEmail.orEmpty(), true) } ?: return "Pick a peer in another team."
        if (other.teamId == null || other.teamId == tid) return "Pick someone from a different team."
        SwapRequestRecord(uid("sw"), cleanEmail, me.name, tid, myTeam.name, "swap", other.email, other.name, reason = cleanReason, createdAtIso = isoNow())
    } else {
        val dest = s.teams.firstOrNull { it.id == toTeamId } ?: return "Pick a destination team."
        if (dest.id == tid) return "Pick a different team."
        if (dest.memberEmails.size >= s.maxTeamSize) return "${dest.name} is full."
        SwapRequestRecord(uid("sw"), cleanEmail, me.name, tid, myTeam.name, "move", toTeamId = dest.id, toTeamName = dest.name, reason = cleanReason, createdAtIso = isoNow())
    }
    updateState(s.copy(swaps = listOf(req) + s.swaps, activity = listOf("${me.name} asked for a $kind") + s.activity))
    return null
}

fun AurixRepository.cancelSwap(id: String) {
    val s = eventState.value
    updateState(s.copy(swaps = s.swaps.map { if (it.id == id && it.status == "pending") it.copy(status = "cancelled", decidedAtIso = isoNow()) else it }))
}

fun AurixRepository.saveSubmissionFull(
    teamId: String,
    teamName: String,
    milestoneId: String,
    links: Map<String, String>,
    note: String,
    submittedBy: String,
): String? {
    val s = eventState.value
    if (s.milestoneOpen[milestoneId] != true) return "${milestoneId.uppercase()} is closed."
    val existing = s.submissions.firstOrNull { it.teamId == teamId && it.milestoneId == milestoneId }
    if (existing?.status == "approved") return "Approved & locked. Ask a mentor to reopen."
    val ms = content.milestones.firstOrNull { it.id == milestoneId } ?: return "Unknown milestone."
    val cleanLinks = mutableMapOf<String, String>()
    for (f in ms.fields) {
        val raw = links[f.key]?.trim().orEmpty()
        if (raw.isEmpty()) {
            if (f.required) return "Add a link for \"${f.label}\"."
            continue
        }
        if (!ReportsEngine.isValidHttpsUrl(raw)) return "\"${f.label}\" must be a valid https:// URL."
        cleanLinks[f.key] = raw
    }
    val sid = existing?.id ?: "sub-$teamId-$milestoneId"
    val rec = SubmissionRecord(
        id = sid, teamId = teamId, teamName = teamName, milestoneId = milestoneId,
        links = cleanLinks, status = "pending", reviewerNote = existing?.reviewerNote,
        updatedAtIso = isoNow(), note = note.trim().take(500),
        version = (existing?.version ?: 0) + 1, submittedBy = submittedBy,
    )
    updateState(
        s.copy(
            submissions = listOf(rec) + s.submissions.filterNot { it.id == sid || (it.teamId == teamId && it.milestoneId == milestoneId) },
            activity = listOf("$teamName submitted ${ms.code}") + s.activity,
        ),
    )
    return null
}

fun AurixRepository.submitDoubtExtended(
    teamId: String,
    teamName: String,
    trackId: Int?,
    email: String,
    name: String,
    title: String,
    body: String,
    category: String,
    partId: String?,
): String? {
    val ct = title.trim().take(120)
    val cb = body.trim().take(2000)
    if (ct.length < 4) return "Give your doubt a short title."
    if (cb.length < 5) return "Describe the doubt clearly."
    val s = eventState.value
    val rec = DoubtRecord(
        id = uid("d"), teamId = teamId, teamName = teamName, authorEmail = email, authorName = name,
        title = ct, body = cb, partId = partId, resolved = false, reply = null, replyBy = null,
        createdAtIso = isoNow(), trackId = trackId, category = category, status = "open", isPublic = false, replies = emptyList(),
    )
    updateState(s.copy(doubts = listOf(rec) + s.doubts, activity = listOf("$teamName asked: $ct") + s.activity))
    return null
}

fun AurixRepository.appendDoubtReply(doubtId: String, by: String, byName: String, side: String, text: String): String? {
    val clean = text.trim().take(2000)
    if (clean.length < 2) return "Write a reply first."
    val s = eventState.value
    val target = s.doubts.firstOrNull { it.id == doubtId } ?: return "Doubt not found."
    val now = isoNow()
    val rep = DoubtReply(uid("r"), by, byName, side, clean, now)
    val next = s.doubts.map { d ->
        if (d.id == doubtId) {
            d.copy(
                replies = d.replies + rep,
                reply = if (side == "host") clean else d.reply,
                replyBy = if (side == "host") byName else d.replyBy,
                status = if (side == "host") "answered" else "open",
                resolved = if (side == "host") d.resolved else false,
                updatedAtIso = now,
            )
        } else {
            d
        }
    }
    updateState(s.copy(doubts = next, activity = listOf("$byName replied on \"${target.title}\"") + s.activity))
    return null
}

fun AurixRepository.setDoubtResolved(doubtId: String, resolved: Boolean) {
    val s = eventState.value
    updateState(
        s.copy(
            doubts = s.doubts.map { d ->
                if (d.id == doubtId) d.copy(resolved = resolved, status = if (resolved) "resolved" else if (d.replies.any { it.side == "host" }) "answered" else "open", updatedAtIso = isoNow()) else d
            },
        ),
    )
}

fun AurixRepository.setDoubtPublic(doubtId: String, isPublic: Boolean): String? {
    val s = eventState.value
    val d = s.doubts.firstOrNull { it.id == doubtId } ?: return "Doubt not found."
    if (isPublic && d.replies.none { it.side == "host" } && d.reply.isNullOrBlank()) return "Answer as a mentor before making public."
    updateState(s.copy(doubts = s.doubts.map { if (it.id == doubtId) it.copy(isPublic = isPublic) else it }))
    return null
}

fun AurixRepository.deleteMyAccount(email: String): String? {
    val clean = email.trim().lowercase()
    val s = eventState.value
    val me = s.members.firstOrNull { it.email.equals(clean, true) } ?: return "Only participant profiles can be self-deleted."
    val formerName = "Former member"
    val formerEmail = "former.member@aurix.invalid"

    val nextDoubts = s.doubts.map { d ->
        d.copy(
            authorEmail = if (d.authorEmail.equals(clean, true)) formerEmail else d.authorEmail,
            authorName = if (d.authorEmail.equals(clean, true)) formerName else d.authorName,
            replies = d.replies.map { r -> if (r.by.equals(clean, true)) r.copy(by = formerEmail, byName = formerName) else r },
        )
    }
    val nextSubs = s.submissions.map { sub -> if (sub.submittedBy?.equals(clean, true) == true) sub.copy(submittedBy = formerEmail) else sub }
    val nextSwaps = s.swaps.map { sw ->
        var out = sw
        if (out.requester.equals(clean, true)) out = out.copy(requester = formerEmail, requesterName = formerName, reason = "", status = if (out.status == "pending") "cancelled" else out.status)
        if (out.withEmail?.equals(clean, true) == true) out = out.copy(withEmail = formerEmail, withName = formerName, status = if (out.status == "pending") "cancelled" else out.status)
        out
    }
    val nextScores = s.scores.map { sc -> sc.copy(vivaMarks = sc.vivaMarks.filterKeys { !it.equals(clean, true) }) }
    val nextTeams = s.teams.map { t -> if (t.id == me.teamId) t.copy(memberEmails = t.memberEmails.filterNot { it.equals(clean, true) }, roles = t.roles - clean) else t }

    updateState(
        s.copy(
            doubts = nextDoubts,
            submissions = nextSubs,
            swaps = nextSwaps,
            scores = nextScores,
            teams = nextTeams,
            attendance = s.attendance.filterNot { it.email.equals(clean, true) },
            members = s.members.filterNot { it.email.equals(clean, true) },
            activity = listOf("$formerName deleted their account") + s.activity,
        ),
    )
    signOut()
    return null
}

// MARK: - Host Desk, Attendance, Submissions, Scoring, Notices
fun AurixRepository.issueFullKit(teamId: String, actorName: String): String {
    val s = eventState.value
    val team = s.teams.firstOrNull { it.id == teamId } ?: return "Team not found."
    val lines = kitLinesForTeam(team)
    if (lines.isEmpty()) return "Team has not picked a track."

    val held = team.heldParts.toMutableMap()
    val newLedger = mutableListOf<LedgerEntry>()
    val now = isoNow()
    var issuedCount = 0
    val short = mutableListOf<String>()

    for (line in lines) {
        val need = (line.required - (held[line.partId] ?: 0)).coerceAtLeast(0)
        if (need == 0) continue
        val avail = availableStock(line.partId)
        val give = minOf(need, avail)
        if (give > 0) {
            held[line.partId] = (held[line.partId] ?: 0) + give
            newLedger += LedgerEntry(uid("l"), teamId, team.name, line.partId, give, "Full kit handout", actorName, now)
            issuedCount += give
        }
        if (give < need) short += line.name
    }
    if (issuedCount > 0) {
        updateState(
            s.copy(
                teams = s.teams.map { if (it.id == teamId) it.copy(heldParts = held) else it },
                ledger = newLedger + s.ledger,
                activity = listOf("Issued $issuedCount kit items to ${team.name}") + s.activity,
            ),
        )
    }
    return if (short.isNotEmpty()) "Issued $issuedCount; out of stock: ${short.joinToString()}" else if (issuedCount > 0) "Issued full missing kit ($issuedCount items)." else "Team already holds full kit."
}

fun AurixRepository.returnPartWithCondition(teamId: String, partId: String, qty: Int, condition: String, note: String, actorName: String): String? {
    val s = eventState.value
    val team = s.teams.firstOrNull { it.id == teamId } ?: return "Team not found."
    val held = team.heldParts[partId] ?: 0
    if (qty <= 0 || qty > held) return "${team.name} only holds $held."
    val nextHeld = team.heldParts.toMutableMap().apply { put(partId, held - qty) }
    val nextWo = s.stockWrittenOff.toMutableMap()
    if (condition == "damaged" || condition == "lost") nextWo[partId] = (nextWo[partId] ?: 0) + qty
    val tag = if (condition == "return") "Returned good" else "Write-off ($condition)"
    val entry = LedgerEntry(uid("l"), teamId, team.name, partId, -qty, if (note.isBlank()) tag else "$tag: $note", actorName, isoNow())
    updateState(
        s.copy(
            teams = s.teams.map { if (it.id == teamId) it.copy(heldParts = nextHeld) else it },
            stockWrittenOff = nextWo,
            ledger = listOf(entry) + s.ledger,
            activity = listOf("$tag ${qty}x $partId from ${team.name}") + s.activity,
        ),
    )
    return null
}

fun AurixRepository.returnAllForTeam(teamId: String, actorName: String): String {
    val s = eventState.value
    val team = s.teams.firstOrNull { it.id == teamId } ?: return "Team not found."
    val held = team.heldParts.filterValues { it > 0 }
    if (held.isEmpty()) return "Team holds nothing."
    val now = isoNow()
    val entries = held.map { (pid, q) -> LedgerEntry(uid("l"), teamId, team.name, pid, -q, "Return all at closing desk", actorName, now) }
    val total = held.values.sum()
    updateState(
        s.copy(
            teams = s.teams.map { if (it.id == teamId) it.copy(heldParts = emptyMap()) else it },
            ledger = entries + s.ledger,
            activity = listOf("Returned all $total parts from ${team.name}") + s.activity,
        ),
    )
    return "Returned all $total parts from ${team.name}."
}

fun AurixRepository.markAttendanceSession(session: Int, email: String, status: AttendanceStatus?, actorEmail: String, actorName: String) {
    val clean = email.lowercase()
    val s = eventState.value
    val m = s.members.firstOrNull { it.email.equals(clean, true) } ?: return
    val id = "${session}__$clean"
    val nextAtt = s.attendance.filterNot { it.id == id } + (if (status != null) listOf(AttendanceRecord(id, session, clean, m.name, m.teamId, status, "", actorEmail, actorName, isoNow())) else emptyList())
    val myRecs = nextAtt.filter { it.email.equals(clean, true) }
    val nextMembers = s.members.map {
        if (it.email.equals(clean, true)) it.copy(presentCount = myRecs.count { r -> r.status == AttendanceStatus.PRESENT || r.status == AttendanceStatus.LATE }, streak = AttendanceEngine.longestStreak(myRecs))
        else it
    }
    updateState(
        s.copy(
            attendance = nextAtt,
            members = nextMembers,
            activity = listOf("Session $session: ${status?.label ?: "Cleared"} for ${m.name}") + s.activity,
        ),
    )
}

fun AurixRepository.markTeamAttendanceSession(session: Int, teamId: String, status: AttendanceStatus, onlyUnmarked: Boolean, actorEmail: String, actorName: String): Int {
    val s = eventState.value
    val team = s.teams.firstOrNull { it.id == teamId } ?: return 0
    val now = isoNow()
    val attMap = s.attendance.associateBy { it.id }.toMutableMap()
    var count = 0
    for (em in team.memberEmails) {
        val clean = em.lowercase()
        val id = "${session}__$clean"
        if (onlyUnmarked && id in attMap) continue
        val m = s.members.firstOrNull { it.email.equals(clean, true) } ?: continue
        attMap[id] = AttendanceRecord(id, session, clean, m.name, teamId, status, "", actorEmail, actorName, now)
        count++
    }
    if (count > 0) {
        val allAtt = attMap.values.toList()
        val nextMembers = s.members.map { m ->
            val recs = allAtt.filter { it.email.equals(m.email, true) }
            m.copy(presentCount = recs.count { it.status == AttendanceStatus.PRESENT || it.status == AttendanceStatus.LATE }, streak = AttendanceEngine.longestStreak(recs))
        }
        updateState(s.copy(attendance = allAtt, members = nextMembers, activity = listOf("Session $session: marked $count in ${team.name} ${status.label}") + s.activity))
    }
    return count
}

fun AurixRepository.reopenSubmission(subId: String) {
    val s = eventState.value
    updateState(
        s.copy(
            submissions = s.submissions.map { if (it.id == subId) it.copy(status = "changes", updatedAtIso = isoNow()) else it },
            activity = listOf("Reopened submission $subId") + s.activity,
        ),
    )
}

fun AurixRepository.saveFullTeamScore(teamId: String, teamName: String, teamMarks: Map<String, Int>, vivaMarks: Map<String, Int>, comment: String) {
    val s = eventState.value
    val rec = ScoreRecord(teamId, teamName, teamMarks, vivaMarks, comment)
    updateState(s.copy(scores = listOf(rec) + s.scores.filterNot { it.teamId == teamId }, activity = listOf("Saved rubric + viva score for $teamName") + s.activity))
}

fun AurixRepository.postAnnouncementFull(title: String, body: String, author: String, pinned: Boolean, trackId: Int?): String? {
    val ct = title.trim().take(120); val cb = body.trim().take(2000)
    if (ct.length < 3 || cb.length < 3) return "Add title and message."
    val s = eventState.value
    if (pinned && s.announcements.count { it.pinned } >= 5) return "Max 5 pinned announcements allowed."
    val ann = AnnouncementRecord(uid("a"), ct, cb, author, pinned, isoNow(), trackId)
    updateState(s.copy(announcements = listOf(ann) + s.announcements, activity = listOf("Posted announcement: $ct") + s.activity))
    return null
}

fun AurixRepository.togglePinAnnouncement(id: String): String? {
    val s = eventState.value
    val target = s.announcements.firstOrNull { it.id == id } ?: return null
    if (!target.pinned && s.announcements.count { it.pinned } >= 5) return "Unpin one announcement first (max 5)."
    updateState(s.copy(announcements = s.announcements.map { if (it.id == id) it.copy(pinned = !it.pinned) else it }))
    return null
}

fun AurixRepository.deleteAnnouncement(id: String) {
    val s = eventState.value
    updateState(s.copy(announcements = s.announcements.filterNot { it.id == id }, activity = listOf("Deleted announcement $id") + s.activity))
}

// MARK: - Host Teams, Roster CSV, Swaps, Tracks, Hosts & Settings
fun AurixRepository.createHostTeam(name: String, section: String?): String? {
    val clean = name.trim().take(50)
    if (clean.length < 2) return "Team name needs 2+ characters."
    val s = eventState.value
    if (s.teams.any { it.name.equals(clean, true) }) return "Team '$clean' already exists."
    val tid = uid("t")
    val code = UUID.randomUUID().toString().replace("-", "").take(6).uppercase()
    val team = TeamRecord(tid, clean, code, emptyList(), emptyMap(), section, null, source = "host")
    updateState(s.copy(teams = s.teams + team, pickOrder = s.pickOrder + tid, activity = listOf("Created team $clean") + s.activity))
    return null
}

fun AurixRepository.moveMemberToTeam(email: String, teamId: String?, name: String? = null): String? {
    val clean = email.trim().lowercase()
    if ('@' !in clean) return "Enter a valid email."
    val s = eventState.value
    if (teamId != null) {
        val dest = s.teams.firstOrNull { it.id == teamId } ?: return "Team not found."
        if (clean !in dest.memberEmails && dest.memberEmails.size >= s.maxTeamSize) return "${dest.name} is full."
    }
    val nextTeams = s.teams.map { t ->
        val cleaned = t.memberEmails.filterNot { it.equals(clean, true) }
        val nextRoles = t.roles - clean
        if (t.id == teamId) t.copy(memberEmails = cleaned + clean, roles = nextRoles) else t.copy(memberEmails = cleaned, roles = nextRoles)
    }
    val existing = s.members.firstOrNull { it.email.equals(clean, true) }
    val nextMembers = if (existing != null) {
        s.members.map { if (it.email.equals(clean, true)) it.copy(teamId = teamId) else it }
    } else {
        s.members + MemberRecord(clean, name?.trim()?.takeIf { it.isNotEmpty() } ?: clean.substringBefore('@'), "", "", teamId, "invited", 0, 0)
    }
    updateState(s.copy(teams = nextTeams, members = nextMembers, activity = listOf("Moved $clean -> ${teamId ?: "unplaced"}") + s.activity))
    return null
}

fun AurixRepository.deleteUnplacedMember(email: String): String? {
    val s = eventState.value
    val m = s.members.firstOrNull { it.email.equals(email, true) } ?: return "Not found."
    if (m.teamId != null) return "Detach from team first."
    updateState(s.copy(members = s.members.filterNot { it.email.equals(email, true) }, activity = listOf("Removed ${m.name} from roster") + s.activity))
    return null
}

fun AurixRepository.autoAssignUnplaced(): Int {
    val free = eventState.value.members.filter { it.teamId == null }.map { it.email }
    var placed = 0
    for (em in free) {
        val open = eventState.value.teams.firstOrNull { it.memberEmails.size < eventState.value.maxTeamSize } ?: break
        if (moveMemberToTeam(em, open.id) == null) placed++
    }
    return placed
}

fun AurixRepository.importRosterRows(rows: List<RosterRow>): String {
    var created = 0; var updated = 0; var teamsNew = 0; var skipped = 0
    for (r in rows) {
        val em = r.email.trim().lowercase()
        if ('@' !in em || '.' !in em) { skipped++; continue }
        val s = eventState.value
        if (s.hosts.any { it.email.equals(em, true) }) { skipped++; continue }
        val nm = r.name.ifBlank { em.substringBefore('@') }.take(60)
        val curM = s.members.firstOrNull { it.email.equals(em, true) }
        val updatedM = if (curM != null) {
            updated++
            curM.copy(name = nm, regNo = r.regNo.ifBlank { curM.regNo }, branch = r.branch.ifBlank { curM.branch })
        } else {
            created++
            MemberRecord(em, nm, r.regNo, r.branch, null, "invited", 0, 0)
        }
        updateState(s.copy(members = s.members.filterNot { it.email.equals(em, true) } + updatedM))
        if (r.team.isNotBlank()) {
            var tid = eventState.value.teams.firstOrNull { it.name.equals(r.team, true) }?.id
            if (tid == null) {
                createHostTeam(r.team, if (r.section.uppercase() == "B") "B" else "A")
                tid = eventState.value.teams.firstOrNull { it.name.equals(r.team, true) }?.id
                if (tid != null) teamsNew++
            }
            if (tid != null) moveMemberToTeam(em, tid, nm)
        }
    }
    return "Imported $created new, $updated updated, $teamsNew teams created ($skipped skipped)."
}

fun AurixRepository.decideSwap(id: String, approve: Boolean, note: String, actorEmail: String): String? {
    val s = eventState.value
    val req = s.swaps.firstOrNull { it.id == id && it.status == "pending" } ?: return "Request already decided."
    if (approve) {
        if (req.kind == "move") {
            moveMemberToTeam(req.requester, req.toTeamId)?.let { return it }
        } else {
            val other = req.withEmail ?: return "Missing peer email."
            val t1 = eventState.value.members.firstOrNull { it.email.equals(req.requester, true) }?.teamId ?: return "Requester has no team."
            val t2 = eventState.value.members.firstOrNull { it.email.equals(other, true) }?.teamId ?: return "Peer has no team."
            moveMemberToTeam(req.requester, t2)
            moveMemberToTeam(other, t1)
        }
    }
    val cur = eventState.value
    updateState(
        cur.copy(
            swaps = cur.swaps.map { if (it.id == id) it.copy(status = if (approve) "approved" else "rejected", decidedBy = actorEmail, decidedAtIso = isoNow(), decisionNote = note) else it },
            activity = listOf("${if (approve) "Approved" else "Rejected"} ${req.requesterName}'s ${req.kind}") + cur.activity,
        ),
    )
    return null
}

fun AurixRepository.assignHostTrack(teamId: String, trackId: Int?): String? {
    val s = eventState.value
    val team = s.teams.firstOrNull { it.id == teamId } ?: return "Team not found."
    if (trackId != null && s.teams.count { it.id != teamId && it.trackId == trackId } >= s.seatsPerTrack) return "Track $trackId is full."
    updateState(
        s.copy(
            teams = s.teams.map { if (it.id == teamId) it.copy(trackId = trackId, trackPickedAtIso = if (trackId == null) null else isoNow()) else it },
            activity = listOf(if (trackId == null) "Cleared track for ${team.name}" else "Assigned ${team.name} to Track $trackId") + s.activity,
        ),
    )
    return null
}

fun AurixRepository.drawPickOrder() {
    val s = eventState.value
    val shuffled = s.teams.map { it.id }.shuffled()
    updateState(s.copy(pickOrder = shuffled, activity = listOf("Drew random pick order for ${shuffled.size} teams") + s.activity))
}

fun AurixRepository.addHost(email: String, name: String, level: HostLevel): String? {
    val clean = email.trim().lowercase()
    if ('@' !in clean || '.' !in clean) return "Invalid email."
    val s = eventState.value
    val mem = s.members.firstOrNull { it.email.equals(clean, true) && it.teamId != null }
    if (mem != null) return "${mem.name} is in a team. Remove from team first."
    val h = HostRecord(clean, name.ifBlank { clean.substringBefore('@') }, level, true, via = "list", addedAtIso = isoNow())
    updateState(s.copy(hosts = s.hosts.filterNot { it.email.equals(clean, true) } + h, activity = listOf("Added ${h.name} as ${level.label}") + s.activity))
    return null
}

fun AurixRepository.updateHostActive(email: String, active: Boolean, myEmail: String): String? {
    val s = eventState.value
    val cur = s.hosts.firstOrNull { it.email.equals(email, true) } ?: return "Host not found."
    if (!active && cur.email.equals(myEmail, true)) return "Cannot disable your own access."
    if (!active && cur.level == HostLevel.LEAD && s.hosts.count { !it.email.equals(email, true) && it.active && it.level == HostLevel.LEAD } == 0) {
        return "Keep at least one active lead host."
    }
    updateState(s.copy(hosts = s.hosts.map { if (it.email.equals(email, true)) it.copy(active = active) else it }, activity = listOf("${if (active) "Enabled" else "Disabled"} ${cur.name}") + s.activity))
    return null
}

fun AurixRepository.createHostCode(level: HostLevel, maxUses: Int, days: Int, note: String, actorEmail: String): String {
    val s = eventState.value
    val code = "HST-" + UUID.randomUUID().toString().replace("-", "").take(8).uppercase()
    val exp = Instant.now().plusSeconds(days.coerceAtLeast(1) * 86_400L).toString()
    val rec = HostCodeRecord(code, level, maxUses.coerceIn(1, 50), 0, emptyList(), exp, false, note.take(80), actorEmail, isoNow())
    updateState(s.copy(hostCodes = listOf(rec) + s.hostCodes, activity = listOf("Created invite code $code") + s.activity))
    return code
}

fun AurixRepository.revokeHostCode(code: String) {
    val s = eventState.value
    updateState(s.copy(hostCodes = s.hostCodes.map { if (it.code == code) it.copy(revoked = true) else it }, activity = listOf("Revoked invite code $code") + s.activity))
}

fun AurixRepository.updateEventSettings(
    editionName: String,
    joinCode: String,
    joinMode: String,
    seatsPerTrack: Int,
    maxTeamSize: Int,
    scannerOn: Boolean,
    selfFormation: Boolean,
    swapRequestsEnabled: Boolean,
    showLeaderboard: Boolean,
    eventPaused: Boolean,
): String? {
    val name = editionName.trim().take(60)
    if (name.length < 2) return "Event name required."
    val s = eventState.value
    val big = s.teams.firstOrNull { it.memberEmails.size > maxTeamSize }
    if (big != null) return "${big.name} already has ${big.memberEmails.size} members."
    updateState(
        s.copy(
            editionName = name,
            joinCode = joinCode.trim().take(20).uppercase(),
            joinMode = joinMode,
            seatsPerTrack = seatsPerTrack.coerceIn(1, 6),
            maxTeamSize = maxTeamSize.coerceIn(2, 8),
            scannerOn = scannerOn,
            selfFormation = selfFormation,
            swapRequestsEnabled = swapRequestsEnabled,
            showLeaderboard = showLeaderboard,
            eventPaused = eventPaused,
            activity = listOf("Updated event settings") + s.activity,
        ),
    )
    return null
}
