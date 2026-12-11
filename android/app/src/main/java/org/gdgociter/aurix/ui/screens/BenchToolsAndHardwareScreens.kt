package org.gdgociter.aurix.ui.screens

import android.Manifest
import android.content.pm.PackageManager
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.camera.core.CameraSelector
import androidx.camera.core.Preview
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.camera.view.PreviewView
import androidx.compose.foundation.background
import androidx.compose.foundation.border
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
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.FilterChip
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.content.ContextCompat
import androidx.lifecycle.compose.LocalLifecycleOwner
import org.gdgociter.aurix.data.AurixRepository
import org.gdgociter.aurix.domain.ResistorEngine
import org.gdgociter.aurix.hardware.PartScannerMatcher
import org.gdgociter.aurix.hardware.UsbSerialBridge
import org.gdgociter.aurix.ui.theme.AurixBadge
import org.gdgociter.aurix.ui.theme.AurixCard
import org.gdgociter.aurix.ui.theme.BadgeTone
import org.gdgociter.aurix.ui.theme.LocalAurixColors
import org.gdgociter.aurix.ui.theme.SectionHeading

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun ResistorAndDividerScreen() {
    val c = LocalAurixColors.current
    var fiveBand by remember { mutableStateOf(false) }
    var b1 by remember { mutableStateOf("brown") }
    var b2 by remember { mutableStateOf("black") }
    var b3 by remember { mutableStateOf("black") }
    var mult by remember { mutableStateOf("red") }
    var tol by remember { mutableStateOf("gold") }

    var vinStr by remember { mutableStateOf("5.0") }
    var r1Str by remember { mutableStateOf("1000") }
    var r2Str by remember { mutableStateOf("2000") }

    val decoded = ResistorEngine.decode(b1, b2, if (fiveBand) b3 else null, mult, tol)
    val div = ResistorEngine.computeDivider(vinStr.toDoubleOrNull() ?: 5.0, r1Str.toDoubleOrNull() ?: 1000.0, r2Str.toDoubleOrNull() ?: 2000.0)

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        SectionHeading("Resistor Color & 5V -> 3.3V Divider Lab")

        AurixCard(accentBar = c.yellow) {
            Row(horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically, modifier = Modifier.fillMaxWidth()) {
                Column {
                    Text(decoded.formatted, fontFamily = FontFamily.Monospace, fontWeight = FontWeight.Bold, fontSize = 24.sp, color = c.fg)
                    Text("Tolerance ${decoded.tolerance}", fontSize = 12.sp, color = c.muted)
                }
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    FilterChip(selected = !fiveBand, onClick = { fiveBand = false }, label = { Text("4-band") })
                    FilterChip(selected = fiveBand, onClick = { fiveBand = true }, label = { Text("5-band") })
                }
            }
            Spacer(Modifier.height(10.dp))
            // Visual resistor body preview
            Row(
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalAlignment = Alignment.CenterVertically,
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(8.dp))
                    .background(Color(0xFFD2B48C))
                    .padding(horizontal = 24.dp, vertical = 12.dp),
            ) {
                val selectedIds = listOfNotNull(b1, b2, if (fiveBand) b3 else null, mult, tol)
                selectedIds.forEach { bid ->
                    val spec = ResistorEngine.bands.firstOrNull { it.id == bid }
                    Box(Modifier.weight(1f).height(26.dp).background(Color(spec?.colorHex ?: 0xFF333333)))
                }
            }
            Spacer(Modifier.height(10.dp))
            BandRow("Band 1", ResistorEngine.bands.filter { (it.digit ?: 0) > 0 && it.digit != null }, b1) { b1 = it }
            BandRow("Band 2", ResistorEngine.bands.filter { it.digit != null }, b2) { b2 = it }
            if (fiveBand) BandRow("Band 3", ResistorEngine.bands.filter { it.digit != null }, b3) { b3 = it }
            BandRow("Multiplier", ResistorEngine.bands.filter { it.multiplier != null }, mult) { mult = it }
            BandRow("Tolerance", ResistorEngine.bands.filter { it.tolerance != null }, tol) { tol = it }
        }

        AurixCard(accentBar = if (div.safeForEsp32) c.green else c.red) {
            Row(horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically, modifier = Modifier.fillMaxWidth()) {
                Text("5V -> 3.3V Level-Shifter Divider", fontWeight = FontWeight.Bold, color = c.fg)
                AurixBadge(if (div.safeForEsp32) "ESP32 SAFE" else "UNSAFE", if (div.safeForEsp32) BadgeTone.GREEN else BadgeTone.RED)
            }
            Spacer(Modifier.height(8.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedTextField(value = vinStr, onValueChange = { vinStr = it }, label = { Text("Vin (V)") }, modifier = Modifier.weight(1f))
                OutlinedTextField(value = r1Str, onValueChange = { r1Str = it }, label = { Text("R1 Top (Ohm)") }, modifier = Modifier.weight(1f))
                OutlinedTextField(value = r2Str, onValueChange = { r2Str = it }, label = { Text("R2 GND (Ohm)") }, modifier = Modifier.weight(1f))
            }
            Spacer(Modifier.height(8.dp))
            Text(
                "Vout = ${String.format("%.2f", div.vout)} V  •  Current = ${String.format("%.2f", div.currentMa)} mA",
                fontFamily = FontFamily.Monospace,
                fontWeight = FontWeight.Bold,
                color = if (div.safeForEsp32) c.greenText else c.redText,
            )
            Text("Preset: 1 kOhm (R1) + 2 kOhm (R2) -> 3.33 V for HC-SR04 ECHO or MQ-2 DO.", fontSize = 12.sp, color = c.muted)
        }
    }
}

