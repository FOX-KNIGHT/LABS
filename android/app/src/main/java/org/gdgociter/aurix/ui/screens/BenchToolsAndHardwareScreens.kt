package org.gdgociter.aurix.ui.screens

import android.Manifest
import android.content.pm.PackageManager
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.camera.core.Camera
import androidx.camera.core.CameraSelector
import androidx.camera.core.ImageCapture
import androidx.camera.core.ImageCaptureException
import androidx.camera.core.Preview
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.camera.view.PreviewView
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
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
import androidx.compose.material3.MenuAnchorType
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.content.ContextCompat
import androidx.lifecycle.compose.LocalLifecycleOwner
import kotlinx.coroutines.launch
import org.gdgociter.aurix.data.AurixRepository
import org.gdgociter.aurix.domain.ResistorEngine
import org.gdgociter.aurix.domain.SerialAnalyzer
import org.gdgociter.aurix.hardware.GeminiScanResult
import org.gdgociter.aurix.hardware.GeminiVisionClient
import org.gdgociter.aurix.hardware.PartScannerMatcher
import org.gdgociter.aurix.hardware.UsbSerialBridge
import org.gdgociter.aurix.ui.theme.AurixBadge
import org.gdgociter.aurix.ui.theme.AurixCard
import org.gdgociter.aurix.ui.theme.BadgeTone
import org.gdgociter.aurix.ui.theme.LocalAurixColors
import org.gdgociter.aurix.ui.theme.SectionHeading
import org.gdgociter.aurix.ui.theme.shareTextFile
import java.io.File

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ResistorAndDividerScreen() {
    val c = LocalAurixColors.current
    var fiveBand by remember { mutableStateOf(false) }
    var b1 by remember { mutableStateOf("brown") }
    var b2 by remember { mutableStateOf("black") }
    var b3 by remember { mutableStateOf("black") }
    var mult by remember { mutableStateOf("red") }
    var tol by remember { mutableStateOf("gold") }

    var vin by remember { mutableStateOf("5.0") }
    var r1 by remember { mutableStateOf("1000") }
    var r2 by remember { mutableStateOf("2000") }

    val decoded = ResistorEngine.decode(b1, b2, if (fiveBand) b3 else null, mult, tol)
    val div = ResistorEngine.computeDivider(
        vin.replace(',', '.').toDoubleOrNull() ?: 5.0,
        r1.toDoubleOrNull() ?: 1000.0,
        r2.toDoubleOrNull() ?: 2000.0,
    )

    val digitBands = listOf("black", "brown", "red", "orange", "yellow", "green", "blue", "violet", "grey", "white")
    val mulBands = listOf("silver", "gold", "black", "brown", "red", "orange", "yellow", "green", "blue")
    val tolBands = listOf("brown", "red", "green", "blue", "violet", "grey", "gold", "silver")

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        SectionHeading("Resistor & 3.3 V Divider Lab")
        AurixCard {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text("Resistor Decoder", fontWeight = FontWeight.Bold, color = c.fg, modifier = Modifier.weight(1f))
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    FilterChip(selected = !fiveBand, onClick = { fiveBand = false }, label = { Text("4-band") })
                    FilterChip(selected = fiveBand, onClick = { fiveBand = true }, label = { Text("5-band") })
                }
            }
            Text(decoded.formatted, fontSize = 24.sp, fontWeight = FontWeight.Bold, color = c.blueText)
            Text("Tolerance ${decoded.tolerance}", fontSize = 12.sp, color = c.muted)

            BandSelector("Band 1", b1, digitBands.drop(1)) { b1 = it }
            BandSelector("Band 2", b2, digitBands) { b2 = it }
            if (fiveBand) BandSelector("Band 3", b3, digitBands) { b3 = it }
            BandSelector("Multiplier", mult, mulBands) { mult = it }
            BandSelector("Tolerance", tol, tolBands) { tol = it }
        }

        AurixCard {
            Text("Voltage Divider (GPIO 3.3V Guard)", fontWeight = FontWeight.Bold, color = c.fg)
            Row(modifier = Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                OutlinedButton(onClick = { vin = "5.0"; r1 = "1000"; r2 = "2000" }) { Text("5V->3.3V (1k+2k)") }
                OutlinedButton(onClick = { vin = "5.0"; r1 = "10000"; r2 = "20000" }) { Text("5V->3.3V (10k+20k)") }
                OutlinedButton(onClick = { vin = "12.0"; r1 = "10000"; r2 = "3300" }) { Text("12V->3.0V (10k+3.3k)") }
            }
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedTextField(value = vin, onValueChange = { vin = it }, label = { Text("Vin (V)") }, modifier = Modifier.weight(1f))
                OutlinedTextField(value = r1, onValueChange = { r1 = it }, label = { Text("R1 top") }, modifier = Modifier.weight(1f))
                OutlinedTextField(value = r2, onValueChange = { r2 = it }, label = { Text("R2 btm") }, modifier = Modifier.weight(1f))
            }
            Spacer(Modifier.height(8.dp))
            Row(verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    Text("Vout = ${"%.2f".format(div.vout)} V", fontSize = 20.sp, fontWeight = FontWeight.Bold, color = if (div.safeForEsp32) c.greenText else c.redText)
                    Text("Draw = ${"%.2f".format(div.currentMa)} mA", fontSize = 12.sp, color = c.muted)
                }
                AurixBadge(if (div.safeForEsp32) "ESP32 SAFE" else "OVER 3.3V", if (div.safeForEsp32) BadgeTone.GREEN else BadgeTone.RED)
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun BandSelector(title: String, current: String, items: List<String>, onPick: (String) -> Unit) {
    val c = LocalAurixColors.current
    var exp by remember { mutableStateOf(false) }
    Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.fillMaxWidth().padding(vertical = 2.dp)) {
        Text(title, fontSize = 12.sp, color = c.soft, modifier = Modifier.weight(1f))
        ExposedDropdownMenuBox(expanded = exp, onExpandedChange = { exp = !exp }) {
            OutlinedButton(onClick = { exp = true }, modifier = Modifier.menuAnchor(MenuAnchorType.PrimaryNotEditable, enabled = true)) {
                Text(current.replaceFirstChar { it.uppercase() })
            }
            ExposedDropdownMenu(expanded = exp, onDismissRequest = { exp = false }) {
                items.forEach { b ->
                    DropdownMenuItem(text = { Text(b.replaceFirstChar { it.uppercase() }) }, onClick = { onPick(b); exp = false })
                }
            }
        }
    }
}

