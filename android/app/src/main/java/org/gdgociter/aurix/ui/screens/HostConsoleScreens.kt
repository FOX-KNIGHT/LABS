package org.gdgociter.aurix.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.Send
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import org.gdgociter.aurix.data.*
import org.gdgociter.aurix.model.*
import org.gdgociter.aurix.ui.theme.AurixBadge
import org.gdgociter.aurix.ui.theme.AurixCard
import org.gdgociter.aurix.ui.theme.BadgeTone
import org.gdgociter.aurix.ui.theme.LocalAurixColors

private val HOST_MODULES = listOf(
    "overview" to "Overview",
    "desk" to "Desk & Stock",
    "attend" to "Attend",
    "subs" to "Subs",
    "doubts" to "Doubts",
    "score" to "Score",
    "teams" to "Teams & Roster",
    "tracks" to "Tracks",
    "notices" to "Notices",
    "hosts" to "Hosts & Codes",
    "settings" to "Settings",
    "reports" to "Reports",
    "activity" to "Activity",
)

@Composable
fun HostConsoleScreen(
    repo: AurixRepository,
    host: HostRecord,
    eventState: EventState,
    onNavigate: (String) -> Unit,
) {
    val c = LocalAurixColors.current
    var activeModule by remember { mutableStateOf("overview") }
    var feedbackBanner by remember { mutableStateOf<String?>(null) }

    Column(modifier = Modifier.fillMaxSize()) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .background(c.paper2)
                .padding(top = 10.dp, bottom = 8.dp),
        ) {
            Row(
                modifier = Modifier.fillMaxWidth().padding(horizontal = 16.dp),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Column {
                    Text("ORGANISER CONSOLE", style = MaterialTheme.typography.labelMedium, color = c.blueText)
                    Text("${host.name.ifBlank { host.email }} · ${host.level.label}", style = MaterialTheme.typography.titleMedium, color = c.fg)
                }
                if (eventState.eventPaused) {
                    AurixBadge("EVENT PAUSED", BadgeTone.YELLOW)
                } else {
                    AurixBadge("${eventState.teams.size} Teams", BadgeTone.GREEN)
                }
            }
            Spacer(Modifier.height(8.dp))
            Row(
                modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()).padding(horizontal = 16.dp),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                HOST_MODULES.forEach { (id, title) ->
                    FilterChip(
                        selected = activeModule == id,
                        onClick = { activeModule = id },
                        label = { Text(title) },
                    )
                }
            }
            if (feedbackBanner != null) {
                Spacer(Modifier.height(6.dp))
                Surface(
                    modifier = Modifier.fillMaxWidth().padding(horizontal = 16.dp),
                    color = c.blue.copy(alpha = 0.14f),
                    shape = RoundedCornerShape(10.dp),
                ) {
                    Row(
                        modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Text(feedbackBanner!!, modifier = Modifier.weight(1f), style = MaterialTheme.typography.bodyMedium, color = c.fg)
                        TextButton(onClick = { feedbackBanner = null }) { Text("OK") }
                    }
                }
            }
        }

        Box(modifier = Modifier.weight(1f).fillMaxWidth()) {
            when (activeModule) {
                "overview" -> HostOverviewTab(repo, eventState, onSelectModule = { activeModule = it }, onNavigate = onNavigate)
                "desk" -> HostDeskAndStockTab(repo, host, eventState) { feedbackBanner = it }
                "attend" -> HostAttendanceTab(repo, host, eventState) { feedbackBanner = it }
                "subs" -> HostSubmissionsTab(repo, eventState) { feedbackBanner = it }
                "doubts" -> HostDoubtsTab(repo, host, eventState) { feedbackBanner = it }
                "score" -> HostScoreTab(repo, eventState) { feedbackBanner = it }
                "teams" -> HostTeamsAndRosterTab(repo, host, eventState) { feedbackBanner = it }
                "tracks" -> HostTracksTab(repo, eventState) { feedbackBanner = it }
                "notices" -> HostNoticesTab(repo, host, eventState) { feedbackBanner = it }
                "hosts" -> HostAccessAndCodesTab(repo, host, eventState) { feedbackBanner = it }
                else -> HostSettingsAndActivityTab(repo, eventState, mode = activeModule) { feedbackBanner = it }
            }
        }
    }
}

