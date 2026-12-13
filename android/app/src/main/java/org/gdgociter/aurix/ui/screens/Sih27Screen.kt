package org.gdgociter.aurix.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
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
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.Checkbox
import androidx.compose.material3.FilterChip
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Slider
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableDoubleStateOf
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.delay
import org.gdgociter.aurix.data.AurixRepository
import org.gdgociter.aurix.data.resetSihScorer
import org.gdgociter.aurix.data.setSihCriterionScore
import org.gdgociter.aurix.data.setSihProblemTitle
import org.gdgociter.aurix.domain.BatteryBudgetInput
import org.gdgociter.aurix.domain.Sih27Engine
import org.gdgociter.aurix.domain.SihIdeaFilter
import org.gdgociter.aurix.ui.theme.AurixBadge
import org.gdgociter.aurix.ui.theme.AurixCard
import org.gdgociter.aurix.ui.theme.BadgeTone
import org.gdgociter.aurix.ui.theme.LocalAurixColors
import org.gdgociter.aurix.ui.theme.SectionHeading
import org.gdgociter.aurix.ui.theme.shareTextFile

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun Sih27Screen(
    repo: AurixRepository,
    onOpenPart: (String) -> Unit = {},
    onOpenBench: () -> Unit = {},
) {
    val c = LocalAurixColors.current
    val ctx = LocalContext.current
    val uriHandler = LocalUriHandler.current
    val data = repo.content.sih27
    val bought by repo.sihBought.collectAsState()
    val sihScores by repo.sihScores.collectAsState()
    val sihProblemTitle by repo.sihProblemTitle.collectAsState()

    var tab by remember { mutableIntStateOf(0) }
    var expandedIds by remember { mutableStateOf(emptySet<String>()) }

    var awakeSec by remember { mutableDoubleStateOf(3.0) }
    var intervalMin by remember { mutableDoubleStateOf(5.0) }
    var awakeMa by remember { mutableDoubleStateOf(120.0) }
    var sleepMa by remember { mutableDoubleStateOf(1.0) }
    var capacityMah by remember { mutableDoubleStateOf(3000.0) }

    var query by remember { mutableStateOf("") }
    var tierFilter by remember { mutableStateOf("all") }
    var oddsFilter by remember { mutableStateOf("all") }
    var ownerFilter by remember { mutableStateOf("all") }
    var showComparison by remember { mutableStateOf(true) }
    var useFallback by remember { mutableStateOf(false) }

    var timerRunning by remember { mutableStateOf(false) }
    var timerSec by remember { mutableIntStateOf(0) }
    LaunchedEffect(timerRunning) {
        while (timerRunning && timerSec < 180) {
            delay(1000)
            if (timerRunning) timerSec++
        }
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        AurixCard(accentBar = c.blue) {
            Row(modifier = Modifier.fillMaxWidth(), verticalAlignment = Alignment.Top) {
                Column(Modifier.weight(1f)) {
                    AurixBadge(data.meta.label, BadgeTone.BLUE)
                    Spacer(Modifier.height(4.dp))
                    Text(data.meta.title, fontSize = 18.sp, fontWeight = FontWeight.Bold, color = c.fg)
                    Text("${data.meta.date} • ${data.meta.author}", fontSize = 11.sp, color = c.muted)
                }
                OutlinedButton(onClick = onOpenBench) {
                    Text("3D Bench", fontSize = 11.sp)
                }
            }
            Spacer(Modifier.height(6.dp))
            FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                data.meta.sources.forEach { src ->
                    FilterChip(
                        selected = false,
                        onClick = { runCatching { uriHandler.openUri(src.href) } },
                        label = { Text(src.label, fontSize = 11.sp) },
                    )
                }
            }
        }

        val tabs = listOf("Landscape", "Platform", "8 Ideas", "Teams", "Playbooks", "Buying & Risk")
        Row(modifier = Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            tabs.forEachIndexed { idx, lbl ->
                FilterChip(selected = tab == idx, onClick = { tab = idx }, label = { Text(lbl) })
            }
        }

        when (tab) {
            0 -> {
                val land = data.problemLandscape
                val maxShift = maxOf(1, land.categoryShifts.maxOfOrNull { maxOf(it.fromCount ?: 0, it.toCount ?: 0) } ?: 10)
                AurixCard {
                    Text(land.intro, fontSize = 13.sp, color = c.soft)
                    Spacer(Modifier.height(4.dp))
                    Text(land.corpusNote, fontSize = 11.sp, color = c.muted)
                    Spacer(Modifier.height(8.dp))
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                        StatChip("Reviewed", "${land.totals.totalReviewed}", Modifier.weight(1f))
                        StatChip("2026 Devices", "${land.totals.deviceProblems2026}", Modifier.weight(1f))
                        StatChip("Answered", "${land.totals.answered2026FullOrPart}", Modifier.weight(1f))
                    }
                }
                AurixCard {
                    Text("Category Shifts (2023 -> 2026)", fontWeight = FontWeight.Bold, color = c.fg)
                    land.categoryShifts.forEach { m ->
                        Spacer(Modifier.height(6.dp))
                        Row(Modifier.fillMaxWidth()) {
                            Text(m.label, fontWeight = FontWeight.SemiBold, fontSize = 12.sp, color = c.fg, modifier = Modifier.weight(1f))
                            if (m.fromCount != null && m.toCount != null) {
                                Text("${m.fromCount} -> ${m.toCount}", fontWeight = FontWeight.Bold, fontSize = 12.sp, color = c.blueText)
                            }
                        }
                        if (m.fromCount != null && m.toCount != null) {
                            LinearProgressIndicator(progress = { m.fromCount.toFloat() / maxShift }, color = c.muted, modifier = Modifier.fillMaxWidth().height(4.dp))
                            Spacer(Modifier.height(2.dp))
                            LinearProgressIndicator(progress = { m.toCount.toFloat() / maxShift }, color = c.green, modifier = Modifier.fillMaxWidth().height(6.dp))
                        }
                        Text(m.detail, fontSize = 11.sp, color = c.muted)
                    }
                }
                AurixCard {
                    Text("2026 Hardware Telemetry Shares", fontWeight = FontWeight.Bold, color = c.fg)
                    land.shareMetrics2026.forEach { sh ->
                        Spacer(Modifier.height(4.dp))
                        Row(Modifier.fillMaxWidth()) {
                            Text(sh.label, fontSize = 12.sp, color = c.fg, modifier = Modifier.weight(1f))
                            Text("${sh.ratio} (${sh.pct}%)", fontSize = 12.sp, fontWeight = FontWeight.Bold, color = c.blueText)
                        }
                        LinearProgressIndicator(progress = { sh.pct / 100f }, modifier = Modifier.fillMaxWidth())
                    }
                    Spacer(Modifier.height(6.dp))
                    Text(land.buildOrder, fontSize = 12.sp, fontWeight = FontWeight.SemiBold, color = c.soft)
                }
                land.crucialDetails.forEach { d ->
                    AurixCard {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Text(d.title, fontWeight = FontWeight.Bold, color = c.fg, modifier = Modifier.weight(1f))
                            AurixBadge(d.headlineStat, BadgeTone.BLUE)
                        }
                        Text(d.summary, fontSize = 12.sp, color = c.soft)
                        d.boards?.forEach { b -> Text("• ${b.name} (${b.count}): ${b.problems.joinToString()}", fontSize = 11.sp, color = c.muted) }
                        d.note?.let { Text(it, fontSize = 11.sp, color = c.yellowText) }
                    }
                }
            }

            1 -> {
                AurixCard {
                    Text(data.platformSummary, fontWeight = FontWeight.SemiBold, fontSize = 13.sp, color = c.fg)
                    Text(data.platformPriceCaveat, fontSize = 11.sp, color = c.yellowText)
                    HorizontalDivider(Modifier.padding(vertical = 8.dp))
                    data.platformRules.forEach { r ->
                        Text("${r.number}. ${r.title}", fontWeight = FontWeight.Bold, fontSize = 12.sp, color = c.fg)
                        Text(r.body, fontSize = 11.sp, color = c.muted)
                        Spacer(Modifier.height(4.dp))
                    }
                }
                AurixCard {
                    Text("4 Shared Platform Tiers", fontWeight = FontWeight.Bold, color = c.fg)
                    data.platformTiers.forEach { t ->
                        Column(Modifier.fillMaxWidth().padding(vertical = 4.dp).clip(RoundedCornerShape(8.dp)).background(c.paper3).padding(8.dp)) {
                            Row {
                                Text("Tier ${t.tier}: ${t.name}", fontWeight = FontWeight.Bold, fontSize = 12.sp, color = c.fg, modifier = Modifier.weight(1f))
                                AurixBadge(t.costLabel, BadgeTone.GREEN)
                            }
                            Text(t.whatItAdds, fontSize = 11.sp, color = c.soft)
                            Text("Parts: ${t.parts}", fontSize = 10.sp, color = c.muted)
                        }
                    }
                }
                AurixCard {
                    Text("Edge AI 3-Level Hierarchy", fontWeight = FontWeight.Bold, color = c.fg)
                    Text(data.edgeAiTier.intro, fontSize = 11.sp, color = c.soft)
                    data.edgeAiTier.levels.forEach { l ->
                        Text("Level ${l.level} (${l.target}): ${l.useCases}", fontSize = 11.sp, color = c.muted)
                    }
                    Text("UNO Q: ${data.edgeAiTier.unoQNote}", fontSize = 10.sp, color = c.muted)
                    Text(data.edgeAiTier.confidenceRule, fontSize = 11.sp, fontWeight = FontWeight.Bold, color = c.yellowText)
                }
                val batRes = Sih27Engine.estimateBatteryDays(BatteryBudgetInput(awakeSec, intervalMin, awakeMa, sleepMa, capacityMah))
                AurixCard {
                    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                        Text("Interactive Battery Budget", fontWeight = FontWeight.Bold, color = c.fg, modifier = Modifier.weight(1f))
                        OutlinedButton(onClick = { awakeSec = 3.0; intervalMin = 5.0; awakeMa = 120.0; sleepMa = 1.0; capacityMah = 3000.0 }) {
                            Text("Reset", fontSize = 11.sp)
                        }
                    }
                    Text("Awake ${awakeSec.toInt()}s @ ${awakeMa.toInt()} mA • Sleep ${"%.1f".format(sleepMa)} mA • Every ${intervalMin.toInt()}m", fontSize = 11.sp, color = c.soft)
                    Slider(value = awakeSec.toFloat(), onValueChange = { awakeSec = it.toDouble() }, valueRange = 1f..30f)
                    Slider(value = awakeMa.toFloat(), onValueChange = { awakeMa = it.toDouble() }, valueRange = 40f..350f)
                    Slider(value = sleepMa.toFloat(), onValueChange = { sleepMa = it.toDouble() }, valueRange = 0.1f..5.0f)
                    Slider(value = intervalMin.toFloat(), onValueChange = { intervalMin = it.toDouble() }, valueRange = 1f..30f)
                    Text("Battery: ${capacityMah.toInt()} mAh", fontSize = 11.sp, color = c.soft)
                    Slider(value = capacityMah.toFloat(), onValueChange = { capacityMah = it.toDouble() }, valueRange = 1200f..6000f)
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        StatChip("Avg draw", "${batRes.averageMa} mA", Modifier.weight(1f))
                        StatChip("Paper life", "${batRes.paperDays} d", Modifier.weight(1f))
                        StatChip("Field (50%)", "${batRes.fieldDays} d", Modifier.weight(1f))
                    }
                }
            }

            2 -> {
                val filtered = Sih27Engine.filterIdeas(data.ideas, SihIdeaFilter(tierFilter, oddsFilter, ownerFilter, query))
                AurixCard {
                    OutlinedTextField(value = query, onValueChange = { query = it }, label = { Text("Search idea, problem (e.g. 26178), or part") }, modifier = Modifier.fillMaxWidth())
                    Row(modifier = Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        listOf("all" to "All Tiers", "tier-1" to "Tier 1", "tier-1-2" to "Tiers 1+2", "tier-3" to "Tier 3", "code" to "Code").forEach { (id, lbl) ->
                            FilterChip(selected = tierFilter == id, onClick = { tierFilter = id }, label = { Text(lbl) })
                        }
                    }
                    Row(modifier = Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        listOf("all" to "All Odds", "Very likely" to "Very likely", "Likely" to "Likely", "Possible" to "Possible").forEach { (id, lbl) ->
                            FilterChip(selected = oddsFilter == id, onClick = { oddsFilter = id }, label = { Text(lbl) })
                        }
                        listOf("all" to "Both Teams", "iter" to "ITER", "gdgoc" to "GDGoC").forEach { (id, lbl) ->
                            FilterChip(selected = ownerFilter == id, onClick = { ownerFilter = id }, label = { Text(lbl) })
                        }
                    }
                    Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.fillMaxWidth()) {
                        OutlinedButton(onClick = {
                            expandedIds = if (expandedIds.size == filtered.size) emptySet() else filtered.map { it.id }.toSet()
                        }) {
                            Text(if (expandedIds.size == filtered.size) "Collapse All" else "Expand All", fontSize = 11.sp)
                        }
                        Spacer(Modifier.weight(1f))
                        Text("Table", fontSize = 11.sp, color = c.muted)
                        Switch(checked = showComparison, onCheckedChange = { showComparison = it })
                    }
                }
                if (showComparison) {
                    AurixCard {
                        Text("Ranked 8 Ideas Matrix", fontWeight = FontWeight.Bold, color = c.fg)
                        filtered.forEach { idea ->
                            Row(modifier = Modifier.fillMaxWidth().padding(vertical = 3.dp)) {
                                Text("#${idea.rank} ${idea.name}", fontWeight = FontWeight.Bold, fontSize = 12.sp, color = c.fg, modifier = Modifier.weight(1.3f))
                                Text(idea.bestOdds, fontSize = 11.sp, color = c.greenText, modifier = Modifier.weight(0.9f))
                                Text("${idea.costLabel} • ${idea.buildHours}h", fontSize = 11.sp, color = c.blueText)
                            }
                        }
                    }
                }
                filtered.forEach { idea ->
                    val open = idea.id in expandedIds
                    AurixCard {
                        Column(Modifier.clickable { expandedIds = if (open) expandedIds - idea.id else expandedIds + idea.id }) {
                            Row(verticalAlignment = Alignment.Top) {
                                Column(Modifier.weight(1f)) {
                                    Text("#${idea.rank} ${idea.name}", fontWeight = FontWeight.Bold, color = c.fg)
                                    Text(idea.tagline, fontSize = 12.sp, color = c.soft)
                                    Text("Answers: ${idea.answersSummary} • ${idea.costLabel} • ${idea.buildHours}h", fontSize = 11.sp, color = c.muted)
                                }
                                AurixBadge(idea.platform, BadgeTone.BLUE)
                            }
                        }
                        if (open) {
                            HorizontalDivider(Modifier.padding(vertical = 6.dp))
                            if (idea.aurixParts.isNotEmpty()) {
                                FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                    idea.aurixParts.forEach { pid ->
                                        FilterChip(selected = false, onClick = { onOpenPart(pid) }, label = { Text("3D: ${repo.content.partShort[pid] ?: pid}", fontSize = 11.sp) })
                                    }
                                }
                            }
                            Text("Summary: ${idea.summary}", fontSize = 12.sp, color = c.soft)
                            Text("Fits: ${idea.fits}", fontSize = 11.sp, color = c.muted)
                            Text("Parts: ${idea.partsAndCost}", fontSize = 11.sp, color = c.muted)
                            Text("Demo: ${idea.demo}", fontSize = 11.sp, color = c.greenText)
                            Text("Limits: ${idea.limits}", fontSize = 11.sp, color = c.yellowText)
                        }
                    }
                }
                AurixCard {
                    Text("Not Covered (${data.ideasNotes.outside22.count}/${data.ideasNotes.outside22.total2026})", fontWeight = FontWeight.Bold, color = c.fg)
                    Text(data.ideasNotes.outside22.summary, fontSize = 11.sp, color = c.soft)
                    data.ideasNotes.outside22.examples.forEach { ex -> Text("• ${ex.category}: ${ex.problems.joinToString()}", fontSize = 10.sp, color = c.muted) }
                }
            }

            3 -> {
                val path = if (useFallback) data.iterTeam.fallbackPath else data.iterTeam.fullPath
                AurixCard {
                    Text("ITER Core Team Ownership", fontWeight = FontWeight.Bold, color = c.fg)
                    Text(data.iterTeam.summary, fontSize = 12.sp, color = c.soft)
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Text("165-hr fallback path", modifier = Modifier.weight(1f), fontSize = 12.sp, color = c.fg)
                        Switch(checked = useFallback, onCheckedChange = { useFallback = it })
                    }
                    Text("${path.totalHours} hrs • ${path.weeklyRate}", fontWeight = FontWeight.Bold, color = c.blueText)
                    path.breakdown.forEach { b ->
                        Row(Modifier.fillMaxWidth()) {
                            Text(b.item, fontSize = 11.sp, color = c.soft, modifier = Modifier.weight(1f))
                            Text("${b.hours} h", fontSize = 11.sp, color = c.muted)
                        }
                    }
                    HorizontalDivider(Modifier.padding(vertical = 6.dp))
                    data.iterTeam.seats.forEach { s ->
                        Text("${s.seat} (${s.hours?.let { "${it}h" } ?: "plan"}): ${s.builds}", fontSize = 11.sp, color = c.soft)
                    }
                }
                AurixCard {
                    Text("12 GDGoC Workshop Teams", fontWeight = FontWeight.Bold, color = c.fg)
                    data.gdgocWorkshopPairs.forEach { p ->
                        Text("${p.theme} -> ${p.idea}", fontWeight = FontWeight.Bold, fontSize = 12.sp, color = c.fg)
                        Text("${p.split} (${p.topUp})", fontSize = 11.sp, color = c.muted)
                    }
                }
                AurixCard {
                    Text("Chapter Operations", fontWeight = FontWeight.Bold, color = c.fg)
                    data.chapterOperations.forEach { op ->
                        Text("• ${op.title}: ${op.body}", fontSize = 11.sp, color = c.soft)
                    }
                }
            }

            4 -> {
                val pb = data.playbooks
                AurixCard {
                    Text("Map Problem in 3 Days", fontWeight = FontWeight.Bold, color = c.fg)
                    pb.mapInThreeDays.forEachIndexed { idx, line -> Text("${idx + 1}. $line", fontSize = 11.sp, color = c.soft) }
                    Text("Pass rule: ${pb.passCriteriaFirst}", fontSize = 11.sp, fontWeight = FontWeight.Bold, color = c.yellowText)
                    HorizontalDivider(Modifier.padding(vertical = 6.dp))
                    Text("Cut first: ${pb.cutInOrder.joinToString()}", fontSize = 11.sp, color = c.muted)
                    Text("Never cut: ${pb.neverCut.joinToString()}", fontSize = 11.sp, fontWeight = FontWeight.Bold, color = c.greenText)
                }
                AurixCard {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Text("3-Minute Demo Timer", fontWeight = FontWeight.Bold, color = c.fg, modifier = Modifier.weight(1f))
                        Text("$timerSec / 180 s", fontWeight = FontWeight.Bold, fontFamily = FontFamily.Monospace, color = c.blueText)
                    }
                    LinearProgressIndicator(progress = { (timerSec / 180f).coerceIn(0f, 1f) }, modifier = Modifier.fillMaxWidth())
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Button(onClick = { timerRunning = !timerRunning }) { Text(if (timerRunning) "Pause" else "Start") }
                        OutlinedButton(onClick = {
                            var cum = 0
                            for (st in pb.threeMinuteDemo) {
                                cum += st.seconds
                                if (cum > timerSec) { timerSec = cum; break }
                            }
                        }) { Text("Next") }
                        OutlinedButton(onClick = { timerRunning = false; timerSec = 0 }) { Text("Reset") }
                    }
                    Text(pb.demoBackupRule, fontSize = 11.sp, color = c.yellowText)
                    pb.threeMinuteDemo.forEach { st -> Text("${st.step}. ${st.label} (${st.seconds}s): ${st.action}", fontSize = 11.sp, color = c.muted) }
                }
                val criteria = listOf(
                    "s1" to "Real field sensing/actuation fits platform",
                    "s2" to "Sponsor sensor sourceable in 2 weeks",
                    "s3" to "Numeric bench pass criterion before wiring",
                    "s4" to "Offline alarm + SD logging natural fit",
                    "s5" to "Measurable against a reference instrument",
                    "s6" to "Works without live cloud connection",
                    "s7" to "Fits ESP32-S3 + LoRa / Pi 5 cleanly",
                )
                val passed = criteria.count { (sihScores[it.first] ?: 0) >= 2 }
                val score = Sih27Engine.augustProblemScore(passed)
                AurixCard {
                    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                        Text("Persisted August 7-Pt Scorer", fontWeight = FontWeight.Bold, color = c.fg, modifier = Modifier.weight(1f))
                        OutlinedButton(onClick = { repo.resetSihScorer() }) { Text("Reset", fontSize = 11.sp) }
                    }
                    OutlinedTextField(
                        value = sihProblemTitle,
                        onValueChange = { repo.setSihProblemTitle(it) },
                        label = { Text("Problem Title / PS ID") },
                        modifier = Modifier.fillMaxWidth(),
                    )
                    criteria.forEach { (id, lbl) ->
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Checkbox(checked = (sihScores[id] ?: 0) >= 2, onCheckedChange = { repo.setSihCriterionScore(id, if (it) 2 else 0) })
                            Text(lbl, fontSize = 12.sp, color = c.soft)
                        }
                    }
                    Text("Score: $passed/7 (${score.pct}%) — ${score.recommendation}", fontSize = 12.sp, fontWeight = FontWeight.Bold, color = if (score.pct >= 70) c.greenText else c.yellowText)
                    OutlinedButton(onClick = { shareTextFile(ctx, "sih27-test-log.csv", Sih27Engine.testLogCsvTemplate(), "text/csv") }) {
                        Text("Share Reference Test Log CSV Template")
                    }
                }
            }

            5 -> {
                val boughtList = data.stagedPurchasing.filter { bought[it.id] == true }
                val minSum = boughtList.sumOf { it.minInr }
                val maxSum = boughtList.sumOf { it.maxInr }
                AurixCard {
                    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Text("Staged Purchasing Checklist", fontWeight = FontWeight.Bold, color = c.fg)
                            Text(data.buyingNotes.teamTotals, fontSize = 11.sp, color = c.muted)
                        }
                        AurixBadge("INR $minSum-$maxSum", BadgeTone.GREEN)
                    }
                    data.stagedPurchasing.forEach { st ->
                        val chk = bought[st.id] == true
                        Row(verticalAlignment = Alignment.Top, modifier = Modifier.fillMaxWidth().clickable { repo.toggleSihStageBought(st.id) }.padding(vertical = 4.dp)) {
                            Checkbox(checked = chk, onCheckedChange = { repo.toggleSihStageBought(st.id) })
                            Column(Modifier.weight(1f)) {
                                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                    Text("By ${st.by}: ${st.buy}", fontWeight = FontWeight.Bold, fontSize = 12.sp, color = c.fg)
                                    if (st.isChapterShelf == true) AurixBadge("Chapter budget", BadgeTone.YELLOW)
                                }
                                Text("${st.costLabel} • ${st.whyThen}", fontSize = 11.sp, color = c.muted)
                            }
                        }
                    }
                }
                AurixCard {
                    Text("Risk Register", fontWeight = FontWeight.Bold, color = c.fg)
                    data.riskRegister.forEach { r ->
                        Text("• ${r.risk}: ${r.impact} | Fallback: ${r.fallback}", fontSize = 11.sp, color = c.soft)
                    }
                }
            }
        }
    }
}

@Composable
private fun StatChip(label: String, value: String, modifier: Modifier = Modifier) {
    val c = LocalAurixColors.current
    Column(
        horizontalAlignment = Alignment.CenterHorizontally,
        modifier = modifier
            .clip(RoundedCornerShape(8.dp))
            .background(c.paper3)
            .padding(8.dp),
    ) {
        Text(value, fontWeight = FontWeight.Bold, fontSize = 14.sp, color = c.blueText)
        Text(label, fontSize = 10.sp, color = c.muted)
    }
}