@Composable
fun GpioAtlasScreen(repo: AurixRepository) {
    val c = LocalAurixColors.current
    var query by remember { mutableStateOf("") }
    var filter by remember { mutableStateOf("all") }

    val gpios = repo.content.gpioInfo.filter { g ->
        val okF = when (filter) {
            "adc1" -> g.adc?.unit == 1
            "adc2" -> g.adc?.unit == 2
            "i2c" -> g.i2cDefault != null
            "spi" -> g.vspi != null
            "avoid" -> g.flash || g.inputOnly || g.strapping
            else -> true
        }
        okF && (query.isBlank() || "gpio${g.gpio} ${g.notes.joinToString()}".contains(query, true))
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        SectionHeading("ESP32 30-Pin GPIO Atlas")
        AurixCard {
            OutlinedTextField(value = query, onValueChange = { query = it }, label = { Text("Search pin, ADC, I2C, flash...") }, modifier = Modifier.fillMaxWidth())
            Spacer(Modifier.height(6.dp))
            Row(modifier = Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                listOf("all" to "All", "adc1" to "ADC1 (Safe)", "adc2" to "ADC2", "i2c" to "I2C", "spi" to "VSPI", "avoid" to "Avoid/Caution").forEach { (k, lbl) ->
                    FilterChip(selected = filter == k, onClick = { filter = k }, label = { Text(lbl) })
                }
            }
        }
        gpios.forEach { g ->
            AurixCard {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text("GPIO ${g.gpio}", fontWeight = FontWeight.Bold, color = c.fg, modifier = Modifier.weight(1f))
                    if (g.flash) AurixBadge("FLASH — DO NOT USE", BadgeTone.RED)
                    else if (g.inputOnly) AurixBadge("Input Only", BadgeTone.YELLOW)
                    else if (g.strapping) AurixBadge("Strapping", BadgeTone.YELLOW)
                    else AurixBadge("I/O OK", BadgeTone.GREEN)
                }
                if (g.notes.isNotEmpty()) Text(g.notes.joinToString(" • "), fontSize = 11.sp, color = c.muted)
            }
        }
    }
}

