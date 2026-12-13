package org.gdgociter.aurix.ui.screens

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.FilterChip
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Slider
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import org.gdgociter.aurix.domain.LedVerdict
import org.gdgociter.aurix.domain.RfidReadState
import org.gdgociter.aurix.domain.SimEngine
import org.gdgociter.aurix.ui.theme.AurixCard
import org.gdgociter.aurix.ui.theme.LocalAurixColors
import kotlin.math.cos
import kotlin.math.sin

@Composable
fun PartSimulatorPanel(partId: String) {
    val c = LocalAurixColors.current
    when (partId) {
        "esp32" -> Esp32BlinkSim()
        "breadboard" -> BreadboardSim()
        "hcsr04" -> UltrasonicSim()
        "ir-obstacle" -> IrObstacleSim()
        "sg90" -> ServoSim()
        "buzzer" -> BuzzerSim()
        "rc522" -> Rc522Sim()
        "keypad4x4" -> KeypadSim()
        "pir" -> PirSim()
        "dht11" -> Dht11Sim()
        "ldr" -> LdrSim()
        "mq2" -> Mq2Sim()
        "relay" -> RelaySim()
        "oled" -> OledSim()
        "basic-kit" -> BasicKitSim()
        else -> AurixCard {
            Text(
                "This item is a passive accessory or bench tool with no electronic logic to simulate.",
                fontSize = 12.sp,
                color = c.muted,
            )
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun SimStats(items: List<Triple<String, String, Color?>>) {
    val c = LocalAurixColors.current
    FlowRow(
        horizontalArrangement = Arrangement.spacedBy(8.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp),
        maxItemsInEachRow = 2,
    ) {
        items.forEach { (k, v, col) ->
            Column(
                modifier = Modifier
                    .weight(1f, fill = false)
                    .fillMaxWidth(0.47f)
                    .clip(RoundedCornerShape(8.dp))
                    .background(c.paper3)
                    .padding(8.dp),
            ) {
                Text(k, fontSize = 10.sp, color = c.muted)
                Text(v, fontSize = 13.sp, fontWeight = FontWeight.Bold, color = col ?: c.fg)
            }
        }
    }
}

@Composable
private fun SimCodeBox(lead: String, code: String, note: String) {
    val c = LocalAurixColors.current
    AurixCard {
        Text(lead, fontSize = 12.sp, color = c.soft)
        Spacer(Modifier.height(6.dp))
        Text(
            text = code,
            fontFamily = FontFamily.Monospace,
            fontSize = 11.sp,
            color = c.fg,
            modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(8.dp))
                .background(c.paper3)
                .padding(8.dp),
        )
        Spacer(Modifier.height(6.dp))
        Text(note, fontSize = 11.sp, color = c.muted)
    }
}

@Composable
private fun UltrasonicSim() {
    val c = LocalAurixColors.current
    var cm by remember { mutableFloatStateOf(45f) }
    val us = SimEngine.echoMicros(cm.toDouble())
    val sees = SimEngine.ultrasonicSees(cm.toDouble())
    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        AurixCard {
            Text("Distance to target: ${cm.toInt()} cm", fontWeight = FontWeight.Bold, color = c.fg)
            Slider(value = cm, onValueChange = { cm = it }, valueRange = 1f..420f)
            SimStats(
                listOf(
                    Triple("Echo pulse", "${us.toInt()} us", null),
                    Triple("Reads back", "${SimEngine.cmFromEcho(us)} cm", null),
                    Triple("Valid range", if (sees) "In 2..400 cm" else "Out of range", if (sees) c.greenText else c.yellowText),
                    Triple("ECHO 5V guard", "Use 1k + 2k divider", c.yellowText),
                ),
            )
        }
        SimCodeBox(
            "A 10 us TRIG pulse emits sound and times the ECHO return.",
            "long us = pulseIn(ECHO_PIN, HIGH); // ~${us.toInt()} us\nfloat cm = us * 0.0343 / 2.0;",
            "Soft fabrics absorb waves; flat hard surfaces reflect cleanly.",
        )
    }
}

@Composable
private fun IrObstacleSim() {
    val c = LocalAurixColors.current
    var dist by remember { mutableFloatStateOf(8f) }
    var thresh by remember { mutableFloatStateOf(14f) }
    var dark by remember { mutableStateOf(false) }
    val res = SimEngine.irOutput(dist.toDouble(), thresh.toDouble(), dark)
    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        AurixCard {
            Text("Object distance: ${dist.toInt()} cm", fontWeight = FontWeight.Bold, color = c.fg)
            Slider(value = dist, onValueChange = { dist = it }, valueRange = 1f..30f)
            Text("Potentiometer range: ${thresh.toInt()} cm", fontSize = 12.sp, color = c.soft)
            Slider(value = thresh, onValueChange = { thresh = it }, valueRange = 4f..25f)
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text("Dark surface (absorbs IR)", modifier = Modifier.weight(1f), fontSize = 12.sp, color = c.fg)
                Switch(checked = dark, onCheckedChange = { dark = it })
            }
            SimStats(
                listOf(
                    Triple("OUT pin", res.outLevel, if (res.detected) c.greenText else c.muted),
                    Triple("Seen?", if (res.detected) "Object detected" else "Clear", if (res.detected) c.greenText else null),
                    Triple("Effective range", "${res.effectiveRangeCm} cm", null),
                    Triple("Logic", "Active-LOW", c.blueText),
                ),
            )
        }
        SimCodeBox("IR reflection pulls OUT LOW.", "bool hit = digitalRead(IR_OUT) == LOW; // ${res.detected}", "Matte black surfaces halve detection distance.")
    }
}

