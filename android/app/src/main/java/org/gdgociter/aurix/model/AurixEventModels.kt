package org.gdgociter.aurix.model

import kotlinx.serialization.Serializable

enum class HostLevel(val label: String, val help: String) {
    LEAD("Lead host", "Everything: teams, tracks, scoring, reports and hosts."),
    MENTOR("Mentor", "Answers doubts, reviews submissions and marks attendance."),
    VOLUNTEER("Lab volunteer", "Issues and returns parts and marks attendance at the lab desk."),
}

enum class Capability {
    ISSUE_MANAGE,
    STOCK_VIEW,
    TEAMS_VIEW,
    TEAMS_MANAGE,
    TRACKS_MANAGE,
    DOUBTS_MANAGE,
    SUBMISSIONS_REVIEW,
    ANNOUNCEMENTS_MANAGE,
    SCORING_MANAGE,
    REPORTS_VIEW,
    ACTIVITY_VIEW,
    HOSTS_MANAGE,
    ATTENDANCE_MARK,
}

object PermissionEngine {
    private val map: Map<HostLevel, Set<Capability>> = mapOf(
        HostLevel.LEAD to Capability.entries.toSet(),
        HostLevel.MENTOR to setOf(
            Capability.STOCK_VIEW, Capability.TEAMS_VIEW, Capability.DOUBTS_MANAGE,
            Capability.SUBMISSIONS_REVIEW, Capability.ANNOUNCEMENTS_MANAGE,
            Capability.SCORING_MANAGE, Capability.REPORTS_VIEW, Capability.ACTIVITY_VIEW,
            Capability.ATTENDANCE_MARK,
        ),
        HostLevel.VOLUNTEER to setOf(
            Capability.ISSUE_MANAGE, Capability.STOCK_VIEW, Capability.TEAMS_VIEW, Capability.ATTENDANCE_MARK,
        ),
    )

    fun can(level: HostLevel, capability: Capability): Boolean = map[level]?.contains(capability) == true
}

@Serializable
data class Persona(
    val email: String,
    val name: String,
    val blurb: String,
    val group: String,
)

object DemoPersonas {
    const val EVENT_CODE = "DEMO2026"
    val all = listOf(
        Persona("lead@demo.aurix.test", "Demo Lead", "Lead host: everything", "Host console"),
        Persona("mentor@demo.aurix.test", "Demo Mentor", "Mentor: doubts and submissions", "Host console"),
        Persona("volunteer@demo.aurix.test", "Demo Volunteer", "Lab volunteer: issue and return parts", "Host console"),
        Persona("aarav@demo.aurix.test", "Aarav Nanda", "Team Nova, Track 1, full kit, M1 approved", "Participant"),
        Persona("diya@demo.aurix.test", "Diya Mishra", "Team Pulse, Track 1, partial kit", "Participant"),
        Persona("kabir@demo.aurix.test", "Kabir Das", "Team Vector, Track 3, nothing issued yet", "Participant"),
        Persona("meera@demo.aurix.test", "Meera Rath", "Team Helix, no track yet, can pick", "Participant"),
        Persona("newcomer@demo.aurix.test", "Newcomer", "Not registered: sees join screen. Event code: DEMO2026", "Participant"),
    )
}

@Serializable
data class HostRecord(
    val email: String,
    val name: String,
    val level: HostLevel,
    val active: Boolean,
    val via: String = "list",
    val addedBy: String = "",
    val addedAtIso: String = "",
)

@Serializable
data class MemberRecord(
    val email: String,
    val name: String,
    val regNo: String,
    val branch: String,
    val teamId: String? = null,
    val status: String = "active",
    val presentCount: Int = 0,
    val streak: Int = 0,
)

@Serializable
data class TeamRecord(
    val id: String,
    val name: String,
    val code: String,
    val memberEmails: List<String>,
    val roles: Map<String, String> = emptyMap(),
    val section: String? = null,
    val trackId: Int? = null,
    val heldParts: Map<String, Int> = emptyMap(),
    val pathDone: Map<String, Boolean> = emptyMap(),
    val trackPickedAtIso: String? = null,
    val source: String = "seed",
)

@Serializable
data class LedgerEntry(
    val id: String,
    val teamId: String,
    val teamName: String,
    val partId: String,
    val delta: Int,
    val note: String,
    val actorName: String,
    val atIso: String,
)

@Serializable
data class DoubtReply(
    val id: String,
    val by: String,
    val byName: String,
    val side: String, // member | host
    val text: String,
    val atIso: String,
)