@Composable
fun UsbSerialMonitorScreen(bridge: UsbSerialBridge) {
    val c = LocalAurixColors.current
    val ctx = LocalContext.current
    val devices by bridge.devices.collectAsState()
    val connected by bridge.connectedLabel.collectAsState()
    val baud by bridge.baudRate.collectAsState()
    val lines by bridge.lines.collectAsState()
    var inputCmd by remember { mutableStateOf("") }
    val issues = SerialAnalyzer.detectIssues(lines)

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        SectionHeading("USB-OTG Serial Monitor", connected ?: "Loopback active (plug ESP32 via USB-C OTG)")
        AurixCard {
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                listOf(9600, 115200, 921600).forEach { b ->
                    FilterChip(selected = baud == b, onClick = { bridge.setBaudRate(b) }, label = { Text("$b") })
                }
                Spacer(Modifier.weight(1f))
                OutlinedButton(onClick = { bridge.refreshDevices() }) { Text("Scan USB") }
            }
            devices.forEach { d ->
                Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.fillMaxWidth().padding(vertical = 3.dp)) {
                    Text(d.title, modifier = Modifier.weight(1f), fontSize = 12.sp, color = c.fg)
                    Button(onClick = { bridge.connectOrRequest(d.deviceId) }) { Text("Connect") }
                }
            }
        }

        if (issues.isNotEmpty()) {
            AurixCard(accentBar = c.red) {
                Text("Serial Issue Decoder (${issues.size} alerts)", fontWeight = FontWeight.Bold, color = c.redText)
                issues.forEach { issue ->
                    Text(issue.title, fontWeight = FontWeight.Bold, fontSize = 12.sp, color = c.fg)
                    Text(issue.detail, fontSize = 11.sp, color = c.soft)
                    Text("Fix: ${issue.fix}", fontSize = 11.sp, color = c.greenText)
                }
            }
        }

        AurixCard {
            Row(modifier = Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                OutlinedButton(onClick = { bridge.send("AT") }) { Text("AT") }
                OutlinedButton(onClick = { bridge.send("PINOUT") }) { Text("PINOUT") }
                OutlinedButton(onClick = { bridge.send("TEMP") }) { Text("TEMP") }
                OutlinedButton(onClick = { bridge.injectSampleCrash("brownout") }) { Text("Sim Brownout") }
                OutlinedButton(onClick = { bridge.injectSampleCrash("panic") }) { Text("Sim Panic") }
                OutlinedButton(onClick = { bridge.injectSampleCrash("adc2") }) { Text("Sim ADC2") }
            }
            Spacer(Modifier.height(8.dp))
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(210.dp)
                    .verticalScroll(rememberScrollState())
                    .clip(RoundedCornerShape(8.dp))
                    .background(c.paper3)
                    .padding(10.dp),
            ) {
                lines.forEach { ln ->
                    Text(
                        ln,
                        fontFamily = FontFamily.Monospace,
                        fontSize = 11.sp,
                        color = if (ln.contains("Brownout") || ln.contains("Guru")) c.redText else c.fg,
                    )
                }
            }
            Spacer(Modifier.height(8.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                OutlinedTextField(value = inputCmd, onValueChange = { inputCmd = it }, label = { Text("Command") }, modifier = Modifier.weight(1f))
                Button(onClick = { bridge.send(inputCmd); inputCmd = "" }) { Text("Send") }
            }
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedButton(onClick = { bridge.clearLog() }) { Text("Clear") }
                OutlinedButton(onClick = { shareTextFile(ctx, "aurix-serial-log.txt", bridge.exportLogText(), "text/plain") }) {
                    Text("Export Log")
                }
            }
        }
    }
}

