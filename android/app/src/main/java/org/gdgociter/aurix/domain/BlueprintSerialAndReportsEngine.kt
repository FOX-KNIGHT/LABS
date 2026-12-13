package org.gdgociter.aurix.domain

import kotlinx.serialization.Serializable
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import org.gdgociter.aurix.model.AttendanceRecord
import org.gdgociter.aurix.model.AttendanceStatus
import org.gdgociter.aurix.model.AurixContentBundle
import org.gdgociter.aurix.model.BadgeDef
import org.gdgociter.aurix.model.EventState
import org.gdgociter.aurix.model.MemberRecord
import org.gdgociter.aurix.model.TeamRecord
import java.net.URI
import java.util.Base64

data class SerialIssue(
    val id: String,
    val title: String,
    val detail: String,
    val fix: String,
    val severity: String,
    val matchedLine: String,
)

@Serializable
data class BenchBlueprintPayload(
    val v: Int = 1,
    val env: SystemEnvironment,
    val parts: List<SystemPartInstance>,
)

data class SystemResistor3D(
    val id: String,
    val instanceId: String,
    val label: String,
    val ohmsTop: Double,
    val ohmsBottom: Double,
    val esp32Pin: String,
    val partPin: String,
)

object SerialAnalyzer {
    private data class Rule(val id: String, val title: String, val severity: String, val patterns: List<String>, val detail: String, val fix: String)
    private val rules = listOf(
        Rule("brownout", "Brownout detector triggered", "error", listOf("brownout detector was triggered", "rst:0xf", "brownout"), "Supply voltage dipped below ~2.4 V during Wi-Fi or high current peaks.", "Use a thicker USB cable, add 470 uF across VIN/GND, or move servos/relays to external 5V."),
        Rule("panic", "Guru Meditation / Core panic", "error", listOf("guru meditation error", "loadprohibited", "storeprohibited", "backtrace:"), "Firmware crashed due to null pointer or ISR issue.", "Check null guards and ensure ISRs use IRAM_ATTR."),
        Rule("flash-wdt", "Strapping pin or WDT reboot", "error", listOf("rst:0x10", "rst:0x8", "flash read err", "invalid header: 0xffffffff"), "SPI flash GPIO6-11 conflict or strapping pin held during boot.", "Keep GPIO6-11 free and release GPIO0/GPIO12 before boot."),
        Rule("i2c-fail", "I2C NACK / device not found", "warning", listOf("ssd1306 allocation failed", "i2c", "nack", "0x3c"), "OLED or I2C sensor did not acknowledge.", "Wire SDA=GPIO21, SCL=GPIO22 and share GND."),
        Rule("wifi-adc2", "ADC2 disabled while Wi-Fi is active", "warning", listOf("adc2", "wifi started", "analogread failed", "mq2 ao = 0"), "ESP32 locks ADC2 pins when Wi-Fi is on.", "Move analog sensors to ADC1 (GPIO32-39)."),
        Rule("dht-nan", "DHT checksum / NaN read failure", "warning", listOf("failed to read from dht", "nan", "checksum error"), "Missed single-wire timing or loose jumper.", "Wait >= 2000 ms between DHT11 reads and check DATA wiring."),
        Rule("rfid-spi", "RC522 SPI communication failure", "warning", listOf("0xff", "0x00", "communication failure", "mfrc522"), "RC522 returned 0x00 or 0xFF.", "Power RC522 from 3V3 ONLY and verify SCK=18, MISO=19, MOSI=23, SDA=5."),
    )

    fun detectIssues(lines: List<String>): List<SerialIssue> {
        val found = mutableListOf<SerialIssue>()
        val seen = mutableSetOf<String>()
        for (ln in lines) {
            val low = ln.lowercase()
            for (r in rules) {
                if (r.id !in seen && r.patterns.any { low.contains(it) }) {
                    seen += r.id
                    found += SerialIssue(r.id, r.title, r.detail, r.fix, r.severity, ln)
                }
            }
        }
        return found
    }
}

object BlueprintCodec {
    private val json = Json { prettyPrint = true; ignoreUnknownKeys = true; encodeDefaults = true }

