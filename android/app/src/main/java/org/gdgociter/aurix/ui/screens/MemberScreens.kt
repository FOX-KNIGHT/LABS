package org.gdgociter.aurix.ui.screens

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Build
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.CompassCalibration
import androidx.compose.material.icons.filled.EmojiEvents
import androidx.compose.material.icons.filled.RadioButtonUnchecked
import androidx.compose.material.icons.filled.Usb
import androidx.compose.material3.Button
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import org.gdgociter.aurix.data.AurixRepository
import org.gdgociter.aurix.model.EventState
import org.gdgociter.aurix.model.MemberRecord
import org.gdgociter.aurix.model.TeamRecord
import org.gdgociter.aurix.ui.theme.AurixBadge
import org.gdgociter.aurix.ui.theme.AurixCard
import org.gdgociter.aurix.ui.theme.BadgeTone
import org.gdgociter.aurix.ui.theme.LocalAurixColors
import org.gdgociter.aurix.ui.theme.SectionHeading
import org.gdgociter.aurix.ui.theme.rememberHaptic

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun MemberHomeScreen(
    repo: AurixRepository,
    member: MemberRecord,
    team: TeamRecord?,
    state: EventState,
    onNavigate: (String) -> Unit,
) {
    val c = LocalAurixColors.current
    val track = team?.trackId?.let { tid -> repo.content.tracks.firstOrNull { it.id == tid } }
    val allSteps = repo.content.pathStepsByTrack[track?.id?.toString() ?: "1"].orEmpty().flatMap { it.steps }
    val doneCount = team?.pathDone?.count { it.value } ?: 0
    val kitCount = team?.heldParts?.values?.sum() ?: 0

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        SectionHeading("Welcome back, ${member.name}", "${team?.name ?: "No team"} • ${track?.name ?: "Pick a track"}")

        Row(horizontalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.fillMaxWidth()) {
            AurixCard(modifier = Modifier.weight(1f), accentBar = c.blue) {
                Text("Kit Parts Held", fontSize = 12.sp, color = c.muted)
                Text("$kitCount pcs", fontFamily = FontFamily.Monospace, fontWeight = FontWeight.Bold, fontSize = 22.sp, color = c.fg)
            }
            AurixCard(modifier = Modifier.weight(1f), accentBar = c.green) {
                Text("Build Path", fontSize = 12.sp, color = c.muted)
                Text("$doneCount / ${allSteps.size}", fontFamily = FontFamily.Monospace, fontWeight = FontWeight.Bold, fontSize = 22.sp, color = c.greenText)
            }
        }

        AurixCard(accentBar = c.accent) {
            Text("3D Hardware Bench & SIH'27", fontWeight = FontWeight.Bold, fontSize = 16.sp, color = c.fg)
            Spacer(Modifier.height(4.dp))
            Text("Inspect ESP32 wiring in OpenGL 3D, check resistor dividers, monitor USB-OTG serial, or plan your SIH 2027 hardware build offline.", fontSize = 13.sp, color = c.muted)
            Spacer(Modifier.height(10.dp))
            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Button(onClick = { onNavigate("bench") }) {
                    Icon(Icons.Default.Build, contentDescription = null)
                    Text("  Open 3D Bench")
                }
                OutlinedButton(onClick = { onNavigate("sih27") }) {
                    Icon(Icons.Default.CompassCalibration, contentDescription = null)
                    Text("  SIH'27 Plan")
                }
                OutlinedButton(onClick = { onNavigate("serial") }) {
                    Icon(Icons.Default.Usb, contentDescription = null)
                    Text("  USB Serial")
                }
            }
        }

        SectionHeading("Pinned Announcements")
        state.announcements.take(3).forEach { ann ->
            AurixCard(accentBar = if (ann.pinned) c.yellow else null) {
                Row(horizontalArrangement = Arrangement.SpaceBetween, modifier = Modifier.fillMaxWidth()) {
                    Text(ann.title, fontWeight = FontWeight.SemiBold, color = c.fg, modifier = Modifier.weight(1f))
                    if (ann.pinned) AurixBadge("Pinned", BadgeTone.YELLOW)
                }
                Spacer(Modifier.height(4.dp))
                Text(ann.body, fontSize = 13.sp, color = c.soft)
            }
        }
    }
}

