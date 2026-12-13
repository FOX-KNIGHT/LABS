package org.gdgociter.aurix.ui.screens

import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import org.gdgociter.aurix.data.*
import org.gdgociter.aurix.domain.ReportsEngine
import org.gdgociter.aurix.model.*
import org.gdgociter.aurix.ui.theme.AurixBadge
import org.gdgociter.aurix.ui.theme.AurixCard
import org.gdgociter.aurix.ui.theme.BadgeTone
import org.gdgociter.aurix.ui.theme.LocalAurixColors
import org.gdgociter.aurix.ui.theme.shareTextFile

@Composable
fun HostTeamsAndRosterTab(
    repo: AurixRepository,
    host: HostRecord,
    eventState: EventState,
    onFeedback: (String) -> Unit,
) {
    val c = LocalAurixColors.current
    var subTab by remember { mutableIntStateOf(0) } // 0=Teams, 1=People, 2=Swaps, 3=CSV Import
    var newTeamName by remember { mutableStateOf("") }
    var newTeamSection by remember { mutableStateOf("A") }
    var csvDraft by remember {
        mutableStateOf(
            "name,email,regNo,branch,team,section\nAarav Sharma,aarav.s@iter.soa.ac.in,244101,CSE,Signal Nine,A",
        )
    }

    val unplaced = remember(eventState.members) {
        eventState.members.filter { it.teamId.isNullOrBlank() }
    }
    val pendingSwaps = remember(eventState.swaps) {
        eventState.swaps.sortedByDescending { it.createdAtIso }
    }

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        item {
            Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                listOf(
                    0 to "Teams (${eventState.teams.size})",
                    1 to "People (${eventState.members.size})",
                    2 to "Swaps (${pendingSwaps.count { it.status == "pending" }})",
                    3 to "CSV Import",
                ).forEach { (idx, label) ->
                    FilterChip(selected = subTab == idx, onClick = { subTab = idx }, label = { Text(label) })
                }
            }
        }

        when (subTab) {
            0 -> {
                item {
                    AurixCard(modifier = Modifier.fillMaxWidth()) {
                        Text("Create New Team", style = MaterialTheme.typography.titleMedium, color = c.fg)
                        Spacer(Modifier.height(8.dp))
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            OutlinedTextField(
                                value = newTeamName,
                                onValueChange = { newTeamName = it },
                                label = { Text("Team Name") },
                                singleLine = true,
                                modifier = Modifier.weight(1.4f),
                            )
                            OutlinedTextField(
                                value = newTeamSection,
                                onValueChange = { newTeamSection = it },
                                label = { Text("Section") },
                                singleLine = true,
                                modifier = Modifier.weight(1f),
                            )
                        }
                        Spacer(Modifier.height(8.dp))
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            Button(
                                onClick = {
                                    val err = repo.createHostTeam(newTeamName.trim(), newTeamSection.trim())
                                    onFeedback(err ?: "Created team ${newTeamName.trim()}.")
                                    if (err == null) newTeamName = ""
                                },
                                enabled = newTeamName.isNotBlank(),
                            ) { Text("Create Team") }
                            OutlinedButton(
                                onClick = {
                                    val placed = repo.autoAssignUnplaced()
                                    onFeedback("Auto-assigned $placed unplaced participant(s).")
                                },
                                enabled = unplaced.isNotEmpty(),
                            ) { Text("Auto-Assign (${unplaced.size})") }
                        }
                    }
                }
                items(eventState.teams, key = { it.id }) { t ->
                    val roster = eventState.members.filter { it.teamId == t.id }
                    val trackName = t.trackId?.let { tid -> repo.content.tracks.firstOrNull { it.id == tid }?.name } ?: "No Track"
                    AurixCard(modifier = Modifier.fillMaxWidth()) {
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                            Column(Modifier.weight(1f)) {
                                Text(t.name, style = MaterialTheme.typography.titleMedium, color = c.fg)
                                Text("Code ${t.code} · Sec ${t.section ?: "A"} · $trackName", style = MaterialTheme.typography.labelMedium, color = c.muted)
                            }
                            AurixBadge("${roster.size} members", BadgeTone.BLUE)
                        }
                        if (roster.isNotEmpty()) {
                            Spacer(Modifier.height(8.dp))
                            roster.forEach { m ->
                                val roleLabel = t.roles[m.email] ?: "Member"
                                Text("• ${m.name.ifBlank { m.email }} ($roleLabel)", style = MaterialTheme.typography.bodyMedium, color = c.muted)
                            }
                        }
                    }
                }
            }

            1 -> {
                item {
                    AurixCard(modifier = Modifier.fillMaxWidth()) {
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                            Text("Unplaced: ${unplaced.size} / Total ${eventState.members.size}", style = MaterialTheme.typography.titleMedium, color = c.fg)
                            if (unplaced.isNotEmpty()) {
                                Button(onClick = {
                                    val placed = repo.autoAssignUnplaced()
                                    onFeedback("Auto-assigned $placed unplaced member(s).")
                                }) { Text("Auto-Assign") }
                            }
                        }
                    }
                }
                items(eventState.members, key = { it.email }) { m ->
                    var moveOpen by remember { mutableStateOf(false) }
                    val curTeam = eventState.teams.firstOrNull { it.id == m.teamId }
                    AurixCard(modifier = Modifier.fillMaxWidth()) {
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                            Column(Modifier.weight(1f)) {
                                Text(m.name.ifBlank { m.email }, style = MaterialTheme.typography.titleMedium, color = c.fg)
                                Text("${m.email} · ${curTeam?.name ?: "Unplaced"}", style = MaterialTheme.typography.labelMedium, color = c.muted)
                            }
                            Row(horizontalArrangement = Arrangement.spacedBy(4.dp), verticalAlignment = Alignment.CenterVertically) {
                                Box {
                                    OutlinedButton(onClick = { moveOpen = true }) {
                                        Text(curTeam?.name ?: "Assign")
                                        Icon(Icons.Default.ArrowDropDown, contentDescription = null)
                                    }
                                    DropdownMenu(expanded = moveOpen, onDismissRequest = { moveOpen = false }) {
                                        eventState.teams.forEach { target ->
                                            DropdownMenuItem(
                                                text = { Text("${target.name} (${target.section ?: "A"})") },
                                                onClick = {
                                                    moveOpen = false
                                                    val err = repo.moveMemberToTeam(m.email, target.id, m.name)
                                                    onFeedback(err ?: "Moved ${m.name.ifBlank { m.email }} -> ${target.name}.")
                                                },
                                            )
                                        }
                                    }
                                }
                                if (m.teamId.isNullOrBlank()) {
                                    IconButton(onClick = {
                                        repo.deleteUnplacedMember(m.email)
                                        onFeedback("Removed unplaced record ${m.email}.")
                                    }) {
                                        Icon(Icons.Default.Delete, contentDescription = "Delete", tint = c.redText)
                                    }
                                }
                            }
                        }
                    }
                }
            }

            2 -> {
                if (pendingSwaps.isEmpty()) {
                    item {
                        AurixCard(modifier = Modifier.fillMaxWidth()) {
                            Text("No swap or team-move requests yet.", style = MaterialTheme.typography.bodyMedium, color = c.muted)
                        }
                    }
                } else {
                    items(pendingSwaps, key = { it.id }) { req ->
                        var noteDraft by remember(req.id) { mutableStateOf("") }
                        AurixCard(
                            modifier = Modifier.fillMaxWidth(),
                            accentBar = if (req.status == "pending") c.yellow else null,
                        ) {
                            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                Text(req.kind.uppercase(), style = MaterialTheme.typography.labelMedium, color = c.blueText)
                                AurixBadge(
                                    req.status.uppercase(),
                                    when (req.status) {
                                        "approved" -> BadgeTone.GREEN
                                        "rejected" -> BadgeTone.RED
                                        else -> BadgeTone.YELLOW
                                    },
                                )
                            }
                            Spacer(Modifier.height(4.dp))
                            Text("${req.requesterName} (${req.requester})", style = MaterialTheme.typography.titleMedium, color = c.fg)
                            Text(req.reason.ifBlank { "No reason supplied" }, style = MaterialTheme.typography.bodyMedium, color = c.muted)
                            if (req.status == "pending") {
                                Spacer(Modifier.height(8.dp))
                                OutlinedTextField(
                                    value = noteDraft,
                                    onValueChange = { noteDraft = it },
                                    label = { Text("Host Decision Note (optional)") },
                                    singleLine = true,
                                    modifier = Modifier.fillMaxWidth(),
                                )
                                Spacer(Modifier.height(8.dp))
                                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                    Button(onClick = {
                                        val err = repo.decideSwap(req.id, approve = true, note = noteDraft, actorEmail = host.email)
                                        onFeedback(err ?: "Approved request for ${req.requesterName}.")
                                    }) { Text("Approve") }
                                    OutlinedButton(onClick = {
                                        val err = repo.decideSwap(req.id, approve = false, note = noteDraft, actorEmail = host.email)
                                        onFeedback(err ?: "Declined request for ${req.requesterName}.")
                                    }) { Text("Reject", color = c.redText) }
                                }
                            }
                        }
                    }
                }
            }

            else -> {
                item {
                    AurixCard(modifier = Modifier.fillMaxWidth()) {
                        Text("Bulk CSV Roster Import", style = MaterialTheme.typography.titleMedium, color = c.fg)
                        Text("Headers supported: name, email, regNo, branch, team, section", style = MaterialTheme.typography.labelMedium, color = c.muted)
                        Spacer(Modifier.height(8.dp))
                        OutlinedTextField(
                            value = csvDraft,
                            onValueChange = { csvDraft = it },
                            minLines = 6,
                            modifier = Modifier.fillMaxWidth(),
                        )
                        Spacer(Modifier.height(10.dp))
                        Button(
                            onClick = {
                                val (parsedRows, parseErr) = ReportsEngine.parseRosterCsv(csvDraft)
                                if (parseErr != null) {
                                    onFeedback(parseErr)
                                } else {
                                    onFeedback(repo.importRosterRows(parsedRows))
                                }
                            },
                            enabled = csvDraft.isNotBlank(),
                        ) {
                            Icon(Icons.Default.UploadFile, contentDescription = null, modifier = Modifier.size(18.dp))
                            Spacer(Modifier.width(6.dp))
                            Text("Import Roster CSV")
                        }
                    }
                }
            }
        }
    }
}