@Serializable
data class DoubtRecord(
    val id: String,
    val teamId: String,
    val teamName: String,
    val authorEmail: String,
    val authorName: String,
    val title: String,
    val body: String,
    val partId: String? = null,
    val resolved: Boolean = false,
    val reply: String? = null,
    val replyBy: String? = null,
    val createdAtIso: String,
    val trackId: Int? = null,
    val category: String = "wiring",
    val status: String = if (resolved) "resolved" else if (reply != null) "answered" else "open",
    val isPublic: Boolean = false,
    val replies: List<DoubtReply> = if (!reply.isNullOrBlank()) listOf(DoubtReply("$id-r1", "mentor@aurix", replyBy ?: "Mentor", "host", reply, createdAtIso)) else emptyList(),
    val updatedAtIso: String = createdAtIso,
)

@Serializable
data class SubmissionRecord(
    val id: String,
    val teamId: String,
    val teamName: String,
    val milestoneId: String,
    val links: Map<String, String> = emptyMap(),
    val status: String = "pending",
    val reviewerNote: String? = null,
    val updatedAtIso: String,
    val note: String = "",
    val version: Int = 1,
    val submittedBy: String? = null,
    val reviewedBy: String? = null,
    val reviewedAtIso: String? = null,
)

@Serializable
data class ScoreRecord(
    val teamId: String,
    val teamName: String,
    val teamMarks: Map<String, Int> = emptyMap(),
    val vivaMarks: Map<String, Int> = emptyMap(),
    val comment: String = "",
) {
    fun teamTotal(rubric: RubricDef): Int = rubric.team.sumOf { teamMarks[it.key] ?: 0 }
    fun vivaAverage(): Double? = if (vivaMarks.isEmpty()) null else vivaMarks.values.sum().toDouble() / vivaMarks.size
    fun overallTotal(rubric: RubricDef): Double {
        val raw = teamTotal(rubric) + (vivaAverage() ?: 0.0)
        return kotlin.math.round(raw * 10.0) / 10.0
    }
}

@Serializable
data class AnnouncementRecord(
    val id: String,
    val title: String,
    val body: String,
    val author: String,
    val pinned: Boolean = false,
    val createdAtIso: String,
    val trackId: Int? = null,
)

@Serializable
enum class AttendanceStatus(val label: String) {
    PRESENT("Present"),
    LATE("Late"),
    ABSENT("Absent"),
    EXCUSED("Excused"),
}

@Serializable
data class AttendanceRecord(
    val id: String,
    val session: Int,
    val email: String,
    val name: String,
    val teamId: String? = null,
    val status: AttendanceStatus,
    val note: String = "",
    val markedBy: String,
    val markedByName: String,
    val markedAtIso: String,
)

@Serializable
data class SwapRequestRecord(
    val id: String,
    val requester: String,
    val requesterName: String,
    val teamId: String,
    val teamName: String,
    val kind: String,
    val withEmail: String? = null,
    val withName: String? = null,
    val toTeamId: String? = null,
    val toTeamName: String? = null,
    val reason: String,
    val status: String = "pending",
    val createdAtIso: String,
    val decidedBy: String? = null,
    val decidedAtIso: String? = null,
    val decisionNote: String = "",
)

@Serializable
data class HostCodeRecord(
    val code: String,
    val level: HostLevel,
    val maxUses: Int,
    val uses: Int = 0,
    val usedBy: List<String> = emptyList(),
    val expiresAtIso: String,
    val revoked: Boolean = false,
    val note: String,
    val createdBy: String,
    val createdAtIso: String,
)

@Serializable
data class EventState(
    val editionName: String,
    val joinCode: String,
    val trackPickMode: String,
    val hosts: List<HostRecord>,
    val members: List<MemberRecord>,
    val teams: List<TeamRecord>,
    val stock: Map<String, Int>,
    val ledger: List<LedgerEntry>,
    val doubts: List<DoubtRecord>,
    val submissions: List<SubmissionRecord>,
    val scores: List<ScoreRecord>,
    val announcements: List<AnnouncementRecord>,
    val activity: List<String>,
    val joinMode: String = "code",
    val allowedDomains: List<String> = listOf("soa.ac.in", "iter.soa.ac.in"),
    val seatsPerTrack: Int = 2,
    val maxTeamSize: Int = 5,
    val scanLimit: Int = 8,
    val scannerOn: Boolean = true,
    val scannerLaptop: Boolean = false,
    val selfFormation: Boolean = true,
    val swapRequestsEnabled: Boolean = true,
    val showLeaderboard: Boolean = true,
    val liveRefresh: Boolean = true,
    val eventPaused: Boolean = false,
    val startDateIso: String = "2026-12-01",
    val milestoneOpen: Map<String, Boolean> = mapOf("m1" to true, "m2" to true, "m3" to false),
    val milestoneDue: Map<String, String> = mapOf("m1" to "2026-12-18", "m2" to "2027-01-08", "m3" to "2027-01-22"),
    val pickOrder: List<String> = emptyList(),
    val hostCodes: List<HostCodeRecord> = emptyList(),
    val swaps: List<SwapRequestRecord> = emptyList(),
    val attendance: List<AttendanceRecord> = emptyList(),
    val stockWrittenOff: Map<String, Int> = emptyMap(),
)

