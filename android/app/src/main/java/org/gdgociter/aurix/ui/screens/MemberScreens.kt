package org.gdgociter.aurix.ui.screens

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.Logout
import androidx.compose.material.icons.automirrored.filled.Send
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import org.gdgociter.aurix.data.*
import org.gdgociter.aurix.domain.AttendanceEngine
import org.gdgociter.aurix.domain.BadgesEngine
import org.gdgociter.aurix.domain.ReportsEngine
import org.gdgociter.aurix.model.*
import org.gdgociter.aurix.ui.theme.*
import kotlin.math.roundToInt

private val TEAM_ROLE_OPTIONS = listOf(
    "Hardware lead",
    "Firmware lead",
    "Cloud and data lead",
    "Documentation lead",
    "Integrator",
    "Tester · QA",
)

private val DOUBT_CATEGORIES = listOf(
    "wiring" to "Wiring",
    "firmware" to "Firmware",
    "parts" to "Parts & Kit",
    "track" to "Track & Scope",
    "logistics" to "Logistics",
    "other" to "Other",
)

private fun AurixRepository.findTrack(trackId: Int?): TrackDef? =
    if (trackId == null) null else content.tracks.firstOrNull { it.id == trackId }

private fun AurixRepository.findPart(partId: String): PartGuide? =
    content.parts.firstOrNull { it.id == partId }

@Composable
fun MemberHomeScreen(
    repo: AurixRepository,
    member: MemberRecord,
    team: TeamRecord?,
    eventState: EventState,
    onNavigate: (String) -> Unit,
) {
    val c = LocalAurixColors.current
    val track = remember(team?.trackId) { repo.findTrack(team?.trackId) }
    val kitLines = remember(team, eventState.ledger) {
        if (team == null) emptyList() else repo.kitLinesForTeam(team)
    }
    val teamSubs = remember(eventState.submissions, team?.id) {
        if (team == null) emptyList() else eventState.submissions.filter { it.teamId == team.id }
    }
    var showAllNotices by remember { mutableStateOf(false) }

    val filteredNotices = remember(eventState.announcements, team?.trackId) {
        eventState.announcements
            .filter { ann -> ann.trackId == null || ann.trackId == team?.trackId }
            .sortedWith(compareByDescending<AnnouncementRecord> { it.pinned }.thenByDescending { it.createdAtIso })
    }
    val visibleNotices = if (showAllNotices) filteredNotices else filteredNotices.take(5)

    val myRole = team?.roles?.get(member.email) ?: "Participant"
    val nextAction = remember(team, track, teamSubs, repo.content.milestones, eventState.milestoneDue) {
        when {
            team == null -> Triple("Join or Check Your Team", "You are currently unplaced. Check pending requests or wait for assignment.", "team")
            track == null -> Triple("Pick Your Build Track", "Review the tracks, kits, and wiring rules before claiming a seat.", "path")
            else -> {
                val pendingMs = repo.content.milestones.firstOrNull { ms ->
                    val sub = teamSubs.firstOrNull { it.milestoneId == ms.id }
                    sub == null || sub.status != "approved"
                }
                if (pendingMs != null) {
                    val dueLabel = eventState.milestoneDue[pendingMs.id] ?: "Week ${pendingMs.week}"
                    Triple(
                        "Next: ${pendingMs.code} — ${pendingMs.title}",
                        "Review checks, attach HTTPS links, and submit (due $dueLabel).",
                        "submission",
                    )
                } else {
                    Triple(
                        "All Milestones Approved — Polish 3D Bench",
                        "Run full 3D wiring diagnostics, simulator stress tests, and export your report.",
                        "bench",
                    )
                }
            }
        }
    }

    LazyColumn(
        modifier = Modifier.fillMaxSize().padding(horizontal = 16.dp),
        contentPadding = PaddingValues(vertical = 16.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        item {
            AurixCard(modifier = Modifier.fillMaxWidth(), accentBar = c.blue) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.Top,
                ) {
                    Column(Modifier.weight(1f)) {
                        Text("PARTICIPANT WORKBENCH", style = MaterialTheme.typography.labelMedium, color = c.blueText)
                        Spacer(Modifier.height(4.dp))
                        Text("Hi, ${member.name.ifBlank { member.email }}", style = MaterialTheme.typography.headlineMedium, color = c.fg)
                        Spacer(Modifier.height(4.dp))
                        Text(
                            listOfNotNull(
                                member.branch.takeIf { it.isNotBlank() },
                                member.regNo.takeIf { it.isNotBlank() },
                                team?.name ?: "Unplaced",
                            ).joinToString(" · "),
                            style = MaterialTheme.typography.bodyMedium,
                            color = c.muted,
                        )
                    }
                    AurixBadge(myRole, BadgeTone.BLUE)
                }
                Spacer(Modifier.height(10.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.horizontalScroll(rememberScrollState())) {
                    if (team != null) AurixBadge("Code ${team.code}", BadgeTone.PURPLE)
                    AurixBadge(
                        track?.name ?: "No Track Selected",
                        if (track != null) BadgeTone.GREEN else BadgeTone.YELLOW,
                    )
                    AurixBadge("${teamSubs.count { it.status == "approved" }}/${repo.content.milestones.size} Approved", BadgeTone.BLUE)
                }
            }
        }

        item {
            AurixCard(
                modifier = Modifier.fillMaxWidth().clickable { onNavigate(nextAction.third) },
                accentBar = c.accent,
            ) {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    Box(
                        modifier = Modifier.size(40.dp).clip(CircleShape).background(c.accent.copy(alpha = 0.16f)),
                        contentAlignment = Alignment.Center,
                    ) {
                        Icon(Icons.Default.Bolt, contentDescription = null, tint = c.blueText)
                    }
                    Column(Modifier.weight(1f)) {
                        Text("NEXT RECOMMENDED ACTION", style = MaterialTheme.typography.labelMedium, color = c.blueText)
                        Text(nextAction.first, style = MaterialTheme.typography.titleMedium, color = c.fg)
                        Text(nextAction.second, style = MaterialTheme.typography.bodyMedium, color = c.muted)
                    }
                    Icon(Icons.Default.ChevronRight, contentDescription = null, tint = c.muted)
                }
            }
        }

        item {
            AurixCard(modifier = Modifier.fillMaxWidth()) {
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                    Text("Milestone Windows", style = MaterialTheme.typography.titleMedium, color = c.fg)
                    TextButton(onClick = { onNavigate("submission") }) { Text("Open Submit") }
                }
                Spacer(Modifier.height(8.dp))
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    repo.content.milestones.forEach { ms ->
                        val sub = teamSubs.firstOrNull { it.milestoneId == ms.id }
                        val open = eventState.milestoneOpen[ms.id] == true
                        val due = eventState.milestoneDue[ms.id] ?: "Week ${ms.week}"
                        val (tone, label) = when (sub?.status) {
                            "approved" -> BadgeTone.GREEN to "Approved"
                            "pending" -> BadgeTone.BLUE to "Submitted"
                            "changes" -> BadgeTone.RED to "Needs Fix"
                            else -> if (open) BadgeTone.NEUTRAL to "Open" else BadgeTone.YELLOW to "Closed"
                        }
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(10.dp))
                                .background(c.paper3)
                                .clickable { onNavigate("submission") }
                                .padding(horizontal = 12.dp, vertical = 10.dp),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Column(Modifier.weight(1f)) {
                                Text("${ms.code} · ${ms.title}", style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.SemiBold, color = c.fg)
                                Text("Due $due", style = MaterialTheme.typography.labelMedium, color = c.muted)
                            }
                            AurixBadge(label, tone)
                        }
                    }
                }
            }
        }

        item {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                    Text(
                        if (kitLines.isNotEmpty()) "Your Kit Parts (${kitLines.size})" else "Core Hardware Strip",
                        style = MaterialTheme.typography.titleMedium,
                        color = c.fg,
                    )
                    TextButton(onClick = { onNavigate("workzone") }) { Text("All Parts") }
                }
                val stripParts = if (kitLines.isNotEmpty()) {
                    kitLines.mapNotNull { line -> repo.findPart(line.partId)?.let { it to "${line.held}/${line.required}" } }
                } else {
                    repo.content.parts.take(6).map { it to it.short }
                }
                LazyRow(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    items(stripParts, key = { it.first.id }) { (part, badge) ->
                        AurixCard(
                            modifier = Modifier.width(168.dp).clickable { onNavigate("part/${part.id}") },
                        ) {
                            Text(part.name, style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.SemiBold, color = c.fg, maxLines = 1, overflow = TextOverflow.Ellipsis)
                            Spacer(Modifier.height(4.dp))
                            Text(repo.content.categoryLabels[part.category] ?: part.category, style = MaterialTheme.typography.labelMedium, color = c.muted, maxLines = 1)
                            Spacer(Modifier.height(8.dp))
                            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                AurixBadge(badge, BadgeTone.BLUE)
                                Text("Studio ->", style = MaterialTheme.typography.labelMedium, color = c.blueText)
                            }
                        }
                    }
                }
            }
        }

        item {
            AurixCard(modifier = Modifier.fillMaxWidth()) {
                Text("Quick Lab Tools", style = MaterialTheme.typography.titleMedium, color = c.fg)
                Spacer(Modifier.height(10.dp))
                val quickLinks = listOf(
                    Triple("3D Bench", "bench", Icons.Default.ViewInAr),
                    Triple("SIH'27 Plan", "sih27", Icons.Default.RocketLaunch),
                    Triple("Progress", "progress", Icons.Default.EmojiEvents),
                    Triple("Team & Track", "team", Icons.Default.Groups),
                    Triple("Part Scanner", "scanner", Icons.Default.QrCodeScanner),
                    Triple("Guide & Rubric", "about", Icons.Default.MenuBook),
                )
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    quickLinks.chunked(2).forEach { pair ->
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            pair.forEach { (title, route, icon) ->
                                OutlinedButton(
                                    onClick = { onNavigate(route) },
                                    modifier = Modifier.weight(1f),
                                    shape = RoundedCornerShape(10.dp),
                                ) {
                                    Icon(icon, contentDescription = null, modifier = Modifier.size(16.dp))
                                    Spacer(Modifier.width(6.dp))
                                    Text(title, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                }
                            }
                        }
                    }
                }
            }
        }

        item {
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                Text("Announcements (${filteredNotices.size})", style = MaterialTheme.typography.titleMedium, color = c.fg)
                if (filteredNotices.size > 5) {
                    TextButton(onClick = { showAllNotices = !showAllNotices }) {
                        Text(if (showAllNotices) "Show Top 5" else "Show All (${filteredNotices.size})")
                    }
                }
            }
        }

        if (visibleNotices.isEmpty()) {
            item {
                AurixCard(modifier = Modifier.fillMaxWidth()) {
                    Text("No notices for your track yet.", style = MaterialTheme.typography.bodyMedium, color = c.muted)
                }
            }
        } else {
            items(visibleNotices, key = { it.id }) { ann ->
                AurixCard(
                    modifier = Modifier.fillMaxWidth(),
                    accentBar = if (ann.pinned) c.blue else null,
                ) {
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                        Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                            if (ann.pinned) AurixBadge("Pinned", BadgeTone.BLUE)
                            if (ann.trackId != null) {
                                AurixBadge(repo.findTrack(ann.trackId)?.name ?: "Track ${ann.trackId}", BadgeTone.PURPLE)
                            }
                        }
                        Text(ann.createdAtIso.take(10), style = MaterialTheme.typography.labelMedium, color = c.muted)
                    }
                    Spacer(Modifier.height(6.dp))
                    Text(ann.title, style = MaterialTheme.typography.titleMedium, color = c.fg)
                    Spacer(Modifier.height(4.dp))
                    Text(ann.body, style = MaterialTheme.typography.bodyMedium, color = c.muted)
                    Spacer(Modifier.height(6.dp))
                    Text("By ${ann.author}", style = MaterialTheme.typography.labelMedium, color = c.muted)
                }
            }
        }
    }
}