    fun encodeToken(parts: List<SystemPartInstance>, env: SystemEnvironment): String {
        val data = Json.encodeToString(BenchBlueprintPayload(1, env, parts)).toByteArray(Charsets.UTF_8)
        return Base64.getUrlEncoder().withoutPadding().encodeToString(data)
    }

    fun exportPrettyJson(parts: List<SystemPartInstance>, env: SystemEnvironment): String =
        json.encodeToString(BenchBlueprintPayload(1, env, parts))

    fun decode(rawInput: String): BenchBlueprintPayload? {
        val trimmed = rawInput.trim()
        if (trimmed.isEmpty()) return null
        val cand = if (trimmed.contains("bp=")) trimmed.substringAfter("bp=").substringBefore("&").substringBefore("#").trim() else trimmed
        if (cand.startsWith("{")) {
            return runCatching { json.decodeFromString<BenchBlueprintPayload>(cand) }.getOrNull()
        }
        return runCatching {
            val bytes = Base64.getUrlDecoder().decode(cand)
            json.decodeFromString<BenchBlueprintPayload>(String(bytes, Charsets.UTF_8))
        }.getOrNull()
    }
}

object DividerSpecEngine {
    fun activeDividers(parts: List<SystemPartInstance>): List<SystemResistor3D> {
        val out = mutableListOf<SystemResistor3D>()
        for (p in parts) {
            if (p.partId == "hcsr04" && p.options["echoDivider"] == true) {
                val gpio = p.connections["ECHO"].orEmpty()
                if (gpio.startsWith("GPIO")) {
                    out += SystemResistor3D("${p.id}:ECHO", p.id, "1k+2k", 1000.0, 2000.0, gpio, "ECHO")
                }
            }
            if (p.partId == "mq2") {
                val ao = p.connections["AO"].orEmpty()
                if (ao.startsWith("GPIO") && p.options["aoDivider"] != false) {
                    out += SystemResistor3D("${p.id}:AO", p.id, "10k+20k", 10000.0, 20000.0, ao, "AO")
                }
                val dOut = p.connections["DO"].orEmpty()
                if (dOut.startsWith("GPIO") && p.options["doDivider"] == true) {
                    out += SystemResistor3D("${p.id}:DO", p.id, "10k+20k", 10000.0, 20000.0, dOut, "DO")
                }
            }
        }
        return out
    }
}

data class AttendanceSummary(
    val present: Int,
    val late: Int,
    val absent: Int,
    val excused: Int,
    val marked: Int,
    val counted: Int,
    val percent: Int?,
)

object AttendanceEngine {
    fun summarize(records: List<AttendanceRecord>): AttendanceSummary {
        val p = records.count { it.status == AttendanceStatus.PRESENT }
        val l = records.count { it.status == AttendanceStatus.LATE }
        val a = records.count { it.status == AttendanceStatus.ABSENT }
        val e = records.count { it.status == AttendanceStatus.EXCUSED }
        val counted = p + l + a
        val pct = if (counted > 0) kotlin.math.round(((p + l).toDouble() / counted) * 100.0).toInt() else null
        return AttendanceSummary(p, l, a, e, records.size, counted, pct)
    }

    fun longestStreak(records: List<AttendanceRecord>): Int {
        var best = 0; var run = 0
        for (r in records.sortedBy { it.session }) {
            when (r.status) {
                AttendanceStatus.PRESENT, AttendanceStatus.LATE -> { run++; best = kotlin.math.max(best, run) }
                AttendanceStatus.ABSENT -> run = 0
                AttendanceStatus.EXCUSED -> Unit
            }
        }
        return best
    }
}

data class EarnedBadgeRecord(val def: BadgeDef, val earned: Boolean, val earnedAtIso: String?)