@Composable
private fun ServoSim() {
    val c = LocalAurixColors.current
    var angle by remember { mutableFloatStateOf(90f) }
    val deg = angle.toInt()
    val us = SimEngine.servoPulseUs(deg)
    val duty = SimEngine.servoDutyPercent(us)
    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        AurixCard {
            Text("Target angle: $deg deg", fontWeight = FontWeight.Bold, color = c.fg)
            Canvas(modifier = Modifier.fillMaxWidth().height(90.dp)) {
                val ctr = Offset(size.width / 2f, size.height * 0.72f)
                val r = 56f
                drawCircle(c.line, radius = r, center = ctr, style = Stroke(4f))
                val rad = Math.toRadians((deg - 180).toDouble())
                val tip = Offset(ctr.x + (cos(rad) * r).toFloat(), ctr.y + (sin(rad) * r).toFloat())
                drawLine(c.blueText, start = ctr, end = tip, strokeWidth = 9f)
            }
            Slider(value = angle, onValueChange = { angle = it }, valueRange = 0f..180f)
            SimStats(
                listOf(
                    Triple("PWM high pulse", "$us us", c.blueText),
                    Triple("Duty cycle", "$duty %", null),
                    Triple("Period", "20 ms (50 Hz)", null),
                    Triple("Supply note", "External 5V for 2+ servos", c.yellowText),
                ),
            )
        }
        SimCodeBox("SG90 decodes 500..2500 us pulses.", "servo.write($deg); // $us us", "Never load 2+ servos from a single laptop USB port.")
    }
}

@Composable
private fun PirSim() {
    val c = LocalAurixColors.current
    var moving by remember { mutableStateOf(true) }
    var dist by remember { mutableFloatStateOf(3f) }
    var range by remember { mutableFloatStateOf(5f) }
    var hold by remember { mutableFloatStateOf(8f) }
    val step = SimEngine.pirStep(moving, dist.toDouble(), range.toDouble(), hold.toInt())
    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        AurixCard {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text("Warm body moving", modifier = Modifier.weight(1f), color = c.fg)
                Switch(checked = moving, onCheckedChange = { moving = it })
            }
            Text("Distance: ${"%.1f".format(dist)} m", fontSize = 12.sp, color = c.soft)
            Slider(value = dist, onValueChange = { dist = it }, valueRange = 0.5f..9f)
            Text("Range knob: ${"%.1f".format(range)} m • Hold: ${hold.toInt()} s", fontSize = 12.sp, color = c.soft)
            Slider(value = range, onValueChange = { range = it }, valueRange = 3f..7f)
            Slider(value = hold, onValueChange = { hold = it }, valueRange = 3f..30f)
            SimStats(
                listOf(
                    Triple("OUT pin", if (step.out) "HIGH" else "LOW", if (step.out) c.greenText else c.muted),
                    Triple("Hold timer", "${step.holdLeftMs / 1000} s", null),
                ),
            )
        }
        SimCodeBox("PIR reacts to moving IR heat.", "bool motion = digitalRead(PIR_PIN) == HIGH; // ${step.out}", "Requires ~30 s warm-up after power-up.")
    }
}