@Composable
private fun BandRow(title: String, options: List<org.gdgociter.aurix.domain.BandColorSpec>, selectedId: String, onPick: (String) -> Unit) {
    val c = LocalAurixColors.current
    Column(modifier = Modifier.padding(vertical = 3.dp)) {
        Text(title, fontSize = 12.sp, color = c.muted)
        Row(modifier = Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            options.forEach { b ->
                FilterChip(
                    selected = selectedId == b.id,
                    onClick = { onPick(b.id) },
                    leadingIcon = { Box(Modifier.width(10.dp).height(10.dp).background(Color(b.colorHex))) },
                    label = { Text(b.label, fontSize = 11.sp) },
                )
            }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun GpioAtlasScreen(repo: AurixRepository) {
    val c = LocalAurixColors.current
    var filter by remember { mutableStateOf("all") }
    var search by remember { mutableStateOf("") }

    val list = remember(filter, search) {
        val q = search.trim().lowercase()
        repo.content.gpioInfo.filter { g ->
            val passFilter = when (filter) {
                "adc1" -> g.adc?.unit == 1
                "adc2" -> g.adc?.unit == 2
                "bus" -> g.i2cDefault != null || g.vspi != null
                "avoid" -> g.flash || g.uart0 || g.gpio == 12
                else -> true
            }
            if (!passFilter) return@filter false
            if (q.isEmpty()) true else "gpio${g.gpio} ${g.notes.joinToString(" ")}".lowercase().contains(q)
        }
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        SectionHeading("ESP32-WROOM-32 GPIO Atlas", "34 hardware pin rules (ADC1 vs ADC2, strapping, flash, I2C, SPI)")
        OutlinedTextField(value = search, onValueChange = { search = it }, label = { Text("Search pin number or role (e.g. 21, adc, boot)") }, modifier = Modifier.fillMaxWidth())
        FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            listOf("all" to "All 34", "adc1" to "ADC1 (Wi-Fi Safe)", "adc2" to "ADC2 (Blocked on Wi-Fi)", "bus" to "I2C / VSPI", "avoid" to "Flash / UART0 / Boot").forEach { (id, label) ->
                FilterChip(selected = filter == id, onClick = { filter = id }, label = { Text(label) })
            }
        }
        list.forEach { g ->
            val tone = when {
                g.flash || g.gpio == 12 -> BadgeTone.RED
                g.adc?.unit == 2 || g.uart0 || g.strapping -> BadgeTone.YELLOW
                g.i2cDefault != null || g.vspi != null || g.adc?.unit == 1 -> BadgeTone.GREEN
                else -> BadgeTone.NEUTRAL
            }
            AurixCard {
                Row(horizontalArrangement = Arrangement.SpaceBetween, modifier = Modifier.fillMaxWidth()) {
                    Text("GPIO ${g.gpio}", fontFamily = FontFamily.Monospace, fontWeight = FontWeight.Bold, fontSize = 16.sp, color = c.fg)
                    Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                        if (g.flash) AurixBadge("FLASH", BadgeTone.RED)
                        g.adc?.let { AurixBadge("ADC${it.unit}-${it.channel}", if (it.unit == 1) BadgeTone.GREEN else BadgeTone.YELLOW) }
                        g.i2cDefault?.let { AurixBadge("I2C ${it.uppercase()}", BadgeTone.BLUE) }
                        g.vspi?.let { AurixBadge("SPI ${it.uppercase()}", BadgeTone.PURPLE) }
                        if (g.inputOnly) AurixBadge("INPUT ONLY", BadgeTone.NEUTRAL)
                        if (g.strapping) AurixBadge("BOOT", tone)
                    }
                }
                g.notes.forEach { n -> Text("• $n", fontSize = 12.sp, color = c.soft) }
            }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun UsbSerialMonitorScreen(bridge: UsbSerialBridge) {
    val c = LocalAurixColors.current
    val devices by bridge.devices.collectAsState()
    val connected by bridge.connectedLabel.collectAsState()
    val baud by bridge.baudRate.collectAsState()
    val lines by bridge.lines.collectAsState()
    var inputCmd by remember { mutableStateOf("") }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        SectionHeading("USB-C OTG Serial Monitor", "Native Android UsbManager + CP2102 / CH340 / FTDI / CDC")

        AurixCard(accentBar = if (connected != null) c.green else c.blue) {
            Row(horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically, modifier = Modifier.fillMaxWidth()) {
                Text(connected ?: "No USB-UART attached (Loopback Active)", fontWeight = FontWeight.SemiBold, color = c.fg)
                OutlinedButton(onClick = { bridge.refreshDevices() }) { Text("Scan USB") }
            }
            Spacer(Modifier.height(6.dp))
            FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                listOf(9600, 57600, 115200, 921600).forEach { rate ->
                    FilterChip(selected = baud == rate, onClick = { bridge.setBaudRate(rate) }, label = { Text("$rate", fontFamily = FontFamily.Monospace) })
                }
            }
            if (devices.isNotEmpty()) {
                Spacer(Modifier.height(8.dp))
                devices.forEach { d ->
                    Row(horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically, modifier = Modifier.fillMaxWidth().padding(vertical = 4.dp)) {
                        Text(d.title, color = c.soft, fontSize = 13.sp, modifier = Modifier.weight(1f))
                        Button(onClick = { bridge.connectOrRequest(d.deviceId) }) { Text("Connect") }
                    }
                }
            }
            if (connected != null) {
                Spacer(Modifier.height(6.dp))
                OutlinedButton(onClick = { bridge.disconnect() }, modifier = Modifier.fillMaxWidth()) { Text("Disconnect USB") }
            }
        }

        AurixCard {
            Row(horizontalArrangement = Arrangement.SpaceBetween, modifier = Modifier.fillMaxWidth()) {
                Text("Live Console Output", fontWeight = FontWeight.Bold, color = c.fg)
                OutlinedButton(onClick = { bridge.clearLog() }) { Text("Clear") }
            }
            Spacer(Modifier.height(8.dp))
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(260.dp)
                    .clip(RoundedCornerShape(8.dp))
                    .background(Color(0xFF07090D))
                    .border(1.dp, c.line, RoundedCornerShape(8.dp))
                    .verticalScroll(rememberScrollState())
                    .padding(10.dp),
            ) {
                lines.forEach { ln ->
                    Text(ln, fontFamily = FontFamily.Monospace, fontSize = 12.sp, color = Color(0xFFDCE6F4))
                }
            }
            Spacer(Modifier.height(8.dp))
            FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                listOf("AT", "PINOUT", "TEMP").forEach { quick ->
                    OutlinedButton(onClick = { bridge.send(quick) }) { Text(quick, fontFamily = FontFamily.Monospace) }
                }
            }
            Spacer(Modifier.height(8.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                OutlinedTextField(value = inputCmd, onValueChange = { inputCmd = it }, placeholder = { Text("Send serial line...") }, modifier = Modifier.weight(1f))
                Button(onClick = { bridge.send(inputCmd); inputCmd = "" }) { Text("Send") }
            }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun CameraScannerScreen(
    repo: AurixRepository,
    onOpenPart: (String) -> Unit,
) {
    val c = LocalAurixColors.current
    val context = LocalContext.current
    val lifecycleOwner = LocalLifecycleOwner.current
    var hasPermission by remember {
        mutableStateOf(ContextCompat.checkSelfPermission(context, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED)
    }
    val launcher = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        hasPermission = granted
    }
    var markingQuery by remember { mutableStateOf("") }
    var simPartId by remember { mutableStateOf<String?>(null) }

    val matches = remember(markingQuery, simPartId) {
        when {
            simPartId != null -> listOfNotNull(PartScannerMatcher.demoSampleScan(simPartId!!, repo.content))
            else -> PartScannerMatcher.matchByQuery(markingQuery, repo.content)
        }
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        SectionHeading("Hardware Camera & Offline Part Scanner", "CameraX viewfinder + offline chip marking matcher")

        AurixCard(accentBar = c.blue) {
            if (hasPermission) {
                AndroidView(
                    factory = { ctx ->
                        PreviewView(ctx).apply {
                            val future = ProcessCameraProvider.getInstance(ctx)
                            future.addListener({
                                val provider = future.get()
                                val preview = Preview.Builder().build().also { it.surfaceProvider = surfaceProvider }
                                runCatching {
                                    provider.unbindAll()
                                    provider.bindToLifecycle(lifecycleOwner, CameraSelector.DEFAULT_BACK_CAMERA, preview)
                                }
                            }, ContextCompat.getMainExecutor(ctx))
                        }
                    },
                    modifier = Modifier.fillMaxWidth().height(230.dp).clip(RoundedCornerShape(10.dp)),
                )
            } else {
                Column(modifier = Modifier.fillMaxWidth().padding(vertical = 18.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                    Text("Camera permission unlocks live inspection framing.", color = c.muted, fontSize = 13.sp)
                    Spacer(Modifier.height(8.dp))
                    Button(onClick = { launcher.launch(Manifest.permission.CAMERA) }) { Text("Enable Camera Viewfinder") }
                }
            }
        }

        AurixCard {
            Text("Offline Chip & Marking Identification", fontWeight = FontWeight.Bold, color = c.fg)
            Spacer(Modifier.height(6.dp))
            OutlinedTextField(
                value = markingQuery,
                onValueChange = { markingQuery = it; simPartId = null },
                label = { Text("Type text or feature visible on board (e.g. HC-SR04, SSD1306, blue relay)") },
                modifier = Modifier.fillMaxWidth(),
            )
            Spacer(Modifier.height(8.dp))
            Text("Or simulate scan a kit sample:", fontSize = 12.sp, color = c.muted)
            Spacer(Modifier.height(4.dp))
            FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                listOf("esp32", "hcsr04", "oled", "rc522", "mq2", "sg90", "relay").forEach { pid ->
                    FilterChip(
                        selected = simPartId == pid,
                        onClick = { simPartId = pid; markingQuery = "" },
                        label = { Text(repo.content.partShort[pid] ?: pid) },
                    )
                }
            }
        }

        matches.forEach { m ->
            AurixCard(accentBar = c.green) {
                Row(horizontalArrangement = Arrangement.SpaceBetween, modifier = Modifier.fillMaxWidth()) {
                    Column(Modifier.weight(1f)) {
                        Text(m.part.name, fontWeight = FontWeight.Bold, color = c.fg)
                        Text("${m.confidencePct}% match • ${m.sourceLabel}", fontSize = 12.sp, color = c.greenText)
                    }
                    Button(onClick = { onOpenPart(m.part.id) }) { Text("Open 3D Guide") }
                }
                Spacer(Modifier.height(4.dp))
                Text(m.part.recognitionHints, fontSize = 12.sp, color = c.soft)
            }
        }
    }
}

