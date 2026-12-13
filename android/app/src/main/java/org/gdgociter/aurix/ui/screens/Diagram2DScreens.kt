package org.gdgociter.aurix.ui.screens

import android.graphics.Bitmap
import android.graphics.Paint
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import org.gdgociter.aurix.domain.PinStatus
import org.gdgociter.aurix.domain.SystemPartInstance
import org.gdgociter.aurix.domain.SystemResult
import org.gdgociter.aurix.domain.WiringSeverity
import org.gdgociter.aurix.model.PartGuide
import org.gdgociter.aurix.ui.theme.LocalAurixColors
import org.gdgociter.aurix.ui.theme.shareBitmapPng
import android.graphics.Canvas as AndroidCanvas
import android.graphics.Color as AndroidColor

@Composable
fun PartWiringDiagram2DPanel(
    part: PartGuide,
    connections: Map<String, String>,
    pinStatus: Map<String, PinStatus>,
    options: Map<String, Boolean> = emptyMap(),
) {
    val c = LocalAurixColors.current
    val context = LocalContext.current
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.fillMaxWidth()) {
            Text("2D Vector Wiring Schematic", fontWeight = FontWeight.Bold, fontSize = 13.sp, color = c.fg)
            Spacer(Modifier.weight(1f))
            OutlinedButton(
                onClick = {
                    val bmp = renderPartSchematicPng(part, connections, pinStatus, options)
                    shareBitmapPng(context, "${part.id}-wiring.png", bmp)
                },
            ) { Text("Export PNG", fontSize = 11.sp) }
        }

        val h = maxOf(180, part.pins.size * 34 + 40).dp
        Canvas(
            modifier = Modifier
                .fillMaxWidth()
                .height(h)
                .clip(RoundedCornerShape(10.dp))
                .background(c.paper3)
                .border(1.dp, c.line, RoundedCornerShape(10.dp)),
        ) {
            val leftW = 140f
            val rightX = size.width - 156f
            drawRoundRect(c.blue.copy(alpha = 0.14f), Offset(16f, 16f), Size(leftW, size.height - 32f), CornerRadius(12f, 12f))
            drawRoundRect(c.green.copy(alpha = 0.12f), Offset(rightX, 16f), Size(140f, size.height - 32f), CornerRadius(12f, 12f))

            part.pins.forEachIndexed { idx, pin ->
                val y = 64f + idx * ((size.height - 84f) / maxOf(1, part.pins.size))
                val target = connections[pin.id].orEmpty()
                val st = pinStatus[pin.id] ?: PinStatus.UNSET
                val col = when (st) {
                    PinStatus.ERROR -> c.red
                    PinStatus.WARN -> c.yellow
                    PinStatus.OK -> when (target) {
                        "VIN" -> Color(0xFFEF4444)
                        "3V3" -> Color(0xFFF59E0B)
                        "GND" -> Color(0xFF94A3B8)
                        else -> Color(0xFF38BDF8)
                    }
                    PinStatus.UNSET -> c.muted.copy(alpha = 0.3f)
                }
                if (target.isNotEmpty()) {
                    val p0 = Offset(16f + leftW, y)
                    val p1 = Offset(rightX, y)
                    val midX = (p0.x + p1.x) * 0.5f
                    val path = Path().apply {
                        moveTo(p0.x, p0.y)
                        cubicTo(midX, p0.y - 14f, midX, p1.y + 14f, p1.x, p1.y)
                    }
                    drawPath(path, col, style = Stroke(width = 5f))
                }
            }
        }
        part.pins.forEach { p ->
            val ref = connections[p.id].orEmpty()
            val divNote = if ((part.id == "hcsr04" && p.id == "ECHO" && options["echoDivider"] == true) || (part.id == "mq2" && p.id == "AO" && options["aoDivider"] != false)) " [DIVIDER]" else ""
            Text(
                "${p.label}  ──▶  ${ref.ifEmpty { "(unwired)" }}$divNote",
                fontFamily = FontFamily.Monospace,
                fontSize = 11.sp,
                color = if (ref.isEmpty()) c.muted else c.fg,
            )
        }
    }
}

