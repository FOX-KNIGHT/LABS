package org.gdgociter.aurix.ui.screens

import androidx.compose.foundation.clickable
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
import androidx.compose.material.icons.filled.AutoFixHigh
import androidx.compose.material.icons.filled.Bookmark
import androidx.compose.material.icons.filled.CameraAlt
import androidx.compose.material.icons.filled.Clear
import androidx.compose.material.icons.filled.Memory
import androidx.compose.material.icons.filled.Share
import androidx.compose.material.icons.filled.Tune
import androidx.compose.material.icons.filled.Usb
import androidx.compose.material3.Button
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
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
import org.gdgociter.aurix.domain.BenchPowerSource
import org.gdgociter.aurix.domain.SystemBenchEngine
import org.gdgociter.aurix.domain.SystemEnvironment
import org.gdgociter.aurix.domain.SystemPartInstance
import org.gdgociter.aurix.domain.WiringChecker
import org.gdgociter.aurix.domain.WiringSeverity
import org.gdgociter.aurix.domain.WiringVerdict
import org.gdgociter.aurix.model.TeamRecord
import org.gdgociter.aurix.ui.theme.AurixBadge
import org.gdgociter.aurix.ui.theme.AurixCard
import org.gdgociter.aurix.ui.theme.BadgeTone
import org.gdgociter.aurix.ui.theme.LocalAurixColors
import org.gdgociter.aurix.ui.theme.SectionHeading
import org.gdgociter.aurix.ui.theme.shareTextFile
import org.gdgociter.aurix.ui.three.Aurix3DViewport

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun WorkzoneScreen(
    repo: AurixRepository,
    team: TeamRecord?,
    onOpenPart: (String) -> Unit,
    onNavigate: (String) -> Unit,
) {
    val c = LocalAurixColors.current
    var search by remember { mutableStateOf("") }
    var category by remember { mutableStateOf("all") }

    val kitParts = team?.heldParts?.keys ?: emptySet()
    val filtered = remember(search, category, kitParts) {
        val q = search.trim().lowercase()
        repo.content.parts.filter { p ->
            if (category == "kit" && p.id !in kitParts) return@filter false
            if (category != "all" && category != "kit" && p.category != category) return@filter false
            if (q.isEmpty()) true
            else (listOf(p.name, p.short, p.tagline) + p.aliases).joinToString(" ").lowercase().contains(q)
        }
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        SectionHeading("Workzone — 3D Bench & Tools", "${repo.content.parts.size} offline 3D component guides & tools")

        AurixCard(accentBar = c.accent) {
            Text("Engineering Workbench Tools", fontWeight = FontWeight.Bold, color = c.fg)
            Spacer(Modifier.height(8.dp))
            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Button(onClick = { onNavigate("bench") }) { Text("3D Multi-Part Bench") }
                OutlinedButton(onClick = { onNavigate("resistor") }) {
                    Icon(Icons.Default.Tune, contentDescription = null)
                    Text("  Resistor & Divider")
                }
                OutlinedButton(onClick = { onNavigate("gpio") }) {
                    Icon(Icons.Default.Memory, contentDescription = null)
                    Text("  GPIO Atlas")
                }
                OutlinedButton(onClick = { onNavigate("serial") }) {
                    Icon(Icons.Default.Usb, contentDescription = null)
                    Text("  USB-OTG Serial")
                }
                OutlinedButton(onClick = { onNavigate("scanner") }) {
                    Icon(Icons.Default.CameraAlt, contentDescription = null)
                    Text("  Scanner")
                }
            }
        }

        OutlinedTextField(value = search, onValueChange = { search = it }, label = { Text("Search 19 lab parts...") }, singleLine = true, modifier = Modifier.fillMaxWidth())

        Row(modifier = Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            FilterChip(selected = category == "all", onClick = { category = "all" }, label = { Text("All (${repo.content.parts.size})") })
            if (kitParts.isNotEmpty()) {
                FilterChip(selected = category == "kit", onClick = { category = "kit" }, label = { Text("Your Kit (${kitParts.size})") })
            }
            repo.content.categoryLabels.entries.forEach { (id, label) ->
                FilterChip(selected = category == id, onClick = { category = id }, label = { Text(label) })
            }
        }

        filtered.forEach { part ->
            val held = team?.heldParts?.get(part.id) ?: 0
            AurixCard(modifier = Modifier.clickable { onOpenPart(part.id) }) {
                Row(horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically, modifier = Modifier.fillMaxWidth()) {
                    Column(Modifier.weight(1f)) {
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            Text(part.name, fontWeight = FontWeight.Bold, color = c.fg)
                            if (held > 0) AurixBadge("In Kit x$held", BadgeTone.GREEN)
                        }
                        Text(part.tagline, fontSize = 13.sp, color = c.muted)
                    }
                    AurixBadge(repo.content.categoryLabels[part.category] ?: part.category, BadgeTone.BLUE)
                }
            }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun PartStudioScreen(repo: AurixRepository, partId: String) {
    val c = LocalAurixColors.current
    val ctx = LocalContext.current
    val part = repo.content.parts.firstOrNull { it.id == partId } ?: repo.content.parts.first()
    val hotspots = repo.content.hotspots[part.id].orEmpty()
    var activeTab by remember { mutableIntStateOf(0) }
    var selectedHotspot by remember { mutableStateOf(hotspots.firstOrNull()?.id) }

    val example = part.wiring.firstOrNull()
    val customConnections = remember(part.id) {
        mutableStateMapOf<String, String>().apply {
            example?.connections?.forEach { (k, v) -> put(k, v) }
        }
    }
    val customOptions = remember(part.id) {
        mutableStateMapOf<String, Boolean>().apply {
            part.wiringOptions.forEach { opt -> put(opt.id, example?.options?.get(opt.id) ?: (opt.default == true)) }
        }
    }
    val wiringCheck = WiringChecker.check(part, customConnections, customOptions, repo.content)

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        SectionHeading(part.name, part.tagline)

        Aurix3DViewport(
            darkTheme = c.dark,
            singlePartId = part.id,
            singleHotspots = hotspots,
            selectedMarkerId = selectedHotspot,
            onSelectMarker = { selectedHotspot = it },
            modifier = Modifier.fillMaxWidth().height(250.dp),
        )

        hotspots.firstOrNull { it.id == selectedHotspot }?.let { hs ->
            AurixCard(accentBar = if (hs.tone == "warn") c.yellow else c.blue) {
                Row(horizontalArrangement = Arrangement.SpaceBetween, modifier = Modifier.fillMaxWidth()) {
                    Text(hs.label, fontWeight = FontWeight.Bold, color = c.fg)
                    AurixBadge(if (hs.tone == "warn") "Watch out" else "3D Hotspot", if (hs.tone == "warn") BadgeTone.YELLOW else BadgeTone.BLUE)
                }
                Spacer(Modifier.height(4.dp))
                Text(hs.text, fontSize = 13.sp, color = c.soft)
            }
        }

        Row(modifier = Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            listOf("Overview & Specs", "Pins & Wiring Check", "Starter Code", "Safety & Mistakes").forEachIndexed { i, title ->
                FilterChip(selected = activeTab == i, onClick = { activeTab = i }, label = { Text(title) })
            }
        }

        when (activeTab) {
            0 -> {
                AurixCard {
                    Text("What it is", fontWeight = FontWeight.Bold, color = c.fg)
                    Text(part.what, fontSize = 13.sp, color = c.soft)
                    Spacer(Modifier.height(8.dp))
                    Text("Why it matters", fontWeight = FontWeight.Bold, color = c.fg)
                    Text(part.why, fontSize = 13.sp, color = c.soft)
                }
                if (part.specs.isNotEmpty()) {
                    AurixCard {
                        Text("Electrical Specs", fontWeight = FontWeight.Bold, color = c.fg)
                        part.specs.forEach { sp ->
                            Row(horizontalArrangement = Arrangement.SpaceBetween, modifier = Modifier.fillMaxWidth().padding(vertical = 3.dp)) {
                                Text(sp.label, color = c.muted, fontSize = 13.sp)
                                Text(sp.value, fontFamily = FontFamily.Monospace, color = c.fg, fontSize = 13.sp)
                            }
                        }
                    }
                }
                if (part.how.isNotEmpty()) {
                    AurixCard {
                        Text("Setup Steps", fontWeight = FontWeight.Bold, color = c.fg)
                        part.how.forEachIndexed { idx, step -> Text("${idx + 1}. $step", fontSize = 13.sp, color = c.soft) }
                    }
                }
            }
            1 -> {
                val tone = when (wiringCheck.verdict) {
                    WiringVerdict.OK -> BadgeTone.GREEN
                    WiringVerdict.ERRORS -> BadgeTone.RED
                    WiringVerdict.WARNINGS -> BadgeTone.YELLOW
                    WiringVerdict.INCOMPLETE -> BadgeTone.BLUE
                }
                AurixCard(accentBar = if (wiringCheck.verdict == WiringVerdict.ERRORS) c.red else c.green) {
                    Row(horizontalArrangement = Arrangement.SpaceBetween, modifier = Modifier.fillMaxWidth()) {
                        Text("Live Pin Checker vs ESP32", fontWeight = FontWeight.Bold, color = c.fg)
                        AurixBadge(wiringCheck.verdict.name, tone)
                    }
                    Spacer(Modifier.height(8.dp))
                    part.pins.forEach { p ->
                        var expanded by remember(p.id) { mutableStateOf(false) }
                        val currentRef = customConnections[p.id].orEmpty()
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween, modifier = Modifier.fillMaxWidth().padding(vertical = 4.dp)) {
                            Column(Modifier.weight(1f)) {
                                Text("${p.label} (${p.id})", fontWeight = FontWeight.SemiBold, color = c.fg)
                                Text(p.connectTo, fontSize = 11.sp, color = c.muted)
                            }
                            if (p.role != "none" && p.role != "contact") {
                                OutlinedButton(onClick = { expanded = true }) {
                                    Text(currentRef.ifBlank { "Pick Pin" }, fontFamily = FontFamily.Monospace)
                                }
                                DropdownMenu(expanded = expanded, onDismissRequest = { expanded = false }) {
                                    DropdownMenuItem(text = { Text("Unconnected") }, onClick = { customConnections[p.id] = ""; expanded = false })
                                    repo.content.pinOptions.forEach { opt ->
                                        DropdownMenuItem(
                                            text = { Text("${opt.ref} — ${opt.hint ?: opt.group}", fontSize = 12.sp) },
                                            onClick = { customConnections[p.id] = opt.ref; expanded = false },
                                        )
                                    }
                                }
                            } else {
                                AurixBadge(if (p.role == "contact") "Load Side" else "On-board", BadgeTone.NEUTRAL)
                            }
                        }
                    }
                    part.wiringOptions.forEach { opt ->
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween, modifier = Modifier.fillMaxWidth().padding(top = 6.dp)) {
                            Text(opt.label, fontSize = 13.sp, color = c.soft, modifier = Modifier.weight(1f))
                            Switch(checked = customOptions[opt.id] == true, onCheckedChange = { customOptions[opt.id] = it })
                        }
                    }
                }
                wiringCheck.findings.forEach { f ->
                    val fTone = when (f.severity) {
                        WiringSeverity.ERROR -> BadgeTone.RED
                        WiringSeverity.WARNING -> BadgeTone.YELLOW
                        WiringSeverity.INFO -> BadgeTone.BLUE
                    }
                    AurixCard {
                        Row(horizontalArrangement = Arrangement.SpaceBetween, modifier = Modifier.fillMaxWidth()) {
                            Text(f.title, fontWeight = FontWeight.Bold, color = c.fg, modifier = Modifier.weight(1f))
                            AurixBadge(f.severity.name, fTone)
                        }
                        Text(f.detail, fontSize = 12.sp, color = c.soft)
                        f.fix?.let { Text("Fix: $it", fontSize = 12.sp, color = c.greenText, fontWeight = FontWeight.Medium) }
                    }
                }
            }
            2 -> {
                if (part.code.isEmpty()) {
                    Text("No firmware required for this passive part.", color = c.muted)
                } else {
                    part.code.forEach { sample ->
                        AurixCard {
                            Row(horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically, modifier = Modifier.fillMaxWidth()) {
                                Column(Modifier.weight(1f)) {
                                    Text(sample.title, fontWeight = FontWeight.Bold, color = c.fg)
                                    Text(sample.filename, fontFamily = FontFamily.Monospace, fontSize = 12.sp, color = c.blueText)
                                }
                                OutlinedButton(onClick = { shareTextFile(ctx, sample.filename, sample.code) }) {
                                    Icon(Icons.Default.Share, contentDescription = null)
                                    Text(" .ino")
                                }
                            }
                            if (sample.libraries.isNotEmpty()) {
                                Text("Libraries: ${sample.libraries.joinToString(", ")}", fontSize = 12.sp, color = c.yellowText)
                            }
                            Spacer(Modifier.height(6.dp))
                            Text(sample.code, fontFamily = FontFamily.Monospace, fontSize = 11.sp, color = c.soft)
                            Spacer(Modifier.height(6.dp))
                            sample.explain.forEach { ex -> Text("• $ex", fontSize = 12.sp, color = c.muted) }
                        }
                    }
                }
            }
            3 -> {
                AurixCard(accentBar = c.red) {
                    Text("Safety Rules", fontWeight = FontWeight.Bold, color = c.fg)
                    part.safety.forEach { s -> Text("• $s", fontSize = 13.sp, color = c.redText) }
                }
                AurixCard {
                    Text("Common Mistakes & Fixes", fontWeight = FontWeight.Bold, color = c.fg)
                    part.mistakes.forEach { m ->
                        Spacer(Modifier.height(4.dp))
                        Text("Mistake: ${m.mistake}", fontWeight = FontWeight.SemiBold, fontSize = 13.sp, color = c.fg)
                        Text("Fix: ${m.fix}", fontSize = 12.sp, color = c.greenText)
                    }
                }
            }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun SystemBenchScreen(repo: AurixRepository, initialTrackId: Int?) {
    val c = LocalAurixColors.current
    val ctx = LocalContext.current
    val snapshots by repo.snapshots.collectAsState()

    var env by remember { mutableStateOf(SystemEnvironment()) }
    var parts by remember { mutableStateOf(SystemBenchEngine.createTrackPreset(initialTrackId ?: 1, repo.content)) }
    var tab by remember { mutableIntStateOf(0) }
    var selectedModuleId by remember { mutableStateOf(parts.firstOrNull()?.id) }
    var showAddMenu by remember { mutableStateOf(false) }
    var snapTitle by remember { mutableStateOf("") }

    val result = remember(parts, env) { SystemBenchEngine.analyze(parts, env, repo.content) }
    val bom = remember(parts, result, env) { SystemBenchEngine.estimateBom(parts, result, env, repo.content) }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        SectionHeading("3D Multi-Part System Bench", "Connect components around ESP32 & check GPIO usability in 3D")

        Aurix3DViewport(
            darkTheme = c.dark,
            singlePartId = null,
            benchParts = parts,
            benchResult = result,
            selectedMarkerId = selectedModuleId,
            onSelectMarker = { selectedModuleId = it; tab = 1 },
            modifier = Modifier.fillMaxWidth().height(270.dp),
        )

        AurixCard {
            Row(horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically, modifier = Modifier.fillMaxWidth()) {
                val badgeTone = when (result.verdict) {
                    WiringVerdict.OK -> BadgeTone.GREEN
                    WiringVerdict.ERRORS -> BadgeTone.RED
                    WiringVerdict.WARNINGS -> BadgeTone.YELLOW
                    WiringVerdict.INCOMPLETE -> BadgeTone.BLUE
                }
                AurixBadge("Verdict: ${result.verdict.name}", badgeTone)
                Text("Free safe GPIOs: ${result.freeGpios.size}", fontFamily = FontFamily.Monospace, fontSize = 12.sp, color = c.muted)
            }
            Spacer(Modifier.height(8.dp))
            Row(horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically, modifier = Modifier.fillMaxWidth()) {
                Text("ESP32 Wi-Fi Active (ADC2 check)", fontSize = 13.sp, color = c.soft)
                Switch(checked = env.wifiOn, onCheckedChange = { env = env.copy(wifiOn = it) })
            }
            Row(horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically, modifier = Modifier.fillMaxWidth()) {
                Text("External 5V Power Supply", fontSize = 13.sp, color = c.soft)
                Switch(
                    checked = env.powerSource == BenchPowerSource.EXTERNAL_5V,
                    onCheckedChange = { env = env.copy(powerSource = if (it) BenchPowerSource.EXTERNAL_5V else BenchPowerSource.USB_5V) },
                )
            }
            Spacer(Modifier.height(6.dp))
            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Button(onClick = { parts = SystemBenchEngine.autoRoute(parts, env, repo.content) }) {
                    Icon(Icons.Default.AutoFixHigh, contentDescription = null)
                    Text(" Auto-route Safe Pins")
                }
                OutlinedButton(onClick = { showAddMenu = true }) { Text("+ Add Part") }
                DropdownMenu(expanded = showAddMenu, onDismissRequest = { showAddMenu = false }) {
                    SystemBenchEngine.benchPartIds.forEach { pid ->
                        DropdownMenuItem(
                            text = { Text(repo.content.partNames[pid] ?: pid) },
                            onClick = {
                                val next = SystemBenchEngine.createBlankInstance(pid, parts, repo.content)
                                parts = parts + next
                                selectedModuleId = next.id
                                showAddMenu = false
                            },
                        )
                    }
                }
            }
            Spacer(Modifier.height(6.dp))
            Row(modifier = Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                (1..6).forEach { tid ->
                    FilterChip(selected = false, onClick = { parts = SystemBenchEngine.createTrackPreset(tid, repo.content) }, label = { Text("Load Track $tid") })
                }
            }
        }

        Row(modifier = Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            listOf("Usability (${result.findings.size})", "Modules (${parts.size})", "Power & BOM", "Code (.ino)", "Saved (${snapshots.size})").forEachIndexed { idx, title ->
                FilterChip(selected = tab == idx, onClick = { tab = idx }, label = { Text(title) })
            }
        }

        when (tab) {
            0 -> {
                if (result.findings.isEmpty()) {
                    AurixCard(accentBar = c.green) { Text("All modules wired cleanly with zero conflicts.", color = c.greenText) }
                } else {
                    result.findings.forEach { f ->
                        val fTone = when (f.severity) {
                            WiringSeverity.ERROR -> BadgeTone.RED
                            WiringSeverity.WARNING -> BadgeTone.YELLOW
                            WiringSeverity.INFO -> BadgeTone.BLUE
                        }
                        AurixCard {
                            Row(horizontalArrangement = Arrangement.SpaceBetween, modifier = Modifier.fillMaxWidth()) {
                                Text(f.title, fontWeight = FontWeight.Bold, color = c.fg, modifier = Modifier.weight(1f))
                                AurixBadge(f.scope.uppercase(), fTone)
                            }
                            Text(f.detail, fontSize = 12.sp, color = c.soft)
                            f.fix?.let { Text("Fix: $it", fontSize = 12.sp, color = c.greenText) }
                        }
                    }
                }
            }
            1 -> {
                parts.forEach { inst ->
                    val guide = repo.content.parts.firstOrNull { it.id == inst.partId }
                    AurixCard(accentBar = if (selectedModuleId == inst.id) c.blue else null) {
                        Row(horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically, modifier = Modifier.fillMaxWidth()) {
                            Text(inst.label, fontWeight = FontWeight.Bold, color = c.fg)
                            IconButton(onClick = { parts = parts.filterNot { it.id == inst.id } }) {
                                Icon(Icons.Default.Clear, contentDescription = "Remove", tint = c.redText)
                            }
                        }
                        guide?.pins?.filter { it.role != "none" && it.role != "contact" }?.forEach { p ->
                            var openMenu by remember(inst.id, p.id) { mutableStateOf(false) }
                            val ref = inst.connections[p.id].orEmpty()
                            Row(horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically, modifier = Modifier.fillMaxWidth().padding(vertical = 2.dp)) {
                                Text("${p.label} (${p.id})", fontSize = 12.sp, color = c.soft)
                                OutlinedButton(onClick = { openMenu = true }) {
                                    Text(ref.ifBlank { "Assign" }, fontFamily = FontFamily.Monospace, fontSize = 12.sp)
                                }
                                DropdownMenu(expanded = openMenu, onDismissRequest = { openMenu = false }) {
                                    DropdownMenuItem(text = { Text("Unwired") }, onClick = {
                                        parts = parts.map { if (it.id == inst.id) it.copy(connections = it.connections - p.id) else it }
                                        openMenu = false
                                    })
                                    repo.content.pinOptions.forEach { opt ->
                                        DropdownMenuItem(text = { Text("${opt.ref} (${opt.group})") }, onClick = {
                                            parts = parts.map { if (it.id == inst.id) it.copy(connections = it.connections + (p.id to opt.ref)) else it }
                                            openMenu = false
                                        })
                                    }
                                }
                            }
                        }
                    }
                }
            }
            2 -> {
                AurixCard(accentBar = if (result.power.usbOverloaded) c.yellow else c.blue) {
                    Text("Power Headroom & Physical BOM", fontWeight = FontWeight.Bold, color = c.fg)
                    Spacer(Modifier.height(6.dp))
                    Text("5V / VIN Load: ${result.power.fiveVoltMa} mA (USB 500 mA limit)", fontFamily = FontFamily.Monospace, color = if (result.power.usbOverloaded) c.yellowText else c.soft)
                    Text("3.3V LDO Load: ${result.power.threeThreeVoltMa} mA (300 mA limit)", fontFamily = FontFamily.Monospace, color = c.soft)
                    Spacer(Modifier.height(8.dp))
                    Text("Jumper wires: ${bom.totalJumperWires} (${bom.signalWires} signal + ${bom.powerGroundWires} power/GND)", fontWeight = FontWeight.SemiBold, color = c.fg)
                    if (bom.needsBreadboardRails) Text("• Use breadboard +/- rails for shared 5V/3V3/GND.", fontSize = 12.sp, color = c.blueText)
                    if (bom.needsExternal5vSupply) Text("• External 5V battery/supply recommended (common GND).", fontSize = 12.sp, color = c.yellowText)
                    bom.resistorPairs.forEach { r -> Text("• ${r.partLabel}: ${r.description}", fontSize = 12.sp, color = c.soft) }
                }
            }
            3 -> {
                AurixCard {
                    Row(horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically, modifier = Modifier.fillMaxWidth()) {
                        Text("Generated Multi-Part Sketch", fontWeight = FontWeight.Bold, color = c.fg)
                        OutlinedButton(onClick = { shareTextFile(ctx, "aurix_bench.ino", result.starterCode) }) {
                            Icon(Icons.Default.Share, contentDescription = null)
                            Text(" Share")
                        }
                    }
                    Spacer(Modifier.height(6.dp))
                    Text(result.starterCode, fontFamily = FontFamily.Monospace, fontSize = 11.sp, color = c.soft)
                }
            }
            4 -> {
                AurixCard {
                    OutlinedTextField(value = snapTitle, onValueChange = { snapTitle = it }, label = { Text("Snapshot title") }, modifier = Modifier.fillMaxWidth())
                    Spacer(Modifier.height(8.dp))
                    Button(onClick = { repo.saveBenchSnapshot(snapTitle, parts, env); snapTitle = "" }, modifier = Modifier.fillMaxWidth()) {
                        Icon(Icons.Default.Bookmark, contentDescription = null)
                        Text(" Save Assembly Locally (SQLite)")
                    }
                }
                snapshots.forEach { snap ->
                    AurixCard {
                        Row(horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically, modifier = Modifier.fillMaxWidth()) {
                            Column(Modifier.weight(1f)) {
                                Text(snap.name, fontWeight = FontWeight.Bold, color = c.fg)
                                Text("${snap.parts.size} modules • Wi-Fi ${if (snap.env.wifiOn) "ON" else "OFF"}", fontSize = 12.sp, color = c.muted)
                            }
                            Row {
                                OutlinedButton(onClick = { parts = snap.parts; env = snap.env; tab = 0 }) { Text("Load") }
                                IconButton(onClick = { repo.deleteBenchSnapshot(snap.id) }) { Icon(Icons.Default.Clear, contentDescription = "Delete", tint = c.redText) }
                            }
                        }
                    }
                }
            }
        }
    }
}

