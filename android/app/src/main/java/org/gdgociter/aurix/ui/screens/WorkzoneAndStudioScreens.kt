package org.gdgociter.aurix.ui.screens

import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ExposedDropdownMenuBox
import androidx.compose.material3.FilterChip
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MenuAnchorType
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.launch
import org.gdgociter.aurix.data.AurixRepository
import org.gdgociter.aurix.domain.BenchPowerSource
import org.gdgociter.aurix.domain.BlueprintCodec
import org.gdgociter.aurix.domain.CodePinEngine
import org.gdgociter.aurix.domain.DividerSpecEngine
import org.gdgociter.aurix.domain.SimEngine
import org.gdgociter.aurix.domain.SystemBenchEngine
import org.gdgociter.aurix.domain.SystemEnvironment
import org.gdgociter.aurix.domain.SystemPartInstance
import org.gdgociter.aurix.data.AurixAiClient
import org.gdgociter.aurix.data.NativeAiResult
import org.gdgociter.aurix.domain.TierAEngines
import org.gdgociter.aurix.domain.WiringAssistEngine
import org.gdgociter.aurix.domain.WiringChecker
import org.gdgociter.aurix.domain.WiringSeverity
import org.gdgociter.aurix.model.TeamRecord
import org.gdgociter.aurix.ui.theme.AurixBadge
import org.gdgociter.aurix.ui.theme.AurixCard
import org.gdgociter.aurix.ui.theme.BadgeTone
import org.gdgociter.aurix.ui.theme.LocalAurixColors
import org.gdgociter.aurix.ui.theme.SectionHeading
import org.gdgociter.aurix.ui.three.Aurix3DViewport