object BadgesEngine {
    fun evaluate(member: MemberRecord, team: TeamRecord?, state: EventState, content: AurixContentBundle): List<EarnedBadgeRecord> {
        val dates = mutableMapOf<String, String?>()
        fun give(id: String, ok: Boolean, at: String? = null) { if (ok) dates[id] = at }

        give("team-up", team != null)
        give("full-crew", (team?.memberEmails?.size ?: 0) >= state.maxTeamSize)
        give("track-chosen", team?.trackId != null, team?.trackPickedAtIso)

        var kitComplete = false
        if (team?.trackId != null) {
            val tr = content.tracks.firstOrNull { it.id == team.trackId }
            val req = tr?.let { content.familyKit[it.family] }.orEmpty()
            kitComplete = req.isNotEmpty() && req.all { (pid, need) -> (team.heldParts[pid] ?: 0) >= need }
        }
        give("kit-collected", kitComplete)

        val tDoubts = team?.let { t -> state.doubts.filter { it.teamId == t.id } }.orEmpty()
        val myDoubts = tDoubts.filter { it.authorEmail.equals(member.email, true) }
        give("first-doubt", myDoubts.isNotEmpty(), myDoubts.minOfOrNull { it.createdAtIso })
        give("unstuck", tDoubts.any { it.resolved || it.status == "resolved" })

        val subs = team?.let { t -> state.submissions.filter { it.teamId == t.id } }.orEmpty()
        give("first-handin", subs.isNotEmpty(), subs.minOfOrNull { it.updatedAtIso })
        for (m in content.milestones) {
            val ok = subs.firstOrNull { it.milestoneId == m.id && it.status == "approved" }
            give("${m.id}-cleared", ok != null, ok?.reviewedAtIso)
        }

        val att = state.attendance.filter { it.email.equals(member.email, true) }
        val sum = AttendanceEngine.summarize(att)
        val attended = att.filter { it.status == AttendanceStatus.PRESENT || it.status == AttendanceStatus.LATE }
        give("showing-up", attended.isNotEmpty(), attended.minOfOrNull { it.markedAtIso })
        give("never-missed", sum.counted >= 2 && sum.absent == 0)
        give("on-a-roll", AttendanceEngine.longestStreak(att) >= 3)

        val stepsDone = team?.pathDone?.values?.count { it } ?: 0
        give("on-the-path", stepsDone >= 5)
        give("pathfinder", stepsDone >= 15)

        return content.badges.map { def -> EarnedBadgeRecord(def, def.id in dates, dates[def.id]) }
    }
}

data class ReportExportDef(val id: String, val title: String, val subtitle: String, val filename: String, val isJson: Boolean = false)
data class RosterRow(var name: String = "", var email: String = "", var regNo: String = "", var branch: String = "", var team: String = "", var section: String = "")

object ReportsEngine {
    val allDefs = listOf(
        ReportExportDef("teams", "Teams CSV", "Names, sections, tracks, member counts, codes", "aurix-teams.csv"),
        ReportExportDef("members", "Participants CSV", "Roster, emails, reg nos, branch, teams, status", "aurix-members.csv"),
        ReportExportDef("tracks", "Tracks & seats CSV", "All 6 tracks, families, assigned teams vs seat limit", "aurix-tracks.csv"),
        ReportExportDef("kits", "Kit holdings CSV", "Parts currently held by each team", "aurix-kits.csv"),
        ReportExportDef("ledger", "Parts ledger CSV", "Every issue, return, and write-off event", "aurix-ledger.csv"),
        ReportExportDef("attendance", "Attendance CSV", "All session marks with host actor and notes", "aurix-attendance.csv"),
        ReportExportDef("submissions", "Submissions CSV", "Milestones M1-M3, statuses, links, feedback", "aurix-submissions.csv"),
        ReportExportDef("doubts", "Doubts CSV", "Questions, categories, visibility, replies", "aurix-doubts.csv"),
        ReportExportDef("scores", "Scores & viva CSV", "Rubric /80, Viva avg /20, Total /100", "aurix-scores.csv"),
        ReportExportDef("activity", "Activity log CSV", "Complete workshop audit trail", "aurix-activity.csv"),
        ReportExportDef("json", "Full workshop backup (JSON)", "Complete state snapshot for archive & restore", "aurix-backup.json", isJson = true),
    )

    private val prettyJson = Json { prettyPrint = true; encodeDefaults = true }

