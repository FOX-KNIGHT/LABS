package org.gdgociter.aurix.data

import android.content.Context
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.launch
import kotlinx.serialization.json.Json
import org.gdgociter.aurix.data.db.AurixDatabase
import org.gdgociter.aurix.data.db.BenchSnapshotEntity
import org.gdgociter.aurix.data.db.EventSnapshotEntity
import org.gdgociter.aurix.data.db.SihProcurementEntity
import org.gdgociter.aurix.data.sync.FirebaseSyncBridge
import org.gdgociter.aurix.domain.SavedBenchSnapshot
import org.gdgociter.aurix.domain.SystemEnvironment
import org.gdgociter.aurix.domain.SystemPartInstance
import org.gdgociter.aurix.model.AnnouncementRecord
import org.gdgociter.aurix.model.AurixContentBundle
import org.gdgociter.aurix.model.DemoPersonas
import org.gdgociter.aurix.model.DemoSeeder
import org.gdgociter.aurix.model.DoubtRecord
import org.gdgociter.aurix.model.EventState
import org.gdgociter.aurix.model.HostRecord
import org.gdgociter.aurix.model.LedgerEntry
import org.gdgociter.aurix.model.MemberRecord
import org.gdgociter.aurix.model.ScoreRecord
import org.gdgociter.aurix.model.SubmissionRecord
import org.gdgociter.aurix.model.TeamRecord
import java.time.Instant

private const val PREF_NAME = "aurix_prefs"
private const val KEY_DARK_THEME = "dark_theme"
private const val KEY_SESSION_EMAIL = "session_email"
private const val KEY_GEMINI_KEY = "gemini_api_key"

sealed interface ActiveIdentity {
    data object SignedOut : ActiveIdentity
    data class Unregistered(val email: String, val name: String) : ActiveIdentity
    data class Member(val member: MemberRecord, val team: TeamRecord?) : ActiveIdentity
    data class Host(val host: HostRecord) : ActiveIdentity
}

data class CommandSearchItem(
    val id: String,
    val group: String,
    val title: String,
    val subtitle: String,
    val targetRoute: String,
)