@Composable
private fun Dht11Sim() {
    val c = LocalAurixColors.current
    var temp by remember { mutableFloatStateOf(27f) }
    var hum by remember { mutableFloatStateOf(60f) }
    var noisy by remember { mutableStateOf(false) }
    val clean = SimEngine.dht11Frame(temp.toInt(), hum.toInt())
    val bytes = if (noisy) listOf(clean[0] xor 1) + clean.drop(1) else clean
    val valid = SimEngine.dht11Valid(bytes)
    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        AurixCard {
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.fillMaxWidth()) {
                listOf("Hum", "Dec", "Temp", "Dec", "Chk").forEachIndexed { idx, lbl ->
                    Column(
                        horizontalAlignment = Alignment.CenterHorizontally,
                        modifier = Modifier
                            .weight(1f)
                            .clip(RoundedCornerShape(6.dp))
                            .background((if (idx == 4) (if (valid) c.green else c.red) else c.blue).copy(alpha = 0.16f))
                            .padding(6.dp),
                    ) {
                        Text(lbl, fontSize = 10.sp, color = c.muted)
                        Text("${bytes[idx]}", fontWeight = FontWeight.Bold, color = c.fg)
                    }
                }
            }
            Spacer(Modifier.height(6.dp))
            Text(
                if (valid) "Checksum OK (${clean[2]} C, ${clean[0]} %)" else "Checksum FAIL — ignore NaN frame",
                fontSize = 12.sp,
                fontWeight = FontWeight.Bold,
                color = if (valid) c.greenText else c.redText,
            )
            Slider(value = temp, onValueChange = { temp = it }, valueRange = 0f..50f)
            Slider(value = hum, onValueChange = { hum = it }, valueRange = 20f..90f)
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text("Simulate noisy jumper bit flip", modifier = Modifier.weight(1f), fontSize = 12.sp, color = c.fg)
                Switch(checked = noisy, onCheckedChange = { noisy = it })
            }
        }
        SimCodeBox("Byte 5 checks bytes 1..4.", "if (isnan(t) || isnan(h)) return; // valid=$valid", "Read at most once every 2000 ms.")
    }
}

@Composable
private fun LdrSim() {
    val c = LocalAurixColors.current
    var light by remember { mutableFloatStateOf(60f) }
    var rises by remember { mutableStateOf(true) }
    var limit by remember { mutableFloatStateOf(1800f) }
    val v = SimEngine.ldrVolts(light.toDouble(), rises)
    val adc = SimEngine.adc12(v)
    val dark = if (rises) adc < limit.toInt() else adc > limit.toInt()
    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        AurixCard {
            Text("Light: ${light.toInt()}% • Rule: ${limit.toInt()}/4095", fontWeight = FontWeight.Bold, color = c.fg)
            Slider(value = light, onValueChange = { light = it }, valueRange = 0f..100f)
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                FilterChip(selected = rises, onClick = { rises = true }, label = { Text("Rises in light") })
                FilterChip(selected = !rises, onClick = { rises = false }, label = { Text("Falls in light") })
            }
            Slider(value = limit, onValueChange = { limit = it }, valueRange = 200f..3900f)
            SimStats(
                listOf(
                    Triple("Resistance", SimEngine.formatOhms(SimEngine.ldrOhms(light.toDouble())), null),
                    Triple("AO volts", "${"%.2f".format(v)} V", null),
                    Triple("ADC (12-bit)", "$adc", c.blueText),
                    Triple("Verdict", if (dark) "Dark -> LAMP ON" else "Bright", if (dark) c.yellowText else c.greenText),
                ),
            )
        }
        SimCodeBox("Read LDR on ADC1 (GPIO32-39).", "int val = analogRead(34); // $adc", "Always check your board's trim polarity before hardcoding.")
    }
}