@Composable
fun PathScreen(
    repo: AurixRepository,
    team: TeamRecord?,
    onNavigate: (String) -> Unit = {},
) {
    val c = LocalAurixColors.current
    val activeTrack = remember(team?.trackId) { repo.findTrack(team?.trackId) }
    val weeks = remember(activeTrack?.id) {
        if (activeTrack == null) emptyList()
        else repo.content.pathStepsByTrack[activeTrack.id.toString()].orEmpty()
    }

    LazyColumn(
        modifier = Modifier.fillMaxSize().padding(horizontal = 16.dp),
        contentPadding = PaddingValues(vertical = 16.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        if (activeTrack == null) {
            item {
                AurixCard(modifier = Modifier.fillMaxWidth(), accentBar = c.yellow) {
                    Text("NO TRACK SELECTED YET", style = MaterialTheme.typography.labelMedium, color = c.yellowText)
                    Spacer(Modifier.height(6.dp))
                    Text("Pick your build track in the Team tab to unlock your weekly build path, kit list, and wiring plan.", style = MaterialTheme.typography.bodyLarge, color = c.fg)
                    Spacer(Modifier.height(12.dp))
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Button(onClick = { onNavigate("team") }) { Text("Go to Team & Track Pick") }
                        OutlinedButton(onClick = { onNavigate("bench") }) { Text("Open 3D Bench") }
                    }
                }
            }
            items(repo.content.tracks, key = { it.id }) { track ->
                val kitParts = repo.content.familyKit[track.family]?.keys?.toList().orEmpty()
                AurixCard(modifier = Modifier.fillMaxWidth()) {
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Text("Track ${track.id} · ${track.name}", style = MaterialTheme.typography.titleMedium, color = c.fg)
                            Text(track.tagline, style = MaterialTheme.typography.bodyMedium, color = c.muted)
                        }
                        AurixBadge("${kitParts.size} parts", BadgeTone.BLUE)
                    }
                    Spacer(Modifier.height(8.dp))
                    Text(track.problem, style = MaterialTheme.typography.bodyMedium, color = c.fg)
                    if (kitParts.isNotEmpty()) {
                        Spacer(Modifier.height(8.dp))
                        Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            kitParts.forEach { pid ->
                                AssistChip(
                                    onClick = { onNavigate("part/$pid") },
                                    label = { Text(repo.content.partNames[pid] ?: pid) },
                                )
                            }
                        }
                    }
                }
            }
        } else {
            item {
                AurixCard(modifier = Modifier.fillMaxWidth(), accentBar = c.blue) {
                    Text("ACTIVE BUILD PATH · TRACK ${activeTrack.id}", style = MaterialTheme.typography.labelMedium, color = c.blueText)
                    Spacer(Modifier.height(4.dp))
                    Text(activeTrack.name, style = MaterialTheme.typography.headlineMedium, color = c.fg)
                    Spacer(Modifier.height(4.dp))
                    Text(activeTrack.tagline, style = MaterialTheme.typography.bodyLarge, color = c.muted)
                    Spacer(Modifier.height(8.dp))
                    Text(activeTrack.problem, style = MaterialTheme.typography.bodyMedium, color = c.fg)
                    if (activeTrack.safety.isNotBlank()) {
                        Spacer(Modifier.height(8.dp))
                        Surface(color = c.yellow.copy(alpha = 0.14f), shape = RoundedCornerShape(8.dp)) {
                            Text("Safety: ${activeTrack.safety}", modifier = Modifier.padding(8.dp), style = MaterialTheme.typography.bodyMedium, color = c.yellowText)
                        }
                    }
                    Spacer(Modifier.height(12.dp))
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Button(onClick = { onNavigate("bench") }) {
                            Icon(Icons.Default.ViewInAr, contentDescription = null, modifier = Modifier.size(18.dp))
                            Spacer(Modifier.width(6.dp))
                            Text("3D Bench")
                        }
                        OutlinedButton(onClick = { onNavigate("submission") }) { Text("Submissions") }
                    }
                }
            }

            val reqParts = repo.content.familyKit[activeTrack.family]?.keys?.toList().orEmpty()
            if (reqParts.isNotEmpty()) {
                item {
                    AurixCard(modifier = Modifier.fillMaxWidth()) {
                        Text("Track Hardware Kit (${reqParts.size})", style = MaterialTheme.typography.titleMedium, color = c.fg)
                        Text("Tap any component to inspect its 3D model, simulator & pinout.", style = MaterialTheme.typography.bodyMedium, color = c.muted)
                        Spacer(Modifier.height(8.dp))
                        Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            reqParts.forEach { pid ->
                                AssistChip(
                                    onClick = { onNavigate("part/$pid") },
                                    label = { Text(repo.content.partNames[pid] ?: pid) },
                                )
                            }
                        }
                    }
                }
            }

            items(weeks, key = { it.week }) { week ->
                AurixCard(modifier = Modifier.fillMaxWidth()) {
                    Text("WEEK ${week.week} · ${week.name}", style = MaterialTheme.typography.labelMedium, color = c.blueText)
                    Text(week.goal, style = MaterialTheme.typography.titleMedium, color = c.fg)
                    Spacer(Modifier.height(8.dp))
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        week.steps.forEach { step ->
                            val isDone = team?.pathDone?.get(step.id) == true
                            Column(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clip(RoundedCornerShape(10.dp))
                                    .background(if (isDone) c.green.copy(alpha = 0.09f) else c.paper3)
                                    .padding(10.dp),
                            ) {
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    Checkbox(
                                        checked = isDone,
                                        onCheckedChange = { if (team != null) repo.togglePathStep(team.id, step.id) },
                                    )
                                    Column(Modifier.weight(1f)) {
                                        Text(step.title, style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.SemiBold, color = c.fg)
                                        Text(step.why, style = MaterialTheme.typography.labelMedium, color = c.muted)
                                    }
                                    if (step.milestone != null) {
                                        AurixBadge(step.milestone.uppercase(), BadgeTone.PURPLE)
                                    }
                                }
                                Text(step.how, style = MaterialTheme.typography.bodyMedium, color = c.fg, modifier = Modifier.padding(start = 12.dp, top = 4.dp))
                                if (step.partIds.isNotEmpty()) {
                                    Spacer(Modifier.height(6.dp))
                                    Row(
                                        Modifier.padding(start = 12.dp).horizontalScroll(rememberScrollState()),
                                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                                    ) {
                                        step.partIds.forEach { pid ->
                                            AssistChip(
                                                onClick = { onNavigate("part/$pid") },
                                                label = { Text(repo.content.partNames[pid] ?: pid) },
                                            )
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
fun TeamScreen(
    repo: AurixRepository,
    team: TeamRecord?,
    eventState: EventState,
) {
    val c = LocalAurixColors.current
    val context = LocalContext.current
    val sessionEmail by repo.sessionEmail.collectAsState()
    val currentEmail = sessionEmail.orEmpty().lowercase()

    val teamMembers = remember(eventState.members, team?.id) {
        if (team == null) emptyList() else eventState.members.filter { it.teamId == team.id }
    }
    val kitLines = remember(team, eventState.ledger) {
        if (team == null) emptyList() else repo.kitLinesForTeam(team)
    }
    val teamLedger = remember(eventState.ledger, team?.id) {
        if (team == null) emptyList() else eventState.ledger.filter { it.teamId == team.id }.take(10)
    }
    val mySwaps = remember(eventState.swaps, currentEmail, team?.id) {
        eventState.swaps.filter { it.requester.equals(currentEmail, true) || (team != null && it.teamId == team.id) }
            .sortedByDescending { it.createdAtIso }
    }
    val nextTurnId = remember(eventState) { repo.nextTurnTeamId() }

    var feedback by remember { mutableStateOf<String?>(null) }
    var editingName by remember { mutableStateOf(false) }
    var nameDraft by remember(team?.id, team?.name) { mutableStateOf(team?.name.orEmpty()) }
    var showLeaveConfirm by remember { mutableStateOf(false) }

    var swapKind by remember { mutableStateOf("move") }
    var swapTargetTeamId by remember(eventState.teams, team?.id) {
        mutableStateOf(eventState.teams.firstOrNull { it.id != team?.id }?.id.orEmpty())
    }
    var swapPeerEmail by remember { mutableStateOf("") }
    var swapReason by remember { mutableStateOf("") }

    if (showLeaveConfirm && team != null) {
        AlertDialog(
            onDismissRequest = { showLeaveConfirm = false },
            title = { Text("Leave Self-Formed Team?") },
            text = { Text("You will become unplaced and can join another team or ask an organiser to place you.") },
            confirmButton = {
                Button(
                    onClick = {
                        showLeaveConfirm = false
                        val err = repo.leaveTeam(currentEmail)
                        feedback = err ?: "Left team ${team.name}."
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = c.red),
                ) { Text("Leave Team") }
            },
            dismissButton = {
                TextButton(onClick = { showLeaveConfirm = false }) { Text("Cancel") }
            },
        )
    }

    LazyColumn(
        modifier = Modifier.fillMaxSize().padding(horizontal = 16.dp),
        contentPadding = PaddingValues(vertical = 16.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        if (feedback != null) {
            item {
                AurixCard(modifier = Modifier.fillMaxWidth(), accentBar = c.blue) {
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                        Text(feedback!!, modifier = Modifier.weight(1f), style = MaterialTheme.typography.bodyMedium, color = c.fg)
                        TextButton(onClick = { feedback = null }) { Text("Dismiss") }
                    }
                }
            }
        }

        if (team == null) {
            item {
                AurixCard(modifier = Modifier.fillMaxWidth(), accentBar = c.yellow) {
                    Text("Not Placed in a Team", style = MaterialTheme.typography.titleMedium, color = c.fg)
                    Spacer(Modifier.height(4.dp))
                    Text("Ask an organiser to assign you or check your swap requests below.", style = MaterialTheme.typography.bodyMedium, color = c.muted)
                }
            }
        } else {
            val pickPos = eventState.pickOrder.indexOf(team.id).let { if (it >= 0) it + 1 else 0 }
            item {
                AurixCard(modifier = Modifier.fillMaxWidth(), accentBar = c.blue) {
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Text("TEAM PROFILE", style = MaterialTheme.typography.labelMedium, color = c.blueText)
                            if (editingName) {
                                Spacer(Modifier.height(6.dp))
                                OutlinedTextField(
                                    value = nameDraft,
                                    onValueChange = { nameDraft = it },
                                    singleLine = true,
                                    label = { Text("Team Name") },
                                    modifier = Modifier.fillMaxWidth(),
                                )
                                Spacer(Modifier.height(8.dp))
                                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                    Button(onClick = {
                                        val err = repo.renameTeam(team.id, nameDraft)
                                        feedback = err ?: "Team renamed to ${nameDraft.trim()}."
                                        editingName = false
                                    }) { Text("Save Name") }
                                    TextButton(onClick = { editingName = false; nameDraft = team.name }) { Text("Cancel") }
                                }
                            } else {
                                Text(team.name, style = MaterialTheme.typography.headlineMedium, color = c.fg)
                                Text(
                                    listOfNotNull(
                                        team.section?.takeIf { it.isNotBlank() }?.let { "Section $it" },
                                        if (team.source == "self") "Self-Formed" else "Assigned Team",
                                        if (pickPos > 0) "Pick #$pickPos" else null,
                                    ).joinToString(" · "),
                                    style = MaterialTheme.typography.bodyMedium,
                                    color = c.muted,
                                )
                            }
                        }
                        if (!editingName) {
                            IconButton(onClick = { editingName = true }) {
                                Icon(Icons.Default.Edit, contentDescription = "Rename Team", tint = c.blueText)
                            }
                        }
                    }
                    Spacer(Modifier.height(10.dp))
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                        AurixBadge("Code: ${team.code}", BadgeTone.PURPLE)
                        OutlinedButton(
                            onClick = {
                                val cm = context.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
                                cm.setPrimaryClip(ClipData.newPlainText("Team Code", team.code))
                                feedback = "Copied team code ${team.code}."
                            },
                        ) {
                            Icon(Icons.Default.ContentCopy, contentDescription = null, modifier = Modifier.size(16.dp))
                            Spacer(Modifier.width(6.dp))
                            Text("Copy")
                        }
                        if (team.source == "self" && team.trackId == null) {
                            Spacer(Modifier.weight(1f))
                            TextButton(onClick = { showLeaveConfirm = true }) {
                                Text("Leave Team", color = c.redText)
                            }
                        }
                    }
                }
            }

            item {
                AurixCard(modifier = Modifier.fillMaxWidth()) {
                    Text("Roster & Roles (${teamMembers.size})", style = MaterialTheme.typography.titleMedium, color = c.fg)
                    Spacer(Modifier.height(8.dp))
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        teamMembers.forEach { m ->
                            var roleMenu by remember { mutableStateOf(false) }
                            val currentRole = team.roles[m.email] ?: "Set Role"
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clip(RoundedCornerShape(10.dp))
                                    .background(c.paper3)
                                    .padding(12.dp),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                Column(Modifier.weight(1f)) {
                                    Text(m.name.ifBlank { m.email }, style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.SemiBold, color = c.fg)
                                    Text(listOf(m.email, m.regNo).filter { it.isNotBlank() }.joinToString(" · "), style = MaterialTheme.typography.labelMedium, color = c.muted)
                                }
                                Box {
                                    OutlinedButton(onClick = { roleMenu = true }) {
                                        Text(currentRole, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                        Icon(Icons.Default.ArrowDropDown, contentDescription = null)
                                    }
                                    DropdownMenu(expanded = roleMenu, onDismissRequest = { roleMenu = false }) {
                                        TEAM_ROLE_OPTIONS.forEach { option ->
                                            DropdownMenuItem(
                                                text = { Text(option) },
                                                onClick = {
                                                    roleMenu = false
                                                    repo.assignMemberRole(team.id, m.email, option)
                                                    feedback = "Updated ${m.name.ifBlank { m.email }} role to $option."
                                                },
                                            )
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }

            item {
                AurixCard(modifier = Modifier.fillMaxWidth()) {
                    val mode = eventState.trackPickMode
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                        Text("Track Pick", style = MaterialTheme.typography.titleMedium, color = c.fg)
                        AurixBadge(
                            "Mode: ${mode.uppercase()}",
                            when (mode) {
                                "open" -> BadgeTone.GREEN
                                "turns" -> BadgeTone.BLUE
                                "locked" -> BadgeTone.PURPLE
                                else -> BadgeTone.YELLOW
                            },
                        )
                    }
                    Spacer(Modifier.height(6.dp))
                    val turnMessage = when {
                        eventState.eventPaused -> "Event is currently paused by organisers."
                        mode == "closed" -> "Track picking is not open yet."
                        mode == "locked" -> "Tracks are locked by organisers."
                        mode == "turns" && nextTurnId == team.id -> "It is your team's turn now! Pick an available track below."
                        mode == "turns" -> {
                            val nextTeamName = eventState.teams.firstOrNull { it.id == nextTurnId }?.name ?: "another team"
                            "Turn-based picking active. Waiting for $nextTeamName (your queue #$pickPos)."
                        }
                        else -> "Open picking: claim any track with open seats."
                    }
                    Text(turnMessage, style = MaterialTheme.typography.bodyMedium, color = c.muted)
                    Spacer(Modifier.height(10.dp))

                    val canMemberPick = !eventState.eventPaused && team.trackId == null &&
                        (mode == "open" || (mode == "turns" && nextTurnId == team.id))

                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        repo.content.tracks.forEach { tr ->
                            val taken = eventState.teams.count { it.trackId == tr.id }
                            val seatsLeft = (eventState.seatsPerTrack - taken).coerceAtLeast(0)
                            val isOurs = team.trackId == tr.id
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clip(RoundedCornerShape(10.dp))
                                    .background(if (isOurs) c.blue.copy(alpha = 0.12f) else c.paper3)
                                    .border(1.dp, if (isOurs) c.blue else c.line, RoundedCornerShape(10.dp))
                                    .padding(12.dp),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                Column(Modifier.weight(1f)) {
                                    Text("Track ${tr.id}: ${tr.name}", style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.SemiBold, color = c.fg)
                                    Text("$seatsLeft / ${eventState.seatsPerTrack} seats open", style = MaterialTheme.typography.labelMedium, color = c.muted)
                                }
                                if (isOurs) {
                                    AurixBadge("Selected", BadgeTone.GREEN)
                                } else {
                                    Button(
                                        onClick = {
                                            val err = repo.pickTrackStrict(team.id, tr.id, "member")
                                            feedback = err ?: "Selected ${tr.name}."
                                        },
                                        enabled = canMemberPick && seatsLeft > 0,
                                    ) { Text(if (seatsLeft == 0) "Full" else "Pick") }
                                }
                            }
                        }
                    }
                }
            }

            item {
                AurixCard(modifier = Modifier.fillMaxWidth()) {
                    Text("Kit Issued & Ledger", style = MaterialTheme.typography.titleMedium, color = c.fg)
                    Spacer(Modifier.height(8.dp))
                    if (kitLines.isEmpty()) {
                        Text("Pick a track or wait for desk issue to see your team kit checklist.", style = MaterialTheme.typography.bodyMedium, color = c.muted)
                    } else {
                        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                            kitLines.forEach { line ->
                                Column(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .clip(RoundedCornerShape(10.dp))
                                        .background(c.paper3)
                                        .padding(10.dp),
                                ) {
                                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                        Text(line.name, style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.SemiBold, color = c.fg)
                                        Text("Held ${line.held} / ${line.required}", style = MaterialTheme.typography.labelMedium, color = c.blueText)
                                    }
                                    Spacer(Modifier.height(6.dp))
                                    Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                                        repeat(line.required.coerceAtLeast(1)) { idx ->
                                            val active = idx < line.held
                                            Box(
                                                modifier = Modifier
                                                    .weight(1f)
                                                    .height(6.dp)
                                                    .clip(RoundedCornerShape(3.dp))
                                                    .background(if (active) c.green else c.line),
                                            )
                                        }
                                    }
                                }
                            }
                        }
                    }
                    if (teamLedger.isNotEmpty()) {
                        Spacer(Modifier.height(10.dp))
                        Text("Recent Desk Handovers", style = MaterialTheme.typography.labelMedium, color = c.muted)
                        Spacer(Modifier.height(4.dp))
                        teamLedger.forEach { ev ->
                            val partLabel = repo.content.partNames[ev.partId] ?: ev.partId
                            val act = if (ev.delta >= 0) "ISSUE +${ev.delta}" else "RETURN ${ev.delta}"
                            Text(
                                "${ev.atIso.take(16).replace('T', ' ')} · $act $partLabel (${ev.note})",
                                style = MaterialTheme.typography.labelMedium,
                                color = c.muted,
                            )
                        }
                    }
                }
            }
        }

        item {
            AurixCard(modifier = Modifier.fillMaxWidth()) {
                Text("Swap / Move Request", style = MaterialTheme.typography.titleMedium, color = c.fg)
                Spacer(Modifier.height(8.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    listOf("move" to "Move Team", "swap" to "Peer Swap").forEach { (k, label) ->
                        FilterChip(
                            selected = swapKind == k,
                            onClick = { swapKind = k },
                            label = { Text(label) },
                        )
                    }
                }
                Spacer(Modifier.height(8.dp))
                if (swapKind == "move") {
                    var menuOpen by remember { mutableStateOf(false) }
                    val candidateTeams = eventState.teams.filter { it.id != team?.id }
                    val targetName = candidateTeams.firstOrNull { it.id == swapTargetTeamId }?.name ?: "Select destination team"
                    Box {
                        OutlinedButton(onClick = { menuOpen = true }, modifier = Modifier.fillMaxWidth()) {
                            Text(targetName, modifier = Modifier.weight(1f))
                            Icon(Icons.Default.ArrowDropDown, contentDescription = null)
                        }
                        DropdownMenu(expanded = menuOpen, onDismissRequest = { menuOpen = false }) {
                            candidateTeams.forEach { t ->
                                DropdownMenuItem(
                                    text = { Text("${t.name} (${t.section ?: "A"})") },
                                    onClick = { swapTargetTeamId = t.id; menuOpen = false },
                                )
                            }
                        }
                    }
                    Spacer(Modifier.height(8.dp))
                } else {
                    OutlinedTextField(
                        value = swapPeerEmail,
                        onValueChange = { swapPeerEmail = it },
                        label = { Text("Peer Member Email") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth(),
                    )
                    Spacer(Modifier.height(8.dp))
                }
                OutlinedTextField(
                    value = swapReason,
                    onValueChange = { swapReason = it },
                    label = { Text("Reason / Schedule Note") },
                    modifier = Modifier.fillMaxWidth(),
                    minLines = 2,
                )
                Spacer(Modifier.height(10.dp))
                Button(
                    onClick = {
                        val err = repo.requestSwap(
                            memberEmail = currentEmail,
                            kind = swapKind,
                            withEmail = swapPeerEmail.takeIf { swapKind == "swap" && it.isNotBlank() },
                            toTeamId = swapTargetTeamId.takeIf { swapKind == "move" && it.isNotBlank() },
                            reason = swapReason,
                        )
                        feedback = err ?: "Request sent to organisers."
                        if (err == null) {
                            swapReason = ""
                            swapPeerEmail = ""
                        }
                    },
                    enabled = currentEmail.isNotBlank() && team != null,
                ) { Text("Submit Request") }

                if (mySwaps.isNotEmpty()) {
                    Spacer(Modifier.height(12.dp))
                    HorizontalDivider(color = c.line)
                    Spacer(Modifier.height(8.dp))
                    Text("Your Requests (${mySwaps.size})", style = MaterialTheme.typography.labelMedium, color = c.muted)
                    Spacer(Modifier.height(6.dp))
                    mySwaps.forEach { req ->
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(vertical = 4.dp)
                                .clip(RoundedCornerShape(8.dp))
                                .background(c.paper3)
                                .padding(10.dp),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Column(Modifier.weight(1f)) {
                                Text("${req.kind.uppercase()} · ${req.status.uppercase()}", style = MaterialTheme.typography.labelMedium, color = c.blueText)
                                Text(req.reason.ifBlank { "No note" }, style = MaterialTheme.typography.bodyMedium, color = c.fg)
                            }
                            if (req.status == "pending") {
                                TextButton(onClick = {
                                    repo.cancelSwap(req.id)
                                    feedback = "Cancelled request."
                                }) { Text("Cancel", color = c.redText) }
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
fun SubmissionScreen(
    repo: AurixRepository,
    team: TeamRecord?,
    eventState: EventState,
) {
    val c = LocalAurixColors.current
    val sessionEmail by repo.sessionEmail.collectAsState()
    val identityEmail = sessionEmail.orEmpty()

    var selectedMilestoneId by remember { mutableStateOf(repo.content.milestones.firstOrNull()?.id ?: "m1") }
    var feedbackMsg by remember { mutableStateOf<String?>(null) }

    val milestone = remember(selectedMilestoneId) {
        repo.content.milestones.firstOrNull { it.id == selectedMilestoneId }
    }
    val existing = remember(eventState.submissions, team?.id, selectedMilestoneId) {
        eventState.submissions.firstOrNull { it.teamId == team?.id && it.milestoneId == selectedMilestoneId }
    }

    val linksMap = remember(existing, selectedMilestoneId, team?.id) {
        mutableStateMapOf<String, String>().apply {
            milestone?.fields?.forEach { f ->
                this[f.key] = existing?.links?.get(f.key).orEmpty()
            }
        }
    }
    var noteDraft by remember(existing, selectedMilestoneId, team?.id) {
        mutableStateOf(existing?.note.orEmpty())
    }
    val checkedItems = remember(existing, selectedMilestoneId, team?.id) {
        mutableStateMapOf<String, Boolean>().apply {
            milestone?.checks?.forEach { ch -> this[ch] = existing != null }
        }
    }

    val isApprovedLocked = existing?.status == "approved"
    val isWindowOpen = eventState.milestoneOpen[selectedMilestoneId] == true

    LazyColumn(
        modifier = Modifier.fillMaxSize().padding(horizontal = 16.dp),
        contentPadding = PaddingValues(vertical = 16.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        if (feedbackMsg != null) {
            item {
                AurixCard(modifier = Modifier.fillMaxWidth(), accentBar = c.blue) {
                    Text(feedbackMsg!!, style = MaterialTheme.typography.bodyMedium, color = c.fg)
                }
            }
        }

        item {
            Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                repo.content.milestones.forEach { ms ->
                    val sub = eventState.submissions.firstOrNull { it.teamId == team?.id && it.milestoneId == ms.id }
                    FilterChip(
                        selected = selectedMilestoneId == ms.id,
                        onClick = { selectedMilestoneId = ms.id; feedbackMsg = null },
                        label = { Text("${ms.code} · ${sub?.status ?: "open"}") },
                    )
                }
            }
        }

        if (team == null) {
            item {
                AurixCard(modifier = Modifier.fillMaxWidth(), accentBar = c.yellow) {
                    Text("You need an assigned team before submitting milestones.", style = MaterialTheme.typography.bodyLarge, color = c.fg)
                }
            }
        } else if (milestone != null) {
            val due = eventState.milestoneDue[milestone.id] ?: "Week ${milestone.week}"
            item {
                AurixCard(modifier = Modifier.fillMaxWidth(), accentBar = if (isApprovedLocked) c.green else c.blue) {
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Text("${milestone.code} · ${milestone.title}", style = MaterialTheme.typography.titleLarge, color = c.fg)
                            Text("Due $due · ${if (isWindowOpen) "Window Open" else "Closed"}", style = MaterialTheme.typography.labelMedium, color = c.blueText)
                        }
                        AurixBadge(
                            (existing?.status ?: "open").uppercase(),
                            when (existing?.status) {
                                "approved" -> BadgeTone.GREEN
                                "pending" -> BadgeTone.BLUE
                                "changes" -> BadgeTone.RED
                                else -> BadgeTone.YELLOW
                            },
                        )
                    }
                    Spacer(Modifier.height(8.dp))
                    Text(milestone.goal, style = MaterialTheme.typography.bodyMedium, color = c.muted)

                    if (isApprovedLocked) {
                        Spacer(Modifier.height(10.dp))
                        Surface(
                            color = c.green.copy(alpha = 0.14f),
                            shape = RoundedCornerShape(10.dp),
                            border = BorderStroke(1.dp, c.green.copy(alpha = 0.45f)),
                        ) {
                            Row(Modifier.padding(10.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                Icon(Icons.Default.Lock, contentDescription = null, tint = c.greenText, modifier = Modifier.size(18.dp))
                                Text("Approved & locked by organiser. Ask a mentor to reopen if edits are needed.", style = MaterialTheme.typography.bodyMedium, color = c.greenText)
                            }
                        }
                    }

                    if (!existing?.reviewerNote.isNullOrBlank()) {
                        Spacer(Modifier.height(10.dp))
                        Surface(
                            color = c.paper3,
                            shape = RoundedCornerShape(10.dp),
                            border = BorderStroke(1.dp, c.lineStrong),
                        ) {
                            Column(Modifier.fillMaxWidth().padding(10.dp)) {
                                Text("MENTOR FEEDBACK", style = MaterialTheme.typography.labelMedium, color = c.blueText)
                                Spacer(Modifier.height(4.dp))
                                Text(existing!!.reviewerNote!!, style = MaterialTheme.typography.bodyMedium, color = c.fg)
                            }
                        }
                    }
                }
            }

            if (milestone.checks.isNotEmpty()) {
                item {
                    AurixCard(modifier = Modifier.fillMaxWidth()) {
                        Text("Submission Checklist", style = MaterialTheme.typography.titleMedium, color = c.fg)
                        Spacer(Modifier.height(6.dp))
                        milestone.checks.forEach { itemText ->
                            val checked = checkedItems[itemText] == true
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clickable(enabled = !isApprovedLocked) { checkedItems[itemText] = !checked }
                                    .padding(vertical = 4.dp),
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                Checkbox(
                                    checked = checked,
                                    onCheckedChange = { if (!isApprovedLocked) checkedItems[itemText] = it },
                                    enabled = !isApprovedLocked,
                                )
                                Text(itemText, style = MaterialTheme.typography.bodyMedium, color = c.fg)
                            }
                        }
                    }
                }
            }

            item {
                AurixCard(modifier = Modifier.fillMaxWidth()) {
                    Text("Deliverable Links (HTTPS)", style = MaterialTheme.typography.titleMedium, color = c.fg)
                    Spacer(Modifier.height(10.dp))
                    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        milestone.fields.forEach { f ->
                            val urlVal = linksMap[f.key].orEmpty()
                            val invalid = urlVal.isNotBlank() && !ReportsEngine.isValidHttpsUrl(urlVal)
                            OutlinedTextField(
                                value = urlVal,
                                onValueChange = { linksMap[f.key] = it },
                                label = { Text(f.label + if (f.required) " *" else "") },
                                placeholder = { Text(f.hint) },
                                singleLine = true,
                                enabled = !isApprovedLocked,
                                isError = invalid,
                                supportingText = if (invalid) ({ Text("Must be a valid https:// URL") }) else null,
                                modifier = Modifier.fillMaxWidth(),
                            )
                        }

                        OutlinedTextField(
                            value = noteDraft,
                            onValueChange = { noteDraft = it },
                            label = { Text("Team Build Note / Test Observations") },
                            enabled = !isApprovedLocked,
                            minLines = 3,
                            modifier = Modifier.fillMaxWidth(),
                        )

                        Button(
                            onClick = {
                                val err = repo.saveSubmissionFull(
                                    teamId = team.id,
                                    teamName = team.name,
                                    milestoneId = milestone.id,
                                    links = linksMap.toMap(),
                                    note = noteDraft,
                                    submittedBy = identityEmail,
                                )
                                feedbackMsg = err ?: "Submitted ${milestone.code} for ${team.name}."
                            },
                            enabled = !isApprovedLocked && !eventState.eventPaused && isWindowOpen,
                            modifier = Modifier.fillMaxWidth(),
                        ) {
                            Icon(Icons.AutoMirrored.Filled.Send, contentDescription = null, modifier = Modifier.size(18.dp))
                            Spacer(Modifier.width(8.dp))
                            Text(if (existing == null) "Submit ${milestone.code}" else "Update ${milestone.code}")
                        }
                    }
                }
            }
        }
    }
}

@Composable
fun DoubtsScreen(
    repo: AurixRepository,
    member: MemberRecord,
    team: TeamRecord?,
    eventState: EventState,
) {
    val c = LocalAurixColors.current
    var activeTab by remember { mutableIntStateOf(0) } // 0 = Your Doubts, 1 = Public Q&A
    var categoryFilter by remember { mutableStateOf("all") }
    var searchQuery by remember { mutableStateOf("") }
    var showAskDialog by remember { mutableStateOf(false) }

    var askTitle by remember { mutableStateOf("") }
    var askBody by remember { mutableStateOf("") }
    var askCategory by remember { mutableStateOf("wiring") }
    var askPartId by remember { mutableStateOf<String?>(null) }
    var feedback by remember { mutableStateOf<String?>(null) }

    val replyDrafts = remember { mutableStateMapOf<String, String>() }

    val baseList = remember(eventState.doubts, activeTab, team?.id, member.email) {
        if (activeTab == 0) {
            eventState.doubts.filter {
                it.authorEmail.equals(member.email, true) || (team != null && it.teamId == team.id)
            }
        } else {
            eventState.doubts.filter { it.isPublic }
        }.sortedByDescending { it.createdAtIso }
    }

    val filtered = remember(baseList, categoryFilter, searchQuery) {
        val q = searchQuery.trim().lowercase()
        baseList.filter { d ->
            val catOk = categoryFilter == "all" || d.category == categoryFilter
            val qOk = q.isBlank() ||
                d.title.lowercase().contains(q) ||
                d.body.lowercase().contains(q) ||
                (d.partId?.lowercase()?.contains(q) == true)
            catOk && qOk
        }
    }

    if (showAskDialog) {
        var partMenuOpen by remember { mutableStateOf(false) }
        AlertDialog(
            onDismissRequest = { showAskDialog = false },
            title = { Text("Ask a Mentor Doubt") },
            text = {
                Column(
                    modifier = Modifier.fillMaxWidth().heightIn(max = 460.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    Text("Category", style = MaterialTheme.typography.labelMedium, color = c.muted)
                    Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        DOUBT_CATEGORIES.forEach { (id, label) ->
                            FilterChip(selected = askCategory == id, onClick = { askCategory = id }, label = { Text(label) })
                        }
                    }
                    Box {
                        OutlinedButton(onClick = { partMenuOpen = true }, modifier = Modifier.fillMaxWidth()) {
                            Text(askPartId?.let { repo.content.partNames[it] ?: it } ?: "Linked Part: General / None", modifier = Modifier.weight(1f))
                            Icon(Icons.Default.ArrowDropDown, contentDescription = null)
                        }
                        DropdownMenu(expanded = partMenuOpen, onDismissRequest = { partMenuOpen = false }) {
                            DropdownMenuItem(text = { Text("None / General") }, onClick = { askPartId = null; partMenuOpen = false })
                            repo.content.parts.forEach { part ->
                                DropdownMenuItem(text = { Text(part.name) }, onClick = { askPartId = part.id; partMenuOpen = false })
                            }
                        }
                    }
                    OutlinedTextField(
                        value = askTitle,
                        onValueChange = { askTitle = it },
                        label = { Text("Short Summary") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth(),
                    )
                    OutlinedTextField(
                        value = askBody,
                        onValueChange = { askBody = it },
                        label = { Text("What did you try & what happened?") },
                        minLines = 3,
                        modifier = Modifier.fillMaxWidth(),
                    )
                }
            },
            confirmButton = {
                Button(
                    onClick = {
                        val err = repo.submitDoubtExtended(
                            teamId = team?.id ?: "unplaced",
                            teamName = team?.name ?: "Unplaced",
                            trackId = team?.trackId,
                            email = member.email,
                            name = member.name,
                            title = askTitle,
                            body = askBody,
                            category = askCategory,
                            partId = askPartId,
                        )
                        if (err == null) {
                            askTitle = ""
                            askBody = ""
                            askPartId = null
                            showAskDialog = false
                            activeTab = 0
                            feedback = "Doubt posted to mentor queue."
                        } else {
                            feedback = err
                        }
                    },
                    enabled = askTitle.isNotBlank() && askBody.isNotBlank(),
                ) { Text("Post Doubt") }
            },
            dismissButton = {
                TextButton(onClick = { showAskDialog = false }) { Text("Cancel") }
            },
        )
    }

    LazyColumn(
        modifier = Modifier.fillMaxSize().padding(horizontal = 16.dp),
        contentPadding = PaddingValues(vertical = 16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        item {
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                Text("Mentor Doubts & Q&A", style = MaterialTheme.typography.titleLarge, color = c.fg)
                Button(onClick = { showAskDialog = true }) {
                    Icon(Icons.Default.Add, contentDescription = null, modifier = Modifier.size(18.dp))
                    Spacer(Modifier.width(4.dp))
                    Text("Ask")
                }
            }
        }

        if (feedback != null) {
            item {
                AurixCard(modifier = Modifier.fillMaxWidth(), accentBar = c.blue) {
                    Text(feedback!!, style = MaterialTheme.typography.bodyMedium, color = c.fg)
                }
            }
        }

        item {
            TabRow(selectedTabIndex = activeTab) {
                Tab(selected = activeTab == 0, onClick = { activeTab = 0 }, text = { Text("Your Doubts") })
                Tab(selected = activeTab == 1, onClick = { activeTab = 1 }, text = { Text("Public Q&A") })
            }
        }

        item {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedTextField(
                    value = searchQuery,
                    onValueChange = { searchQuery = it },
                    placeholder = { Text("Search doubts or part...") },
                    leadingIcon = { Icon(Icons.Default.Search, contentDescription = null) },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth(),
                )
                Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    FilterChip(selected = categoryFilter == "all", onClick = { categoryFilter = "all" }, label = { Text("All") })
                    DOUBT_CATEGORIES.forEach { (id, label) ->
                        FilterChip(selected = categoryFilter == id, onClick = { categoryFilter = id }, label = { Text(label) })
                    }
                }
            }
        }

        if (filtered.isEmpty()) {
            item {
                AurixCard(modifier = Modifier.fillMaxWidth()) {
                    Text(
                        if (activeTab == 0) "No doubts posted yet. Tap Ask to message mentors." else "No public Q&A entries match this filter.",
                        style = MaterialTheme.typography.bodyMedium,
                        color = c.muted,
                    )
                }
            }
        } else {
            items(filtered, key = { it.id }) { doubt ->
                val isOwner = doubt.authorEmail.equals(member.email, true) || (team != null && doubt.teamId == team.id)
                val partName = doubt.partId?.let { repo.content.partNames[it] ?: it }
                AurixCard(
                    modifier = Modifier.fillMaxWidth(),
                    accentBar = if (doubt.resolved) c.green else null,
                ) {
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                        Row(horizontalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.weight(1f)) {
                            AurixBadge(doubt.category.uppercase(), BadgeTone.PURPLE)
                            if (partName != null) AurixBadge(partName, BadgeTone.BLUE)
                            if (doubt.isPublic) AurixBadge("Public Q&A", BadgeTone.GREEN)
                        }
                        AurixBadge(if (doubt.resolved) "SOLVED" else "OPEN", if (doubt.resolved) BadgeTone.GREEN else BadgeTone.YELLOW)
                    }
                    Spacer(Modifier.height(8.dp))
                    Text(doubt.title, style = MaterialTheme.typography.titleMedium, color = c.fg)
                    Spacer(Modifier.height(4.dp))
                    Text(doubt.body, style = MaterialTheme.typography.bodyMedium, color = c.fg)
                    Spacer(Modifier.height(4.dp))
                    Text("${doubt.authorName.ifBlank { doubt.authorEmail }} · ${doubt.teamName}", style = MaterialTheme.typography.labelMedium, color = c.muted)

                    if (doubt.replies.isNotEmpty()) {
                        Spacer(Modifier.height(10.dp))
                        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                            doubt.replies.forEach { rep ->
                                val isMentor = rep.side == "host"
                                Surface(
                                    color = if (isMentor) c.blue.copy(alpha = 0.12f) else c.paper3,
                                    shape = RoundedCornerShape(8.dp),
                                    border = BorderStroke(1.dp, if (isMentor) c.blue.copy(alpha = 0.35f) else c.line),
                                ) {
                                    Column(Modifier.fillMaxWidth().padding(9.dp)) {
                                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                            Text(
                                                "${rep.byName.ifBlank { rep.by }} (${if (isMentor) "Mentor" else "Team"})",
                                                style = MaterialTheme.typography.labelMedium,
                                                color = if (isMentor) c.blueText else c.fg,
                                            )
                                            Text(rep.atIso.take(16).replace('T', ' '), style = MaterialTheme.typography.labelMedium, color = c.muted)
                                        }
                                        Spacer(Modifier.height(2.dp))
                                        Text(rep.text, style = MaterialTheme.typography.bodyMedium, color = c.fg)
                                    }
                                }
                            }
                        }
                    }

                    if (isOwner) {
                        Spacer(Modifier.height(10.dp))
                        val draft = replyDrafts[doubt.id].orEmpty()
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                            OutlinedTextField(
                                value = draft,
                                onValueChange = { replyDrafts[doubt.id] = it },
                                placeholder = { Text("Add follow-up reply...") },
                                singleLine = true,
                                modifier = Modifier.weight(1f),
                            )
                            IconButton(
                                onClick = {
                                    if (draft.isNotBlank()) {
                                        repo.appendDoubtReply(doubt.id, member.email, member.name, "member", draft.trim())
                                        replyDrafts[doubt.id] = ""
                                    }
                                },
                                enabled = draft.isNotBlank(),
                            ) {
                                Icon(Icons.AutoMirrored.Filled.Send, contentDescription = "Send Reply", tint = c.blueText)
                            }
                        }
                        Spacer(Modifier.height(6.dp))
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.End) {
                            OutlinedButton(onClick = { repo.setDoubtResolved(doubt.id, !doubt.resolved) }) {
                                Icon(if (doubt.resolved) Icons.Default.Replay else Icons.Default.CheckCircle, contentDescription = null, modifier = Modifier.size(16.dp))
                                Spacer(Modifier.width(6.dp))
                                Text(if (doubt.resolved) "Reopen" else "This Solved It")
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
fun ProgressAndLeaderboardScreen(
    repo: AurixRepository,
    team: TeamRecord?,
    eventState: EventState,
) {
    val c = LocalAurixColors.current
    var tab by remember { mutableIntStateOf(0) } // 0=Attendance, 1=Badges, 2=Leaderboard
    val sessionEmail by repo.sessionEmail.collectAsState()

    val currentMember = remember(sessionEmail, eventState.members) {
        eventState.members.firstOrNull { it.email.equals(sessionEmail, true) } ?: eventState.members.firstOrNull()
    }
    val myRecords = remember(eventState.attendance, currentMember?.email) {
        if (currentMember == null) emptyList()
        else eventState.attendance.filter { it.email.equals(currentMember.email, true) }
    }
    val summary = remember(myRecords) { AttendanceEngine.summarize(myRecords) }
    val streak = remember(myRecords) { AttendanceEngine.longestStreak(myRecords) }
    val attendancePct = summary.percent ?: 0

    val badges = remember(eventState, currentMember?.email, team?.id) {
        if (currentMember == null) emptyList()
        else BadgesEngine.evaluate(currentMember, team, eventState, repo.content)
    }

    val rankedTeams = remember(eventState.teams, eventState.scores) {
        eventState.teams.map { t ->
            val score = eventState.scores.firstOrNull { it.teamId == t.id }
            val total = score?.overallTotal(repo.content.rubric) ?: 0.0
            Triple(t, score, total)
        }.sortedByDescending { it.third }
    }

    LazyColumn(
        modifier = Modifier.fillMaxSize().padding(horizontal = 16.dp),
        contentPadding = PaddingValues(vertical = 16.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        item {
            TabRow(selectedTabIndex = tab) {
                Tab(selected = tab == 0, onClick = { tab = 0 }, text = { Text("Attendance") })
                Tab(selected = tab == 1, onClick = { tab = 1 }, text = { Text("Badges (${badges.count { it.earned }})") })
                Tab(selected = tab == 2, onClick = { tab = 2 }, text = { Text("Leaderboard") })
            }
        }

        if (tab == 0) {
            item {
                AurixCard(modifier = Modifier.fillMaxWidth()) {
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(16.dp)) {
                        Box(modifier = Modifier.size(92.dp), contentAlignment = Alignment.Center) {
                            Canvas(Modifier.fillMaxSize()) {
                                val stroke = 10.dp.toPx()
                                drawArc(
                                    color = c.line,
                                    startAngle = -90f,
                                    sweepAngle = 360f,
                                    useCenter = false,
                                    topLeft = Offset(stroke / 2f, stroke / 2f),
                                    size = Size(size.width - stroke, size.height - stroke),
                                    style = Stroke(stroke, cap = StrokeCap.Round),
                                )
                                drawArc(
                                    color = if (attendancePct >= 75) c.green else c.yellow,
                                    startAngle = -90f,
                                    sweepAngle = (attendancePct / 100f) * 360f,
                                    useCenter = false,
                                    topLeft = Offset(stroke / 2f, stroke / 2f),
                                    size = Size(size.width - stroke, size.height - stroke),
                                    style = Stroke(stroke, cap = StrokeCap.Round),
                                )
                            }
                            Text(if (summary.percent != null) "$attendancePct%" else "—", style = MaterialTheme.typography.titleLarge, color = c.fg)
                        }
                        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                            Text("Session Attendance", style = MaterialTheme.typography.titleMedium, color = c.fg)
                            Text("Best Streak: $streak session(s)", style = MaterialTheme.typography.bodyMedium, color = c.blueText)
                            Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                AurixBadge("P ${summary.present}", BadgeTone.GREEN)
                                AurixBadge("L ${summary.late}", BadgeTone.YELLOW)
                                AurixBadge("A ${summary.absent}", BadgeTone.RED)
                                AurixBadge("E ${summary.excused}", BadgeTone.PURPLE)
                            }
                        }
                    }
                }
            }

            items(repo.content.sessions, key = { it.n }) { sdef ->
                val rec = myRecords.firstOrNull { it.session == sdef.n }
                val (tone, label) = when (rec?.status) {
                    AttendanceStatus.PRESENT -> BadgeTone.GREEN to "Present"
                    AttendanceStatus.LATE -> BadgeTone.YELLOW to "Late"
                    AttendanceStatus.ABSENT -> BadgeTone.RED to "Absent"
                    AttendanceStatus.EXCUSED -> BadgeTone.PURPLE to "Excused"
                    null -> BadgeTone.NEUTRAL to "Unmarked"
                }
                AurixCard(modifier = Modifier.fillMaxWidth()) {
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Text("Session ${sdef.n} · ${sdef.title}", style = MaterialTheme.typography.titleMedium, color = c.fg)
                            Text(
                                if (rec != null) "Marked by ${rec.markedByName.ifBlank { rec.markedBy }} · ${rec.markedAtIso.take(10)}"
                                else "Week ${sdef.week} (${sdef.kind}) · Not recorded yet",
                                style = MaterialTheme.typography.labelMedium,
                                color = c.muted,
                            )
                        }
                        AurixBadge(label, tone)
                    }
                }
            }
        } else if (tab == 1) {
            if (badges.isEmpty()) {
                item {
                    AurixCard(modifier = Modifier.fillMaxWidth()) {
                        Text("Sign in as a participant to evaluate milestone & craft badges.", style = MaterialTheme.typography.bodyMedium, color = c.muted)
                    }
                }
            } else {
                items(badges, key = { it.def.id }) { earnedRec ->
                    AurixCard(
                        modifier = Modifier.fillMaxWidth(),
                        accentBar = if (earnedRec.earned) c.green else null,
                    ) {
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.weight(1f)) {
                                Icon(
                                    if (earnedRec.earned) Icons.Default.Verified else Icons.Default.Lock,
                                    contentDescription = null,
                                    tint = if (earnedRec.earned) c.greenText else c.muted,
                                )
                                Column {
                                    Text(earnedRec.def.name, style = MaterialTheme.typography.titleMedium, color = c.fg)
                                    Text(earnedRec.def.how, style = MaterialTheme.typography.bodyMedium, color = c.muted)
                                }
                            }
                            AurixBadge(
                                if (earnedRec.earned) "EARNED" else "LOCKED",
                                if (earnedRec.earned) BadgeTone.GREEN else BadgeTone.NEUTRAL,
                            )
                        }
                    }
                }
            }
        } else {
            item {
                AurixCard(modifier = Modifier.fillMaxWidth()) {
                    Text("/100 Workshop Rubric Leaderboard", style = MaterialTheme.typography.titleMedium, color = c.fg)
                    Text("Team Work /80 (M1 + M2 + M3 + Proto + Docs) + Viva avg /20.", style = MaterialTheme.typography.bodyMedium, color = c.muted)
                }
            }
            if (!eventState.showLeaderboard && team != null) {
                item {
                    AurixCard(modifier = Modifier.fillMaxWidth(), accentBar = c.yellow) {
                        Text("Public leaderboard is currently hidden by organisers.", style = MaterialTheme.typography.bodyMedium, color = c.muted)
                    }
                }
            } else {
                items(rankedTeams.withIndex().toList(), key = { it.value.first.id }) { (idx, entry) ->
                    val (t, score, total100) = entry
                    val isOurs = t.id == team?.id
                    AurixCard(
                        modifier = Modifier.fillMaxWidth(),
                        accentBar = if (isOurs) c.blue else null,
                    ) {
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.weight(1f)) {
                                AurixBadge(
                                    "#${idx + 1}",
                                    when (idx) {
                                        0 -> BadgeTone.YELLOW
                                        1 -> BadgeTone.BLUE
                                        2 -> BadgeTone.PURPLE
                                        else -> BadgeTone.NEUTRAL
                                    },
                                )
                                Column {
                                    Text(t.name + if (isOurs) " (You)" else "", style = MaterialTheme.typography.titleMedium, color = c.fg)
                                    Text(repo.findTrack(t.trackId)?.name ?: "No Track", style = MaterialTheme.typography.labelMedium, color = c.muted)
                                }
                            }
                            Text("${total100.roundToInt()} / 100", style = MaterialTheme.typography.titleMedium, color = c.blueText)
                        }
                        Spacer(Modifier.height(8.dp))
                        LinearProgressIndicator(
                            progress = { (total100 / 100.0).toFloat().coerceIn(0f, 1f) },
                            modifier = Modifier.fillMaxWidth().height(6.dp).clip(RoundedCornerShape(3.dp)),
                        )
                        if (score != null) {
                            Spacer(Modifier.height(6.dp))
                            val t80 = score.teamTotal(repo.content.rubric)
                            val vAvg = score.vivaAverage()?.let { "%.1f".format(it) } ?: "—"
                            Text("Team $t80/80 · Viva avg $vAvg/20", style = MaterialTheme.typography.labelMedium, color = c.muted)
                            if (isOurs && score.comment.isNotBlank()) {
                                Text("Judge note: ${score.comment}", style = MaterialTheme.typography.bodyMedium, color = c.fg)
                            }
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
    identity: ActiveIdentity,
    darkTheme: Boolean,
    onNavigate: (String) -> Unit,
) {
    val c = LocalAurixColors.current
    val initialName = when (identity) {
        is ActiveIdentity.Member -> identity.member.name
        is ActiveIdentity.Host -> identity.host.name
        else -> ""
    }
    val email = when (identity) {
        is ActiveIdentity.Member -> identity.member.email
        is ActiveIdentity.Host -> identity.host.email
        else -> ""
    }
    val memberTeam = (identity as? ActiveIdentity.Member)?.team
    val initialBranch = (identity as? ActiveIdentity.Member)?.member?.branch.orEmpty()
    val initialReg = (identity as? ActiveIdentity.Member)?.member?.regNo.orEmpty()
    val initialRole = if (identity is ActiveIdentity.Member) memberTeam?.roles?.get(email).orEmpty() else ""

    var nameDraft by remember(email, initialName) { mutableStateOf(initialName) }
    var branchDraft by remember(email, initialBranch) { mutableStateOf(initialBranch) }
    var regDraft by remember(email, initialReg) { mutableStateOf(initialReg) }
    var roleDraft by remember(email, initialRole) { mutableStateOf(initialRole) }

    val savedGeminiKey by repo.geminiKey.collectAsState()
    var geminiDraft by remember(savedGeminiKey) { mutableStateOf(savedGeminiKey) }
    var showGeminiKey by remember { mutableStateOf(false) }
    var statusBanner by remember { mutableStateOf<String?>(null) }

    var showDeleteDialog by remember { mutableStateOf(false) }
    var deleteTyped by remember { mutableStateOf("") }
    var expandedLegalId by remember { mutableStateOf<String?>(null) }

    if (showDeleteDialog) {
        AlertDialog(
            onDismissRequest = { showDeleteDialog = false; deleteTyped = "" },
            title = { Text("Delete Account Permanently?") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("This removes your participant profile, attendance records, and signs you out. Type DELETE to confirm.")
                    OutlinedTextField(
                        value = deleteTyped,
                        onValueChange = { deleteTyped = it },
                        placeholder = { Text("DELETE") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth(),
                    )
                }
            },
            confirmButton = {
                Button(
                    onClick = {
                        repo.deleteMyAccount(email)
                        showDeleteDialog = false
                        deleteTyped = ""
                    },
                    enabled = deleteTyped.trim() == "DELETE",
                    colors = ButtonDefaults.buttonColors(containerColor = c.red),
                ) { Text("Delete Account") }
            },
            dismissButton = {
                TextButton(onClick = { showDeleteDialog = false; deleteTyped = "" }) { Text("Cancel") }
            },
        )
    }

    LazyColumn(
        modifier = Modifier.fillMaxSize().padding(horizontal = 16.dp),
        contentPadding = PaddingValues(vertical = 16.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        if (statusBanner != null) {
            item {
                AurixCard(modifier = Modifier.fillMaxWidth(), accentBar = c.green) {
                    Text(statusBanner!!, style = MaterialTheme.typography.bodyMedium, color = c.fg)
                }
            }
        }

        item {
            AurixCard(modifier = Modifier.fillMaxWidth()) {
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                    Column {
                        Text("ACCOUNT PROFILE", style = MaterialTheme.typography.labelMedium, color = c.blueText)
                        Text(email, style = MaterialTheme.typography.titleMedium, color = c.fg)
                    }
                    AurixBadge(
                        if (identity is ActiveIdentity.Host) "Host · ${identity.host.level.label}" else "Member",
                        BadgeTone.BLUE,
                    )
                }
                Spacer(Modifier.height(10.dp))
                OutlinedTextField(
                    value = nameDraft,
                    onValueChange = { nameDraft = it },
                    label = { Text("Display Name") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth(),
                )
                if (identity is ActiveIdentity.Member) {
                    Spacer(Modifier.height(8.dp))
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedTextField(
                            value = branchDraft,
                            onValueChange = { branchDraft = it },
                            label = { Text("Branch / Section") },
                            singleLine = true,
                            modifier = Modifier.weight(1f),
                        )
                        OutlinedTextField(
                            value = regDraft,
                            onValueChange = { regDraft = it },
                            label = { Text("Reg / Roll No") },
                            singleLine = true,
                            modifier = Modifier.weight(1f),
                        )
                    }
                    Spacer(Modifier.height(8.dp))
                    OutlinedTextField(
                        value = roleDraft,
                        onValueChange = { roleDraft = it },
                        label = { Text("Team Role") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth(),
                    )
                }
                Spacer(Modifier.height(10.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Button(
                        onClick = {
                            if (identity is ActiveIdentity.Member) {
                                repo.updateMemberProfile(
                                    email = email,
                                    name = nameDraft,
                                    regNo = regDraft,
                                    branch = branchDraft,
                                    teamRole = roleDraft.takeIf { it.isNotBlank() },
                                    teamName = null,
                                )
                            } else if (identity is ActiveIdentity.Host) {
                                repo.updateHostProfile(email, nameDraft)
                            }
                            statusBanner = "Profile saved across all screens."
                        },
                        enabled = nameDraft.isNotBlank(),
                    ) { Text("Save Profile") }
                    OutlinedButton(onClick = { repo.signOut() }) {
                        Icon(Icons.AutoMirrored.Filled.Logout, contentDescription = null, modifier = Modifier.size(16.dp))
                        Spacer(Modifier.width(6.dp))
                        Text("Sign Out")
                    }
                }
            }
        }

        item {
            AurixCard(modifier = Modifier.fillMaxWidth()) {
                Text("App & AI Settings", style = MaterialTheme.typography.titleMedium, color = c.fg)
                Spacer(Modifier.height(8.dp))
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) {
                        Text("Dark Obsidian Theme", style = MaterialTheme.typography.bodyMedium, color = c.fg)
                        Text("Switch between precision light mode and studio dark mode", style = MaterialTheme.typography.labelMedium, color = c.muted)
                    }
                    Switch(checked = darkTheme, onCheckedChange = { if (it != darkTheme) repo.toggleTheme() })
                }
                Spacer(Modifier.height(10.dp))
                OutlinedTextField(
                    value = geminiDraft,
                    onValueChange = { geminiDraft = it },
                    label = { Text("Gemini Vision API Key (Optional)") },
                    visualTransformation = if (showGeminiKey) VisualTransformation.None else PasswordVisualTransformation(),
                    trailingIcon = {
                        IconButton(onClick = { showGeminiKey = !showGeminiKey }) {
                            Icon(if (showGeminiKey) Icons.Default.VisibilityOff else Icons.Default.Visibility, contentDescription = null)
                        }
                    },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth(),
                )
                Spacer(Modifier.height(8.dp))
                Button(onClick = {
                    repo.setGeminiKey(geminiDraft)
                    statusBanner = "Gemini API key saved securely on device."
                }) { Text("Save Gemini Key") }
            }
        }

        item {
            AurixCard(modifier = Modifier.fillMaxWidth()) {
                Text("Guides & Programme", style = MaterialTheme.typography.titleMedium, color = c.fg)
                Spacer(Modifier.height(8.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedButton(onClick = { onNavigate("about") }, modifier = Modifier.weight(1f)) {
                        Icon(Icons.Default.MenuBook, contentDescription = null, modifier = Modifier.size(16.dp))
                        Spacer(Modifier.width(6.dp))
                        Text("Programme Guide")
                    }
                    OutlinedButton(onClick = { onNavigate("sih27") }, modifier = Modifier.weight(1f)) {
                        Icon(Icons.Default.RocketLaunch, contentDescription = null, modifier = Modifier.size(16.dp))
                        Spacer(Modifier.width(6.dp))
                        Text("SIH'27 Plan")
                    }
                }
            }
        }

        item {
            AurixCard(modifier = Modifier.fillMaxWidth()) {
                Text("Legal, Privacy & Lab Rules", style = MaterialTheme.typography.titleMedium, color = c.fg)
                Spacer(Modifier.height(4.dp))
                Text("Updated ${repo.content.legal.updated} · Retention ${repo.content.legal.retention}", style = MaterialTheme.typography.labelMedium, color = c.muted)
                Spacer(Modifier.height(8.dp))
                val legalDocs = repo.content.legal.sections
                if (legalDocs.isEmpty()) {
                    Text("AURIX stores your local progress and only transmits photos when Gemini Vision scan is requested.", style = MaterialTheme.typography.bodyMedium, color = c.muted)
                } else {
                    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        legalDocs.forEach { sec ->
                            val key = "${sec.doc}:${sec.title}"
                            val expanded = expandedLegalId == key
                            Column(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clip(RoundedCornerShape(8.dp))
                                    .background(c.paper3)
                                    .clickable { expandedLegalId = if (expanded) null else key }
                                    .padding(10.dp),
                            ) {
                                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                    Text("${sec.doc.uppercase()} · ${sec.title}", style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.SemiBold, color = c.fg, modifier = Modifier.weight(1f))
                                    Icon(if (expanded) Icons.Default.ExpandLess else Icons.Default.ExpandMore, contentDescription = null, tint = c.muted)
                                }
                                if (expanded) {
                                    Spacer(Modifier.height(6.dp))
                                    Text(sec.body, style = MaterialTheme.typography.bodyMedium, color = c.muted)
                                }
                            }
                        }
                    }
                }
            }
        }

        if (identity is ActiveIdentity.Member) {
            item {
                AurixCard(modifier = Modifier.fillMaxWidth(), accentBar = c.red) {
                    Text("Danger Zone", style = MaterialTheme.typography.titleMedium, color = c.redText)
                    Spacer(Modifier.height(4.dp))
                    Text("Permanently removes your participant profile from this workshop roster.", style = MaterialTheme.typography.bodyMedium, color = c.muted)
                    Spacer(Modifier.height(10.dp))
                    OutlinedButton(
                        onClick = { showDeleteDialog = true },
                        border = BorderStroke(1.dp, c.red),
                    ) {
                        Text("Delete My Account", color = c.redText)
                    }
                }
            }
        }
    }
}

@Composable
fun ProgrammeGuideScreen(repo: AurixRepository, onNavigate: (String) -> Unit = {}) {
    val c = LocalAurixColors.current
    val rubric = repo.content.rubric
    LazyColumn(
        modifier = Modifier.fillMaxSize().padding(horizontal = 16.dp),
        contentPadding = PaddingValues(vertical = 16.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        item {
            AurixCard(modifier = Modifier.fillMaxWidth(), accentBar = c.blue) {
                Text("AURIX WORKSHOP PROGRAMME GUIDE", style = MaterialTheme.typography.labelMedium, color = c.blueText)
                Spacer(Modifier.height(4.dp))
                Text("Build Real Hardware. Measure First.", style = MaterialTheme.typography.headlineMedium, color = c.fg)
                Spacer(Modifier.height(6.dp))
                Text(
                    "GDGoC ITER IoT Hardware Track · ${rubric.total}-point evaluation rubric combining milestone hardware checkpoints, calibration logs, and live viva defense.",
                    style = MaterialTheme.typography.bodyMedium,
                    color = c.muted,
                )
            }
        }

        item {
            AurixCard(modifier = Modifier.fillMaxWidth()) {
                Text("/${rubric.total} Scoring Rubric Breakdown", style = MaterialTheme.typography.titleMedium, color = c.fg)
                Spacer(Modifier.height(8.dp))
                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    rubric.team.forEach { item ->
                        Row(
                            modifier = Modifier.fillMaxWidth().clip(RoundedCornerShape(8.dp)).background(c.paper3).padding(10.dp),
                            horizontalArrangement = Arrangement.SpaceBetween,
                        ) {
                            Column(Modifier.weight(1f)) {
                                Text(item.label, style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.SemiBold, color = c.fg)
                                Text(item.note, style = MaterialTheme.typography.labelMedium, color = c.muted)
                            }
                            Text("${item.max} pts", style = MaterialTheme.typography.labelMedium, color = c.blueText)
                        }
                    }
                    Row(
                        modifier = Modifier.fillMaxWidth().clip(RoundedCornerShape(8.dp)).background(c.paper3).padding(10.dp),
                        horizontalArrangement = Arrangement.SpaceBetween,
                    ) {
                        Column(Modifier.weight(1f)) {
                            Text(rubric.viva.label, style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.SemiBold, color = c.fg)
                            Text(rubric.viva.note, style = MaterialTheme.typography.labelMedium, color = c.muted)
                        }
                        Text("${rubric.viva.max} pts", style = MaterialTheme.typography.labelMedium, color = c.purpleText)
                    }
                }
            }
        }

        if (repo.content.roles.isNotEmpty()) {
            item {
                AurixCard(modifier = Modifier.fillMaxWidth()) {
                    Text("Recommended Team Roles", style = MaterialTheme.typography.titleMedium, color = c.fg)
                    Spacer(Modifier.height(8.dp))
                    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        repo.content.roles.forEach { r ->
                            Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(8.dp)).background(c.paper3).padding(10.dp)) {
                                Text(r.name, style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.SemiBold, color = c.fg)
                                Text(r.does, style = MaterialTheme.typography.bodyMedium, color = c.muted)
                            }
                        }
                    }
                }
            }
        }

        if (repo.content.globalRules.isNotEmpty()) {
            item {
                AurixCard(modifier = Modifier.fillMaxWidth()) {
                    Text("Core Workshop Rules", style = MaterialTheme.typography.titleMedium, color = c.fg)
                    Spacer(Modifier.height(8.dp))
                    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        repo.content.globalRules.forEach { rule ->
                            Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(8.dp)).background(c.paper3).padding(10.dp)) {
                                Text(rule.title, style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.SemiBold, color = c.fg)
                                Text(rule.text, style = MaterialTheme.typography.bodyMedium, color = c.muted)
                            }
                        }
                    }
                    Spacer(Modifier.height(10.dp))
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Button(onClick = { onNavigate("bench") }) { Text("Open 3D Bench") }
                        OutlinedButton(onClick = { onNavigate("sih27") }) { Text("View SIH'27 Plan") }
                    }
                }
            }
        }
    }
}
