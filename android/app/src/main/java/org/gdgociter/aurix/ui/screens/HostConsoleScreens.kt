package org.gdgociter.aurix.ui.screens

import androidx.compose.foundation.horizontalScroll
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
import androidx.compose.material.icons.filled.Share
import androidx.compose.material3.Button
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import org.gdgociter.aurix.data.AurixRepository
import org.gdgociter.aurix.model.Capability
import org.gdgociter.aurix.model.EventState
import org.gdgociter.aurix.model.HostRecord
import org.gdgociter.aurix.model.PermissionEngine
import org.gdgociter.aurix.ui.theme.AurixBadge
import org.gdgociter.aurix.ui.theme.AurixCard
import org.gdgociter.aurix.ui.theme.BadgeTone
import org.gdgociter.aurix.ui.theme.LocalAurixColors
import org.gdgociter.aurix.ui.theme.SectionHeading
import org.gdgociter.aurix.ui.theme.shareTextFile

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun HostConsoleScreen(
    repo: AurixRepository,
    host: HostRecord,
    state: EventState,
    onNavigate: (String) -> Unit,
) {
    val c = LocalAurixColors.current
    val ctx = LocalContext.current
    var section by remember { mutableIntStateOf(0) }

    val sections = remember(host.level) {
        buildList {
            add("Overview")
            if (PermissionEngine.can(host.level, Capability.ISSUE_MANAGE)) add("Parts Desk")
            if (PermissionEngine.can(host.level, Capability.ATTENDANCE_MARK)) add("Attendance")
            if (PermissionEngine.can(host.level, Capability.TEAMS_VIEW)) add("Teams")
            if (PermissionEngine.can(host.level, Capability.DOUBTS_MANAGE)) add("Doubts (${state.doubts.count { !it.resolved }})")
            if (PermissionEngine.can(host.level, Capability.SUBMISSIONS_REVIEW)) add("Submissions")
            if (PermissionEngine.can(host.level, Capability.SCORING_MANAGE)) add("Scoring")
            if (PermissionEngine.can(host.level, Capability.ANNOUNCEMENTS_MANAGE)) add("Announce")
            if (PermissionEngine.can(host.level, Capability.REPORTS_VIEW)) add("Tracks & CSV")
        }
    }
    val curTitle = sections.getOrElse(section) { "Overview" }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Row(horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically, modifier = Modifier.fillMaxWidth()) {
            SectionHeading("Host Console", "${host.name} • ${host.level.label}")
            AurixBadge("Offline SQLite", BadgeTone.YELLOW)
        }

        Row(modifier = Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            sections.forEachIndexed { i, title ->
                FilterChip(selected = section == i, onClick = { section = i }, label = { Text(title) })
            }
        }

        when {
            curTitle == "Overview" -> {
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.fillMaxWidth()) {
                    AurixCard(modifier = Modifier.weight(1f), accentBar = c.blue) {
                        Text("Teams", fontSize = 12.sp, color = c.muted)
                        Text("${state.teams.size}", fontFamily = FontFamily.Monospace, fontWeight = FontWeight.Bold, fontSize = 24.sp, color = c.fg)
                    }
                    AurixCard(modifier = Modifier.weight(1f), accentBar = c.yellow) {
                        Text("Open Doubts", fontSize = 12.sp, color = c.muted)
                        Text("${state.doubts.count { !it.resolved }}", fontFamily = FontFamily.Monospace, fontWeight = FontWeight.Bold, fontSize = 24.sp, color = c.yellowText)
                    }
                }
                AurixCard(accentBar = c.green) {
                    Text("Live Hardware Tools", fontWeight = FontWeight.Bold, color = c.fg)
                    Spacer(Modifier.height(6.dp))
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedButton(onClick = { onNavigate("sih27") }) { Text("SIH'27 Plan") }
                        OutlinedButton(onClick = { onNavigate("bench") }) { Text("3D Bench") }
                        OutlinedButton(onClick = { onNavigate("serial") }) { Text("USB Serial") }
                    }
                }
                SectionHeading("Recent Activity")
                state.activity.take(10).forEach { act ->
                    AurixCard { Text("• $act", fontSize = 13.sp, color = c.soft) }
                }
            }
            curTitle == "Parts Desk" -> {
                var selectedTeamId by remember { mutableStateOf(state.teams.firstOrNull()?.id ?: "") }
                var selectedPartId by remember { mutableStateOf("esp32") }
                var note by remember { mutableStateOf("") }
                var teamMenu by remember { mutableStateOf(false) }
                var partMenu by remember { mutableStateOf(false) }

                AurixCard(accentBar = c.blue) {
                    Text("Issue / Return Hardware", fontWeight = FontWeight.Bold, color = c.fg)
                    Spacer(Modifier.height(8.dp))
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedButton(onClick = { teamMenu = true }, modifier = Modifier.weight(1f)) {
                            Text(state.teams.firstOrNull { it.id == selectedTeamId }?.name ?: "Pick Team")
                        }
                        DropdownMenu(expanded = teamMenu, onDismissRequest = { teamMenu = false }) {
                            state.teams.forEach { t ->
                                DropdownMenuItem(text = { Text(t.name) }, onClick = { selectedTeamId = t.id; teamMenu = false })
                            }
                        }
                        OutlinedButton(onClick = { partMenu = true }, modifier = Modifier.weight(1f)) {
                            Text("${repo.content.partShort[selectedPartId] ?: selectedPartId} (${state.stock[selectedPartId] ?: 0})")
                        }
                        DropdownMenu(expanded = partMenu, onDismissRequest = { partMenu = false }) {
                            repo.content.parts.forEach { p ->
                                DropdownMenuItem(text = { Text("${p.short} — stock ${state.stock[p.id] ?: 0}") }, onClick = { selectedPartId = p.id; partMenu = false })
                            }
                        }
                    }
                    Spacer(Modifier.height(6.dp))
                    OutlinedTextField(value = note, onValueChange = { note = it }, label = { Text("Desk note") }, modifier = Modifier.fillMaxWidth())
                    Spacer(Modifier.height(8.dp))
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Button(onClick = { repo.issueOrReturnPart(selectedTeamId, selectedPartId, +1, note, host.name); note = "" }, modifier = Modifier.weight(1f)) {
                            Text("Issue +1")
                        }
                        OutlinedButton(onClick = { repo.issueOrReturnPart(selectedTeamId, selectedPartId, -1, note, host.name); note = "" }, modifier = Modifier.weight(1f)) {
                            Text("Return -1")
                        }
                    }
                }
                SectionHeading("Ledger")
                state.ledger.take(12).forEach { e ->
                    AurixCard {
                        Row(horizontalArrangement = Arrangement.SpaceBetween, modifier = Modifier.fillMaxWidth()) {
                            Text("${e.teamName} • ${repo.content.partShort[e.partId] ?: e.partId}", fontWeight = FontWeight.SemiBold, color = c.fg)
                            AurixBadge(if (e.delta > 0) "+${e.delta}" else "${e.delta}", if (e.delta > 0) BadgeTone.BLUE else BadgeTone.GREEN)
                        }
                        Text("${e.note} — by ${e.actorName}", fontSize = 12.sp, color = c.muted)
                    }
                }
            }
            curTitle == "Attendance" -> {
                state.members.forEach { m ->
                    AurixCard {
                        Row(horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically, modifier = Modifier.fillMaxWidth()) {
                            Column(Modifier.weight(1f)) {
                                Text(m.name, fontWeight = FontWeight.Bold, color = c.fg)
                                Text("${m.regNo} • Attended: ${m.presentCount} • Streak: ${m.streak}", fontSize = 12.sp, color = c.muted)
                            }
                            OutlinedButton(onClick = { repo.toggleAttendance(m.email) }) { Text("+1 Present") }
                        }
                    }
                }
            }
            curTitle == "Teams" -> {
                state.teams.forEach { t ->
                    AurixCard {
                        Row(horizontalArrangement = Arrangement.SpaceBetween, modifier = Modifier.fillMaxWidth()) {
                            Text("${t.name} (Sec ${t.section ?: "-"})", fontWeight = FontWeight.Bold, color = c.fg)
                            AurixBadge(t.trackId?.let { "Track $it" } ?: "No track", if (t.trackId != null) BadgeTone.GREEN else BadgeTone.YELLOW)
                        }
                        Text("Code: ${t.code} • Members: ${t.memberEmails.size} • Parts held: ${t.heldParts.values.sum()}", fontSize = 12.sp, color = c.muted)
                    }
                }
            }
            curTitle.startsWith("Doubts") -> {
                val replyText = remember { mutableStateMapOf<String, String>() }
                state.doubts.forEach { d ->
                    AurixCard(accentBar = if (d.resolved) c.green else c.yellow) {
                        Row(horizontalArrangement = Arrangement.SpaceBetween, modifier = Modifier.fillMaxWidth()) {
                            Text(d.title, fontWeight = FontWeight.Bold, color = c.fg, modifier = Modifier.weight(1f))
                            AurixBadge(if (d.resolved) "Resolved" else "Open", if (d.resolved) BadgeTone.GREEN else BadgeTone.YELLOW)
                        }
                        Text("${d.teamName}: ${d.body}", fontSize = 13.sp, color = c.soft)
                        Spacer(Modifier.height(6.dp))
                        val cur = replyText[d.id] ?: d.reply.orEmpty()
                        OutlinedTextField(value = cur, onValueChange = { replyText[d.id] = it }, label = { Text("Mentor reply") }, modifier = Modifier.fillMaxWidth())
                        Spacer(Modifier.height(6.dp))
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            Button(onClick = { repo.replyDoubt(d.id, cur, true, host.name) }) { Text("Resolve & Reply") }
                            OutlinedButton(onClick = { repo.replyDoubt(d.id, cur, false, host.name) }) { Text("Save Draft") }
                        }
                    }
                }
            }
            curTitle == "Submissions" -> {
                val notes = remember { mutableStateMapOf<String, String>() }
                state.submissions.forEach { sub ->
                    AurixCard(accentBar = if (sub.status == "approved") c.green else c.blue) {
                        Row(horizontalArrangement = Arrangement.SpaceBetween, modifier = Modifier.fillMaxWidth()) {
                            Text("${sub.teamName} — ${sub.milestoneId.uppercase()}", fontWeight = FontWeight.Bold, color = c.fg)
                            AurixBadge(sub.status.uppercase(), if (sub.status == "approved") BadgeTone.GREEN else BadgeTone.YELLOW)
                        }
                        sub.links.forEach { (k, v) -> Text("• $k: $v", fontSize = 12.sp, color = c.blueText) }
                        Spacer(Modifier.height(6.dp))
                        val n = notes[sub.id] ?: sub.reviewerNote.orEmpty()
                        OutlinedTextField(value = n, onValueChange = { notes[sub.id] = it }, label = { Text("Reviewer feedback") }, modifier = Modifier.fillMaxWidth())
                        Spacer(Modifier.height(6.dp))
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            Button(onClick = { repo.reviewSubmission(sub.id, "approved", n) }) { Text("Approve") }
                            OutlinedButton(onClick = { repo.reviewSubmission(sub.id, "changes", n) }) { Text("Request Changes") }
                        }
                    }
                }
            }
            curTitle == "Scoring" -> {
                state.teams.forEach { t ->
                    val existing = state.scores.firstOrNull { it.teamId == t.id }
                    var protoStr by remember(t.id) { mutableStateOf((existing?.teamMarks?.get("prototype") ?: 30).toString()) }
                    var docsStr by remember(t.id) { mutableStateOf((existing?.teamMarks?.get("documentation") ?: 15).toString()) }
                    var comment by remember(t.id) { mutableStateOf(existing?.comment.orEmpty()) }
                    AurixCard {
                        Text(t.name, fontWeight = FontWeight.Bold, color = c.fg)
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            OutlinedTextField(value = protoStr, onValueChange = { protoStr = it }, label = { Text("Prototype /40") }, modifier = Modifier.weight(1f))
                            OutlinedTextField(value = docsStr, onValueChange = { docsStr = it }, label = { Text("Docs /20") }, modifier = Modifier.weight(1f))
                        }
                        OutlinedTextField(value = comment, onValueChange = { comment = it }, label = { Text("Judge feedback") }, modifier = Modifier.fillMaxWidth())
                        Spacer(Modifier.height(6.dp))
                        Button(onClick = {
                            val map = (existing?.teamMarks.orEmpty()) + mapOf(
                                "prototype" to (protoStr.toIntOrNull()?.coerceIn(0, 40) ?: 0),
                                "documentation" to (docsStr.toIntOrNull()?.coerceIn(0, 20) ?: 0),
                            )
                            repo.saveTeamScore(t.id, t.name, map, comment)
                        }) { Text("Save Team Score") }
                    }
                }
            }
            curTitle == "Announce" -> {
                var title by remember { mutableStateOf("") }
                var body by remember { mutableStateOf("") }
                AurixCard(accentBar = c.yellow) {
                    OutlinedTextField(value = title, onValueChange = { title = it }, label = { Text("Announcement title") }, modifier = Modifier.fillMaxWidth())
                    Spacer(Modifier.height(6.dp))
                    OutlinedTextField(value = body, onValueChange = { body = it }, label = { Text("Message to participants") }, minLines = 3, modifier = Modifier.fillMaxWidth())
                    Spacer(Modifier.height(8.dp))
                    Button(
                        enabled = title.isNotBlank() && body.isNotBlank(),
                        onClick = { repo.postAnnouncement(title, body, host.name, true); title = ""; body = "" },
                        modifier = Modifier.fillMaxWidth(),
                    ) { Text("Post Offline & Sync Announcement") }
                }
            }
            curTitle == "Tracks & CSV" -> {
                AurixCard {
                    Text("Track Selection Mode: ${state.trackPickMode}", fontWeight = FontWeight.Bold, color = c.fg)
                    Text("Join Code: ${state.joinCode}", fontFamily = FontFamily.Monospace, color = c.blueText)
                    Spacer(Modifier.height(8.dp))
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        listOf("closed", "open", "locked").forEach { mode ->
                            FilterChip(selected = state.trackPickMode == mode, onClick = { repo.setTrackPickMode(mode) }, label = { Text(mode) })
                        }
                    }
                    Spacer(Modifier.height(10.dp))
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Button(onClick = { shareTextFile(ctx, "aurix_workshop_report.csv", repo.exportCsvReport(), "text/csv") }, modifier = Modifier.weight(1f)) {
                            Icon(Icons.Default.Share, contentDescription = null)
                            Text(" Export CSV")
                        }
                        OutlinedButton(onClick = { repo.resetDemoData() }, modifier = Modifier.weight(1f)) {
                            Text("Reset Demo Data")
                        }
                    }
                }
            }
        }
    }
}