object DemoSeeder {
    fun createDefaultState(content: AurixContentBundle): EventState {
        val now = "2026-12-11T10:00:00Z"
        val hosts = listOf(
            HostRecord("lead@demo.aurix.test", "Demo Lead", HostLevel.LEAD, true),
            HostRecord("mentor@demo.aurix.test", "Demo Mentor", HostLevel.MENTOR, true),
            HostRecord("volunteer@demo.aurix.test", "Demo Volunteer", HostLevel.VOLUNTEER, true),
        )
        val defs = listOf(
            Triple("t-nova", "Team Nova", content.familyKit["motion-flow"].orEmpty()),
            Triple("t-pulse", "Team Pulse", mapOf("esp32" to 1, "breadboard" to 1, "hcsr04" to 1)),
            Triple("t-orbit", "Team Orbit", content.familyKit["motion-flow"].orEmpty()),
            Triple("t-vector", "Team Vector", emptyMap()),
            Triple("t-photon", "Team Photon", content.familyKit["access-trust"].orEmpty()),
            Triple("t-quanta", "Team Quanta", content.familyKit["environment-safety"].orEmpty()),
            Triple("t-helix", "Team Helix", mapOf("esp32" to 1, "breadboard" to 1)),
            Triple("t-zenith", "Team Zenith", emptyMap()),
        )
        val trackMap = mapOf(
            "t-nova" to 1, "t-pulse" to 1, "t-orbit" to 2, "t-vector" to 3,
            "t-photon" to 3, "t-quanta" to 5, "t-helix" to null, "t-zenith" to null,
        )
        val personaLead = mapOf(
            "t-nova" to ("aarav@demo.aurix.test" to "Aarav Nanda"),
            "t-pulse" to ("diya@demo.aurix.test" to "Diya Mishra"),
            "t-vector" to ("kabir@demo.aurix.test" to "Kabir Das"),
            "t-helix" to ("meera@demo.aurix.test" to "Meera Rath"),
        )
        val sampleFirst = listOf("Ishaan", "Anaya", "Rohan", "Saanvi", "Vihaan", "Tara", "Arjun", "Myra", "Neel", "Riya", "Advait", "Kiara", "Dev", "Pari")
        val sampleLast = listOf("Patra", "Sahoo", "Behera", "Mohanty", "Panda", "Swain", "Rath", "Das")
        val roleNames = listOf("Hardware lead", "Firmware lead", "Cloud and data lead", "Documentation lead", "Integrator")

        val members = mutableListOf<MemberRecord>()
        val teams = mutableListOf<TeamRecord>()
        var idx = 0
        defs.forEachIndexed { ti, (tid, tname, kit) ->
            val teamEmails = mutableListOf<String>()
            val roles = mutableMapOf<String, String>()
            for (seat in 0 until 5) {
                val lead = personaLead[tid]
                val (email, fullName) = if (seat == 0 && lead != null) {
                    lead
                } else {
                    val f = sampleFirst[idx % sampleFirst.size]
                    val l = sampleLast[(idx * 3) % sampleLast.size]
                    "${f.lowercase()}.$idx@demo.aurix.test" to "$f $l"
                }
                members += MemberRecord(
                    email = email,
                    name = fullName,
                    regNo = "2441${100 + idx}",
                    branch = if (seat % 2 == 0) "CSE" else "ECE",
                    teamId = tid,
                    status = "active",
                    presentCount = if (seat == 0) 3 else 2,
                    streak = if (seat == 0) 3 else 1,
                )
                teamEmails += email
                roles[email] = roleNames[seat]
                idx++
            }
            val done = mutableMapOf<String, Boolean>()
            if (tid == "t-nova") {
                content.pathStepsByTrack["1"].orEmpty().flatMap { it.steps }.take(6).forEach { done[it.id] = true }
            }
            teams += TeamRecord(
                id = tid,
                name = tname,
                code = "${tname.takeLast(4).uppercase()}${20 + ti}",
                memberEmails = teamEmails,
                roles = roles,
                section = if (ti < 4) "A" else "B",
                trackId = trackMap[tid],
                heldParts = kit,
                pathDone = done,
            )
        }

        val ledger = listOf(
            LedgerEntry("l-1", "t-nova", "Team Nova", "esp32", 1, "Track 1 Motion & Flow starter issue", "Demo Volunteer", now),
            LedgerEntry("l-2", "t-nova", "Team Nova", "hcsr04", 2, "Matched ultrasonic pair", "Demo Volunteer", now),
            LedgerEntry("l-3", "t-pulse", "Team Pulse", "esp32", 1, "Partial kit desk handout", "Demo Volunteer", now),
        )
        val doubts = listOf(
            DoubtRecord("d-1", "t-pulse", "Team Pulse", "diya@demo.aurix.test", "Diya Mishra", "HC-SR04 ECHO pin into ESP32", "Do we really need two resistors on ECHO?", "hcsr04", true, "Always wire the 1 kOhm + 2 kOhm divider on ECHO so GPIO26 stays at ~3.3 V.", "Demo Mentor", now, trackId = 1, category = "wiring", status = "resolved", isPublic = true),
            DoubtRecord("d-2", "t-quanta", "Team Quanta", "mentor@demo.aurix.test", "Demo Mentor", "MQ-2 AO reading returns zeros with Wi-Fi", "We wired MQ-2 AO to GPIO13 and Wi-Fi broke analogRead.", "mq2", false, null, null, now, trackId = 5, category = "wiring", status = "open", isPublic = false),
        )
        val submissions = listOf(
            SubmissionRecord("sub-nova-m1", "t-nova", "Team Nova", "m1", mapOf("kit-photo" to "https://drive.google.com/example-kit", "bench-log" to "https://docs.google.com/example-log"), "approved", "Clean 30/100/200 cm ultrasonic log.", now, note = "Measured with 1k+2k divider on GPIO26.", version = 1, submittedBy = "aarav@demo.aurix.test", reviewedBy = "mentor@demo.aurix.test", reviewedAtIso = now),
            SubmissionRecord("sub-quanta-m1", "t-quanta", "Team Quanta", "m1", mapOf("kit-photo" to "https://drive.google.com/example-quanta"), "pending", null, now, note = "Baseline MQ-2 + OLED bench wiring.", version = 1, submittedBy = "mentor@demo.aurix.test"),
        )
        val scores = listOf(
            ScoreRecord("t-nova", "Team Nova", mapOf("m1" to 6, "m2" to 5, "m3" to 7, "prototype" to 31, "documentation" to 16), mapOf("aarav@demo.aurix.test" to 17), "Consistent 3D bench documentation and calibrated drop logs."),
            ScoreRecord("t-quanta", "Team Quanta", mapOf("m1" to 5, "prototype" to 28, "documentation" to 14), emptyMap(), "Good OLED readout; move MQ-2 AO to ADC1 GPIO34."),
        )
        val announcements = listOf(
            AnnouncementRecord("a-1", "M1 Checkpoint Open & Divider Rule", "All HC-SR04 ECHO and MQ-2 AO lines must pass through a 3.3 V divider before connecting to ESP32 GPIOs.", "Demo Lead", true, now),
            AnnouncementRecord("a-2", "SIH'27 Hardware Platform Preview", "Check the SIH'27 plan tab for the ESP32-S3 shared node architecture, power calculator, and 8 project specs.", "Demo Mentor", false, now),
        )
        val attendance = buildList {
            for (m in members) {
                for (s in 1..minOf(3, maxOf(1, m.presentCount))) {
                    add(AttendanceRecord("${s}__${m.email}", s, m.email, m.name, m.teamId, AttendanceStatus.PRESENT, "", "lead@demo.aurix.test", "Demo Lead", now))
                }
            }
        }
        val hostCodes = listOf(
            HostCodeRecord("AURIXMNT2026", HostLevel.MENTOR, 5, 1, listOf("mentor@demo.aurix.test"), "2027-08-01T00:00:00Z", false, "Batch 2026 mentor onboarding", "lead@demo.aurix.test", now),
        )
        val swaps = listOf(
            SwapRequestRecord("sw-1", "kabir@demo.aurix.test", "Kabir Das", "t-vector", "Team Vector", "move", toTeamId = "t-orbit", toTeamName = "Team Orbit", reason = "Schedule aligns better with Section A morning bench.", status = "pending", createdAtIso = now),
        )

        return EventState(
            editionName = "AURIX IoT Lab (offline ready)",
            joinCode = DemoPersonas.EVENT_CODE,
            trackPickMode = "open",
            hosts = hosts,
            members = members,
            teams = teams,
            stock = content.labStock,
            ledger = ledger,
            doubts = doubts,
            submissions = submissions,
            scores = scores,
            announcements = announcements,
            activity = listOf("Seeded offline Week-2 workshop snapshot (${teams.size} teams, ${members.size} members)"),
            pickOrder = teams.map { it.id },
            hostCodes = hostCodes,
            swaps = swaps,
            attendance = attendance,
        )
    }
}