@Composable
fun PathScreen(repo: AurixRepository, team: TeamRecord?) {
    val c = LocalAurixColors.current
    val tap = rememberHaptic()
    val trackId = team?.trackId ?: 1
    val weeks = repo.content.pathStepsByTrack[trackId.toString()].orEmpty()
    val doneMap = team?.pathDone.orEmpty()
    val total = weeks.sumOf { it.steps.size }.coerceAtLeast(1)
    val got = weeks.sumOf { w -> w.steps.count { doneMap[it.id] == true } }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        SectionHeading("Build Path — Track $trackId", "$got of $total steps complete")
        LinearProgressIndicator(progress = { got.toFloat() / total.toFloat() }, modifier = Modifier.fillMaxWidth())

        weeks.forEach { week ->
            AurixCard(accentBar = c.blue) {
                Row(horizontalArrangement = Arrangement.SpaceBetween, modifier = Modifier.fillMaxWidth()) {
                    Text("Week ${week.week}: ${week.name}", fontWeight = FontWeight.Bold, color = c.fg)
                    AurixBadge("${week.steps.count { doneMap[it.id] == true }}/${week.steps.size}", BadgeTone.BLUE)
                }
                Text(week.goal, fontSize = 13.sp, color = c.muted)
                Spacer(Modifier.height(8.dp))
                week.steps.forEach { step ->
                    val checked = doneMap[step.id] == true
                    Row(
                        verticalAlignment = Alignment.Top,
                        modifier = Modifier
                            .fillMaxWidth()
                            .clickable(enabled = team != null) {
                                tap()
                                team?.let { repo.togglePathStep(it.id, step.id) }
                            }
                            .padding(vertical = 6.dp),
                    ) {
                        Icon(
                            if (checked) Icons.Default.CheckCircle else Icons.Default.RadioButtonUnchecked,
                            contentDescription = null,
                            tint = if (checked) c.greenText else c.muted,
                        )
                        Spacer(Modifier.padding(horizontal = 5.dp))
                        Column {
                            Text(step.title, fontWeight = FontWeight.SemiBold, color = c.fg)
                            Text(step.why, fontSize = 12.sp, color = c.muted)
                            Text(step.how, fontSize = 12.sp, color = c.soft)
                        }
                    }
                }
            }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun TeamScreen(repo: AurixRepository, team: TeamRecord?, state: EventState) {
    val c = LocalAurixColors.current
    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        if (team == null) {
            SectionHeading("No Team Assigned")
            Text("Use Join Event or sign in as a registered demo participant.", color = c.muted)
            return@Column
        }
        SectionHeading(team.name, "Section ${team.section ?: "-"} • Code: ${team.code}")

        AurixCard(accentBar = c.blue) {
            Text("Track Selection (${state.trackPickMode})", fontWeight = FontWeight.Bold, color = c.fg)
            Spacer(Modifier.height(6.dp))
            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                repo.content.tracks.forEach { tr ->
                    FilterChip(
                        selected = team.trackId == tr.id,
                        onClick = { if (state.trackPickMode != "locked") repo.pickTrack(team.id, tr.id) },
                        label = { Text("T${tr.id}: ${tr.name}") },
                    )
                }
            }
            team.trackId?.let { tid ->
                repo.content.tracks.firstOrNull { it.id == tid }?.let { t ->
                    Spacer(Modifier.height(8.dp))
                    Text(t.tagline, fontWeight = FontWeight.SemiBold, color = c.blueText)
                    Text(t.problem, fontSize = 13.sp, color = c.soft)
                }
            }
        }

        AurixCard {
            Text("Crew & Weekly Roles (${team.memberEmails.size})", fontWeight = FontWeight.Bold, color = c.fg)
            Spacer(Modifier.height(6.dp))
            team.memberEmails.forEach { email ->
                val member = state.members.firstOrNull { it.email == email }
                val role = team.roles[email] ?: "Member"
                Row(horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically, modifier = Modifier.fillMaxWidth().padding(vertical = 4.dp)) {
                    Column(Modifier.weight(1f)) {
                        Text(member?.name ?: email, fontWeight = FontWeight.SemiBold, color = c.fg)
                        Text("${member?.regNo ?: ""} • $role", fontSize = 12.sp, color = c.muted)
                    }
                    AurixBadge("${member?.presentCount ?: 0} attended", BadgeTone.GREEN)
                }
            }
        }

        AurixCard {
            Text("Kit Held at Bench", fontWeight = FontWeight.Bold, color = c.fg)
            Spacer(Modifier.height(6.dp))
            if (team.heldParts.isEmpty()) {
                Text("Nothing issued from Parts Desk yet.", color = c.muted, fontSize = 13.sp)
            } else {
                team.heldParts.entries.forEach { (pid, qty) ->
                    Row(horizontalArrangement = Arrangement.SpaceBetween, modifier = Modifier.fillMaxWidth().padding(vertical = 2.dp)) {
                        Text(repo.content.partNames[pid] ?: pid, color = c.soft)
                        Text("x$qty", fontFamily = FontFamily.Monospace, fontWeight = FontWeight.Bold, color = c.blueText)
                    }
                }
            }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun SubmissionScreen(repo: AurixRepository, team: TeamRecord?, state: EventState) {
    val c = LocalAurixColors.current
    var selectedMilestone by remember { mutableStateOf("m1") }
    val links = remember { mutableStateMapOf<String, String>() }
    val milestone = repo.content.milestones.firstOrNull { it.id == selectedMilestone }
    val existing = state.submissions.firstOrNull { it.teamId == team?.id && it.milestoneId == selectedMilestone }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        SectionHeading("Checkpoint Submissions", "Offline-saved and synced to Firestore when configured")
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            repo.content.milestones.forEach { m ->
                FilterChip(selected = selectedMilestone == m.id, onClick = { selectedMilestone = m.id }, label = { Text("${m.code}: W${m.week}") })
            }
        }

        if (milestone != null) {
            AurixCard(accentBar = c.accent) {
                Row(horizontalArrangement = Arrangement.SpaceBetween, modifier = Modifier.fillMaxWidth()) {
                    Text("${milestone.code}: ${milestone.title}", fontWeight = FontWeight.Bold, color = c.fg)
                    existing?.let {
                        AurixBadge(it.status.uppercase(), if (it.status == "approved") BadgeTone.GREEN else BadgeTone.YELLOW)
                    }
                }
                Text(milestone.goal, fontSize = 13.sp, color = c.muted)
                Spacer(Modifier.height(6.dp))
                milestone.checks.forEach { chk -> Text("• $chk", fontSize = 12.sp, color = c.soft) }
                existing?.reviewerNote?.let { note ->
                    Spacer(Modifier.height(6.dp))
                    Text("Mentor note: $note", fontSize = 13.sp, color = c.greenText, fontWeight = FontWeight.Medium)
                }
                Spacer(Modifier.height(8.dp))
                milestone.fields.forEach { f ->
                    val valTxt = links["$selectedMilestone:${f.key}"] ?: existing?.links?.get(f.key).orEmpty()
                    OutlinedTextField(
                        value = valTxt,
                        onValueChange = { links["$selectedMilestone:${f.key}"] = it },
                        label = { Text("${f.label}${if (f.required) " *" else ""}") },
                        placeholder = { Text(f.hint) },
                        modifier = Modifier.fillMaxWidth().padding(vertical = 4.dp),
                    )
                }
                Spacer(Modifier.height(10.dp))
                Button(
                    enabled = team != null,
                    onClick = {
                        team?.let { t ->
                            val map = milestone.fields.associate { f -> f.key to (links["$selectedMilestone:${f.key}"] ?: existing?.links?.get(f.key).orEmpty()) }
                            repo.saveSubmission(t.id, t.name, milestone.id, map)
                        }
                    },
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Text("Save ${milestone.code} Submission")
                }
            }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun DoubtsScreen(repo: AurixRepository, member: MemberRecord, team: TeamRecord?, state: EventState) {
    val c = LocalAurixColors.current
    var title by remember { mutableStateOf("") }
    var body by remember { mutableStateOf("") }
    var partTag by remember { mutableStateOf<String?>("hcsr04") }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        SectionHeading("Mentor Help & Doubts", "Log hardware blockers or browse verified fixes")
        AurixCard(accentBar = c.blue) {
            Text("Ask a question", fontWeight = FontWeight.Bold, color = c.fg)
            Spacer(Modifier.height(6.dp))
            OutlinedTextField(value = title, onValueChange = { title = it }, label = { Text("Short headline") }, modifier = Modifier.fillMaxWidth())
            Spacer(Modifier.height(6.dp))
            OutlinedTextField(value = body, onValueChange = { body = it }, label = { Text("What happened and which pins are wired?") }, minLines = 2, modifier = Modifier.fillMaxWidth())
            Spacer(Modifier.height(6.dp))
            FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                listOf("esp32", "hcsr04", "mq2", "rc522", "oled", "sg90").forEach { pid ->
                    FilterChip(selected = partTag == pid, onClick = { partTag = if (partTag == pid) null else pid }, label = { Text(repo.content.partShort[pid] ?: pid) })
                }
            }
            Spacer(Modifier.height(8.dp))
            Button(
                enabled = title.isNotBlank() && body.isNotBlank() && team != null,
                onClick = {
                    team?.let { t ->
                        repo.submitDoubt(t.id, t.name, member.email, member.name, title, body, partTag)
                        title = ""
                        body = ""
                    }
                },
                modifier = Modifier.fillMaxWidth(),
            ) {
                Text("Post Doubt")
            }
        }

        state.doubts.forEach { d ->
            AurixCard(accentBar = if (d.resolved) c.green else c.yellow) {
                Row(horizontalArrangement = Arrangement.SpaceBetween, modifier = Modifier.fillMaxWidth()) {
                    Text(d.title, fontWeight = FontWeight.Bold, color = c.fg, modifier = Modifier.weight(1f))
                    AurixBadge(if (d.resolved) "Resolved" else "Open", if (d.resolved) BadgeTone.GREEN else BadgeTone.YELLOW)
                }
                Text("${d.teamName} • ${d.authorName}", fontSize = 12.sp, color = c.muted)
                Spacer(Modifier.height(4.dp))
                Text(d.body, fontSize = 13.sp, color = c.soft)
                d.reply?.let { rep ->
                    Spacer(Modifier.height(6.dp))
                    Text("Mentor (${d.replyBy ?: "Host"}): $rep", fontSize = 13.sp, color = c.greenText, fontWeight = FontWeight.Medium)
                }
            }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun ProgressAndLeaderboardScreen(repo: AurixRepository, team: TeamRecord?, state: EventState) {
    val c = LocalAurixColors.current
    val leaderboard = remember(state.teams, state.scores) {
        state.teams.map { t ->
            val score = state.scores.firstOrNull { it.teamId == t.id }?.teamMarks?.values?.sum() ?: 0
            val steps = t.pathDone.count { it.value }
            Triple(t, score, steps)
        }.sortedByDescending { it.second * 100 + it.third }
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        SectionHeading("Progress & Leaderboard", "Scores (100 marks) and workshop badges")
        leaderboard.forEachIndexed { idx, (t, pts, steps) ->
            AurixCard(accentBar = if (t.id == team?.id) c.blue else null) {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween, modifier = Modifier.fillMaxWidth()) {
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Text("#${idx + 1}", fontFamily = FontFamily.Monospace, fontWeight = FontWeight.Bold, color = c.blueText)
                        Column {
                            Text(t.name, fontWeight = FontWeight.Bold, color = c.fg)
                            Text("Track ${t.trackId ?: "-"} • $steps path steps", fontSize = 12.sp, color = c.muted)
                        }
                    }
                    AurixBadge("$pts pts", if (idx == 0) BadgeTone.YELLOW else BadgeTone.NEUTRAL)
                }
            }
        }

        SectionHeading("Workshop Badges")
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            repo.content.badges.forEach { b ->
                AurixCard(modifier = Modifier.fillMaxWidth()) {
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Icon(Icons.Default.EmojiEvents, contentDescription = null, tint = c.yellowText)
                        Column {
                            Text(b.name, fontWeight = FontWeight.Bold, color = c.fg)
                            Text(b.how, fontSize = 12.sp, color = c.muted)
                        }
                    }
                }
            }
        }
    }
}

@Composable
fun AccountAndAboutScreen(
    repo: AurixRepository,
    email: String,
    name: String,
    roleLabel: String,
    darkTheme: Boolean,
) {
    val c = LocalAurixColors.current
    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        SectionHeading("Account & Native App Settings")
        AurixCard(accentBar = c.blue) {
            Text(name, fontWeight = FontWeight.Bold, fontSize = 18.sp, color = c.fg)
            Text("$roleLabel • $email", fontSize = 13.sp, color = c.muted)
            Spacer(Modifier.height(10.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedButton(onClick = { repo.toggleTheme() }, modifier = Modifier.weight(1f)) {
                    Text(if (darkTheme) "Switch to Light Theme" else "Switch to Dark Theme")
                }
                OutlinedButton(onClick = { repo.signOut() }, modifier = Modifier.weight(1f)) {
                    Text("Switch Person")
                }
            }
        }
        AurixCard {
            Text("About AURIX Native (Android)", fontWeight = FontWeight.Bold, color = c.fg)
            Spacer(Modifier.height(4.dp))
            Text("Built for GDGoC ITER, S'O'A University with Kotlin, Jetpack Compose, OpenGL ES 3.0 3D, Room offline SQLite, CameraX, and USB-C OTG Serial.", fontSize = 13.sp, color = c.soft)
            Spacer(Modifier.height(6.dp))
            Text("Legal updated: ${repo.content.legal.updated}. Data retention: ${repo.content.legal.retention}.", fontSize = 12.sp, color = c.muted)
        }
    }
}

