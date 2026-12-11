package org.gdgociter.aurix.ui.screens

import androidx.compose.foundation.Canvas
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
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.ExpandLess
import androidx.compose.material.icons.filled.ExpandMore
import androidx.compose.material.icons.filled.Share
import androidx.compose.material3.Button
import androidx.compose.material3.Checkbox
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.delay
import org.gdgociter.aurix.data.AurixRepository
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
fun Sih27Screen(repo: AurixRepository) {
    val c = LocalAurixColors.current
    val ctx = LocalContext.current
    val data = repo.content.sih27
    val bought by repo.sihBought.collectAsState()

    var tab by remember { mutableIntStateOf(0) }
    var expandAll by remember { mutableStateOf(false) }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        SectionHeading(data.meta.title, "${data.meta.label} • ${data.meta.date} • ${data.meta.author}")

        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
            AurixBadge("156 Problems / 12 Kinds", BadgeTone.BLUE)
            AurixBadge("8 Ideas -> 16/38", BadgeTone.GREEN)
            OutlinedButton(onClick = { expandAll = !expandAll }) {
                Text(if (expandAll) "Tabbed View" else "Expand All")
            }
        }

        if (!expandAll) {
            Row(modifier = Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                listOf("Overview", "Platform & Power", "8 Project Ideas", "Teams & Buying", "Playbooks & Timer", "Risks & Trust").forEachIndexed { idx, label ->
                    FilterChip(selected = tab == idx, onClick = { tab = idx }, label = { Text(label) })
                }
            }
        }

        val show: (Int) -> Boolean = { idx -> expandAll || tab == idx }

        if (show(0)) {
            val L = data.problemLandscape
            AurixCard(accentBar = c.blue) {
                Text("2023–2026 Problem Corpus (${L.totals.totalReviewed})", fontWeight = FontWeight.Bold, color = c.fg)
                Text(L.intro, fontSize = 13.sp, color = c.soft)
                Spacer(Modifier.height(8.dp))
                Text(L.corpusNote, fontSize = 12.sp, color = c.muted)
            }
            AurixCard {
                Text("Share Metrics (2026 & Multi-Year)", fontWeight = FontWeight.Bold, color = c.fg)
                Spacer(Modifier.height(8.dp))
                L.shareMetrics2026.forEach { m ->
                    Text("${m.label} — ${m.ratio} (${m.pct}%)", fontSize = 12.sp, color = c.soft)
                    Box(Modifier.fillMaxWidth().height(10.dp).padding(vertical = 2.dp)) {
                        Canvas(Modifier.fillMaxSize()) {
                            drawRect(c.paper3, size = size)
                            drawRect(c.accent, size = Size(size.width * (m.pct / 100f), size.height))
                        }
                    }
                }
            }
            L.categoryShifts.forEach { sh ->
                val tone = when (sh.tone) {
                    "red" -> BadgeTone.RED
                    "green" -> BadgeTone.GREEN
                    "yellow" -> BadgeTone.YELLOW
                    "blue" -> BadgeTone.BLUE
                    else -> BadgeTone.NEUTRAL
                }
                AurixCard {
                    Row(horizontalArrangement = Arrangement.SpaceBetween, modifier = Modifier.fillMaxWidth()) {
                        Text(sh.label, fontWeight = FontWeight.SemiBold, color = c.fg)
                        AurixBadge(sh.summary, tone)
                    }
                    Text(sh.detail, fontSize = 12.sp, color = c.muted)
                }
            }
            L.crucialDetails.forEach { det ->
                AurixCard(accentBar = c.green) {
                    Row(horizontalArrangement = Arrangement.SpaceBetween, modifier = Modifier.fillMaxWidth()) {
                        Text(det.title, fontWeight = FontWeight.Bold, color = c.fg, modifier = Modifier.weight(1f))
                        AurixBadge(det.headlineStat, BadgeTone.BLUE)
                    }
                    Text(det.summary, fontSize = 13.sp, color = c.soft)
                    det.boards?.forEach { b ->
                        Text("• ${b.name} (${b.count}): ${b.problems.joinToString(", ")}", fontFamily = FontFamily.Monospace, fontSize = 11.sp, color = c.blueText)
                    }
                }
            }
        }

        if (show(1)) {
            SectionHeading("Five Rules & Tiers 0–3", data.platformSummary)
            data.platformRules.forEach { r ->
                AurixCard {
                    Text("${r.number}. ${r.title}", fontWeight = FontWeight.Bold, color = c.fg)
                    Text(r.body, fontSize = 13.sp, color = c.soft)
                }
            }
            data.platformTiers.forEach { t ->
                AurixCard(accentBar = c.blue) {
                    Row(horizontalArrangement = Arrangement.SpaceBetween, modifier = Modifier.fillMaxWidth()) {
                        Text("Tier ${t.tier}: ${t.name}", fontWeight = FontWeight.Bold, color = c.fg)
                        AurixBadge(t.costLabel, BadgeTone.GREEN)
                    }
                    Text(t.whatItAdds, fontSize = 13.sp, color = c.soft)
                    Text("Parts: ${t.parts}", fontSize = 12.sp, color = c.muted)
                }
            }

            // Interactive 18650 Battery Calculator
            var awakeStr by remember { mutableStateOf("3") }
            var intMinStr by remember { mutableStateOf("5") }
            var awakeMaStr by remember { mutableStateOf("120") }
            var sleepMaStr by remember { mutableStateOf("1") }
            var mahStr by remember { mutableStateOf("3000") }
            val bat = Sih27Engine.estimateBatteryDays(
                BatteryBudgetInput(
                    awakeStr.toDoubleOrNull() ?: 3.0,
                    intMinStr.toDoubleOrNull() ?: 5.0,
                    awakeMaStr.toDoubleOrNull() ?: 120.0,
                    sleepMaStr.toDoubleOrNull() ?: 1.0,
                    mahStr.toDoubleOrNull() ?: 3000.0,
                ),
            )
            AurixCard(accentBar = c.green) {
                Text("18650 Node Power & Battery Calculator", fontWeight = FontWeight.Bold, color = c.fg)
                Spacer(Modifier.height(6.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(value = awakeStr, onValueChange = { awakeStr = it }, label = { Text("Awake (s)") }, modifier = Modifier.weight(1f))
                    OutlinedTextField(value = intMinStr, onValueChange = { intMinStr = it }, label = { Text("Every (min)") }, modifier = Modifier.weight(1f))
                }
                Spacer(Modifier.height(6.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(value = awakeMaStr, onValueChange = { awakeMaStr = it }, label = { Text("Awake mA") }, modifier = Modifier.weight(1f))
                    OutlinedTextField(value = sleepMaStr, onValueChange = { sleepMaStr = it }, label = { Text("Sleep mA") }, modifier = Modifier.weight(1f))
                    OutlinedTextField(value = mahStr, onValueChange = { mahStr = it }, label = { Text("Cell mAh") }, modifier = Modifier.weight(1f))
                }
                Spacer(Modifier.height(8.dp))
                Text(
                    "Avg ${bat.averageMa} mA • Duty ${bat.dutyPct}% • Paper ${bat.paperDays}d • Field ${bat.fieldDays}d",
                    fontFamily = FontFamily.Monospace,
                    fontWeight = FontWeight.Bold,
                    color = c.greenText,
                )
            }
            data.coreSubsystems.forEach { sub ->
                AurixCard {
                    Row(horizontalArrangement = Arrangement.SpaceBetween, modifier = Modifier.fillMaxWidth()) {
                        Text(sub.title, fontWeight = FontWeight.Bold, color = c.fg)
                        AurixBadge(sub.keyBadge, BadgeTone.BLUE)
                    }
                    Text(sub.summary, fontSize = 13.sp, color = c.soft)
                    sub.specs.forEach { sp -> Text("• $sp", fontSize = 12.sp, color = c.muted) }
                    sub.watchout?.let { Text("Watch out: $it", fontSize = 12.sp, color = c.yellowText) }
                }
            }
        }

        if (show(2)) {
            var q by remember { mutableStateOf("") }
            var tierFilter by remember { mutableStateOf("all") }
            var ownerFilter by remember { mutableStateOf("all") }
            var expandedId by remember { mutableStateOf<String?>("chill-watch") }
            val filtered = Sih27Engine.filterIdeas(data.ideas, SihIdeaFilter(tierFilter, "all", ownerFilter, q))

            SectionHeading("Eight Ranked Hardware Ideas", data.ideasNotes.coverageSummary)
            OutlinedTextField(value = q, onValueChange = { q = it }, label = { Text("Filter by problem ID (26178), sensor, limit...") }, modifier = Modifier.fillMaxWidth())
            Row(modifier = Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                listOf("all" to "All Tiers", "tier-1" to "Tier 1", "tier-1-2" to "LoRa 1+2", "tier-3" to "Edge AI", "code" to "Code/BLE").forEach { (id, lbl) ->
                    FilterChip(selected = tierFilter == id, onClick = { tierFilter = id }, label = { Text(lbl) })
                }
                FilterChip(selected = ownerFilter == "iter", onClick = { ownerFilter = if (ownerFilter == "iter") "all" else "iter" }, label = { Text("ITER (5)") })
                FilterChip(selected = ownerFilter == "gdgoc", onClick = { ownerFilter = if (ownerFilter == "gdgoc") "all" else "gdgoc" }, label = { Text("GDGoC (6)") })
            }

            filtered.forEach { idea ->
                val isOpen = expandAll || expandedId == idea.id
                AurixCard(
                    accentBar = if (idea.bestOdds == "Very likely") c.green else c.blue,
                    modifier = Modifier.clickable { expandedId = if (expandedId == idea.id) null else idea.id },
                ) {
                    Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.fillMaxWidth()) {
                        Column(Modifier.weight(1f)) {
                            Text("0${idea.rank}. ${idea.name} — ${idea.tagline}", fontWeight = FontWeight.Bold, color = c.fg)
                            Row(horizontalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.padding(top = 4.dp)) {
                                AurixBadge(idea.bestOdds, if (idea.bestOdds == "Very likely") BadgeTone.GREEN else BadgeTone.BLUE)
                                AurixBadge("₹${idea.costLabel}", BadgeTone.NEUTRAL)
                                AurixBadge("${idea.buildHours}h", BadgeTone.NEUTRAL)
                            }
                        }
                        Icon(if (isOpen) Icons.Default.ExpandLess else Icons.Default.ExpandMore, contentDescription = null, tint = c.muted)
                    }
                    if (isOpen) {
                        Spacer(Modifier.height(8.dp))
                        Text(idea.summary, fontSize = 13.sp, color = c.soft)
                        Spacer(Modifier.height(4.dp))
                        Text("Fits: ${idea.fits}", fontSize = 12.sp, color = c.muted)
                        Text("Parts: ${idea.partsAndCost}", fontSize = 12.sp, color = c.soft)
                        Text("Demo: ${idea.demo}", fontSize = 12.sp, color = c.blueText)
                        Text("Limits: ${idea.limits}", fontSize = 12.sp, color = c.yellowText)
                    }
                }
            }
        }

        if (show(3)) {
            var solo165 by remember { mutableStateOf(false) }
            val pathOpt = if (solo165) data.iterTeam.fallbackPath else data.iterTeam.fullPath

            SectionHeading("ITER Team & 12 Workshop Pairs", data.iterTeam.summary)
            AurixCard(accentBar = c.blue) {
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    FilterChip(selected = !solo165, onClick = { solo165 = false }, label = { Text("Full (${data.iterTeam.fullPath.totalHours}h)") })
                    FilterChip(selected = solo165, onClick = { solo165 = true }, label = { Text("Fallback (${data.iterTeam.fallbackPath.totalHours}h)") })
                }
                Text(pathOpt.weeklyRate, fontSize = 12.sp, color = c.blueText, fontWeight = FontWeight.Medium)
                Spacer(Modifier.height(6.dp))
                data.iterTeam.seats.forEach { s ->
                    Text("• ${s.seat}: ${s.builds} (${s.hours?.let { "${it}h" } ?: s.note.orEmpty()})", fontSize = 12.sp, color = c.soft)
                }
            }
            data.gdgocWorkshopPairs.forEach { pair ->
                AurixCard {
                    Row(horizontalArrangement = Arrangement.SpaceBetween, modifier = Modifier.fillMaxWidth()) {
                        Text(pair.theme, fontWeight = FontWeight.Bold, color = c.fg, modifier = Modifier.weight(1f))
                        AurixBadge(pair.idea, BadgeTone.BLUE)
                    }
                    Text(pair.split, fontSize = 12.sp, color = c.soft)
                    Text("Top-up: ${pair.topUp}", fontFamily = FontFamily.Monospace, fontSize = 11.sp, color = c.yellowText)
                }
            }

            SectionHeading("Staged Procurement (Saved in Room DB)")
            data.stagedPurchasing.forEach { st ->
                val checked = bought[st.id] == true
                AurixCard {
                    Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.fillMaxWidth().clickable { repo.toggleSihStageBought(st.id) }) {
                        Checkbox(checked = checked, onCheckedChange = { repo.toggleSihStageBought(st.id) })
                        Column(Modifier.weight(1f)) {
                            Text("${st.by}: ${st.buy}", fontWeight = FontWeight.Bold, color = c.fg)
                            Text("₹${st.costLabel} — ${st.whyThen}", fontSize = 12.sp, color = c.muted)
                        }
                    }
                }
            }
        }

        if (show(4)) {
            val pb = data.playbooks
            val augChecks = remember { mutableStateListOf(false, false, false, false, false, false, false) }
            val augRes = Sih27Engine.augustProblemScore(augChecks.count { it })

            // 3-Minute Live Rehearsal Timer
            val steps = pb.threeMinuteDemo
            var stepIdx by remember { mutableIntStateOf(0) }
            var secsLeft by remember { mutableIntStateOf(steps.firstOrNull()?.seconds ?: 15) }
            var running by remember { mutableStateOf(false) }

            LaunchedEffect(running, stepIdx) {
                while (running) {
                    delay(1000)
                    if (secsLeft > 1) {
                        secsLeft -= 1
                    } else if (stepIdx + 1 < steps.size) {
                        stepIdx += 1
                        secsLeft = steps[stepIdx].seconds
                    } else {
                        running = false
                        secsLeft = 0
                    }
                }
            }

            SectionHeading("From Problem to Demo & 36h Drill", pb.runwayNote)

            AurixCard(accentBar = c.blue) {
                Row(horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically, modifier = Modifier.fillMaxWidth()) {
                    Text("3-Minute Demo Timer", fontWeight = FontWeight.Bold, color = c.fg)
                    Text("${secsLeft}s left • Step ${stepIdx + 1}/${steps.size}", fontFamily = FontFamily.Monospace, fontWeight = FontWeight.Bold, color = c.blueText)
                }
                Text(steps.getOrNull(stepIdx)?.action ?: "", fontSize = 13.sp, color = c.soft)
                Spacer(Modifier.height(8.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Button(onClick = { running = !running }) { Text(if (running) "Pause" else "Start") }
                    OutlinedButton(onClick = {
                        running = false; stepIdx = 0; secsLeft = steps.firstOrNull()?.seconds ?: 15
                    }) { Text("Reset") }
                    OutlinedButton(onClick = {
                        if (stepIdx + 1 < steps.size) {
                            stepIdx += 1; secsLeft = steps[stepIdx].seconds
                        }
                    }) { Text("Next") }
                }
            }

            AurixCard(accentBar = c.green) {
                Row(horizontalArrangement = Arrangement.SpaceBetween, modifier = Modifier.fillMaxWidth()) {
                    Text("August 7-Point Problem Scorer", fontWeight = FontWeight.Bold, color = c.fg)
                    AurixBadge("${augRes.pct}% Fit", if (augRes.pct >= 70) BadgeTone.GREEN else BadgeTone.YELLOW)
                }
                listOf(
                    "Matches sponsor deliverables directly",
                    "Fits one of the 8 platform ideas cleanly",
                    "Sponsor sensor available inside 2 weeks",
                    "Bench pass criterion can be measured locally",
                    "Works offline + SD log first",
                    "Zero cloud dependency needed in 3-min demo",
                    "Safe voltage/power inside lab rules",
                ).forEachIndexed { idx, label ->
                    Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.clickable { augChecks[idx] = !augChecks[idx] }) {
                        Checkbox(checked = augChecks[idx], onCheckedChange = { augChecks[idx] = it })
                        Text(label, fontSize = 12.sp, color = c.soft)
                    }
                }
                Text(augRes.recommendation, fontSize = 12.sp, color = c.greenText, fontWeight = FontWeight.Medium)
            }

            AurixCard {
                Row(horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically, modifier = Modifier.fillMaxWidth()) {
                    Text("Bench Test-Log CSV Template", fontWeight = FontWeight.Bold, color = c.fg)
                    OutlinedButton(onClick = { shareTextFile(ctx, "sih27_test_log.csv", Sih27Engine.testLogCsvTemplate(), "text/csv") }) {
                        Icon(Icons.Default.Share, contentDescription = null)
                        Text(" Export CSV")
                    }
                }
                Text("Never cut: ${pb.neverCut.joinToString(", ")}", fontSize = 12.sp, color = c.yellowText)
            }

            SectionHeading("Judge Q&A Cheat-Sheet")
            pb.judgeQuestions.forEach { jq ->
                AurixCard {
                    Text(jq.question, fontWeight = FontWeight.Bold, color = c.fg)
                    Text("Answer lives in: ${jq.answerLocation}", fontSize = 12.sp, color = c.blueText)
                }
            }
        }

        if (show(5)) {
            SectionHeading("Risks & Mitigation Register")
            data.riskRegister.forEach { r ->
                AurixCard(accentBar = c.red) {
                    Text(r.risk, fontWeight = FontWeight.Bold, color = c.fg)
                    Text("Impact: ${r.impact}", fontSize = 12.sp, color = c.redText)
                    Text("Fallback: ${r.fallback}", fontSize = 12.sp, color = c.greenText)
                }
            }
            SectionHeading("How Far to Trust These Estimates")
            data.trustCaveats.forEach { cv ->
                AurixCard {
                    Text(cv.topic, fontWeight = FontWeight.Bold, color = c.fg)
                    Text(cv.note, fontSize = 12.sp, color = c.soft)
                }
            }
        }
    }
}