@Composable
private fun Mq2Sim() {
    val c = LocalAurixColors.current
    var level by remember { mutableFloatStateOf(20f) }
    var trip by remember { mutableFloatStateOf(55f) }
    val ao = SimEngine.mq2Analog(level.toDouble())
    val safe = ao <= 3.3
    val cut = SimEngine.divider(ao, 10000.0, 20000.0)
    val dOut = SimEngine.mq2Digital(level.toDouble(), trip.toDouble())
    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        AurixCard {
            Text("Gas / Smoke: ${level.toInt()}% • Trip knob: ${trip.toInt()}%", fontWeight = FontWeight.Bold, color = c.fg)
            Slider(value = level, onValueChange = { level = it }, valueRange = 0f..100f)
            Slider(value = trip, onValueChange = { trip = it }, valueRange = 5f..95f)
            SimStats(
                listOf(
                    Triple("Raw AO", "${"%.2f".format(ao)} V", if (safe) c.greenText else c.redText),
                    Triple("Safe raw?", if (safe) "Yes" else "OVER 3.3V!", if (safe) c.greenText else c.redText),
                    Triple("10k+20k Divider", "${"%.2f".format(cut)} V", c.greenText),
                    Triple("DO pin", dOut, if (dOut == "LOW") c.redText else c.greenText),
                ),
            )
        }
        SimCodeBox("MQ-2 heater draws ~150 mA on 5V.", "int raw = analogRead(34); // cut=${SimEngine.adc12(cut)}", "Wire a 10 k + 20 k divider before GPIO34.")
    }
}

@Composable
private fun RelaySim() {
    val c = LocalAurixColors.current
    var inHigh by remember { mutableStateOf(false) }
    var activeLow by remember { mutableStateOf(true) }
    val on = SimEngine.relayEnergised(if (inHigh) "HIGH" else "LOW", activeLow)
    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        AurixCard {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                FilterChip(selected = activeLow, onClick = { activeLow = true }, label = { Text("Active-LOW") })
                FilterChip(selected = !activeLow, onClick = { activeLow = false }, label = { Text("Active-HIGH") })
            }
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text("ESP32 IN = HIGH", modifier = Modifier.weight(1f), color = c.fg)
                Switch(checked = inHigh, onCheckedChange = { inHigh = it })
            }
            SimStats(
                listOf(
                    Triple("Coil", if (on) "ENERGISED" else "Idle", if (on) c.greenText else c.muted),
                    Triple("COM bridged to", if (on) "NO" else "NC", c.blueText),
                ),
            )
        }
        SimCodeBox("Switch safe low-voltage DC loads only.", "digitalWrite(RELAY_IN, ${if (inHigh) "HIGH" else "LOW"});", "NEVER connect mains 230V AC in the lab.")
    }
}

@Composable
private fun BuzzerSim() {
    val c = LocalAurixColors.current
    var dist by remember { mutableFloatStateOf(60f) }
    var high by remember { mutableStateOf(false) }
    val gap = SimEngine.beepGapMs(dist.toInt())
    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        AurixCard {
            Text("Proximity delay at ${dist.toInt()} cm: $gap ms", fontWeight = FontWeight.Bold, color = c.fg)
            Slider(value = dist, onValueChange = { dist = it }, valueRange = 10f..100f)
            Button(onClick = { high = !high }) {
                Text(if (high) "Silence Buzzer" else "Test Beep High")
            }
            SimStats(listOf(Triple("Pin", if (high) "HIGH" else "LOW", if (high) c.redText else c.muted), Triple("Pause", "$gap ms", c.blueText)))
        }
        SimCodeBox("Encode patterns in HIGH/LOW timing.", "digitalWrite(BUZZER, HIGH); delay(100); delay($gap);", "Use short beeps on weak USB power.")
    }
}

@Composable
private fun KeypadSim() {
    val c = LocalAurixColors.current
    var lastRC by remember { mutableStateOf<Pair<Int, Int>?>(null) }
    var typed by remember { mutableStateOf("") }
    var verdict by remember { mutableStateOf("Try PIN 4271#") }
    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        AurixCard {
            SimEngine.keypadLayout.forEachIndexed { r, row ->
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.fillMaxWidth().padding(vertical = 2.dp)) {
                    row.forEachIndexed { col, k ->
                        val active = lastRC == (r to col)
                        Box(
                            contentAlignment = Alignment.Center,
                            modifier = Modifier
                                .weight(1f)
                                .height(42.dp)
                                .clip(RoundedCornerShape(8.dp))
                                .background(if (active) c.blue else c.paper3)
                                .clickable {
                                    lastRC = r to col
                                    when (k) {
                                        "*" -> { typed = ""; verdict = "Cleared" }
                                        "#" -> { verdict = if (typed == "4271") "Correct PIN!" else "Wrong PIN"; typed = "" }
                                        else -> { typed = (typed + k).take(8); verdict = "Entering..." }
                                    }
                                },
                        ) {
                            Text(k, fontWeight = FontWeight.Bold, color = if (active) Color.White else c.fg)
                        }
                    }
                }
            }
            Spacer(Modifier.height(6.dp))
            SimStats(
                listOf(
                    Triple("Typed", if (typed.isEmpty()) "empty" else "*".repeat(typed.length), null),
                    Triple("Result", verdict, if ("Correct" in verdict) c.greenText else if ("Wrong" in verdict) c.redText else null),
                ),
            )
        }
        SimCodeBox("Scan 4 rows & 4 columns.", "char k = keypad.getKey(); // PIN 4271#", "Never use input-only GPIO34-39 for row outputs.")
    }
}