@Composable
fun CameraScannerScreen(
    repo: AurixRepository,
    onOpenPart: (String) -> Unit,
) {
    val c = LocalAurixColors.current
    val context = LocalContext.current
    val lifecycleOwner = LocalLifecycleOwner.current
    val geminiKey by repo.geminiKey.collectAsState()
    val scope = rememberCoroutineScope()

    var hasPerm by remember {
        mutableStateOf(ContextCompat.checkSelfPermission(context, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED)
    }
    val permLauncher = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { hasPerm = it }
    var useFront by remember { mutableStateOf(false) }
    var torchOn by remember { mutableStateOf(false) }
    var imageCapture by remember { mutableStateOf<ImageCapture?>(null) }
    var cameraRef by remember { mutableStateOf<Camera?>(null) }
    var query by remember { mutableStateOf("") }
    var aiResult by remember { mutableStateOf<GeminiScanResult?>(null) }
    var aiError by remember { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf(false) }

    fun scanBytes(bytes: ByteArray) {
        scope.launch {
            busy = true; aiError = null; aiResult = null
            GeminiVisionClient.identifyPart(bytes, geminiKey, repo.content.parts)
                .onSuccess { aiResult = it }
                .onFailure { aiError = it.localizedMessage }
            busy = false
        }
    }

    val galleryLauncher = rememberLauncherForActivityResult(ActivityResultContracts.GetContent()) { uri ->
        if (uri != null) {
            val bytes = runCatching { context.contentResolver.openInputStream(uri)?.use { it.readBytes() } }.getOrNull()
            if (bytes != null) scanBytes(bytes)
        }
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        SectionHeading("Camera & AI Part Scanner")
        AurixCard {
            if (!hasPerm) {
                Button(onClick = { permLauncher.launch(Manifest.permission.CAMERA) }) { Text("Grant Camera Permission") }
            } else {
                Box(modifier = Modifier.fillMaxWidth().height(230.dp).clip(RoundedCornerShape(12.dp))) {
                    AndroidView(
                        factory = { ctx ->
                            PreviewView(ctx).apply {
                                val providerFuture = ProcessCameraProvider.getInstance(ctx)
                                providerFuture.addListener({
                                    val provider = providerFuture.get()
                                    val preview = Preview.Builder().build().also { it.surfaceProvider = surfaceProvider }
                                    val cap = ImageCapture.Builder().build()
                                    imageCapture = cap
                                    provider.unbindAll()
                                    val sel = if (useFront) CameraSelector.DEFAULT_FRONT_CAMERA else CameraSelector.DEFAULT_BACK_CAMERA
                                    cameraRef = provider.bindToLifecycle(lifecycleOwner, sel, preview, cap)
                                }, ContextCompat.getMainExecutor(ctx))
                            }
                        },
                        modifier = Modifier.fillMaxSize(),
                    )
                }
                Spacer(Modifier.height(8.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Button(
                        enabled = !busy && imageCapture != null,
                        onClick = {
                            val cap = imageCapture ?: return@Button
                            val tmp = File(context.cacheDir, "scan-capture.jpg")
                            val out = ImageCapture.OutputFileOptions.Builder(tmp).build()
                            cap.takePicture(
                                out,
                                ContextCompat.getMainExecutor(context),
                                object : ImageCapture.OnImageSavedCallback {
                                    override fun onImageSaved(outputFileResults: ImageCapture.OutputFileResults) {
                                        scanBytes(tmp.readBytes())
                                    }
                                    override fun onError(exception: ImageCaptureException) {
                                        aiError = exception.localizedMessage
                                    }
                                },
                            )
                        },
                    ) { Text(if (busy) "Analyzing..." else "Capture & Scan") }
                    OutlinedButton(onClick = { torchOn = !torchOn; cameraRef?.cameraControl?.enableTorch(torchOn) }) {
                        Text(if (torchOn) "Torch On" else "Torch")
                    }
                    OutlinedButton(onClick = { galleryLauncher.launch("image/*") }) { Text("Gallery") }
                }
            }
            aiResult?.let { r ->
                Spacer(Modifier.height(8.dp))
                Text(r.partId?.let { repo.content.partNames[it] } ?: "Uncertain", fontWeight = FontWeight.Bold, color = c.greenText)
                Text(r.reason, fontSize = 12.sp, color = c.soft)
                r.partId?.let { pid -> Button(onClick = { onOpenPart(pid) }) { Text("Open ${repo.content.partShort[pid] ?: pid}") } }
            }
            aiError?.let { Text(it, fontSize = 12.sp, color = c.yellowText) }
        }

        AurixCard {
            Text("Offline Silkscreen & Marking Matcher", fontWeight = FontWeight.Bold, color = c.fg)
            OutlinedTextField(value = query, onValueChange = { query = it }, label = { Text("Type e.g. HC-SR04, RC522, 0x3C, MQ2") }, modifier = Modifier.fillMaxWidth())
            PartScannerMatcher.matchByQuery(query, repo.content).forEach { m ->
                Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.fillMaxWidth().clickable { onOpenPart(m.part.id) }.padding(vertical = 4.dp)) {
                    Text(m.part.name, modifier = Modifier.weight(1f), fontWeight = FontWeight.SemiBold, color = c.fg)
                    AurixBadge("${m.confidencePct}%", BadgeTone.BLUE)
                }
            }
        }
    }
}