@Composable
fun SystemDiagram2DPanel(
    parts: List<SystemPartInstance>,
    result: SystemResult,
) {
    val c = LocalAurixColors.current
    val context = LocalContext.current
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.fillMaxWidth()) {
            Text("2D System Netlist Schematic", fontWeight = FontWeight.Bold, fontSize = 13.sp, color = c.fg)
            Spacer(Modifier.weight(1f))
            OutlinedButton(
                onClick = {
                    val bmp = renderSystemSchematicPng(parts, result)
                    shareBitmapPng(context, "aurix-system-diagram.png", bmp)
                },
            ) { Text("Export PNG", fontSize = 11.sp) }
        }
        parts.forEach { inst ->
            val hasErr = result.partResults[inst.id]?.verdict?.name == "ERRORS"
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(8.dp))
                    .background((if (hasErr) c.red else c.blue).copy(alpha = 0.09f))
                    .padding(10.dp),
            ) {
                Text(inst.label, fontWeight = FontWeight.Bold, fontSize = 12.sp, color = if (hasErr) c.redText else c.fg)
                inst.connections.entries.sortedBy { it.key }.forEach { (pin, ref) ->
                    Text(
                        "  $pin -> ${ref.ifEmpty { "unwired" }}",
                        fontFamily = FontFamily.Monospace,
                        fontSize = 11.sp,
                        color = if (ref.isEmpty()) c.muted else c.soft,
                    )
                }
            }
        }
    }
}

private fun renderPartSchematicPng(part: PartGuide, connections: Map<String, String>, pinStatus: Map<String, PinStatus>, options: Map<String, Boolean>): Bitmap {
    val h = maxOf(320, part.pins.size * 54 + 120)
    val bmp = Bitmap.createBitmap(900, h, Bitmap.Config.ARGB_8888)
    val cv = AndroidCanvas(bmp)
    cv.drawColor(AndroidColor.rgb(18, 23, 33))
    val textP = Paint().apply { color = AndroidColor.WHITE; textSize = 28f; isAntiAlias = true }
    val lineP = Paint().apply { strokeWidth = 5f; style = Paint.Style.STROKE; isAntiAlias = true }
    cv.drawText("AURIX 2D Wiring: ${part.name}", 36f, 48f, textP)
    part.pins.forEachIndexed { idx, p ->
        val y = 100f + idx * 52f
        val target = connections[p.id].orEmpty()
        lineP.color = when (pinStatus[p.id]) {
            PinStatus.ERROR -> AndroidColor.RED
            PinStatus.WARN -> AndroidColor.YELLOW
            else -> AndroidColor.CYAN
        }
        cv.drawText(p.label, 48f, y + 8f, textP)
        if (target.isNotEmpty()) {
            cv.drawLine(240f, y, 650f, y, lineP)
            val divTag = if ((part.id == "hcsr04" && p.id == "ECHO" && options["echoDivider"] == true) || (part.id == "mq2" && p.id == "AO" && options["aoDivider"] != false)) " [DIV]" else ""
            cv.drawText(target + divTag, 670f, y + 8f, textP)
        }
    }
    return bmp
}

private fun renderSystemSchematicPng(parts: List<SystemPartInstance>, result: SystemResult): Bitmap {
    val totalLines = parts.sumOf { it.connections.size + 2 }.coerceAtLeast(6)
    val h = maxOf(360, totalLines * 36 + 100)
    val bmp = Bitmap.createBitmap(960, h, Bitmap.Config.ARGB_8888)
    val cv = AndroidCanvas(bmp)
    cv.drawColor(AndroidColor.rgb(15, 20, 30))
    val hdrP = Paint().apply { color = AndroidColor.CYAN; textSize = 30f; isAntiAlias = true }
    val bodyP = Paint().apply { color = AndroidColor.WHITE; textSize = 24f; isAntiAlias = true }
    cv.drawText("AURIX System Netlist (${result.usedGpios.size} GPIOs • ${result.findings.count { it.severity == WiringSeverity.ERROR }} Errors)", 32f, 48f, hdrP)
    var y = 96f
    for (p in parts) {
        cv.drawText(p.label, 32f, y, hdrP); y += 34f
        p.connections.entries.sortedBy { it.key }.forEach { (pin, ref) ->
            cv.drawText("   $pin -> ${ref.ifEmpty { "unwired" }}", 48f, y, bodyP); y += 30f
        }
        y += 12f
    }
    return bmp
}