    private fun esc(s: String): String =
        if (s.contains(',') || s.contains('"') || s.contains('\n')) "\"${s.replace("\"", "\"\"")}\"" else s

    private fun row(vararg cells: String): String = cells.joinToString(",") { esc(it) }

    fun buildReport(id: String, state: EventState, content: AurixContentBundle): String = when (id) {
        "json" -> prettyJson.encodeToString(state)
        "teams" -> buildList {
            add(row("ID", "Team", "Code", "Section", "Track", "Members", "Source"))
            for (t in state.teams) {
                val trName = t.trackId?.let { tid -> content.tracks.firstOrNull { it.id == tid }?.name } ?: ""
                add(row(t.id, t.name, t.code, t.section ?: "", trName, "${t.memberEmails.size}", t.source))
            }
        }.joinToString("\n")
        "members" -> buildList {
            add(row("Name", "Email", "Reg No", "Branch", "Team", "Status", "Present", "Streak"))
            for (m in state.members) {
                val tName = m.teamId?.let { tid -> state.teams.firstOrNull { it.id == tid }?.name } ?: ""
                add(row(m.name, m.email, m.regNo, m.branch, tName, m.status, "${m.presentCount}", "${m.streak}"))
            }
        }.joinToString("\n")
        "tracks" -> buildList {
            add(row("Track ID", "Title", "Family", "Seats", "Taken", "Teams"))
            for (tr in content.tracks) {
                val ts = state.teams.filter { it.trackId == tr.id }
                add(row("${tr.id}", tr.name, tr.family, "${state.seatsPerTrack}", "${ts.size}", ts.joinToString("; ") { it.name }))
            }
        }.joinToString("\n")
        "kits" -> buildList {
            add(row("Team", "Part ID", "Part", "Held"))
            for (t in state.teams) {
                for ((pid, qty) in t.heldParts.entries.sortedBy { it.key }) if (qty > 0) {
                    add(row(t.name, pid, content.partNames[pid] ?: pid, "$qty"))
                }
            }
        }.joinToString("\n")
        "ledger" -> buildList {
            add(row("Timestamp", "Team", "Part", "Delta", "Note", "Actor"))
            for (l in state.ledger) add(row(l.atIso, l.teamName, content.partNames[l.partId] ?: l.partId, "${l.delta}", l.note, l.actorName))
        }.joinToString("\n")
        "attendance" -> buildList {
            add(row("Session", "Name", "Email", "Status", "Note", "Marked By", "Marked At"))
            for (a in state.attendance.sortedWith(compareBy({ it.session }, { it.name }))) {
                add(row("${a.session}", a.name, a.email, a.status.name.lowercase(), a.note, a.markedByName, a.markedAtIso))
            }
        }.joinToString("\n")
        "submissions" -> buildList {
            add(row("Team", "Milestone", "Status", "Version", "Submitted By", "Note", "Feedback", "Links", "Updated At"))
            for (s in state.submissions) {
                val links = s.links.entries.joinToString(" | ") { "${it.key}: ${it.value}" }
                add(row(s.teamName, s.milestoneId.uppercase(), s.status, "${s.version}", s.submittedBy ?: "", s.note, s.reviewerNote ?: "", links, s.updatedAtIso))
            }
        }.joinToString("\n")
        "doubts" -> buildList {
            add(row("Team", "Author", "Category", "Part", "Status", "Public", "Title", "Body", "Replies", "Created At"))
            for (d in state.doubts) {
                add(row(d.teamName, d.authorName, d.category, d.partId ?: "", d.status, if (d.isPublic) "yes" else "no", d.title, d.body, "${d.replies.size}", d.createdAtIso))
            }
        }.joinToString("\n")
        "scores" -> buildList {
            add(row("Team", "M1", "M2", "M3", "Prototype", "Docs", "Team /80", "Viva avg /20", "Total /100", "Comment"))
            for (sc in state.scores) {
                val t80 = sc.teamTotal(content.rubric)
                val vAvg = sc.vivaAverage()?.let { "%.1f".format(it) } ?: ""
                val tot = "%.1f".format(sc.overallTotal(content.rubric))
                add(row(sc.teamName, "${sc.teamMarks["m1"] ?: 0}", "${sc.teamMarks["m2"] ?: 0}", "${sc.teamMarks["m3"] ?: 0}", "${sc.teamMarks["prototype"] ?: 0}", "${sc.teamMarks["documentation"] ?: 0}", "$t80", vAvg, tot, sc.comment))
            }
        }.joinToString("\n")
        "activity" -> buildList {
            add(row("Index", "Summary"))
            state.activity.forEachIndexed { idx, s -> add(row("${idx + 1}", s)) }
        }.joinToString("\n")
        else -> ""
    }

    fun isValidHttpsUrl(rawUrl: String): Boolean {
        val t = rawUrl.trim()
        if (t.length > 600) return false
        return runCatching {
            val u = URI(t)
            u.scheme.equals("https", true) && !u.host.isNullOrBlank() && u.host.contains('.')
        }.getOrDefault(false)
    }

    fun parseRosterCsv(text: String): Pair<List<RosterRow>, String?> {
        val clean = text.trimStart('\uFEFF').trim()
        if (clean.isEmpty()) return emptyList<RosterRow>() to "Paste the roster text first."
        if (clean.length > 400_000) return emptyList<RosterRow>() to "File is too large."
        val rawLines = clean.lines().map { it.trim() }.filter { it.isNotEmpty() }
        if (rawLines.isEmpty()) return emptyList<RosterRow>() to "No rows found."
        val firstLine = rawLines.first()
        val sep = when {
            '\t' in firstLine -> '\t'
            ';' in firstLine && ',' !in firstLine -> ';'
            else -> ','
        }
        fun splitCells(line: String): List<String> {
            val cells = mutableListOf<String>()
            val cur = StringBuilder()
            var q = false
            for (ch in line) {
                if (ch == '"') q = !q
                else if (ch == sep && !q) { cells += cur.toString().trim(); cur.clear() }
                else cur.append(ch)
            }
            cells += cur.toString().trim()
            return cells
        }
        val aliases = mapOf(
            "name" to "name", "fullname" to "name", "studentname" to "name", "participant" to "name", "participantname" to "name",
            "email" to "email", "emailid" to "email", "emailaddress" to "email", "mail" to "email", "collegeemail" to "email", "gmail" to "email",
            "regno" to "regNo", "registrationno" to "regNo", "registrationnumber" to "regNo", "registration" to "regNo", "rollno" to "regNo", "roll" to "regNo", "reg" to "regNo",
            "branch" to "branch", "department" to "branch", "dept" to "branch", "stream" to "branch", "course" to "branch",
            "team" to "team", "teamname" to "team", "group" to "team", "groupname" to "team",
            "section" to "section", "sec" to "section", "batch" to "section",
        )
        val mapped = splitCells(firstLine).map { c -> aliases[c.lowercase().filter { it.isLetterOrDigit() }] }
        val hasHeader = "email" in mapped || "name" in mapped
        val order = if (hasHeader) mapped else listOf("name", "email", "regNo", "branch", "team", "section")
        val body = if (hasHeader) rawLines.drop(1) else rawLines
        if (hasHeader && "email" !in mapped) return emptyList<RosterRow>() to "The first row needs an Email column."
        if (body.isEmpty()) return emptyList<RosterRow>() to "No people found under the header."
        if (body.size > 300) return emptyList<RosterRow>() to "Import at most 300 people at a time."

        val out = body.map { line ->
            val cells = splitCells(line)
            val r = RosterRow()
            order.forEachIndexed { idx, key ->
                val valStr = cells.getOrNull(idx)?.trim().orEmpty()
                if (key != null && valStr.isNotEmpty()) {
                    when (key) {
                        "name" -> r.name = valStr
                        "email" -> r.email = valStr
                        "regNo" -> r.regNo = valStr
                        "branch" -> r.branch = valStr
                        "team" -> r.team = valStr
                        "section" -> r.section = valStr
                    }
                }
            }
            r
        }
        return out to null
    }
}