@Composable
private fun HostOverviewTab(
    repo: AurixRepository,
    eventState: EventState,
    onSelectModule: (String) -> Unit,
    onNavigate: (String) -> Unit,
) {
    val c = LocalAurixColors.current
    val pendingSubs = eventState.submissions.count { it.status == "pending" }
    val openDoubts = eventState.doubts.count { !it.resolved }
    val unplacedCount = eventState.members.count { it.teamId.isNullOrBlank() }
    val pendingSwaps = eventState.swaps.count { it.status == "pending" }
    val lowStockParts = repo.content.parts.count { repo.availableStock(it.id) <= 2 }

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        item {
            val kpis = listOf(
                Triple("Teams", "${eventState.teams.size}", "teams"),
                Triple("Participants", "${eventState.members.size} ($unplacedCount unplaced)", "teams"),
                Triple("Pending Subs", "$pendingSubs", "subs"),
                Triple("Open Doubts", "$openDoubts", "doubts"),
                Triple("Pending Swaps", "$pendingSwaps", "teams"),
                Triple("Low Stock Parts", "$lowStockParts", "desk"),
            )
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                kpis.chunked(2).forEach { pair ->
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        pair.forEach { (title, value, mod) ->
                            AurixCard(modifier = Modifier.weight(1f).clickable { onSelectModule(mod) }) {
                                Text(title, style = MaterialTheme.typography.labelMedium, color = c.muted)
                                Spacer(Modifier.height(4.dp))
                                Text(value, style = MaterialTheme.typography.titleLarge, color = c.blueText)
                            }
                        }
                    }
                }
            }
        }

        item {
            AurixCard(modifier = Modifier.fillMaxWidth()) {
                Text("Quick Hardware & Guide Jump", style = MaterialTheme.typography.titleMedium, color = c.fg)
                Spacer(Modifier.height(8.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedButton(onClick = { onNavigate("workzone") }, modifier = Modifier.weight(1f)) { Text("Workzone") }
                    OutlinedButton(onClick = { onNavigate("bench") }, modifier = Modifier.weight(1f)) { Text("3D Bench") }
                    OutlinedButton(onClick = { onNavigate("sih27") }, modifier = Modifier.weight(1f)) { Text("SIH'27") }
                }
            }
        }

        item {
            AurixCard(modifier = Modifier.fillMaxWidth()) {
                Text("All 13 Console Tools", style = MaterialTheme.typography.titleMedium, color = c.fg)
                Spacer(Modifier.height(8.dp))
                HOST_MODULES.drop(1).chunked(2).forEach { pair ->
                    Row(Modifier.fillMaxWidth().padding(vertical = 3.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        pair.forEach { (id, label) ->
                            OutlinedButton(
                                onClick = { onSelectModule(id) },
                                modifier = Modifier.weight(1f),
                                shape = RoundedCornerShape(10.dp),
                            ) { Text(label, maxLines = 1, overflow = TextOverflow.Ellipsis) }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun HostDeskAndStockTab(
    repo: AurixRepository,
    host: HostRecord,
    eventState: EventState,
    onFeedback: (String) -> Unit,
) {
    val c = LocalAurixColors.current
    var deskSubTab by remember { mutableIntStateOf(0) } // 0=Team Desk, 1=Inventory Stock, 2=Ledger & Write-offs
    var selectedTeamId by remember(eventState.teams) { mutableStateOf(eventState.teams.firstOrNull()?.id.orEmpty()) }
    val selectedTeam = eventState.teams.firstOrNull { it.id == selectedTeamId }
    val kitLines = remember(selectedTeam, eventState.ledger) {
        if (selectedTeam == null) emptyList() else repo.kitLinesForTeam(selectedTeam)
    }
    var returnCondition by remember { mutableStateOf("return") }
    var returnNote by remember { mutableStateOf("") }

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        item {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                FilterChip(selected = deskSubTab == 0, onClick = { deskSubTab = 0 }, label = { Text("Issue & Return") })
                FilterChip(selected = deskSubTab == 1, onClick = { deskSubTab = 1 }, label = { Text("Stock (${repo.content.parts.size})") })
                FilterChip(selected = deskSubTab == 2, onClick = { deskSubTab = 2 }, label = { Text("Ledger & Write-offs") })
            }
        }

        when (deskSubTab) {
            0 -> {
                item {
                    var teamMenu by remember { mutableStateOf(false) }
                    AurixCard(modifier = Modifier.fillMaxWidth()) {
                        Box {
                            OutlinedButton(onClick = { teamMenu = true }, modifier = Modifier.fillMaxWidth()) {
                                Text(selectedTeam?.name ?: "Select Team", modifier = Modifier.weight(1f))
                                Icon(Icons.Default.ArrowDropDown, contentDescription = null)
                            }
                            DropdownMenu(expanded = teamMenu, onDismissRequest = { teamMenu = false }) {
                                eventState.teams.forEach { t ->
                                    DropdownMenuItem(text = { Text("${t.name} (${t.section ?: "A"})") }, onClick = { selectedTeamId = t.id; teamMenu = false })
                                }
                            }
                        }
                        if (selectedTeam != null) {
                            Spacer(Modifier.height(10.dp))
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                Button(
                                    onClick = { onFeedback(repo.issueFullKit(selectedTeam.id, host.name.ifBlank { host.email })) },
                                    modifier = Modifier.weight(1f),
                                ) { Text("Issue Full Kit") }
                                OutlinedButton(
                                    onClick = { onFeedback(repo.returnAllForTeam(selectedTeam.id, host.name.ifBlank { host.email })) },
                                    modifier = Modifier.weight(1f),
                                ) { Text("Return All") }
                            }
                            Spacer(Modifier.height(10.dp))
                            Text("Return Condition", style = MaterialTheme.typography.labelMedium, color = c.muted)
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                listOf("return" to "Good", "damaged" to "Damaged", "lost" to "Lost").forEach { (cond, lbl) ->
                                    FilterChip(selected = returnCondition == cond, onClick = { returnCondition = cond }, label = { Text(lbl) })
                                }
                            }
                            OutlinedTextField(
                                value = returnNote,
                                onValueChange = { returnNote = it },
                                label = { Text("Condition Note (optional)") },
                                singleLine = true,
                                modifier = Modifier.fillMaxWidth(),
                            )
                        }
                    }
                }
                items(kitLines, key = { it.partId }) { line ->
                    AurixCard(modifier = Modifier.fillMaxWidth()) {
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                            Column(Modifier.weight(1f)) {
                                Text(line.name, style = MaterialTheme.typography.titleMedium, color = c.fg)
                                Text("Held ${line.held}/${line.required} · Stock left ${repo.availableStock(line.partId)}", style = MaterialTheme.typography.labelMedium, color = c.muted)
                            }
                            FilledTonalButton(
                                onClick = {
                                    if (selectedTeam != null) {
                                        val err = repo.returnPartWithCondition(
                                            teamId = selectedTeam.id,
                                            partId = line.partId,
                                            qty = 1,
                                            condition = returnCondition,
                                            note = returnNote,
                                            actorName = host.name.ifBlank { host.email },
                                        )
                                        onFeedback(err ?: "Recorded $returnCondition return of 1x ${line.name}.")
                                    }
                                },
                                enabled = selectedTeam != null && line.held > 0,
                            ) { Text("Ret 1") }
                        }
                    }
                }
            }

            1 -> {
                items(repo.content.parts, key = { it.id }) { part ->
                    val avail = repo.availableStock(part.id)
                    val writeOffs = eventState.stockWrittenOff[part.id] ?: 0
                    AurixCard(modifier = Modifier.fillMaxWidth()) {
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                            Column(Modifier.weight(1f)) {
                                Text(part.name, style = MaterialTheme.typography.titleMedium, color = c.fg)
                                Text("${repo.content.categoryLabels[part.category] ?: part.category} · Write-offs: $writeOffs", style = MaterialTheme.typography.labelMedium, color = c.muted)
                            }
                            AurixBadge("$avail left", if (avail <= 2) BadgeTone.RED else BadgeTone.GREEN)
                        }
                    }
                }
            }

            else -> {
                val events = eventState.ledger.take(50)
                if (events.isEmpty()) {
                    item {
                        AurixCard(modifier = Modifier.fillMaxWidth()) {
                            Text("No kit ledger transactions yet.", style = MaterialTheme.typography.bodyMedium, color = c.muted)
                        }
                    }
                } else {
                    items(events, key = { it.id }) { ev ->
                        val partName = repo.content.partNames[ev.partId] ?: ev.partId
                        val isIssue = ev.delta >= 0
                        AurixCard(
                            modifier = Modifier.fillMaxWidth(),
                            accentBar = if (ev.note.contains("damaged", true) || ev.note.contains("lost", true)) c.red else null,
                        ) {
                            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                Text("${if (isIssue) "ISSUED" else "RETURNED"} ${kotlin.math.abs(ev.delta)}x $partName", style = MaterialTheme.typography.titleMedium, color = c.fg)
                                AurixBadge(if (isIssue) "+${ev.delta}" else "${ev.delta}", if (isIssue) BadgeTone.BLUE else BadgeTone.GREEN)
                            }
                            Text("${ev.teamName} · By ${ev.actorName} · ${ev.atIso.take(16).replace('T', ' ')}", style = MaterialTheme.typography.labelMedium, color = c.muted)
                            if (ev.note.isNotBlank()) Text(ev.note, style = MaterialTheme.typography.bodyMedium, color = c.fg)
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun HostAttendanceTab(
    repo: AurixRepository,
    host: HostRecord,
    eventState: EventState,
    onFeedback: (String) -> Unit,
) {
    val c = LocalAurixColors.current
    val maxSess = repo.content.sessions.size.coerceAtLeast(1)
    var session by remember { mutableIntStateOf(1) }
    var onlyUnmarked by remember { mutableStateOf(false) }
    var quickTeamId by remember(eventState.teams) { mutableStateOf(eventState.teams.firstOrNull()?.id.orEmpty()) }
    var search by remember { mutableStateOf("") }
    var lastMarkedInfo by remember { mutableStateOf<Triple<Int, String, AttendanceStatus?>?>(null) }

    val filteredMembers = remember(eventState.members, search) {
        val q = search.trim().lowercase()
        eventState.members.filter {
            q.isBlank() || it.name.lowercase().contains(q) || it.email.lowercase().contains(q) || it.regNo.lowercase().contains(q)
        }
    }

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        item {
            AurixCard(modifier = Modifier.fillMaxWidth()) {
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                    Text("Session $session / $maxSess", style = MaterialTheme.typography.titleMedium, color = c.fg)
                    Row {
                        OutlinedButton(onClick = { if (session > 1) session-- }) { Text("Prev") }
                        Spacer(Modifier.width(6.dp))
                        OutlinedButton(onClick = { if (session < maxSess) session++ }) { Text("Next") }
                    }
                }
                Spacer(Modifier.height(8.dp))
                var teamMenu by remember { mutableStateOf(false) }
                val quickTeamName = eventState.teams.firstOrNull { it.id == quickTeamId }?.name ?: "Select Team"
                Box {
                    OutlinedButton(onClick = { teamMenu = true }, modifier = Modifier.fillMaxWidth()) {
                        Text("Bulk Team: $quickTeamName", modifier = Modifier.weight(1f))
                        Icon(Icons.Default.ArrowDropDown, contentDescription = null)
                    }
                    DropdownMenu(expanded = teamMenu, onDismissRequest = { teamMenu = false }) {
                        eventState.teams.forEach { t ->
                            DropdownMenuItem(text = { Text(t.name) }, onClick = { quickTeamId = t.id; teamMenu = false })
                        }
                    }
                }
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Checkbox(checked = onlyUnmarked, onCheckedChange = { onlyUnmarked = it })
                    Text("Mark only unmarked members", style = MaterialTheme.typography.bodyMedium, color = c.muted)
                }
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    listOf(
                        AttendanceStatus.PRESENT to "P",
                        AttendanceStatus.LATE to "L",
                        AttendanceStatus.ABSENT to "A",
                        AttendanceStatus.EXCUSED to "E",
                    ).forEach { (st, code) ->
                        FilledTonalButton(
                            onClick = {
                                if (quickTeamId.isNotBlank()) {
                                    val count = repo.markTeamAttendanceSession(session, quickTeamId, st, onlyUnmarked, host.email, host.name)
                                    onFeedback("Marked $count member(s) in $quickTeamName S$session -> ${st.label}.")
                                }
                            },
                            modifier = Modifier.weight(1f),
                        ) { Text("Team $code") }
                    }
                }
                if (lastMarkedInfo != null) {
                    Spacer(Modifier.height(6.dp))
                    TextButton(onClick = {
                        val (prevSess, prevEmail, prevStatus) = lastMarkedInfo!!
                        repo.markAttendanceSession(prevSess, prevEmail, prevStatus, host.email, host.name)
                        onFeedback("Reverted $prevEmail in session $prevSess.")
                        lastMarkedInfo = null
                    }) { Text("Undo Last Mark (${lastMarkedInfo!!.second})") }
                }
            }
        }

        item {
            OutlinedTextField(
                value = search,
                onValueChange = { search = it },
                label = { Text("Search name, email or reg no") },
                singleLine = true,
                modifier = Modifier.fillMaxWidth(),
            )
        }

        items(filteredMembers, key = { it.email }) { m ->
            val currentRec = eventState.attendance.firstOrNull { it.session == session && it.email.equals(m.email, true) }
            val teamName = eventState.teams.firstOrNull { it.id == m.teamId }?.name ?: "Unplaced"
            AurixCard(modifier = Modifier.fillMaxWidth()) {
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) {
                        Text(m.name.ifBlank { m.email }, style = MaterialTheme.typography.titleMedium, color = c.fg)
                        Text("$teamName · ${m.regNo.ifBlank { m.email }}", style = MaterialTheme.typography.labelMedium, color = c.muted)
                    }
                    AurixBadge(currentRec?.status?.label ?: "Unmarked", if (currentRec != null) BadgeTone.BLUE else BadgeTone.NEUTRAL)
                }
                Spacer(Modifier.height(8.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    AttendanceStatus.entries.forEach { st ->
                        FilterChip(
                            selected = currentRec?.status == st,
                            onClick = {
                                lastMarkedInfo = Triple(session, m.email, currentRec?.status)
                                repo.markAttendanceSession(session, m.email, st, host.email, host.name)
                            },
                            label = { Text(st.label, maxLines = 1) },
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun HostSubmissionsTab(
    repo: AurixRepository,
    eventState: EventState,
    onFeedback: (String) -> Unit,
) {
    val c = LocalAurixColors.current
    val uriHandler = LocalUriHandler.current
    var statusFilter by remember { mutableStateOf("all") }
    var milestoneFilter by remember { mutableStateOf("all") }
    val feedbackDrafts = remember { mutableStateMapOf<String, String>() }

    val filtered = remember(eventState.submissions, statusFilter, milestoneFilter) {
        eventState.submissions.filter { s ->
            (statusFilter == "all" || s.status == statusFilter) &&
                (milestoneFilter == "all" || s.milestoneId == milestoneFilter)
        }.sortedByDescending { it.updatedAtIso }
    }

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        item {
            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    listOf("all", "pending", "approved", "changes").forEach { st ->
                        FilterChip(selected = statusFilter == st, onClick = { statusFilter = st }, label = { Text(st.uppercase()) })
                    }
                }
                Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    FilterChip(selected = milestoneFilter == "all", onClick = { milestoneFilter = "all" }, label = { Text("All") })
                    repo.content.milestones.forEach { m ->
                        FilterChip(selected = milestoneFilter == m.id, onClick = { milestoneFilter = m.id }, label = { Text(m.code) })
                    }
                }
            }
        }

        items(filtered, key = { it.id }) { sub ->
            val fbDraft = feedbackDrafts.getOrPut(sub.id) { sub.reviewerNote.orEmpty() }
            AurixCard(
                modifier = Modifier.fillMaxWidth(),
                accentBar = when (sub.status) {
                    "approved" -> c.green
                    "changes" -> c.red
                    else -> c.blue
                },
            ) {
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                    Text("${sub.teamName} · ${sub.milestoneId.uppercase()}", style = MaterialTheme.typography.titleMedium, color = c.fg)
                    AurixBadge(sub.status.uppercase(), if (sub.status == "approved") BadgeTone.GREEN else BadgeTone.BLUE)
                }
                Spacer(Modifier.height(4.dp))
                Text("v${sub.version} · ${sub.updatedAtIso.take(16).replace('T', ' ')}", style = MaterialTheme.typography.labelMedium, color = c.muted)
                sub.links.forEach { (key, url) ->
                    Text(
                        "$key: $url",
                        style = MaterialTheme.typography.bodyMedium,
                        color = c.blueText,
                        modifier = Modifier.padding(top = 4.dp).clickable { runCatching { uriHandler.openUri(url) } },
                    )
                }
                if (sub.note.isNotBlank()) {
                    Spacer(Modifier.height(6.dp))
                    Text("Note: ${sub.note}", style = MaterialTheme.typography.bodyMedium, color = c.fg)
                }
                Spacer(Modifier.height(8.dp))
                OutlinedTextField(
                    value = fbDraft,
                    onValueChange = { feedbackDrafts[sub.id] = it },
                    label = { Text("Mentor Feedback") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth(),
                )
                Spacer(Modifier.height(8.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Button(onClick = {
                        repo.reviewSubmission(sub.id, "approved", fbDraft)
                        onFeedback("Approved ${sub.teamName} ${sub.milestoneId.uppercase()}.")
                    }) { Text("Approve") }
                    OutlinedButton(onClick = {
                        repo.reviewSubmission(sub.id, "changes", fbDraft)
                        onFeedback("Requested changes on ${sub.teamName} ${sub.milestoneId.uppercase()}.")
                    }) { Text("Needs Fix") }
                    if (sub.status == "approved") {
                        TextButton(onClick = {
                            repo.reopenSubmission(sub.id)
                            onFeedback("Reopened ${sub.teamName} ${sub.milestoneId.uppercase()}.")
                        }) { Text("Reopen") }
                    }
                }
            }
        }
    }
}

@Composable
private fun HostDoubtsTab(
    repo: AurixRepository,
    host: HostRecord,
    eventState: EventState,
    onFeedback: (String) -> Unit,
) {
    val c = LocalAurixColors.current
    var filter by remember { mutableStateOf("open") }
    val replyDrafts = remember { mutableStateMapOf<String, String>() }

    val filtered = remember(eventState.doubts, filter) {
        eventState.doubts.filter { d ->
            when (filter) {
                "open" -> !d.resolved
                "resolved" -> d.resolved
                "public" -> d.isPublic
                else -> true
            }
        }.sortedByDescending { it.createdAtIso }
    }

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        item {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                listOf("open" to "Open", "resolved" to "Resolved", "public" to "Public Q&A", "all" to "All").forEach { (id, lbl) ->
                    FilterChip(selected = filter == id, onClick = { filter = id }, label = { Text(lbl) })
                }
            }
        }

        items(filtered, key = { it.id }) { d ->
            val draft = replyDrafts[d.id].orEmpty()
            AurixCard(
                modifier = Modifier.fillMaxWidth(),
                accentBar = if (d.resolved) c.green else c.yellow,
            ) {
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                    Text("${d.teamName} · ${d.category.uppercase()}", style = MaterialTheme.typography.labelMedium, color = c.blueText)
                    AurixBadge(if (d.resolved) "RESOLVED" else "OPEN", if (d.resolved) BadgeTone.GREEN else BadgeTone.YELLOW)
                }
                Spacer(Modifier.height(4.dp))
                Text(d.title, style = MaterialTheme.typography.titleMedium, color = c.fg)
                Text(d.body, style = MaterialTheme.typography.bodyMedium, color = c.fg)
                if (d.partId != null) {
                    Text("Part: ${repo.content.partNames[d.partId] ?: d.partId}", style = MaterialTheme.typography.labelMedium, color = c.purpleText)
                }
                d.replies.forEach { rep ->
                    Surface(
                        modifier = Modifier.fillMaxWidth().padding(top = 6.dp),
                        color = c.paper3,
                        shape = RoundedCornerShape(8.dp),
                    ) {
                        Column(Modifier.padding(8.dp)) {
                            Text("${rep.byName.ifBlank { rep.by }} (${rep.side})", style = MaterialTheme.typography.labelMedium, color = c.blueText)
                            Text(rep.text, style = MaterialTheme.typography.bodyMedium, color = c.fg)
                        }
                    }
                }
                Spacer(Modifier.height(8.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                    OutlinedTextField(
                        value = draft,
                        onValueChange = { replyDrafts[d.id] = it },
                        placeholder = { Text("Reply as mentor...") },
                        singleLine = true,
                        modifier = Modifier.weight(1f),
                    )
                    IconButton(
                        onClick = {
                            if (draft.isNotBlank()) {
                                repo.appendDoubtReply(d.id, host.email, host.name.ifBlank { host.email }, "host", draft.trim())
                                replyDrafts[d.id] = ""
                                onFeedback("Reply added to ${d.teamName}.")
                            }
                        },
                        enabled = draft.isNotBlank(),
                    ) {
                        Icon(Icons.AutoMirrored.Filled.Send, contentDescription = "Send Reply", tint = c.blueText)
                    }
                }
                Spacer(Modifier.height(6.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedButton(onClick = {
                        repo.setDoubtResolved(d.id, !d.resolved)
                        onFeedback(if (!d.resolved) "Marked resolved." else "Reopened doubt.")
                    }) { Text(if (d.resolved) "Reopen" else "Resolve") }
                    OutlinedButton(onClick = {
                        val err = repo.setDoubtPublic(d.id, !d.isPublic)
                        onFeedback(err ?: if (!d.isPublic) "Shared to Public Q&A." else "Removed from Public Q&A.")
                    }) { Text(if (d.isPublic) "Make Private" else "Share Publicly") }
                }
            }
        }
    }
}

@Composable
private fun HostScoreTab(
    repo: AurixRepository,
    eventState: EventState,
    onFeedback: (String) -> Unit,
) {
    val c = LocalAurixColors.current
    val rubric = repo.content.rubric
    var selectedTeamId by remember(eventState.teams) { mutableStateOf(eventState.teams.firstOrNull()?.id.orEmpty()) }
    val selectedTeam = eventState.teams.firstOrNull { it.id == selectedTeamId }
    val existing = eventState.scores.firstOrNull { it.teamId == selectedTeamId }
    val roster = remember(selectedTeamId, eventState.members) {
        eventState.members.filter { it.teamId == selectedTeamId }
    }

    val teamMarksMap = remember(existing, selectedTeamId) {
        mutableStateMapOf<String, Int>().apply {
            rubric.team.forEach { item -> this[item.key] = existing?.teamMarks?.get(item.key) ?: 0 }
        }
    }
    val vivaMarksMap = remember(existing, selectedTeamId, roster) {
        mutableStateMapOf<String, Int>().apply {
            roster.forEach { m -> this[m.email] = existing?.vivaMarks?.get(m.email) ?: 0 }
        }
    }
    var comment by remember(existing, selectedTeamId) { mutableStateOf(existing?.comment.orEmpty()) }

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        item {
            var teamMenu by remember { mutableStateOf(false) }
            AurixCard(modifier = Modifier.fillMaxWidth()) {
                Text("Select Team to Grade (/${rubric.total} Rubric)", style = MaterialTheme.typography.titleMedium, color = c.fg)
                Spacer(Modifier.height(8.dp))
                Box {
                    OutlinedButton(onClick = { teamMenu = true }, modifier = Modifier.fillMaxWidth()) {
                        Text(selectedTeam?.name ?: "Select Team", modifier = Modifier.weight(1f))
                        Icon(Icons.Default.ArrowDropDown, contentDescription = null)
                    }
                    DropdownMenu(expanded = teamMenu, onDismissRequest = { teamMenu = false }) {
                        eventState.teams.forEach { t ->
                            DropdownMenuItem(text = { Text("${t.name} (${t.section ?: "A"})") }, onClick = { selectedTeamId = t.id; teamMenu = false })
                        }
                    }
                }
            }
        }

        if (selectedTeam != null) {
            item {
                val teamTotal = rubric.team.sumOf { teamMarksMap[it.key] ?: 0 }
                val vivaAvg = if (vivaMarksMap.isEmpty()) 0.0 else vivaMarksMap.values.sum().toDouble() / vivaMarksMap.size
                val grandTotal = teamTotal + vivaAvg
                AurixCard(modifier = Modifier.fillMaxWidth()) {
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                        Text("Total Score", style = MaterialTheme.typography.titleMedium, color = c.fg)
                        Text("${"%.1f".format(grandTotal)} / ${rubric.total}", style = MaterialTheme.typography.titleMedium, color = c.blueText)
                    }
                    Spacer(Modifier.height(8.dp))
                    rubric.team.forEach { item ->
                        ScoreSliderRow(item.label, teamMarksMap[item.key] ?: 0, item.max) { teamMarksMap[item.key] = it }
                    }
                    HorizontalDivider(modifier = Modifier.padding(vertical = 8.dp), color = c.line)
                    Text("${rubric.viva.label} (/${rubric.viva.max} per member)", style = MaterialTheme.typography.titleMedium, color = c.fg)
                    if (roster.isEmpty()) {
                        Text("No members assigned to grade individual viva.", style = MaterialTheme.typography.bodyMedium, color = c.muted)
                    } else {
                        roster.forEach { m ->
                            ScoreSliderRow(m.name.ifBlank { m.email }, vivaMarksMap[m.email] ?: 0, rubric.viva.max) {
                                vivaMarksMap[m.email] = it
                            }
                        }
                    }
                    Spacer(Modifier.height(8.dp))
                    OutlinedTextField(
                        value = comment,
                        onValueChange = { comment = it },
                        label = { Text("Judge Feedback Comment") },
                        minLines = 2,
                        modifier = Modifier.fillMaxWidth(),
                    )
                    Spacer(Modifier.height(10.dp))
                    Button(
                        onClick = {
                            repo.saveFullTeamScore(
                                teamId = selectedTeam.id,
                                teamName = selectedTeam.name,
                                teamMarks = teamMarksMap.toMap(),
                                vivaMarks = vivaMarksMap.toMap(),
                                comment = comment,
                            )
                            onFeedback("Saved ${"%.1f".format(grandTotal)}/100 for ${selectedTeam.name}.")
                        },
                        modifier = Modifier.fillMaxWidth(),
                    ) { Text("Save Rubric & Viva Score") }
                }
            }
        }
    }
}

@Composable
private fun ScoreSliderRow(label: String, value: Int, max: Int, onChange: (Int) -> Unit) {
    val c = LocalAurixColors.current
    Column(modifier = Modifier.fillMaxWidth().padding(vertical = 2.dp)) {
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
            Text(label, style = MaterialTheme.typography.bodyMedium, color = c.fg)
            Text("$value / $max", style = MaterialTheme.typography.labelMedium, color = c.blueText)
        }
        Slider(
            value = value.toFloat(),
            onValueChange = { onChange(it.toInt().coerceIn(0, max)) },
            valueRange = 0f..max.toFloat(),
            steps = (max - 1).coerceAtLeast(0),
        )
    }
}