class AurixRepository(
    context: Context,
    val content: AurixContentBundle,
) {
    private val appContext = context.applicationContext
    private val prefs = appContext.getSharedPreferences(PREF_NAME, Context.MODE_PRIVATE)
    private val db = AurixDatabase.build(appContext)
    private val dao = db.dao()
    val firebase = FirebaseSyncBridge(appContext)
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private val json = Json { ignoreUnknownKeys = true; encodeDefaults = true }

    private val _darkTheme = MutableStateFlow(true)
    val darkTheme: StateFlow<Boolean> = _darkTheme.asStateFlow()

    private val _sessionEmail = MutableStateFlow<String?>("aarav@demo.aurix.test")
    val sessionEmail: StateFlow<String?> = _sessionEmail.asStateFlow()

    private val _eventState = MutableStateFlow(DemoSeeder.createDefaultState(content))
    val eventState: StateFlow<EventState> = _eventState.asStateFlow()

    private val _snapshots = MutableStateFlow<List<SavedBenchSnapshot>>(emptyList())
    val snapshots: StateFlow<List<SavedBenchSnapshot>> = _snapshots.asStateFlow()

    private val _sihBought = MutableStateFlow<Map<String, Boolean>>(emptyMap())
    val sihBought: StateFlow<Map<String, Boolean>> = _sihBought.asStateFlow()

    private val _sihScores = MutableStateFlow<Map<String, Int>>(loadSihScoresMap())
    val sihScores: StateFlow<Map<String, Int>> = _sihScores.asStateFlow()

    private val _sihProblemTitle = MutableStateFlow(prefs.getString("sih_problem_title", "") ?: "")
    val sihProblemTitle: StateFlow<String> = _sihProblemTitle.asStateFlow()

    private fun loadSihScoresMap(): Map<String, Int> {
        val raw = prefs.getString("sih_scores_json", null) ?: return emptyMap()
        return runCatching { json.decodeFromString<Map<String, Int>>(raw) }.getOrDefault(emptyMap())
    }

    internal fun setSihCriterionScoreInternal(key: String, value: Int) {
        val next = _sihScores.value.toMutableMap()
        next[key] = value.coerceIn(0, 2)
        _sihScores.value = next
        prefs.edit().putString("sih_scores_json", json.encodeToString(next)).apply()
    }

    internal fun setSihProblemTitleInternal(title: String) {
        val clean = title.take(120)
        _sihProblemTitle.value = clean
        prefs.edit().putString("sih_problem_title", clean).apply()
    }

    internal fun resetSihScorerInternal() {
        _sihProblemTitle.value = ""
        _sihScores.value = emptyMap()
        prefs.edit().remove("sih_problem_title").remove("sih_scores_json").apply()
    }

    private val _geminiKey = MutableStateFlow("")
    val geminiKey: StateFlow<String> = _geminiKey.asStateFlow()

    init {
        _darkTheme.value = prefs.getBoolean(KEY_DARK_THEME, true)
        if (prefs.contains(KEY_SESSION_EMAIL)) {
            _sessionEmail.value = prefs.getString(KEY_SESSION_EMAIL, "")?.ifBlank { null }
        }
        _geminiKey.value = prefs.getString(KEY_GEMINI_KEY, "") ?: ""

        scope.launch {
            val existing = dao.getEventSnapshot()
            if (existing != null) {
                runCatching { json.decodeFromString<EventState>(existing.stateJson) }
                    .onSuccess { _eventState.value = it }
            } else {
                persistState(_eventState.value)
            }
        }
        scope.launch {
            dao.observeBenchSnapshots().map { list ->
                list.mapNotNull { row -> runCatching { json.decodeFromString<SavedBenchSnapshot>(row.payloadJson) }.getOrNull() }
            }.collect { _snapshots.value = it }
        }
        scope.launch {
            dao.observeSihProcurement().collect { rows ->
                _sihBought.value = rows.associate { it.stageId to it.bought }
            }
        }
    }

    fun resolveIdentity(email: String? = _sessionEmail.value, state: EventState = _eventState.value): ActiveIdentity {
        val e = email?.trim()?.lowercase()?.takeIf { it.isNotEmpty() } ?: return ActiveIdentity.SignedOut
        state.hosts.firstOrNull { it.email.equals(e, ignoreCase = true) && it.active }?.let {
            return ActiveIdentity.Host(it)
        }
        state.members.firstOrNull { it.email.equals(e, ignoreCase = true) }?.let { member ->
            val team = member.teamId?.let { tid -> state.teams.firstOrNull { it.id == tid } }
            return ActiveIdentity.Member(member, team)
        }
        val p = DemoPersonas.all.firstOrNull { it.email == e }
        return ActiveIdentity.Unregistered(e, p?.name ?: e.substringBefore("@"))
    }

    fun toggleTheme() {
        val next = !_darkTheme.value
        _darkTheme.value = next
        prefs.edit().putBoolean(KEY_DARK_THEME, next).apply()
    }

    fun signInAs(email: String) {
        val norm = email.trim().lowercase()
        _sessionEmail.value = norm
        prefs.edit().putString(KEY_SESSION_EMAIL, norm).apply()
    }

    fun signOut() {
        _sessionEmail.value = null
        prefs.edit().putString(KEY_SESSION_EMAIL, "").apply()
        scope.launch {
            firebase.signOut()
        }
    }

    fun setGeminiKey(key: String) {
        val trimmed = key.trim()
        _geminiKey.value = trimmed
        prefs.edit().putString(KEY_GEMINI_KEY, trimmed).apply()
    }

    fun toggleSihStageBought(stageId: String) {
        val next = !(_sihBought.value[stageId] ?: false)
        _sihBought.value = _sihBought.value + (stageId to next)
        scope.launch { dao.setSihStageBought(SihProcurementEntity(stageId, next)) }
    }

    fun joinWithEventCode(email: String, name: String, regNo: String, branch: String, teamName: String, inviteCode: String, eventCode: String): String? {
        val state = _eventState.value
        if (!eventCode.trim().equals(state.joinCode, ignoreCase = true)) {
            return "Event code did not match (${state.joinCode} in offline demo)."
        }
        val cleanEmail = email.trim().lowercase()
        val teams = state.teams.toMutableList()
        val existingTeamIdx = if (inviteCode.isNotBlank()) teams.indexOfFirst { it.code.equals(inviteCode.trim(), ignoreCase = true) } else -1
        val teamId: String
        if (existingTeamIdx >= 0) {
            val t = teams[existingTeamIdx]
            teamId = t.id
            if (cleanEmail !in t.memberEmails) {
                teams[existingTeamIdx] = t.copy(memberEmails = t.memberEmails + cleanEmail)
            }
        } else {
            val createdName = teamName.trim().ifEmpty { "Team ${name.trim().substringBefore(' ')}" }
            teamId = "t-${System.currentTimeMillis().toString(36)}"
            teams += TeamRecord(
                id = teamId,
                name = createdName,
                code = createdName.take(3).uppercase() + (100..999).random(),
                memberEmails = listOf(cleanEmail),
                roles = mapOf(cleanEmail to "Hardware lead"),
                section = "A",
            )
        }
        val member = MemberRecord(cleanEmail, name.trim().ifEmpty { "Participant" }, regNo.trim().ifEmpty { "2441999" }, branch.trim().ifEmpty { "CSE" }, teamId, "active", 1, 1)
        val nextMembers = state.members.filterNot { it.email.equals(cleanEmail, true) } + member
        updateState(state.copy(members = nextMembers, teams = teams, activity = listOf("${member.name} joined offline lab") + state.activity))
        return null
    }

    fun togglePathStep(teamId: String, stepId: String) {
        val state = _eventState.value
        val nextTeams = state.teams.map { t ->
            if (t.id != teamId) t else {
                val done = t.pathDone.toMutableMap()
                if (done[stepId] == true) done.remove(stepId) else done[stepId] = true
                t.copy(pathDone = done)
            }
        }
        updateState(state.copy(teams = nextTeams))
    }

    fun pickTrack(teamId: String, trackId: Int) {
        val state = _eventState.value
        val team = state.teams.firstOrNull { it.id == teamId } ?: return
        val nextTeams = state.teams.map { if (it.id == teamId) it.copy(trackId = trackId) else it }
        updateState(state.copy(teams = nextTeams, activity = listOf("${team.name} picked Track $trackId") + state.activity))
    }

    fun assignMemberRole(teamId: String, memberEmail: String, role: String) {
        val state = _eventState.value
        val nextTeams = state.teams.map { t ->
            if (t.id != teamId) t else t.copy(roles = t.roles + (memberEmail to role))
        }
        updateState(state.copy(teams = nextTeams))
    }

    fun updateMemberProfile(
        email: String,
        name: String,
        regNo: String,
        branch: String,
        teamRole: String?,
        teamName: String?,
    ) {
        val state = _eventState.value
        val cleanName = name.trim().ifEmpty { return }
        val cleanReg = regNo.trim()
        val cleanBranch = branch.trim()
        var teamId: String? = null
        val nextMembers = state.members.map { m ->
            if (!m.email.equals(email, ignoreCase = true)) {
                m
            } else {
                teamId = m.teamId
                m.copy(
                    name = cleanName,
                    regNo = cleanReg.ifEmpty { m.regNo },
                    branch = cleanBranch.ifEmpty { m.branch },
                )
            }
        }
        val nextTeams = state.teams.map { t ->
            if (t.id != teamId) {
                t
            } else {
                val updatedRoles = if (!teamRole.isNullOrBlank()) t.roles + (email to teamRole.trim()) else t.roles
                val updatedTeamName = if (!teamName.isNullOrBlank()) teamName.trim() else t.name
                t.copy(name = updatedTeamName, roles = updatedRoles)
            }
        }
        updateState(
            state.copy(
                members = nextMembers,
                teams = nextTeams,
                activity = listOf("$cleanName updated profile") + state.activity,
            ),
        )
    }

    fun updateHostProfile(email: String, name: String) {
        val state = _eventState.value
        val cleanName = name.trim().ifEmpty { return }
        val nextHosts = state.hosts.map { h ->
            if (h.email.equals(email, ignoreCase = true)) h.copy(name = cleanName) else h
        }
        updateState(state.copy(hosts = nextHosts, activity = listOf("$cleanName updated host profile") + state.activity))
    }

    fun submitDoubt(teamId: String, teamName: String, email: String, name: String, title: String, body: String, partId: String?) {
        val state = _eventState.value
        val item = DoubtRecord("d-${System.currentTimeMillis().toString(36)}", teamId, teamName, email, name, title.trim(), body.trim(), partId, false, null, null, Instant.now().toString())
        updateState(state.copy(doubts = listOf(item) + state.doubts, activity = listOf("$name asked: ${item.title}") + state.activity))
    }

    fun saveSubmission(teamId: String, teamName: String, milestoneId: String, links: Map<String, String>) {
        val state = _eventState.value
        val id = "sub-$teamId-$milestoneId"
        val rec = SubmissionRecord(id, teamId, teamName, milestoneId, links.filterValues { it.isNotBlank() }, "pending", null, Instant.now().toString())
        val next = listOf(rec) + state.submissions.filterNot { it.id == id }
        updateState(state.copy(submissions = next, activity = listOf("$teamName submitted ${milestoneId.uppercase()}") + state.activity))
    }

    fun issueOrReturnPart(teamId: String, partId: String, delta: Int, note: String, actorName: String) {
        val state = _eventState.value
        val team = state.teams.firstOrNull { it.id == teamId } ?: return
        val nextStock = state.stock.toMutableMap()
        val curStock = nextStock[partId] ?: 0
        if (delta > 0 && curStock < delta) return
        val curHeld = team.heldParts[partId] ?: 0
        if (delta < 0 && curHeld < -delta) return
        nextStock[partId] = curStock - delta

        val nextTeams = state.teams.map { t ->
            if (t.id != teamId) t else {
                val held = t.heldParts.toMutableMap()
                val nv = curHeld + delta
                if (nv <= 0) held.remove(partId) else held[partId] = nv
                t.copy(heldParts = held)
            }
        }
        val entry = LedgerEntry("l-${System.currentTimeMillis().toString(36)}", teamId, team.name, partId, delta, note.ifBlank { if (delta > 0) "Issued at desk" else "Returned to desk" }, actorName, Instant.now().toString())
        updateState(state.copy(teams = nextTeams, stock = nextStock, ledger = listOf(entry) + state.ledger, activity = listOf("${team.name}: ${if (delta > 0) "Issued" else "Returned"} $delta $partId") + state.activity))
    }

    fun toggleAttendance(memberEmail: String) {
        val state = _eventState.value
        val next = state.members.map { m ->
            if (m.email != memberEmail) m else m.copy(presentCount = m.presentCount + 1, streak = m.streak + 1)
        }
        updateState(state.copy(members = next))
    }

    fun replyDoubt(doubtId: String, reply: String, resolve: Boolean, actorName: String) {
        val state = _eventState.value
        val next = state.doubts.map { d ->
            if (d.id != doubtId) d else d.copy(reply = reply.trim(), replyBy = actorName, resolved = resolve)
        }
        updateState(state.copy(doubts = next, activity = listOf("$actorName replied to doubt") + state.activity))
    }

    fun reviewSubmission(subId: String, status: String, note: String) {
        val state = _eventState.value
        val next = state.submissions.map { s ->
            if (s.id != subId) s else s.copy(status = status, reviewerNote = note.trim().ifEmpty { null }, updatedAtIso = Instant.now().toString())
        }
        updateState(state.copy(submissions = next))
    }

    fun saveTeamScore(teamId: String, teamName: String, marks: Map<String, Int>, comment: String) {
        val state = _eventState.value
        val existing = state.scores.firstOrNull { it.teamId == teamId }
        val updated = ScoreRecord(teamId, teamName, marks, existing?.vivaMarks ?: emptyMap(), comment)
        val next = listOf(updated) + state.scores.filterNot { it.teamId == teamId }
        updateState(state.copy(scores = next))
    }

    fun postAnnouncement(title: String, body: String, author: String, pinned: Boolean) {
        val state = _eventState.value
        val ann = AnnouncementRecord("a-${System.currentTimeMillis().toString(36)}", title.trim(), body.trim(), author, pinned, Instant.now().toString())
        updateState(state.copy(announcements = listOf(ann) + state.announcements))
    }

    fun setTrackPickMode(mode: String) {
        val state = _eventState.value
        updateState(state.copy(trackPickMode = mode))
    }

    fun resetDemoData() {
        val fresh = DemoSeeder.createDefaultState(content)
        updateState(fresh)
        scope.launch { dao.clearSihProcurement() }
    }

    fun exportCsvReport(): String {
        val s = _eventState.value
        val rows = mutableListOf("team,track,members,parts_held,path_done,score")
        for (t in s.teams) {
            val parts = t.heldParts.values.sum()
            val done = t.pathDone.count { it.value }
            val sc = s.scores.firstOrNull { it.teamId == t.id }?.teamMarks?.values?.sum() ?: 0
            rows += "\"${t.name}\",${t.trackId ?: 0},${t.memberEmails.size},$parts,$done,$sc"
        }
        return rows.joinToString("\n")
    }

    fun saveBenchSnapshot(name: String, parts: List<SystemPartInstance>, env: SystemEnvironment) {
        val id = "snap-${System.currentTimeMillis().toString(36)}"
        val now = Instant.now().toString()
        val snap = SavedBenchSnapshot(id, name.trim().ifEmpty { "Bench ${parts.size} parts" }, parts, env, now)
        val payload = json.encodeToString(snap)
        scope.launch {
            dao.upsertBenchSnapshot(BenchSnapshotEntity(id, snap.name, payload, now, System.currentTimeMillis()))
        }
    }

    fun deleteBenchSnapshot(id: String) {
        scope.launch { dao.deleteBenchSnapshot(id) }
    }

    fun buildCommandIndex(isHost: Boolean): List<CommandSearchItem> {
        val items = mutableListOf(
            CommandSearchItem("nav:bench", "3D Studio & Tools", "3D Multi-Part System Bench", "Wire modules & check GPIO conflicts in 3D", "bench"),
            CommandSearchItem("nav:resistor", "3D Studio & Tools", "Resistor & 5V->3.3V Divider Lab", "4/5-band decoder and divider safety math", "resistor"),
            CommandSearchItem("nav:serial", "3D Studio & Tools", "USB-OTG Serial Monitor", "Live ESP32 serial console over phone OTG", "serial"),
            CommandSearchItem("nav:scanner", "3D Studio & Tools", "Camera Part Scanner", "Identify hardware modules with camera or demo", "scanner"),
            CommandSearchItem("nav:sih27", "SIH'27", "SIH 2027 Hardware Design Plan", "156 problems, 4 tiers, 8 ideas, battery & demo tools", "sih27"),
            CommandSearchItem("nav:path", "Navigation", "Build Path (Weeks 1-4)", "Track step-by-step hardware milestones", "path"),
            CommandSearchItem("nav:team", "Navigation", "Team & Track Roster", "Roles, join code, and track kit list", "team"),
            CommandSearchItem("nav:submit", "Navigation", "Milestone Submissions", "Submit M1-M3 URLs, notes & inspect mentor feedback", "submit"),
            CommandSearchItem("nav:doubts", "Navigation", "Doubts Q&A", "Ask mentors or inspect public Q&A threads", "doubts"),
            CommandSearchItem("nav:progress", "Navigation", "Progress, Badges & Leaderboard", "Attendance ring, earned badges & team rankings", "progress"),
            CommandSearchItem("nav:gpio", "3D Studio & Tools", "ESP32 30-Pin Reference Matrix", "Check ADC1 vs ADC2, Flash, Boot & I2C safety pins", "gpio"),
            CommandSearchItem("nav:about", "Profile", "Programme Guide & Assessment", "Rubric /100 breakdown, roles & workshop schedule", "about"),
            CommandSearchItem("nav:account", "Profile", "Profile, Privacy & Settings", "Edit profile, Gemini key, privacy/terms & delete account", "account"),
        )
        if (isHost) {
            items += CommandSearchItem("host:home", "Host Console", "Organiser Console", "Parts desk, attendance, submissions & scoring", "host")
        }
        for (p in content.parts) {
            items += CommandSearchItem("part:${p.id}", "Hardware Library", p.name, p.tagline, "part/${p.id}")
        }
        for (g in content.gpioInfo) {
            val tag = buildString {
                if (g.flash) append("SPI Flash — NEVER USE ")
                if (g.adc != null) append("ADC${g.adc.unit} ch${g.adc.channel} ")
                if (g.i2cDefault != null) append("I2C ${g.i2cDefault.uppercase()} ")
                if (g.vspi != null) append("VSPI ${g.vspi.uppercase()} ")
                if (g.inputOnly) append("Input-only ")
                if (g.strapping) append("Boot strapping ")
            }.ifBlank { "General purpose GPIO" }
            items += CommandSearchItem("gpio:${g.gpio}", "ESP32 Pin Reference", "GPIO ${g.gpio}", tag.trim(), "gpio")
        }
        return items
    }

    internal fun updateState(next: EventState) {
        _eventState.value = next
        scope.launch { persistState(next) }
        val actor = _sessionEmail.value ?: "offline"
        val headline = next.activity.firstOrNull() ?: "Updated AURIX state"
        scope.launch { firebase.pushActivity(actor, headline) }
    }

    private suspend fun persistState(state: EventState) {
        dao.saveEventSnapshot(EventSnapshotEntity("main", json.encodeToString(state), System.currentTimeMillis()))
    }
}