@Composable
private fun Rc522Sim() {
    val c = LocalAurixColors.current
    var cardId by remember { mutableStateOf("card") }
    var cm by remember { mutableFloatStateOf(2f) }
    val card = SimEngine.demoCards.first { it.id == cardId }
    val st = SimEngine.rfidRead(cm.toDouble())
    val uidStr = card.uid.joinToString(" ") { "%02X".format(it) }
    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        AurixCard {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                SimEngine.demoCards.forEach { d ->
                    FilterChip(selected = cardId == d.id, onClick = { cardId = d.id }, label = { Text(d.label) })
                }
            }
            Text("Tag distance: ${"%.1f".format(cm)} cm", fontWeight = FontWeight.Bold, color = c.fg)
            Slider(value = cm, onValueChange = { cm = it }, valueRange = 0f..8f)
            SimStats(
                listOf(
                    Triple("RF Status", st.name, if (st == RfidReadState.READS) c.greenText else c.yellowText),
                    Triple("Card UID", if (st != RfidReadState.NONE) uidStr else "none", null),
                    Triple("BCC Check", if (st != RfidReadState.NONE) "%02X".format(SimEngine.uidCheck(card.uid)) else "none", null),
                    Triple("Door", if (st == RfidReadState.NONE) "Waiting" else if (card.registered) "OPEN" else "LOCKED", if (card.registered && st != RfidReadState.NONE) c.greenText else c.redText),
                ),
            )
        }
        SimCodeBox("RC522 is 3.3V ONLY!", "if (mfrc522.PICC_ReadCardSerial()) { /* $uidStr */ }", "Connecting RC522 to VIN 5V destroys the chip.")
    }
}

@Composable
private fun OledSim() {
    val c = LocalAurixColors.current
    var text by remember { mutableStateOf("AURIX\nTemp 27 C\nHum 60 %") }
    var size by remember { mutableIntStateOf(1) }
    var invert by remember { mutableStateOf(false) }
    val lines = SimEngine.oledLines(text, size)
    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        AurixCard {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(104.dp)
                    .clip(RoundedCornerShape(8.dp))
                    .background(if (invert) Color.White else Color.Black)
                    .border(1.dp, c.line, RoundedCornerShape(8.dp))
                    .padding(10.dp),
            ) {
                lines.forEach { ln ->
                    Text(
                        ln,
                        fontFamily = FontFamily.Monospace,
                        fontSize = if (size == 1) 13.sp else 20.sp,
                        fontWeight = FontWeight.Bold,
                        color = if (invert) Color.Black else Color(0xFF8BE0FF),
                    )
                }
            }
            Spacer(Modifier.height(6.dp))
            OutlinedTextField(value = text, onValueChange = { text = it.take(120) }, label = { Text("OLED text") }, modifier = Modifier.fillMaxWidth())
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                FilterChip(selected = size == 1, onClick = { size = 1 }, label = { Text("Size 1") })
                FilterChip(selected = size == 2, onClick = { size = 2 }, label = { Text("Size 2") })
                Spacer(Modifier.weight(1f))
                Text("Invert", fontSize = 12.sp, color = c.fg)
                Switch(checked = invert, onCheckedChange = { invert = it })
            }
        }
        SimCodeBox("Buffer changes until display().", "display.setTextSize($size);\ndisplay.display();", "I2C address 0x3C on GPIO21/22.")
    }
}