@Composable
fun WorkzoneScreen(
    repo: AurixRepository,
    team: TeamRecord?,
    onOpenPart: (String) -> Unit,
    onNavigate: (String) -> Unit,
) {
    val c = LocalAurixColors.current
    var search by remember { mutableStateOf("") }
    var cat by remember { mutableStateOf("all") }

    val filtered = repo.content.parts.filter { p ->
        (cat == "all" || p.category == cat) &&
            (search.isBlank() || "${p.name} ${p.short} ${p.tagline}".contains(search, true))
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        SectionHeading("Workzone", "19 hardware parts, 3D system bench & simulators")
        AurixCard {
            Row(modifier = Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Button(onClick = { onNavigate("bench") }) { Text("3D System Bench") }
                OutlinedButton(onClick = { onNavigate("resistor") }) { Text("Resistor & Divider") }
                OutlinedButton(onClick = { onNavigate("gpio") }) { Text("30-Pin GPIO Atlas") }
                OutlinedButton(onClick = { onNavigate("serial") }) { Text("USB-OTG Serial") }
            }
        }
        AurixCard {
            OutlinedTextField(value = search, onValueChange = { search = it }, label = { Text("Search 19 workshop parts") }, modifier = Modifier.fillMaxWidth())
            Spacer(Modifier.height(6.dp))
            Row(modifier = Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                FilterChip(selected = cat == "all", onClick = { cat = "all" }, label = { Text("All") })
                repo.content.categoryLabels.entries.sortedBy { it.key }.forEach { (k, lbl) ->
                    FilterChip(selected = cat == k, onClick = { cat = k }, label = { Text(lbl) })
                }
            }
        }
        filtered.forEach { p ->
            AurixCard(modifier = Modifier.clickable { onOpenPart(p.id) }) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) {
                        Text(p.name, fontWeight = FontWeight.Bold, color = c.fg)
                        Text(p.tagline, fontSize = 12.sp, color = c.soft)
                        Spacer(Modifier.height(4.dp))
                        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            AurixBadge(repo.content.categoryLabels[p.category] ?: p.category, BadgeTone.BLUE)
                            if (SimEngine.hasSim(p.id)) AurixBadge("Interactive Sim", BadgeTone.GREEN)
                            if (team?.trackId != null && p.usedIn.any { it.trackId == team.trackId }) {
                                AurixBadge("In Your Track", BadgeTone.PURPLE)
                            }
                        }
                    }
                }
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class, ExperimentalLayoutApi::class)
@Composable
fun PartStudioScreen(repo: AurixRepository, partId: String) {
    val c = LocalAurixColors.current
    val ctx = LocalContext.current
    val clipboard = LocalClipboardManager.current

    val part = repo.content.parts.firstOrNull { it.id == partId } ?: repo.content.parts.first()
    val hotspots = repo.content.hotspots[part.id].orEmpty()
    val guideMap = remember { repo.content.parts.associateBy { it.id } }

    var activeTab by remember { mutableIntStateOf(1) }
    var selectedHotspot by remember { mutableStateOf(hotspots.firstOrNull()?.id) }
    var dualEsp32 by remember { mutableStateOf(false) }
    var showBreadboard by remember { mutableStateOf(false) }
    var pendingTapSource by remember { mutableStateOf<String?>(null) }

    val initialEx = part.wiring.firstOrNull()
    var connections by remember(part.id) { mutableStateOf(initialEx?.connections.orEmpty()) }
    var options by remember(part.id) { mutableStateOf(initialEx?.options.orEmpty()) }
    var codeSampleIdx by remember(part.id) { mutableIntStateOf(0) }

    val checkResult = WiringChecker.check(part, connections, options, repo.content)
    val errRefs = checkResult.findings.filter { it.severity == WiringSeverity.ERROR }.mapNotNull { it.esp32Pin ?: it.pinId }.toSet()
    val warnRefs = checkResult.findings.filter { it.severity == WiringSeverity.WARNING }.mapNotNull { it.esp32Pin ?: it.pinId }.toSet()
    val mistakes = remember(part.id) { WiringAssistEngine.mistakeDemos(part, repo.content) }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Text(part.name, fontSize = 20.sp, fontWeight = FontWeight.Bold, color = c.fg)
        Aurix3DViewport(
            modifier = Modifier.fillMaxWidth().height(300.dp),
            singlePartId = part.id,
            singleHotspots = hotspots,
            singlePartConnections = connections,
            singlePartOptions = options,
            singlePartWarnings = warnRefs,
            singlePartErrors = errRefs,
            showDualEsp32 = dualEsp32,
            partGuides = guideMap,
            selectedMarkerId = selectedHotspot,
            showBreadboard = showBreadboard,
            pendingTapSource = pendingTapSource,
            onToggleBreadboard = if (dualEsp32) ({ showBreadboard = !showBreadboard }) else null,
            onSelectMarker = { selectedHotspot = it },
            onTapEsp32Pin = { ref -> if (dualEsp32) pendingTapSource = if (pendingTapSource == ref) null else ref },
            onTapPartPin = { _, pinId ->
                val src = pendingTapSource
                if (src != null) {
                    connections = connections.toMutableMap().apply { put(pinId, src) }
                    pendingTapSource = null
                }
            },
            onEmptyTap = { pendingTapSource = null; selectedHotspot = null },
        )

        hotspots.firstOrNull { it.id == selectedHotspot && !dualEsp32 }?.let { hs ->
            AurixCard {
                Text(hs.label, fontWeight = FontWeight.Bold, color = c.blueText)
                Text(hs.text, fontSize = 12.sp, color = c.soft)
            }
        }

        val tabs = buildList {
            add(0 to "About")
            add(1 to "Wire & Pins")
            if (SimEngine.hasSim(part.id)) add(2 to "Try It")
            add(3 to "Code")
            add(4 to "Mistakes")
            add(5 to "Tracks")
        }
        Row(modifier = Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            tabs.forEach { (id, lbl) ->
                FilterChip(selected = activeTab == id, onClick = { activeTab = id }, label = { Text(lbl) })
            }
        }

        when (activeTab) {
            0 -> {
                val context = androidx.compose.ui.platform.LocalContext.current
                val prefs = remember { context.getSharedPreferences("aurix_tier_a", android.content.Context.MODE_PRIVATE) }
                var simpleMode by remember { mutableStateOf(prefs.getBoolean("simple_mode", false)) }
                var guideLocale by remember { mutableStateOf(prefs.getString("guide_locale", "en") ?: "en") }
                val localized = if (guideLocale == "hi" || guideLocale == "or") repo.content.localizedGuides[guideLocale]?.parts?.get(part.id) else null
                val simpleGuide = repo.content.simpleGuides[part.id]
                val hintLadders = repo.content.hints[part.id].orEmpty()
                val quizItems = repo.content.quizzes[part.id].orEmpty()
                val powerChecks = remember(part.id) { TierAEngines.powerChecklistForPart(part.id, repo.content) }
                var hintLevels by remember(part.id) { mutableStateOf<Map<Int, Int>>(emptyMap()) }
                var quizChoices by remember(part.id) { mutableStateOf<Map<Int, Int>>(emptyMap()) }
                var quizSubmitted by remember(part.id) { mutableStateOf(false) }

                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    AurixCard {
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            listOf("en" to "English", "hi" to "हिन्दी", "or" to "ଓଡ଼ିଆ").forEach { (code, lbl) ->
                                FilterChip(
                                    selected = guideLocale == code,
                                    onClick = { guideLocale = code; prefs.edit().putString("guide_locale", code).apply() },
                                    label = { Text(lbl, fontSize = 11.sp) },
                                )
                            }
                        }
                        if (localized != null) {
                            Text(repo.content.translationNote, fontSize = 11.sp, color = c.muted)
                        } else if (simpleGuide != null) {
                            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                FilterChip(
                                    selected = !simpleMode,
                                    onClick = { simpleMode = false; prefs.edit().putBoolean("simple_mode", false).apply() },
                                    label = { Text("Technical") },
                                )
                                FilterChip(
                                    selected = simpleMode,
                                    onClick = { simpleMode = true; prefs.edit().putBoolean("simple_mode", true).apply() },
                                    label = { Text("Simple") },
                                )
                            }
                        }
                        if (localized != null) {
                            Text(localized.what, fontSize = 13.sp, color = c.soft)
                            Text("Why: ${localized.why}", fontSize = 12.sp, color = c.muted)
                            if (localized.how.isNotEmpty()) {
                                HorizontalDivider(Modifier.padding(vertical = 6.dp))
                                Text("Quick Steps", fontWeight = FontWeight.Bold, color = c.fg)
                                localized.how.forEachIndexed { idx, s -> Text("${idx + 1}. $s", fontSize = 12.sp, color = c.soft) }
                            }
                        } else if (simpleMode && simpleGuide != null) {
                            Text(simpleGuide.what, fontSize = 13.sp, color = c.soft)
                            Text("Why: ${simpleGuide.why}", fontSize = 12.sp, color = c.muted)
                            Text("Think of it like: ${simpleGuide.comparison}", fontSize = 12.sp, color = c.blueText)
                            if (simpleGuide.how.isNotEmpty()) {
                                HorizontalDivider(Modifier.padding(vertical = 6.dp))
                                Text("Quick Steps", fontWeight = FontWeight.Bold, color = c.fg)
                                simpleGuide.how.forEachIndexed { idx, s -> Text("${idx + 1}. $s", fontSize = 12.sp, color = c.soft) }
                            }
                        } else {
                            Text(part.what, fontSize = 13.sp, color = c.soft)
                            Text("Why: ${part.why}", fontSize = 12.sp, color = c.muted)
                            if (part.how.isNotEmpty()) {
                                HorizontalDivider(Modifier.padding(vertical = 6.dp))
                                Text("Bench Setup", fontWeight = FontWeight.Bold, color = c.fg)
                                part.how.forEachIndexed { idx, s -> Text("${idx + 1}. $s", fontSize = 12.sp, color = c.soft) }
                            }
                        }
                        if (part.tryThis.isNotEmpty()) {
                            HorizontalDivider(Modifier.padding(vertical = 6.dp))
                            Text("Try This", fontWeight = FontWeight.Bold, color = c.fg)
                            part.tryThis.forEachIndexed { idx, t ->
                                val ladder = hintLadders.getOrNull(idx)
                                val shown = hintLevels[idx] ?: 0
                                val taskHeading = localized?.taskTitles?.getOrNull(idx) ?: t.title
                                Column(Modifier.padding(top = 6.dp)) {
                                    Text("• $taskHeading: ${t.task}", fontSize = 12.sp, color = c.muted)
                                    if (ladder != null && ladder.hints.isNotEmpty()) {
                                        repeat(shown) { h ->
                                            Text("Hint ${h + 1}: ${ladder.hints[h]}", fontSize = 11.sp, color = c.blueText, modifier = Modifier.padding(start = 8.dp, top = 2.dp))
                                        }
                                        if (shown < ladder.hints.size) {
                                            TextButton(
                                                onClick = { hintLevels = hintLevels + (idx to (shown + 1)) },
                                                contentPadding = PaddingValues(horizontal = 4.dp, vertical = 0.dp),
                                            ) { Text(if (shown == 0) "Need a hint?" else "Next hint (${shown + 1}/${ladder.hints.size})", fontSize = 11.sp) }
                                        }
                                    }
                                }
                            }
                        }
                    }

                    if (powerChecks.isNotEmpty()) {
                        AurixCard {
                            Text("Power-Up Safety Checklist", fontWeight = FontWeight.Bold, color = c.fg)
                            powerChecks.forEach { chk ->
                                Text("☐ ${chk.title}: ${chk.detail}", fontSize = 11.sp, color = c.soft)
                            }
                        }
                    }

                    if (quizItems.isNotEmpty()) {
                        val savedBest = prefs.getInt("quiz_${part.id}", -1)
                        AurixCard {
                            Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.fillMaxWidth()) {
                                Text("Concept Quiz", fontWeight = FontWeight.Bold, color = c.fg, modifier = Modifier.weight(1f))
                                if (savedBest >= 0) AurixBadge("Best $savedBest/${quizItems.size}", BadgeTone.GREEN)
                            }
                            quizItems.forEachIndexed { qIdx, q ->
                                Column(Modifier.padding(top = 6.dp)) {
                                    Text("${qIdx + 1}. ${q.q}", fontSize = 12.sp, fontWeight = FontWeight.SemiBold, color = c.fg)
                                    q.options.forEachIndexed { oIdx, opt ->
                                        val picked = quizChoices[qIdx] == oIdx
                                        FilterChip(
                                            selected = picked,
                                            onClick = { if (!quizSubmitted) quizChoices = quizChoices + (qIdx to oIdx) },
                                            label = { Text(opt, fontSize = 11.sp) },
                                        )
                                    }
                                    if (quizSubmitted) {
                                        val ok = quizChoices[qIdx] == q.answer
                                        Text(
                                            if (ok) "Correct — ${q.explain}" else "Answer: ${q.options[q.answer]} — ${q.explain}",
                                            fontSize = 11.sp,
                                            color = if (ok) c.greenText else c.redText,
                                        )
                                    }
                                }
                            }
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.padding(top = 6.dp)) {
                                Button(
                                    enabled = quizChoices.size == quizItems.size && !quizSubmitted,
                                    onClick = {
                                        quizSubmitted = true
                                        val score = quizItems.indices.count { quizChoices[it] == quizItems[it].answer }
                                        if (score > savedBest) prefs.edit().putInt("quiz_${part.id}", score).apply()
                                    },
                                ) { Text("Check quiz") }
                                if (quizSubmitted) {
                                    OutlinedButton(onClick = { quizChoices = emptyMap(); quizSubmitted = false }) { Text("Retry") }
                                }
                            }
                        }
                    }

                    run {
                        var askText by remember(part.id) { mutableStateOf("") }
                        var errText by remember(part.id) { mutableStateOf("") }
                        var aiMessage by remember(part.id) { mutableStateOf<String?>(null) }
                        var errReply by remember(part.id) { mutableStateOf<String?>(null) }
                        var loading by remember(part.id) { mutableStateOf(false) }
                        val scope = rememberCoroutineScope()
                        val liveReady = remember { AurixAiClient.isReady(context) }

                        AurixCard {
                            Text("Ask the guide & Error explainer", fontWeight = FontWeight.Bold, color = c.fg)
                            if (!liveReady) {
                                Text(AurixAiClient.UNAVAILABLE_COPY, fontSize = 11.sp, color = c.muted)
                            } else {
                                OutlinedTextField(
                                    value = askText,
                                    onValueChange = { askText = it },
                                    label = { Text("Ask about ${part.short}") },
                                    modifier = Modifier.fillMaxWidth(),
                                    singleLine = true,
                                )
                                Button(
                                    enabled = !loading && askText.trim().length >= 3,
                                    onClick = {
                                        loading = true
                                        scope.launch {
                                            aiMessage = when (val res = AurixAiClient.askGuide(context, part.id, askText)) {
                                                is NativeAiResult.Ok -> "${res.summary}\n${res.detail.orEmpty()}\n${AurixAiClient.AI_NOTE}".trim()
                                                is NativeAiResult.Unavailable -> res.message
                                            }
                                            loading = false
                                        }
                                    },
                                ) { Text("Ask guide") }
                                aiMessage?.let { Text(it, fontSize = 11.sp, color = c.soft) }
                            }

                            HorizontalDivider(Modifier.padding(vertical = 6.dp))
                            OutlinedTextField(
                                value = errText,
                                onValueChange = { errText = it },
                                label = { Text("Paste compile/upload/serial error") },
                                modifier = Modifier.fillMaxWidth(),
                                singleLine = true,
                            )
                            OutlinedButton(
                                enabled = !loading && errText.trim().length >= 4,
                                onClick = {
                                    val ruleHit = TierAEngines.matchErrorPattern(errText, repo.content)
                                    if (ruleHit != null) {
                                        errReply = "${ruleHit.title}: ${ruleHit.cause}\n• ${ruleHit.fixes.joinToString("\n• ")}"
                                    } else if (!liveReady) {
                                        errReply = AurixAiClient.UNAVAILABLE_COPY
                                    } else {
                                        loading = true
                                        scope.launch {
                                            errReply = when (val res = AurixAiClient.explainError(context, errText)) {
                                                is NativeAiResult.Ok -> "${res.summary}\n${AurixAiClient.AI_NOTE}"
                                                is NativeAiResult.Unavailable -> res.message
                                            }
                                            loading = false
                                        }
                                    }
                                },
                            ) { Text("Explain error") }
                            errReply?.let { Text(it, fontSize = 11.sp, color = c.soft) }
                        }
                    }
                }
            }

            1 -> {
                AurixCard {
                    Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.fillMaxWidth()) {
                        Text("Dual 3D ESP32 Wiring", modifier = Modifier.weight(1f), fontWeight = FontWeight.SemiBold, color = c.fg)
                        Switch(checked = dualEsp32, onCheckedChange = { dualEsp32 = it })
                    }
                    Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.fillMaxWidth()) {
                        Text("Electrical Verdict", fontWeight = FontWeight.Bold, color = c.fg, modifier = Modifier.weight(1f))
                        AurixBadge(
                            checkResult.verdict.name,
                            when (checkResult.verdict.name) {
                                "ERRORS" -> BadgeTone.RED
                                "WARNINGS" -> BadgeTone.YELLOW
                                else -> BadgeTone.GREEN
                            },
                        )
                    }
                    part.pins.forEach { pin ->
                        var expanded by remember { mutableStateOf(false) }
                        Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.fillMaxWidth().padding(vertical = 3.dp)) {
                            Column(Modifier.weight(1f)) {
                                Text(pin.label, fontWeight = FontWeight.Bold, fontSize = 12.sp, color = c.fg)
                                Text(pin.connectTo, fontSize = 10.sp, color = c.muted)
                            }
                            ExposedDropdownMenuBox(expanded = expanded, onExpandedChange = { expanded = !expanded }) {
                                OutlinedButton(
                                    onClick = { expanded = true },
                                    modifier = Modifier.menuAnchor(MenuAnchorType.PrimaryNotEditable, enabled = true),
                                ) {
                                    Text(connections[pin.id]?.ifEmpty { "Unwired" } ?: "Unwired", fontSize = 11.sp)
                                }
                                ExposedDropdownMenu(expanded = expanded, onDismissRequest = { expanded = false }) {
                                    DropdownMenuItem(text = { Text("Unwired") }, onClick = {
                                        connections = connections.toMutableMap().apply { remove(pin.id) }
                                        expanded = false
                                    })
                                    repo.content.pinOptions.forEach { opt ->
                                        DropdownMenuItem(text = { Text(opt.label) }, onClick = {
                                            connections = connections.toMutableMap().apply { put(pin.id, opt.ref) }
                                            expanded = false
                                        })
                                    }
                                }
                            }
                        }
                    }
                    part.wiringOptions.forEach { opt ->
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Text(opt.label, modifier = Modifier.weight(1f), fontSize = 12.sp, color = c.fg)
                            Switch(
                                checked = options[opt.id] ?: (opt.default == true),
                                onCheckedChange = { options = options.toMutableMap().apply { put(opt.id, it) } },
                            )
                        }
                    }
                    checkResult.findings.forEach { f ->
                        Column(Modifier.fillMaxWidth().padding(vertical = 3.dp).clip(RoundedCornerShape(8.dp)).background(c.paper3).padding(8.dp)) {
                            Text(f.title, fontWeight = FontWeight.Bold, fontSize = 12.sp, color = if (f.severity == WiringSeverity.ERROR) c.redText else c.yellowText)
                            Text(f.detail, fontSize = 11.sp, color = c.soft)
                            WiringAssistEngine.suggestFix(part, connections, options, f, repo.content)?.let { fix ->
                                Button(onClick = { connections = fix.connections; options = fix.options }) {
                                    Text(fix.label, fontSize = 11.sp)
                                }
                            }
                        }
                    }
                }
                AurixCard {
                    PartWiringDiagram2DPanel(part, connections, checkResult.pinStatus, options)
                }
            }

            2 -> PartSimulatorPanel(part.id)

            3 -> AurixCard {
                val safeIdx = codeSampleIdx.coerceIn(0, maxOf(0, part.code.lastIndex))
                val sample = part.code.getOrNull(safeIdx)
                if (sample != null) {
                    val exConns = part.wiring.firstOrNull()?.connections.orEmpty()
                    val adapted = CodePinEngine.codeForWiring(sample.code, exConns, connections)
                    if (part.code.size > 1) {
                        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            part.code.forEachIndexed { idx, s ->
                                FilterChip(selected = codeSampleIdx == idx, onClick = { codeSampleIdx = idx }, label = { Text(s.title) })
                            }
                        }
                    }
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Text(sample.filename, fontWeight = FontWeight.Bold, color = c.blueText)
                            if (sample.libraries.isNotEmpty()) Text("Libs: ${sample.libraries.joinToString()}", fontSize = 11.sp, color = c.muted)
                        }
                        Button(onClick = { clipboard.setText(AnnotatedString(adapted.code)) }) { Text("Copy") }
                    }
                    if (adapted.changed.isNotEmpty()) {
                        Text("Remapped pins: ${adapted.changed.joinToString { "${it.name}:${it.from}->${it.to}" }}", fontSize = 11.sp, color = c.greenText)
                    }
                    Text(
                        adapted.code,
                        fontFamily = FontFamily.Monospace,
                        fontSize = 11.sp,
                        color = c.fg,
                        modifier = Modifier.fillMaxWidth().clip(RoundedCornerShape(8.dp)).background(c.paper3).padding(8.dp),
                    )
                    sample.explain.forEach { Text("• $it", fontSize = 11.sp, color = c.muted) }
                }
            }

            4 -> AurixCard {
                Text("Common Pitfalls & Live Mistake Demos", fontWeight = FontWeight.Bold, color = c.fg)
                part.mistakes.forEach { m ->
                    Text("Mistake: ${m.mistake}", fontWeight = FontWeight.Bold, fontSize = 12.sp, color = c.redText)
                    Text("Fix: ${m.fix}", fontSize = 11.sp, color = c.greenText)
                }
                mistakes.forEach { demo ->
                    Column(Modifier.fillMaxWidth().padding(vertical = 4.dp).clip(RoundedCornerShape(8.dp)).background(c.paper3).padding(8.dp)) {
                        Text(demo.title, fontWeight = FontWeight.Bold, fontSize = 12.sp, color = c.yellowText)
                        Text(demo.why, fontSize = 11.sp, color = c.soft)
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            OutlinedButton(onClick = { connections = demo.connections; options = demo.options; dualEsp32 = true; activeTab = 1 }) {
                                Text("Try mistake in 3D", fontSize = 11.sp)
                            }
                            OutlinedButton(onClick = { initialEx?.let { connections = it.connections; options = it.options.orEmpty() } }) {
                                Text("Reset clean", fontSize = 11.sp)
                            }
                        }
                    }
                }
            }

            5 -> AurixCard {
                Text("Used in Tracks", fontWeight = FontWeight.Bold, color = c.fg)
                part.usedIn.forEach { u ->
                    val tr = repo.content.tracks.firstOrNull { it.id == u.trackId }
                    Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.fillMaxWidth().padding(vertical = 4.dp)) {
                        Column(Modifier.weight(1f)) {
                            Text("Track ${u.trackId}: ${tr?.name ?: ""}", fontWeight = FontWeight.Bold, fontSize = 12.sp, color = c.fg)
                            Text(u.role, fontSize = 11.sp, color = c.muted)
                        }
                        val plan = repo.content.pinPlans.firstOrNull { it.trackId == u.trackId }?.parts?.firstOrNull { it.partId == part.id }
                        if (plan != null) {
                            OutlinedButton(onClick = { connections = plan.connections; options = plan.options.orEmpty(); dualEsp32 = true; activeTab = 1 }) {
                                Text("Load Pin Plan", fontSize = 11.sp)
                            }
                        }
                    }
                }
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun SystemBenchScreen(repo: AurixRepository, initialTrackId: Int?) {
    val c = LocalAurixColors.current
    val clipboard = LocalClipboardManager.current
    val snapshots by repo.snapshots.collectAsState()
    val guideMap = remember { repo.content.parts.associateBy { it.id } }

    var env by remember { mutableStateOf(SystemEnvironment()) }
    var parts by remember { mutableStateOf(SystemBenchEngine.createTrackPreset(initialTrackId ?: 1, repo.content)) }
    var showBreadboard by remember { mutableStateOf(parts.size >= 3) }
    var selectedMarker by remember { mutableStateOf<String?>(null) }
    var pendingTapSource by remember { mutableStateOf<String?>(null) }
    var benchTab by remember { mutableIntStateOf(0) }
    var undoParts by remember { mutableStateOf<List<SystemPartInstance>?>(null) }
    var undoLabel by remember { mutableStateOf<String?>(null) }
    var bpInput by remember { mutableStateOf("") }
    var banner by remember { mutableStateOf<String?>(null) }

    val result = SystemBenchEngine.analyze(parts, env, repo.content)
    val bom = SystemBenchEngine.estimateBom(parts, result, env, repo.content)
    val dividers = DividerSpecEngine.activeDividers(parts)

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        SectionHeading("3D System Bench", "Connect multiple parts, breadboard rails & divider resistors")
        Aurix3DViewport(
            modifier = Modifier.fillMaxWidth().height(320.dp),
            benchParts = parts,
            benchResult = result,
            partGuides = guideMap,
            selectedMarkerId = selectedMarker,
            showBreadboard = showBreadboard,
            pendingTapSource = pendingTapSource,
            onToggleBreadboard = { showBreadboard = !showBreadboard },
            onSelectMarker = { selectedMarker = it },
            onTapEsp32Pin = { ref -> pendingTapSource = if (pendingTapSource == ref) null else ref },
            onTapPartPin = { instId, pinId ->
                val src = pendingTapSource
                if (src != null) {
                    parts = parts.map { if (it.id == instId) it.copy(connections = it.connections + (pinId to src)) else it }
                    pendingTapSource = null
                } else {
                    selectedMarker = instId
                }
            },
            onEmptyTap = { pendingTapSource = null; selectedMarker = null },
        )

        if (undoLabel != null && undoParts != null) {
            AurixCard(accentBar = c.blue) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text(undoLabel!!, modifier = Modifier.weight(1f), fontSize = 12.sp, color = c.fg)
                    OutlinedButton(onClick = { parts = undoParts!!; undoLabel = null; undoParts = null }) { Text("Undo") }
                }
            }
        }
        banner?.let { Text(it, fontSize = 12.sp, fontWeight = FontWeight.SemiBold, color = c.blueText) }

        AurixCard {
            Row(modifier = Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                Button(onClick = {
                    undoParts = parts; undoLabel = "Loaded 4-Part Starter"
                    val created = listOf("hcsr04", "oled", "buzzer", "sg90").map { SystemBenchEngine.createBlankInstance(it, emptyList(), repo.content) }
                    parts = SystemBenchEngine.autoRoute(created, env, repo.content)
                }) { Text("4-Part Starter") }
                repo.content.tracks.forEach { tr ->
                    OutlinedButton(onClick = {
                        undoParts = parts; undoLabel = "Loaded Track ${tr.id}"
                        parts = SystemBenchEngine.createTrackPreset(tr.id, repo.content)
                    }) { Text("Track ${tr.id}") }
                }
                OutlinedButton(onClick = {
                    undoParts = parts; undoLabel = "Auto-routed pins"
                    parts = SystemBenchEngine.autoRoute(parts, env, repo.content)
                }) { Text("Auto-Route") }
                OutlinedButton(onClick = {
                    undoParts = parts; undoLabel = "Cleared bench"
                    parts = emptyList()
                }) { Text("Clear") }
            }
            Spacer(Modifier.height(6.dp))
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text("Wi-Fi ON (locks ADC2)", modifier = Modifier.weight(1f), fontSize = 12.sp, color = c.fg)
                Switch(checked = env.wifiOn, onCheckedChange = { env = env.copy(wifiOn = it) })
            }
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                FilterChip(selected = env.powerSource == BenchPowerSource.USB_5V, onClick = { env = env.copy(powerSource = BenchPowerSource.USB_5V) }, label = { Text("USB 5V") })
                FilterChip(selected = env.powerSource == BenchPowerSource.EXTERNAL_5V, onClick = { env = env.copy(powerSource = BenchPowerSource.EXTERNAL_5V) }, label = { Text("External 5V") })
            }
        }

        Row(modifier = Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            listOf("Modules (${parts.size})", "Checks (${result.findings.size})", "2D Schematic", "Snapshots & Blueprint").forEachIndexed { idx, lbl ->
                FilterChip(selected = benchTab == idx, onClick = { benchTab = idx }, label = { Text(lbl) })
            }
        }

        when (benchTab) {
            0 -> {
                var addMenu by remember { mutableStateOf(false) }
                AurixCard {
                    ExposedDropdownMenuBox(expanded = addMenu, onExpandedChange = { addMenu = !addMenu }) {
                        Button(onClick = { addMenu = true }, modifier = Modifier.menuAnchor(MenuAnchorType.PrimaryNotEditable, enabled = true)) {
                            Text("+ Add Part to Bench")
                        }
                        ExposedDropdownMenu(expanded = addMenu, onDismissRequest = { addMenu = false }) {
                            repo.content.parts.filter { it.id != "esp32" && it.pins.isNotEmpty() }.forEach { p ->
                                DropdownMenuItem(text = { Text(p.name) }, onClick = {
                                    val inst = SystemBenchEngine.createBlankInstance(p.id, parts, repo.content)
                                    parts = parts + inst
                                    selectedMarker = inst.id
                                    addMenu = false
                                })
                            }
                        }
                    }
                }
                parts.forEach { inst ->
                    val guide = guideMap[inst.partId] ?: return@forEach
                    AurixCard {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Text(inst.label, fontWeight = FontWeight.Bold, color = c.fg, modifier = Modifier.weight(1f).clickable { selectedMarker = inst.id })
                            OutlinedButton(onClick = {
                                undoParts = parts; undoLabel = "Removed ${inst.label}"
                                parts = parts.filterNot { it.id == inst.id }
                            }) { Text("Remove", fontSize = 11.sp) }
                        }
                        guide.pins.forEach { pin ->
                            var pinMenu by remember { mutableStateOf(false) }
                            Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.fillMaxWidth()) {
                                Text(pin.label, fontSize = 12.sp, fontWeight = FontWeight.SemiBold, color = c.fg, modifier = Modifier.weight(1f))
                                ExposedDropdownMenuBox(expanded = pinMenu, onExpandedChange = { pinMenu = !pinMenu }) {
                                    OutlinedButton(onClick = { pinMenu = true }, modifier = Modifier.menuAnchor(MenuAnchorType.PrimaryNotEditable, enabled = true)) {
                                        Text(inst.connections[pin.id]?.ifEmpty { "Unwired" } ?: "Unwired", fontSize = 11.sp)
                                    }
                                    ExposedDropdownMenu(expanded = pinMenu, onDismissRequest = { pinMenu = false }) {
                                        DropdownMenuItem(text = { Text("Unwired") }, onClick = {
                                            parts = parts.map { if (it.id == inst.id) it.copy(connections = it.connections - pin.id) else it }
                                            pinMenu = false
                                        })
                                        repo.content.pinOptions.forEach { opt ->
                                            DropdownMenuItem(text = { Text(opt.label) }, onClick = {
                                                parts = parts.map { if (it.id == inst.id) it.copy(connections = it.connections + (pin.id to opt.ref)) else it }
                                                pinMenu = false
                                            })
                                        }
                                    }
                                }
                            }
                        }
                        guide.wiringOptions.forEach { opt ->
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Text(opt.label, modifier = Modifier.weight(1f), fontSize = 11.sp, color = c.soft)
                                Switch(
                                    checked = inst.options[opt.id] ?: (opt.default == true),
                                    onCheckedChange = { checked ->
                                        parts = parts.map { if (it.id == inst.id) it.copy(options = it.options + (opt.id to checked)) else it }
                                    },
                                )
                            }
                        }
                    }
                }
            }

            1 -> AurixCard {
                Text("BOM: ${bom.totalJumperWires} wires • ${dividers.size} active dividers", fontSize = 12.sp, fontWeight = FontWeight.Bold, color = c.blueText)
                if (result.findings.isEmpty()) Text("No conflicts or electrical faults!", fontSize = 12.sp, color = c.greenText)
                result.findings.forEach { f ->
                    Column(Modifier.fillMaxWidth().padding(vertical = 3.dp).clip(RoundedCornerShape(8.dp)).background(c.paper3).padding(8.dp)) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Text(f.title, fontWeight = FontWeight.Bold, fontSize = 12.sp, color = if (f.severity == WiringSeverity.ERROR) c.redText else c.yellowText, modifier = Modifier.weight(1f))
                            f.instanceId?.let { iid ->
                                OutlinedButton(onClick = { selectedMarker = iid }) { Text("Inspect 3D", fontSize = 10.sp) }
                            }
                        }
                        Text(f.detail, fontSize = 11.sp, color = c.soft)
                    }
                }
            }

            2 -> AurixCard {
                SystemDiagram2DPanel(parts, result)
            }

            3 -> AurixCard {
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    Button(onClick = {
                        repo.saveBenchSnapshot("Bench (${parts.size} parts)", parts, env)
                        banner = "Saved local snapshot."
                    }) { Text("Save") }
                    OutlinedButton(onClick = {
                        clipboard.setText(AnnotatedString(BlueprintCodec.encodeToken(parts, env)))
                        banner = "Copied Share Token."
                    }) { Text("Token") }
                    OutlinedButton(onClick = {
                        clipboard.setText(AnnotatedString(BlueprintCodec.exportPrettyJson(parts, env)))
                        banner = "Copied Pretty JSON."
                    }) { Text("JSON") }
                }
                Spacer(Modifier.height(6.dp))
                OutlinedTextField(value = bpInput, onValueChange = { bpInput = it }, label = { Text("Paste JSON or ?bp= token") }, modifier = Modifier.fillMaxWidth())
                OutlinedButton(onClick = {
                    val dec = BlueprintCodec.decode(bpInput)
                    if (dec != null) {
                        undoParts = parts; undoLabel = "Imported blueprint"
                        parts = dec.parts; env = dec.env
                        banner = "Loaded ${dec.parts.size} parts."
                    } else {
                        banner = "Invalid blueprint payload."
                    }
                }) { Text("Import Blueprint") }
                HorizontalDivider(Modifier.padding(vertical = 8.dp))
                snapshots.forEach { snap ->
                    Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.fillMaxWidth()) {
                        Text(snap.name, modifier = Modifier.weight(1f).clickable {
                            undoParts = parts; undoLabel = "Loaded ${snap.name}"
                            parts = snap.parts; env = snap.env
                        }, color = c.fg, fontSize = 13.sp)
                        OutlinedButton(onClick = { repo.deleteBenchSnapshot(snap.id) }) { Text("Delete", fontSize = 11.sp) }
                    }
                }
            }
        }
    }
}