@Composable
fun HostTracksTab(
    repo: AurixRepository,
    eventState: EventState,
    onFeedback: (String) -> Unit,
) {
    val c = LocalAurixColors.current
    val nextTurnTeamId = remember(eventState) { repo.nextTurnTeamId() }
    val sortedTeams = remember(eventState.teams, eventState.pickOrder) {
        val rankMap = eventState.pickOrder.withIndex().associate { it.value to it.index }
        eventState.teams.sortedBy { rankMap[it.id] ?: Int.MAX_VALUE }
    }

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        item {
            AurixCard(modifier = Modifier.fillMaxWidth()) {
                Text("Track Allocation Mode & Turn Queue", style = MaterialTheme.typography.titleMedium, color = c.fg)
                Spacer(Modifier.height(8.dp))
                Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    listOf("closed", "turns", "open", "locked").forEach { mode ->
                        FilterChip(
                            selected = eventState.trackPickMode == mode,
                            onClick = {
                                repo.setTrackPickMode(mode)
                                onFeedback("Track pick mode set to $mode.")
                            },
                            label = { Text(mode.uppercase()) },
                        )
                    }
                }
                Spacer(Modifier.height(10.dp))
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                    val nextTeam = eventState.teams.firstOrNull { it.id == nextTurnTeamId }
                    val nextPos = if (nextTeam != null) eventState.pickOrder.indexOf(nextTeam.id) + 1 else 0
                    Text(
                        if (nextTeam != null) "Next Pick Turn: #$nextPos ${nextTeam.name}" else "All teams picked or queue empty",
                        style = MaterialTheme.typography.bodyMedium,
                        color = c.blueText,
                    )
                    OutlinedButton(onClick = {
                        repo.drawPickOrder()
                        onFeedback("Randomized pick order across ${eventState.teams.size} teams.")
                    }) {
                        Icon(Icons.Default.Shuffle, contentDescription = null, modifier = Modifier.size(16.dp))
                        Spacer(Modifier.width(6.dp))
                        Text("Draw Order")
                    }
                }
            }
        }

        items(sortedTeams, key = { it.id }) { team ->
            var menuOpen by remember { mutableStateOf(false) }
            val currentTrack = team.trackId?.let { tid -> repo.content.tracks.firstOrNull { it.id == tid } }
            val pickPos = eventState.pickOrder.indexOf(team.id).let { if (it >= 0) it + 1 else 0 }
            val isNextTurn = team.id == nextTurnTeamId
            AurixCard(
                modifier = Modifier.fillMaxWidth(),
                accentBar = if (isNextTurn) c.green else null,
            ) {
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) {
                        Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                            Text(
                                (if (pickPos > 0) "#$pickPos " else "") + team.name,
                                style = MaterialTheme.typography.titleMedium,
                                color = c.fg,
                            )
                            if (isNextTurn) AurixBadge("ON CLOCK", BadgeTone.GREEN)
                        }
                        Text(currentTrack?.name ?: "Unassigned Track", style = MaterialTheme.typography.bodyMedium, color = c.muted)
                    }
                    Box {
                        OutlinedButton(onClick = { menuOpen = true }) {
                            Text(currentTrack?.let { "T${it.id}" } ?: "Assign")
                            Icon(Icons.Default.ArrowDropDown, contentDescription = null)
                        }
                        DropdownMenu(expanded = menuOpen, onDismissRequest = { menuOpen = false }) {
                            DropdownMenuItem(
                                text = { Text("Clear Track") },
                                onClick = {
                                    menuOpen = false
                                    val err = repo.assignHostTrack(team.id, null)
                                    onFeedback(err ?: "Cleared track for ${team.name}.")
                                },
                            )
                            repo.content.tracks.forEach { tr ->
                                DropdownMenuItem(
                                    text = { Text("Track ${tr.id}: ${tr.name}") },
                                    onClick = {
                                        menuOpen = false
                                        val err = repo.assignHostTrack(team.id, tr.id)
                                        onFeedback(err ?: "Assigned ${team.name} -> ${tr.name}.")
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

@Composable
fun HostNoticesTab(
    repo: AurixRepository,
    host: HostRecord,
    eventState: EventState,
    onFeedback: (String) -> Unit,
) {
    val c = LocalAurixColors.current
    var title by remember { mutableStateOf("") }
    var body by remember { mutableStateOf("") }
    var pinned by remember { mutableStateOf(false) }
    var targetTrackId by remember { mutableStateOf<Int?>(null) }
    var trackMenu by remember { mutableStateOf(false) }

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        item {
            AurixCard(modifier = Modifier.fillMaxWidth()) {
                Text("Broadcast Announcement", style = MaterialTheme.typography.titleMedium, color = c.fg)
                Spacer(Modifier.height(8.dp))
                OutlinedTextField(value = title, onValueChange = { title = it }, label = { Text("Headline") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                Spacer(Modifier.height(8.dp))
                OutlinedTextField(value = body, onValueChange = { body = it }, label = { Text("Message Body") }, minLines = 3, modifier = Modifier.fillMaxWidth())
                Spacer(Modifier.height(8.dp))
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                    Box {
                        val trackLabel = targetTrackId?.let { tid -> repo.content.tracks.firstOrNull { it.id == tid }?.name } ?: "All Tracks"
                        OutlinedButton(onClick = { trackMenu = true }) {
                            Text("Target: $trackLabel")
                            Icon(Icons.Default.ArrowDropDown, contentDescription = null)
                        }
                        DropdownMenu(expanded = trackMenu, onDismissRequest = { trackMenu = false }) {
                            DropdownMenuItem(text = { Text("All Tracks") }, onClick = { targetTrackId = null; trackMenu = false })
                            repo.content.tracks.forEach { tr ->
                                DropdownMenuItem(text = { Text(tr.name) }, onClick = { targetTrackId = tr.id; trackMenu = false })
                            }
                        }
                    }
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Checkbox(checked = pinned, onCheckedChange = { pinned = it })
                        Text("Pin", style = MaterialTheme.typography.bodyMedium, color = c.fg)
                    }
                }
                Spacer(Modifier.height(8.dp))
                Button(
                    onClick = {
                        val err = repo.postAnnouncementFull(
                            title = title.trim(),
                            body = body.trim(),
                            author = host.name.ifBlank { host.email },
                            pinned = pinned,
                            trackId = targetTrackId,
                        )
                        if (err == null) {
                            title = ""
                            body = ""
                            pinned = false
                            onFeedback("Announcement published.")
                        } else {
                            onFeedback(err)
                        }
                    },
                    enabled = title.isNotBlank() && body.isNotBlank(),
                    modifier = Modifier.fillMaxWidth(),
                ) { Text("Post Announcement") }
            }
        }

        items(
            eventState.announcements.sortedWith(compareByDescending<AnnouncementRecord> { it.pinned }.thenByDescending { it.createdAtIso }),
            key = { it.id },
        ) { ann ->
            AurixCard(
                modifier = Modifier.fillMaxWidth(),
                accentBar = if (ann.pinned) c.blue else null,
            ) {
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        if (ann.pinned) AurixBadge("PINNED", BadgeTone.BLUE)
                        if (ann.trackId != null) {
                            AurixBadge(repo.content.tracks.firstOrNull { it.id == ann.trackId }?.name ?: "Track ${ann.trackId}", BadgeTone.PURPLE)
                        } else {
                            AurixBadge("All Tracks", BadgeTone.NEUTRAL)
                        }
                    }
                    Row {
                        IconButton(onClick = {
                            val err = repo.togglePinAnnouncement(ann.id)
                            if (err != null) onFeedback(err)
                        }) {
                            Icon(Icons.Default.PushPin, contentDescription = "Pin", tint = if (ann.pinned) c.blueText else c.muted)
                        }
                        IconButton(onClick = {
                            repo.deleteAnnouncement(ann.id)
                            onFeedback("Deleted announcement.")
                        }) {
                            Icon(Icons.Default.Delete, contentDescription = "Delete", tint = c.redText)
                        }
                    }
                }
                Text(ann.title, style = MaterialTheme.typography.titleMedium, color = c.fg)
                Text(ann.body, style = MaterialTheme.typography.bodyMedium, color = c.muted)
                Spacer(Modifier.height(4.dp))
                Text("${ann.author} · ${ann.createdAtIso.take(16).replace('T', ' ')}", style = MaterialTheme.typography.labelMedium, color = c.muted)
            }
        }
    }
}

@Composable
fun HostAccessAndCodesTab(
    repo: AurixRepository,
    host: HostRecord,
    eventState: EventState,
    onFeedback: (String) -> Unit,
) {
    val c = LocalAurixColors.current
    var newHostEmail by remember { mutableStateOf("") }
    var newHostName by remember { mutableStateOf("") }
    var newHostLevel by remember { mutableStateOf(HostLevel.MENTOR) }
    var codeLevel by remember { mutableStateOf(HostLevel.MENTOR) }
    var codeUses by remember { mutableIntStateOf(5) }
    var codeDays by remember { mutableIntStateOf(7) }
    var codeNote by remember { mutableStateOf("Workshop desk invite") }

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        item {
            AurixCard(modifier = Modifier.fillMaxWidth()) {
                Text("Add Organiser / Mentor", style = MaterialTheme.typography.titleMedium, color = c.fg)
                Spacer(Modifier.height(8.dp))
                OutlinedTextField(value = newHostEmail, onValueChange = { newHostEmail = it }, label = { Text("Email") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                Spacer(Modifier.height(8.dp))
                OutlinedTextField(value = newHostName, onValueChange = { newHostName = it }, label = { Text("Name") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                Spacer(Modifier.height(8.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    HostLevel.entries.forEach { lvl ->
                        FilterChip(selected = newHostLevel == lvl, onClick = { newHostLevel = lvl }, label = { Text(lvl.label) })
                    }
                }
                Spacer(Modifier.height(8.dp))
                Button(
                    onClick = {
                        val err = repo.addHost(newHostEmail.trim(), newHostName.trim(), newHostLevel)
                        onFeedback(err ?: "Added host ${newHostEmail.trim()}.")
                        if (err == null) {
                            newHostEmail = ""
                            newHostName = ""
                        }
                    },
                    enabled = newHostEmail.isNotBlank() && newHostName.isNotBlank(),
                ) { Text("Add Host") }
            }
        }

        items(eventState.hosts, key = { it.email }) { h ->
            AurixCard(modifier = Modifier.fillMaxWidth()) {
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) {
                        Text(h.name.ifBlank { h.email }, style = MaterialTheme.typography.titleMedium, color = c.fg)
                        Text("${h.email} · ${h.level.label}", style = MaterialTheme.typography.labelMedium, color = c.muted)
                    }
                    Switch(
                        checked = h.active,
                        enabled = !h.email.equals(host.email, true),
                        onCheckedChange = { active ->
                            val err = repo.updateHostActive(h.email, active, host.email)
                            onFeedback(err ?: "${h.email} active=$active.")
                        },
                    )
                }
            }
        }

        item {
            AurixCard(modifier = Modifier.fillMaxWidth()) {
                Text("Mint Host Invite Code", style = MaterialTheme.typography.titleMedium, color = c.fg)
                Spacer(Modifier.height(8.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    HostLevel.entries.forEach { lvl ->
                        FilterChip(selected = codeLevel == lvl, onClick = { codeLevel = lvl }, label = { Text(lvl.label) })
                    }
                }
                Spacer(Modifier.height(6.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                    Text("Uses: $codeUses", style = MaterialTheme.typography.bodyMedium, color = c.fg)
                    TextButton(onClick = { if (codeUses > 1) codeUses-- }) { Text("-") }
                    TextButton(onClick = { codeUses++ }) { Text("+") }
                    Spacer(Modifier.width(12.dp))
                    Text("Days: $codeDays", style = MaterialTheme.typography.bodyMedium, color = c.fg)
                    TextButton(onClick = { if (codeDays > 1) codeDays-- }) { Text("-") }
                    TextButton(onClick = { codeDays++ }) { Text("+") }
                }
                OutlinedTextField(value = codeNote, onValueChange = { codeNote = it }, label = { Text("Note") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                Spacer(Modifier.height(8.dp))
                Button(onClick = {
                    val createdCode = repo.createHostCode(codeLevel, codeUses, codeDays, codeNote, host.email)
                    onFeedback("Minted invite code: $createdCode")
                }) { Text("Generate Invite Code") }
            }
        }

        items(eventState.hostCodes, key = { it.code }) { hc ->
            AurixCard(
                modifier = Modifier.fillMaxWidth(),
                accentBar = if (hc.revoked) c.red else null,
            ) {
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) {
                        Text(hc.code, style = MaterialTheme.typography.titleMedium, color = c.blueText)
                        Text("${hc.level.label} · Uses ${hc.uses}/${hc.maxUses} · ${hc.note}", style = MaterialTheme.typography.labelMedium, color = c.muted)
                    }
                    if (!hc.revoked) {
                        TextButton(onClick = {
                            repo.revokeHostCode(hc.code)
                            onFeedback("Revoked code ${hc.code}.")
                        }) { Text("Revoke", color = c.redText) }
                    } else {
                        AurixBadge("REVOKED", BadgeTone.RED)
                    }
                }
            }
        }
    }
}

@Composable
fun HostSettingsAndActivityTab(
    repo: AurixRepository,
    eventState: EventState,
    mode: String, // "settings" | "reports" | "activity"
    onFeedback: (String) -> Unit,
) {
    val c = LocalAurixColors.current
    val context = LocalContext.current

    when (mode) {
        "settings" -> {
            var editionName by remember(eventState.editionName) { mutableStateOf(eventState.editionName) }
            var joinCode by remember(eventState.joinCode) { mutableStateOf(eventState.joinCode) }
            var joinMode by remember(eventState.joinMode) { mutableStateOf(eventState.joinMode) }
            var seats by remember(eventState.seatsPerTrack) { mutableIntStateOf(eventState.seatsPerTrack) }
            var maxSize by remember(eventState.maxTeamSize) { mutableIntStateOf(eventState.maxTeamSize) }
            var scannerOn by remember(eventState.scannerOn) { mutableStateOf(eventState.scannerOn) }
            var selfForm by remember(eventState.selfFormation) { mutableStateOf(eventState.selfFormation) }
            var swapsOn by remember(eventState.swapRequestsEnabled) { mutableStateOf(eventState.swapRequestsEnabled) }
            var showBoard by remember(eventState.showLeaderboard) { mutableStateOf(eventState.showLeaderboard) }
            var paused by remember(eventState.eventPaused) { mutableStateOf(eventState.eventPaused) }

            LazyColumn(
                modifier = Modifier.fillMaxSize(),
                contentPadding = PaddingValues(16.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                item {
                    AurixCard(modifier = Modifier.fillMaxWidth()) {
                        Text("Global Workshop Controls", style = MaterialTheme.typography.titleMedium, color = c.fg)
                        Spacer(Modifier.height(10.dp))
                        OutlinedTextField(value = editionName, onValueChange = { editionName = it }, label = { Text("Edition Name") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                        Spacer(Modifier.height(8.dp))
                        OutlinedTextField(value = joinCode, onValueChange = { joinCode = it }, label = { Text("Event Join Code") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                        Spacer(Modifier.height(8.dp))
                        Text("Join Mode", style = MaterialTheme.typography.labelMedium, color = c.muted)
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            listOf("code", "domain", "roster").forEach { jm ->
                                FilterChip(selected = joinMode == jm, onClick = { joinMode = jm }, label = { Text(jm.uppercase()) })
                            }
                        }
                        Spacer(Modifier.height(8.dp))
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                            Column(Modifier.weight(1f)) {
                                Text("Pause / Rest Event", style = MaterialTheme.typography.bodyMedium, color = c.fg)
                                Text("Shows resting banner globally across the app.", style = MaterialTheme.typography.labelMedium, color = c.muted)
                            }
                            Switch(checked = paused, onCheckedChange = { paused = it })
                        }
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                            Text("Allow Self-Formed Teams", style = MaterialTheme.typography.bodyMedium, color = c.fg)
                            Switch(checked = selfForm, onCheckedChange = { selfForm = it })
                        }
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                            Text("Swap Requests Open", style = MaterialTheme.typography.bodyMedium, color = c.fg)
                            Switch(checked = swapsOn, onCheckedChange = { swapsOn = it })
                        }
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                            Text("Show Public Leaderboard", style = MaterialTheme.typography.bodyMedium, color = c.fg)
                            Switch(checked = showBoard, onCheckedChange = { showBoard = it })
                        }
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                            Text("Camera Part Scanner Enabled", style = MaterialTheme.typography.bodyMedium, color = c.fg)
                            Switch(checked = scannerOn, onCheckedChange = { scannerOn = it })
                        }
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                            Text("Seats per Track: $seats", style = MaterialTheme.typography.bodyMedium, color = c.fg)
                            Row {
                                OutlinedButton(onClick = { if (seats > 1) seats-- }) { Text("-") }
                                Spacer(Modifier.width(6.dp))
                                OutlinedButton(onClick = { if (seats < 6) seats++ }) { Text("+") }
                            }
                        }
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                            Text("Max Team Size: $maxSize", style = MaterialTheme.typography.bodyMedium, color = c.fg)
                            Row {
                                OutlinedButton(onClick = { if (maxSize > 2) maxSize-- }) { Text("-") }
                                Spacer(Modifier.width(6.dp))
                                OutlinedButton(onClick = { if (maxSize < 8) maxSize++ }) { Text("+") }
                            }
                        }
                        Spacer(Modifier.height(10.dp))
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            Button(
                                onClick = {
                                    val err = repo.updateEventSettings(
                                        editionName = editionName,
                                        joinCode = joinCode,
                                        joinMode = joinMode,
                                        seatsPerTrack = seats,
                                        maxTeamSize = maxSize,
                                        scannerOn = scannerOn,
                                        selfFormation = selfForm,
                                        swapRequestsEnabled = swapsOn,
                                        showLeaderboard = showBoard,
                                        eventPaused = paused,
                                    )
                                    onFeedback(err ?: "Updated global event settings.")
                                },
                                modifier = Modifier.weight(1f),
                            ) { Text("Apply Settings") }
                            OutlinedButton(onClick = {
                                repo.resetDemoData()
                                onFeedback("Reset event state to clean demo seed.")
                            }) { Text("Reset Demo", color = c.redText) }
                        }
                    }
                }
            }
        }

        "reports" -> {
            val reportSpecs = ReportsEngine.allDefs
            LazyColumn(
                modifier = Modifier.fillMaxSize(),
                contentPadding = PaddingValues(16.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                item {
                    AurixCard(modifier = Modifier.fillMaxWidth()) {
                        Text("10 CSV Exports + Full JSON Workshop Backup", style = MaterialTheme.typography.titleMedium, color = c.fg)
                        Text("Exports match the Web /host/reports & iOS CSV generators.", style = MaterialTheme.typography.bodyMedium, color = c.muted)
                    }
                }
                items(reportSpecs, key = { it.id }) { def ->
                    AurixCard(modifier = Modifier.fillMaxWidth()) {
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                            Column(Modifier.weight(1f)) {
                                Text(def.title, style = MaterialTheme.typography.titleMedium, color = c.fg)
                                Text(def.subtitle, style = MaterialTheme.typography.bodyMedium, color = c.muted)
                            }
                            Button(onClick = {
                                val contentStr = ReportsEngine.buildReport(def.id, eventState, repo.content)
                                val mime = if (def.isJson) "application/json" else "text/csv"
                                shareTextFile(context, def.filename, contentStr, mime)
                                onFeedback("Prepared ${def.filename} for sharing.")
                            }) {
                                Icon(Icons.Default.IosShare, contentDescription = null, modifier = Modifier.size(16.dp))
                                Spacer(Modifier.width(6.dp))
                                Text(if (def.isJson) "JSON" else "CSV")
                            }
                        }
                    }
                }
            }
        }

        else -> {
            var filterQuery by remember { mutableStateOf("") }
            val filtered = remember(eventState.activity, filterQuery) {
                val q = filterQuery.trim().lowercase()
                eventState.activity.filter { q.isBlank() || it.lowercase().contains(q) }
            }
            LazyColumn(
                modifier = Modifier.fillMaxSize(),
                contentPadding = PaddingValues(16.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                item {
                    OutlinedTextField(
                        value = filterQuery,
                        onValueChange = { filterQuery = it },
                        label = { Text("Filter audit log") },
                        leadingIcon = { Icon(Icons.Default.Search, contentDescription = null) },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth(),
                    )
                }
                items(filtered.withIndex().toList(), key = { "${it.index}-${it.value}" }) { (idx, entry) ->
                    AurixCard(modifier = Modifier.fillMaxWidth()) {
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                            Text(entry, style = MaterialTheme.typography.bodyMedium, color = c.fg, modifier = Modifier.weight(1f))
                            AurixBadge("#${idx + 1}", BadgeTone.BLUE)
                        }
                    }
                }
            }
        }
    }
}