@Composable
private fun Esp32BlinkSim() {
    val c = LocalAurixColors.current
    var delayMs by remember { mutableFloatStateOf(500f) }
    var ledOn by remember { mutableStateOf(true) }
    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        AurixCard {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text("On-board GPIO2 LED", fontWeight = FontWeight.Bold, color = c.fg, modifier = Modifier.weight(1f))
                Box(Modifier.size(20.dp).clip(CircleShape).background(if (ledOn) c.blueText else c.muted.copy(alpha = 0.3f)))
            }
            Text("delay(${delayMs.toInt()} ms)", fontSize = 12.sp, color = c.soft)
            Slider(value = delayMs, onValueChange = { delayMs = it }, valueRange = 100f..1500f)
            Button(onClick = { ledOn = !ledOn }) { Text("Toggle Step") }
        }
        SimCodeBox("Hello world blink on GPIO2.", "digitalWrite(2, ${if (ledOn) "HIGH" else "LOW"}); delay(${delayMs.toInt()});", "Use millis() for non-blocking code.")
    }
}

@Composable
private fun BasicKitSim() {
    val c = LocalAurixColors.current
    var ohms by remember { mutableFloatStateOf(220f) }
    var vf by remember { mutableFloatStateOf(2.0f) }
    val mA = SimEngine.ledCurrentMa(3.3, vf.toDouble(), ohms.toDouble())
    val verdict = SimEngine.ledVerdict(mA)
    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        AurixCard {
            Text("Resistor: ${SimEngine.formatOhms(ohms.toDouble())} • ${SimEngine.resistorBands(ohms.toDouble()).joinToString(" ")}", fontWeight = FontWeight.Bold, color = c.fg)
            Slider(value = ohms, onValueChange = { ohms = it }, valueRange = 100f..10000f)
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                listOf("Red" to 2.0f, "Ylw" to 2.1f, "Grn" to 2.2f, "Blu" to 3.0f).forEach { (l, v) ->
                    FilterChip(selected = vf == v, onClick = { vf = v }, label = { Text(l) })
                }
            }
            SimStats(
                listOf(
                    Triple("Current", "$mA mA", if (verdict == LedVerdict.GOOD) c.greenText else c.yellowText),
                    Triple("Verdict", verdict.name, if (verdict == LedVerdict.GOOD) c.greenText else c.redText),
                ),
            )
        }
        SimCodeBox("Protect ESP32 pins (<12 mA).", "// (3.3 - $vf) / ${ohms.toInt()} = $mA mA", "220-470 Ohm works for red, yellow & green LEDs.")
    }
}

@Composable
private fun BreadboardSim() {
    val c = LocalAurixColors.current
    var col by remember { mutableIntStateOf(8) }
    var row by remember { mutableStateOf("c") }
    var rail by remember { mutableStateOf<String?>(null) }
    val active = rail?.let { SimEngine.breadboardRailNet(it) } ?: SimEngine.breadboardNet(col, row)
    val rows = listOf("a", "b", "c", "d", "e", "f", "g", "h", "i", "j")
    AurixCard {
        Text(
            if (rail != null) "Selected: $rail power bus (25 joined holes)" else "Selected: Col $col Row $row (5 vertical holes)",
            fontWeight = FontWeight.Bold,
            color = c.fg,
        )
        Spacer(Modifier.height(6.dp))
        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            OutlinedButton(onClick = { rail = "top+" }) { Text("+5V Rail") }
            OutlinedButton(onClick = { rail = "top-" }) { Text("-GND Rail") }
            OutlinedButton(onClick = { rail = null; col = 8; row = "c" }) { Text("Reset") }
        }
        Spacer(Modifier.height(6.dp))
        rows.forEach { r ->
            Row(horizontalArrangement = Arrangement.spacedBy(3.dp), verticalAlignment = Alignment.CenterVertically) {
                Text(r.uppercase(), fontSize = 9.sp, color = c.muted, modifier = Modifier.width(12.dp))
                for (cNum in 1..15) {
                    val lit = SimEngine.breadboardNet(cNum, r) == active
                    Box(
                        modifier = Modifier
                            .size(13.dp)
                            .clip(CircleShape)
                            .background(if (lit) c.blueText else c.muted.copy(alpha = 0.35f))
                            .clickable { rail = null; col = cNum; row = r },
                    )
                }
            }
            if (r == "e") Spacer(Modifier.height(6.dp))
        }
    }
}
