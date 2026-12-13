package org.gdgociter.aurix.ui.three

import android.annotation.SuppressLint
import android.graphics.Bitmap
import android.opengl.GLES20
import android.opengl.GLSurfaceView
import android.opengl.Matrix
import android.os.Handler
import android.os.Looper
import android.view.MotionEvent
import android.view.ScaleGestureDetector
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.CenterFocusStrong
import androidx.compose.material.icons.filled.Fullscreen
import androidx.compose.material.icons.filled.FullscreenExit
import androidx.compose.material.icons.filled.PriorityHigh
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.ZoomIn
import androidx.compose.material.icons.filled.ZoomOut
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import org.gdgociter.aurix.domain.DividerSpecEngine
import org.gdgociter.aurix.domain.SystemPartInstance
import org.gdgociter.aurix.domain.SystemResult
import org.gdgociter.aurix.domain.WiringSeverity
import org.gdgociter.aurix.model.PartGuide
import org.gdgociter.aurix.model.PartHotspot
import org.gdgociter.aurix.ui.theme.shareBitmapPng
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.nio.FloatBuffer
import java.nio.IntBuffer
import javax.microedition.khronos.egl.EGL10
import javax.microedition.khronos.egl.EGLConfig
import javax.microedition.khronos.egl.EGLDisplay
import javax.microedition.khronos.opengles.GL10
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.acos
import kotlin.math.cos
import kotlin.math.hypot
import kotlin.math.max
import kotlin.math.roundToInt
import kotlin.math.sin
import kotlin.math.sqrt

enum class PrimShape { BOX, CYLINDER, DOME }

data class GlPrim(
    val shape: PrimShape,
    val cx: Float,
    val cy: Float,
    val cz: Float,
    val sx: Float,
    val sy: Float,
    val sz: Float,
    val r: Float,
    val g: Float,
    val b: Float,
    val metallic: Float = 0.08f,
    val shininess: Float = 24f,
    val rx: Float = 0f,
    val ry: Float = 0f,
    val rz: Float = 0f,
)

data class ProjectedMarker(
    val id: String,
    val label: String,
    val normX: Float,
    val normY: Float,
    val warn: Boolean,
)

private fun box(
    cx: Float,
    cy: Float,
    cz: Float,
    sx: Float,
    sy: Float,
    sz: Float,
    r: Float,
    g: Float,
    b: Float,
    metallic: Float = 0.08f,
    shininess: Float = 20f,
    rx: Float = 0f,
    ry: Float = 0f,
    rz: Float = 0f,
) = GlPrim(PrimShape.BOX, cx, cy, cz, sx, sy, sz, r, g, b, metallic, shininess, rx, ry, rz)

private fun cyl(
    cx: Float,
    cy: Float,
    cz: Float,
    radius: Float,
    height: Float,
    r: Float,
    g: Float,
    b: Float,
    metallic: Float = 0.35f,
    shininess: Float = 48f,
    rx: Float = 0f,
    ry: Float = 0f,
    rz: Float = 0f,
) = GlPrim(PrimShape.CYLINDER, cx, cy, cz, radius * 2f, height, radius * 2f, r, g, b, metallic, shininess, rx, ry, rz)

private fun dome(
    cx: Float,
    cy: Float,
    cz: Float,
    radius: Float,
    height: Float,
    r: Float,
    g: Float,
    b: Float,
    metallic: Float = 0.12f,
    shininess: Float = 36f,
) = GlPrim(PrimShape.DOME, cx, cy, cz, radius * 2f, height, radius * 2f, r, g, b, metallic, shininess)

object HardwareGeometryBuilder {
    private val leftRefs = listOf("EN", "GPIO36", "GPIO39", "GPIO34", "GPIO35", "GPIO32", "GPIO33", "GPIO25", "GPIO26", "GPIO27", "GPIO14", "GPIO12", "GPIO13", "GND", "VIN")
    private val rightRefs = listOf("GPIO23", "GPIO22", "GPIO1", "GPIO3", "GPIO21", "GPIO19", "GPIO18", "GPIO5", "GPIO17", "GPIO16", "GPIO4", "GPIO2", "GPIO15", "GND", "3V3")

    fun esp32PinAnchor(ref: String, flankSign: Float = -1f): FloatArray {
        if (ref == "GND") {
            return floatArrayOf(if (flankSign < 0f) -1.27f else 1.27f, 0.50f, -1.55f + 13 * 0.254f)
        }
        val li = leftRefs.indexOf(ref)
        if (li >= 0) return floatArrayOf(-1.27f, 0.50f, -1.55f + li * 0.254f)
        val ri = rightRefs.indexOf(ref)
        if (ri >= 0) return floatArrayOf(1.27f, 0.50f, -1.55f + ri * 0.254f)
        return floatArrayOf(0f, 0.50f, 0f)
    }

    fun esp32PinTargets(): List<Triple<String, Float, Float>> = buildList {
        leftRefs.forEachIndexed { i, ref -> add(Triple(ref, -1.27f, -1.55f + i * 0.254f)) }
        rightRefs.forEachIndexed { i, ref -> add(Triple(ref, 1.27f, -1.55f + i * 0.254f)) }
    }

    fun esp32Primitives(
        activeGpios: Set<String> = emptySet(),
        warnGpios: Set<String> = emptySet(),
        errorGpios: Set<String> = emptySet(),
        pendingPin: String? = null,
    ): List<GlPrim> {
        val out = mutableListOf(
            // Matte charcoal DevKit PCB (base Y = 0..0.16)
            box(0f, 0.08f, 0f, 2.8f, 0.16f, 5.1f, 0.10f, 0.12f, 0.16f, 0.05f, 16f),
            // Gold edge mounting pads
            cyl(-1.22f, 0.165f, -2.36f, 0.12f, 0.02f, 0.86f, 0.70f, 0.24f, 0.7f, 64f),
            cyl(1.22f, 0.165f, -2.36f, 0.12f, 0.02f, 0.86f, 0.70f, 0.24f, 0.7f, 64f),
            cyl(-1.22f, 0.165f, 2.36f, 0.12f, 0.02f, 0.86f, 0.70f, 0.24f, 0.7f, 64f),
            cyl(1.22f, 0.165f, 2.36f, 0.12f, 0.02f, 0.86f, 0.70f, 0.24f, 0.7f, 64f),
            // Brushed aluminum ESP32-WROOM-32 shield + raised cap plate
            box(0f, 0.29f, -0.95f, 1.80f, 0.26f, 1.90f, 0.74f, 0.77f, 0.82f, 0.75f, 72f),
            box(0f, 0.43f, -0.95f, 1.64f, 0.025f, 1.74f, 0.84f, 0.87f, 0.91f, 0.85f, 96f),
            // Dark etched label band on shield
            box(0f, 0.448f, -1.25f, 1.15f, 0.01f, 0.22f, 0.22f, 0.26f, 0.34f, 0.2f, 24f),
            // Gold shield bar
            box(0f, 0.17f, -1.93f, 0.92f, 0.02f, 0.05f, 0.88f, 0.71f, 0.24f, 0.7f, 64f),
            // CP2102 USB-to-UART IC
            box(0f, 0.21f, 1.18f, 0.56f, 0.10f, 0.56f, 0.07f, 0.08f, 0.10f, 0.08f, 24f),
            // AMS1117 voltage regulator + metal tab
            box(0f, 0.21f, 1.92f, 0.36f, 0.10f, 0.56f, 0.08f, 0.09f, 0.11f, 0.08f, 24f),
            box(0f, 0.20f, 1.62f, 0.32f, 0.04f, 0.14f, 0.82f, 0.84f, 0.88f, 0.8f, 72f),
            // Silver Micro-USB socket + black interior port
            box(0f, 0.31f, 2.38f, 0.82f, 0.30f, 0.88f, 0.78f, 0.81f, 0.86f, 0.80f, 84f),
            box(0f, 0.31f, 2.81f, 0.64f, 0.14f, 0.05f, 0.04f, 0.05f, 0.06f, 0.05f, 8f),
            // EN & BOOT tactile switches (steel bezel + cylindrical dark plunger)
            box(-0.70f, 0.24f, 2.18f, 0.44f, 0.15f, 0.38f, 0.76f, 0.78f, 0.82f, 0.7f, 64f),
            cyl(-0.70f, 0.35f, 2.18f, 0.12f, 0.10f, 0.12f, 0.14f, 0.18f, 0.1f, 20f),
            box(0.70f, 0.24f, 2.18f, 0.44f, 0.15f, 0.38f, 0.76f, 0.78f, 0.82f, 0.7f, 64f),
            cyl(0.70f, 0.35f, 2.18f, 0.12f, 0.10f, 0.12f, 0.14f, 0.18f, 0.1f, 20f),
            // Blue glowing GPIO2 status LED
            box(-0.55f, 0.19f, 0.55f, 0.22f, 0.06f, 0.14f, 0.20f, 0.62f, 1.00f, 0.15f, 48f),
        )
        // Printed zig-zag PCB Wi-Fi antenna at -Z
        var ax = -0.75f
        for (seg in 0 until 6) {
            val zBar = if (seg % 2 == 0) -2.44f else -2.02f
            out += box(ax + 0.12f, 0.168f, zBar, 0.26f, 0.015f, 0.07f, 0.82f, 0.84f, 0.88f, 0.75f, 64f)
            out += box(ax + 0.24f, 0.168f, -2.23f, 0.07f, 0.015f, 0.44f, 0.82f, 0.84f, 0.88f, 0.75f, 64f)
            ax += 0.25f
        }
        // Plastic header rails
        out += box(-1.27f, 0.23f, 0.23f, 0.24f, 0.14f, 3.85f, 0.09f, 0.10f, 0.12f, 0.05f, 16f)
        out += box(1.27f, 0.23f, 0.23f, 0.24f, 0.14f, 3.85f, 0.09f, 0.10f, 0.12f, 0.05f, 16f)
        // 30 round gold header pins (highlighted when active, warned, selected, or faulted)
        for (i in 0 until 15) {
            val z = -1.55f + i * 0.254f
            val lc = pinTriple(leftRefs[i], activeGpios, warnGpios, errorGpios, pendingPin)
            val rc = pinTriple(rightRefs[i], activeGpios, warnGpios, errorGpios, pendingPin)
            out += cyl(-1.27f, 0.36f, z, if (pendingPin == leftRefs[i]) 0.088f else 0.055f, 0.44f, lc.first, lc.second, lc.third, 0.85f, 80f)
            out += cyl(1.27f, 0.36f, z, if (pendingPin == rightRefs[i]) 0.088f else 0.055f, 0.44f, rc.first, rc.second, rc.third, 0.85f, 80f)
        }
        return out
    }

    private fun pinTriple(
        ref: String,
        active: Set<String>,
        warn: Set<String>,
        err: Set<String>,
        pending: String?,
    ): Triple<Float, Float, Float> = when {
        ref == pending -> Triple(1.0f, 1.0f, 1.0f)
        ref in err -> Triple(0.98f, 0.24f, 0.24f)
        ref in warn -> Triple(0.96f, 0.78f, 0.14f)
        ref in active -> Triple(0.24f, 0.72f, 1.00f)
        else -> Triple(0.90f, 0.74f, 0.25f)
    }

    fun partPrimitives(partId: String): List<GlPrim> = when (partId) {
        "esp32" -> esp32Primitives()

        "hcsr04" -> buildList {
            // Flat royal-blue PCB matching hotspot coordinates (y=0..0.16, z=0)
            add(box(0f, 0.08f, 0f, 4.5f, 0.16f, 2.0f, 0.11f, 0.37f, 0.72f, 0.08f, 20f))
            // Two vertical brushed aluminum ultrasonic transducer cylinders at (-1.15, -0.05) and (1.15, -0.05)
            for (tx in listOf(-1.15f, 1.15f)) {
                add(cyl(tx, 0.20f, -0.05f, 0.83f, 0.08f, 0.76f, 0.79f, 0.84f, 0.8f, 72f))
                add(cyl(tx, 0.74f, -0.05f, 0.79f, 1.12f, 0.82f, 0.85f, 0.89f, 0.85f, 96f))
                add(cyl(tx, 1.31f, -0.05f, 0.68f, 0.03f, 0.07f, 0.09f, 0.12f, 0.15f, 16f))
            }
            // Quartz crystal + LM324 op-amp IC + 4 right-front gold pins
            add(box(0f, 0.30f, -0.55f, 0.64f, 0.28f, 0.22f, 0.80f, 0.83f, 0.88f, 0.8f, 72f))
            add(box(0f, 0.21f, 0.18f, 0.62f, 0.10f, 0.32f, 0.08f, 0.09f, 0.11f, 0.08f, 24f))
            add(box(0f, 0.23f, 0.82f, 1.15f, 0.14f, 0.24f, 0.10f, 0.11f, 0.13f))
            for (i in 0 until 4) {
                add(cyl(-0.381f + i * 0.254f, 0.38f, 0.82f, 0.048f, 0.42f, 0.90f, 0.74f, 0.25f, 0.85f, 80f))
            }
        }

        "oled" -> buildList {
            add(box(0f, 0.08f, 0f, 2.7f, 0.16f, 2.8f, 0.11f, 0.36f, 0.74f, 0.08f, 20f))
            // Glass panel
            add(box(0f, 0.22f, 0.12f, 2.52f, 0.12f, 1.66f, 0.04f, 0.05f, 0.08f, 0.25f, 96f))
            // Emissive OLED screen frame: dual-color amber top strip + cyan pixel readout lines
            add(box(0f, 0.285f, -0.34f, 2.15f, 0.015f, 0.22f, 0.98f, 0.76f, 0.18f, 0.1f, 40f))
            add(box(-0.45f, 0.285f, 0.08f, 1.15f, 0.015f, 0.16f, 0.20f, 0.78f, 1.00f, 0.1f, 40f))
            add(box(-0.20f, 0.285f, 0.42f, 1.65f, 0.015f, 0.18f, 0.20f, 0.78f, 1.00f, 0.1f, 40f))
            // Flex ribbon + 4 gold header pins at z=-1.2
            add(box(0f, 0.18f, 1.12f, 1.10f, 0.04f, 0.48f, 0.82f, 0.56f, 0.18f, 0.2f, 32f))
            add(box(0f, 0.23f, -1.20f, 1.10f, 0.14f, 0.24f, 0.10f, 0.11f, 0.13f))
            for (i in 0 until 4) {
                add(cyl(-0.381f + i * 0.254f, 0.38f, -1.20f, 0.048f, 0.42f, 0.90f, 0.74f, 0.25f, 0.85f, 80f))
            }
        }

        "sg90" -> buildList {
            // Iconic SG90 blue case + mounting ears + gear cylinder turret + white horn + 3-wire harness
            add(box(0f, 0.75f, 0f, 2.28f, 1.50f, 1.18f, 0.18f, 0.44f, 0.84f, 0.08f, 36f))
            add(box(0f, 1.50f, 0f, 3.28f, 0.18f, 1.18f, 0.18f, 0.44f, 0.84f, 0.08f, 36f))
            add(box(0f, 1.86f, 0f, 2.28f, 0.54f, 1.18f, 0.18f, 0.44f, 0.84f, 0.08f, 36f))
            add(cyl(0.55f, 2.26f, 0f, 0.56f, 0.28f, 0.18f, 0.44f, 0.84f, 0.08f, 40f))
            add(cyl(-0.35f, 2.22f, 0f, 0.35f, 0.18f, 0.18f, 0.44f, 0.84f, 0.08f, 40f))
            // White spline + rotor arms + center silver screw
            add(cyl(0.55f, 2.48f, 0f, 0.24f, 0.22f, 0.94f, 0.94f, 0.92f, 0.05f, 32f))
            add(box(0.10f, 2.64f, 0f, 2.30f, 0.12f, 0.42f, 0.96f, 0.96f, 0.94f, 0.05f, 32f))
            add(cyl(0.55f, 2.74f, 0f, 0.10f, 0.07f, 0.80f, 0.83f, 0.88f, 0.85f, 80f))
            // Side sticker & 3-wire ribbon tail (orange, red, brown) + DuPont connector
            add(box(-0.15f, 0.78f, 0.60f, 1.75f, 0.85f, 0.02f, 0.92f, 0.94f, 0.98f))
            add(box(-1.60f, 0.46f, -0.22f, 1.2f, 0.10f, 0.10f, 0.94f, 0.54f, 0.14f, rz = 12f))
            add(box(-1.60f, 0.46f, 0.00f, 1.2f, 0.10f, 0.10f, 0.86f, 0.22f, 0.18f, rz = 12f))
            add(box(-1.60f, 0.46f, 0.22f, 1.2f, 0.10f, 0.10f, 0.42f, 0.27f, 0.16f, rz = 12f))
            add(box(-2.45f, 0.30f, 0f, 0.80f, 0.45f, 0.86f, 0.08f, 0.09f, 0.11f))
        }

        "rc522" -> buildList {
            add(box(0f, 0.08f, 0f, 4.0f, 0.16f, 6.0f, 0.12f, 0.36f, 0.70f, 0.08f, 20f))
            // Nested copper/gold square spiral coil loops
            for (k in 0..3) {
                val w = 3.2f - k * 0.24f
                val d = 3.4f - k * 0.24f
                val cz = -0.97f
                add(box(0f, 0.175f, cz - d * 0.5f, w, 0.025f, 0.08f, 0.88f, 0.76f, 0.42f, 0.75f, 64f))
                add(box(0f, 0.175f, cz + d * 0.5f, w, 0.025f, 0.08f, 0.88f, 0.76f, 0.42f, 0.75f, 64f))
                add(box(-w * 0.5f, 0.175f, cz, 0.08f, 0.025f, d, 0.88f, 0.76f, 0.42f, 0.75f, 64f))
                add(box(w * 0.5f, 0.175f, cz, 0.08f, 0.025f, d, 0.88f, 0.76f, 0.42f, 0.75f, 64f))
            }
            add(box(0.55f, 0.21f, 1.60f, 0.60f, 0.09f, 0.60f, 0.08f, 0.09f, 0.11f))
            add(box(-0.75f, 0.29f, 1.60f, 0.48f, 0.26f, 0.20f, 0.80f, 0.83f, 0.87f, 0.8f, 72f))
            add(box(0f, 0.23f, 2.70f, 2.15f, 0.14f, 0.24f, 0.10f, 0.11f, 0.13f))
            for (i in 0 until 8) {
                add(cyl(-0.889f + i * 0.254f, 0.38f, 2.70f, 0.048f, 0.42f, 0.90f, 0.74f, 0.25f, 0.85f, 80f))
            }
        }

        "mq2" -> buildList {
            add(box(0f, 0.08f, 0f, 3.4f, 0.16f, 2.2f, 0.11f, 0.36f, 0.72f, 0.08f, 20f))
            // Cylindrical wire-mesh gas sensor head
            add(cyl(-0.15f, 0.31f, 0f, 0.90f, 0.30f, 0.16f, 0.18f, 0.22f, 0.1f, 24f))
            add(cyl(-0.15f, 0.86f, 0f, 0.84f, 0.88f, 0.74f, 0.77f, 0.82f, 0.8f, 84f))
            add(cyl(-0.15f, 1.32f, 0f, 0.75f, 0.04f, 0.56f, 0.60f, 0.66f, 0.6f, 56f))
            // Orange trimmer pot + LM393 chip + 4 pins on -X side
            add(box(0.98f, 0.40f, -0.50f, 0.68f, 0.48f, 0.68f, 0.18f, 0.50f, 0.90f))
            add(cyl(0.98f, 0.66f, -0.50f, 0.22f, 0.06f, 0.88f, 0.72f, 0.25f, 0.7f, 64f))
            add(box(1.00f, 0.22f, 0.50f, 0.50f, 0.12f, 0.38f, 0.08f, 0.09f, 0.11f))
            add(box(-1.55f, 0.23f, 0f, 0.24f, 0.14f, 1.10f, 0.10f, 0.11f, 0.13f))
            for (i in 0 until 4) {
                add(cyl(-1.55f, 0.38f, -0.381f + i * 0.254f, 0.048f, 0.42f, 0.90f, 0.74f, 0.25f, 0.85f, 80f))
            }
        }

        "pir" -> buildList {
            add(box(0f, 0.08f, -0.15f, 3.2f, 0.16f, 2.7f, 0.11f, 0.48f, 0.26f, 0.08f, 20f))
            // Silver bezel + white Fresnel geodesic hemisphere
            add(cyl(0f, 0.24f, -0.35f, 1.12f, 0.16f, 0.78f, 0.81f, 0.86f, 0.75f, 64f))
            add(dome(0f, 0.32f, -0.35f, 1.04f, 1.04f, 0.96f, 0.95f, 0.92f, 0.06f, 40f))
            // Two orange trimmer pots + 3 pins + yellow jumper
            add(box(-1.20f, 0.38f, 0.85f, 0.58f, 0.44f, 0.58f, 0.92f, 0.48f, 0.14f))
            add(box(1.20f, 0.38f, 0.85f, 0.58f, 0.44f, 0.58f, 0.92f, 0.48f, 0.14f))
            add(box(1.20f, 0.30f, -0.78f, 0.70f, 0.28f, 0.28f, 0.92f, 0.78f, 0.16f))
            add(box(0f, 0.23f, 1.05f, 0.90f, 0.14f, 0.24f, 0.10f, 0.11f, 0.13f))
            for (i in 0 until 3) {
                add(cyl(-0.254f + i * 0.254f, 0.38f, 1.05f, 0.048f, 0.42f, 0.90f, 0.74f, 0.25f, 0.85f, 80f))
            }
        }

        "relay" -> buildList {
            add(box(0f, 0.08f, 0f, 4.8f, 0.16f, 2.7f, 0.12f, 0.46f, 0.24f, 0.08f, 20f))
            // Blue Songle relay cube + optocoupler + 3 screw terminals + control pins
            add(box(0.10f, 0.96f, 0f, 1.92f, 1.60f, 1.54f, 0.15f, 0.48f, 0.88f, 0.10f, 36f))
            add(box(1.45f, 0.32f, -0.80f, 0.64f, 0.28f, 0.46f, 0.08f, 0.09f, 0.11f))
            add(box(1.15f, 0.21f, 0.80f, 0.20f, 0.10f, 0.12f, 0.20f, 0.90f, 0.35f))
            // Green 3-way screw terminal block on -X load side
            add(box(-2.00f, 0.60f, 0f, 1.00f, 0.88f, 2.04f, 0.14f, 0.46f, 0.82f, 0.12f, 32f))
            for (i in -1..1) {
                add(cyl(-2.00f, 1.07f, i * 0.62f, 0.20f, 0.08f, 0.82f, 0.84f, 0.88f, 0.85f, 80f))
            }
            add(box(2.10f, 0.23f, 0f, 0.24f, 0.14f, 0.90f, 0.10f, 0.11f, 0.13f))
            for (i in -1..1) {
                add(cyl(2.10f, 0.38f, i * 0.254f, 0.048f, 0.42f, 0.90f, 0.74f, 0.25f, 0.85f, 80f))
            }
        }

        "dht11" -> buildList {
            add(box(0f, 0.08f, 0f, 2.2f, 0.16f, 2.0f, 0.11f, 0.36f, 0.72f, 0.08f, 20f))
            add(box(0f, 1.12f, -0.40f, 1.56f, 1.96f, 0.56f, 0.16f, 0.48f, 0.88f, 0.08f, 36f))
            // Front grid slots on DHT11 face
            for (row in 0..3) {
                add(box(0f, 0.60f + row * 0.34f, -0.10f, 1.15f, 0.14f, 0.04f, 0.07f, 0.20f, 0.42f))
            }
            add(box(-0.62f, 0.21f, 0.42f, 0.18f, 0.10f, 0.12f, 0.92f, 0.20f, 0.20f))
            add(box(0.62f, 0.21f, 0.42f, 0.24f, 0.08f, 0.12f, 0.80f, 0.60f, 0.25f))
            add(box(0f, 0.23f, 0.80f, 0.90f, 0.14f, 0.24f, 0.10f, 0.11f, 0.13f))
            for (i in -1..1) {
                add(cyl(i * 0.254f, 0.38f, 0.80f, 0.048f, 0.42f, 0.90f, 0.74f, 0.25f, 0.85f, 80f))
            }
        }

        "buzzer" -> buildList {
            add(cyl(0f, 1.36f, 0f, 0.63f, 0.95f, 0.10f, 0.11f, 0.14f, 0.12f, 32f))
            add(cyl(0f, 1.85f, 0f, 0.58f, 0.03f, 0.92f, 0.92f, 0.90f, 0.05f, 20f))
            add(cyl(0f, 1.87f, 0f, 0.14f, 0.02f, 0.03f, 0.03f, 0.04f))
            add(cyl(-0.38f, 0.48f, 0f, 0.04f, 0.96f, 0.82f, 0.85f, 0.89f, 0.85f, 80f))
            add(cyl(0.38f, 0.65f, 0f, 0.04f, 0.60f, 0.82f, 0.85f, 0.89f, 0.85f, 80f))
        }

        "keypad4x4" -> buildList {
            add(box(0f, 0.15f, 0f, 6.9f, 0.28f, 6.9f, 0.11f, 0.13f, 0.18f, 0.06f, 20f))
            // All 16 sculpted membrane keys (4x4)
            for (r in 0..3) {
                for (cIdx in 0..3) {
                    val x = (cIdx - 1.5f) * 1.65f
                    val z = (r - 1.5f) * 1.65f
                    val isLetter = cIdx == 3
                    val isBottomAlt = r == 3 && (cIdx == 0 || cIdx == 2)
                    add(
                        box(
                            x,
                            0.35f,
                            z,
                            1.36f,
                            0.12f,
                            1.36f,
                            if (isLetter) 0.16f else if (isBottomAlt) 0.22f else 0.26f,
                            if (isLetter) 0.28f else 0.30f,
                            if (isLetter) 0.48f else 0.38f,
                            0.12f,
                            36f,
                        ),
                    )
                }
            }
            // Flex ribbon tail + 8-pin header
            add(box(0f, 0.10f, 4.85f, 2.28f, 0.06f, 3.0f, 0.78f, 0.56f, 0.22f, 0.25f, 36f))
            add(box(0f, 0.21f, 6.15f, 2.25f, 0.14f, 0.26f, 0.10f, 0.11f, 0.13f))
            for (i in 0 until 8) {
                add(cyl(-0.889f + i * 0.254f, 0.36f, 6.15f, 0.048f, 0.42f, 0.90f, 0.74f, 0.25f, 0.85f, 80f))
            }
        }

        "ir-obstacle" -> buildList {
            add(box(0f, 0.08f, 0f, 3.2f, 0.16f, 1.4f, 0.11f, 0.36f, 0.72f, 0.08f, 20f))
            // Clear IR emitter + dark IR receiver cylinders pointing +X
            add(cyl(1.45f, 0.44f, -0.38f, 0.24f, 0.55f, 0.86f, 0.92f, 0.96f, 0.2f, 64f, rz = -90f))
            add(cyl(1.45f, 0.44f, 0.38f, 0.24f, 0.55f, 0.12f, 0.08f, 0.16f, 0.15f, 48f, rz = -90f))
            // Sensitivity pot + comparator + 3 pins on -X end
            add(box(0.05f, 0.36f, 0.05f, 0.58f, 0.40f, 0.58f, 0.18f, 0.48f, 0.90f))
            add(box(-0.68f, 0.22f, 0.40f, 0.50f, 0.12f, 0.38f, 0.08f, 0.09f, 0.11f))
            add(box(-1.38f, 0.23f, 0f, 0.24f, 0.14f, 0.90f, 0.10f, 0.11f, 0.13f))
            for (i in -1..1) {
                add(cyl(-1.38f, 0.38f, i * 0.254f, 0.048f, 0.42f, 0.90f, 0.74f, 0.25f, 0.85f, 80f))
            }
        }

        "ldr" -> buildList {
            add(box(0f, 0.08f, 0f, 3.2f, 0.16f, 1.4f, 0.11f, 0.36f, 0.72f, 0.08f, 20f))
            // CdS cell legs + disc sensor head
            add(cyl(-1.20f, 0.38f, -0.12f, 0.03f, 0.46f, 0.82f, 0.85f, 0.89f, 0.85f, 80f))
            add(cyl(-1.20f, 0.38f, 0.12f, 0.03f, 0.46f, 0.82f, 0.85f, 0.89f, 0.85f, 80f))
            add(cyl(-1.20f, 0.64f, 0f, 0.36f, 0.14f, 0.88f, 0.42f, 0.20f, 0.2f, 36f))
            add(box(-0.35f, 0.36f, 0f, 0.58f, 0.40f, 0.58f, 0.18f, 0.48f, 0.90f))
            add(box(0.40f, 0.22f, -0.35f, 0.50f, 0.12f, 0.38f, 0.08f, 0.09f, 0.11f))
            add(box(1.45f, 0.23f, 0f, 0.24f, 0.14f, 1.10f, 0.10f, 0.11f, 0.13f))
            for (i in 0 until 4) {
                add(cyl(1.45f, 0.38f, -0.381f + i * 0.254f, 0.048f, 0.42f, 0.90f, 0.74f, 0.25f, 0.85f, 80f))
            }
        }

        "breadboard" -> buildList {
            add(box(0f, 0.42f, 0f, 16.5f, 0.84f, 5.5f, 0.94f, 0.94f, 0.96f, 0.04f, 20f))
            // Center IC channel groove + red & blue power bus stripes
            add(box(0f, 0.80f, 0f, 16.52f, 0.12f, 0.42f, 0.78f, 0.80f, 0.85f))
            add(box(0f, 0.848f, -2.36f, 15.6f, 0.02f, 0.12f, 0.88f, 0.22f, 0.22f))
            add(box(0f, 0.848f, -1.78f, 15.6f, 0.02f, 0.12f, 0.20f, 0.48f, 0.90f))
            add(box(0f, 0.848f, 1.78f, 15.6f, 0.02f, 0.12f, 0.88f, 0.22f, 0.22f))
            add(box(0f, 0.848f, 2.36f, 15.6f, 0.02f, 0.12f, 0.20f, 0.48f, 0.90f))
            // Tie-strip column dots hints
            for (col in -12..12) {
                add(box(col * 0.60f, 0.846f, -0.95f, 0.16f, 0.02f, 1.10f, 0.26f, 0.30f, 0.36f))
                add(box(col * 0.60f, 0.846f, 0.95f, 0.16f, 0.02f, 1.10f, 0.26f, 0.30f, 0.36f))
            }
        }

        "multimeter" -> buildList {
            // Yellow boot + dark face + LCD + rotary dial + 3 jacks
            add(box(0f, 0.85f, 0f, 7.2f, 1.70f, 13.0f, 0.94f, 0.70f, 0.12f, 0.06f, 28f))
            add(box(0f, 1.75f, 0f, 6.4f, 0.24f, 12.1f, 0.13f, 0.15f, 0.19f, 0.08f, 24f))
            add(box(0f, 1.92f, -3.7f, 5.1f, 0.14f, 3.2f, 0.56f, 0.66f, 0.54f, 0.15f, 64f))
            add(cyl(0f, 2.04f, 0.6f, 1.65f, 0.36f, 0.18f, 0.21f, 0.26f, 0.12f, 32f))
            add(box(0f, 2.25f, 0.6f, 0.34f, 0.14f, 2.75f, 0.28f, 0.32f, 0.38f, 0.2f, 40f, ry = -28f))
            add(cyl(-1.9f, 1.94f, 4.9f, 0.50f, 0.18f, 0.85f, 0.22f, 0.22f, 0.4f, 48f))
            add(cyl(0f, 1.94f, 4.9f, 0.50f, 0.18f, 0.14f, 0.16f, 0.20f, 0.4f, 48f))
            add(cyl(1.9f, 1.94f, 4.9f, 0.50f, 0.18f, 0.85f, 0.22f, 0.22f, 0.4f, 48f))
        }

        "usb-cable" -> buildList {
            add(box(-3.6f, 0.30f, 1.6f, 1.25f, 0.42f, 0.90f, 0.15f, 0.17f, 0.21f))
            add(box(-4.4f, 0.28f, 1.6f, 0.55f, 0.26f, 0.68f, 0.80f, 0.83f, 0.87f, 0.85f, 80f))
            add(box(3.8f, 0.36f, 0.9f, 1.45f, 0.52f, 1.15f, 0.15f, 0.17f, 0.21f))
            add(box(4.7f, 0.36f, 0.9f, 0.72f, 0.32f, 0.88f, 0.80f, 0.83f, 0.87f, 0.85f, 80f))
            add(cyl(0f, 0.30f, -0.4f, 0.22f, 7.0f, 0.16f, 0.46f, 0.82f, 0.1f, 32f, rz = 90f, ry = 18f))
        }

        "jumpers" -> buildList {
            val cols = listOf(
                Triple(0.88f, 0.22f, 0.20f),
                Triple(0.94f, 0.56f, 0.16f),
                Triple(0.22f, 0.78f, 0.44f),
                Triple(0.22f, 0.56f, 0.94f),
                Triple(0.28f, 0.32f, 0.40f),
            )
            cols.forEachIndexed { idx, col ->
                val z = (idx - 2) * 0.44f
                add(box(-3.6f, 0.30f, z, 1.0f, 0.26f, 0.26f, 0.08f, 0.09f, 0.11f))
                add(box(-4.2f, 0.30f, z, 0.4f, 0.06f, 0.06f, 0.90f, 0.74f, 0.25f, 0.85f, 80f))
                add(box(3.6f, 0.30f, z, 1.0f, 0.26f, 0.26f, 0.08f, 0.09f, 0.11f))
                add(cyl(0f, 1.10f, z, 0.11f, 6.4f, col.first, col.second, col.third, 0.15f, 36f, rz = 90f))
            }
        }

        "basic-kit" -> buildList {
            // Resistor, glowing 5mm LED dome, push button
            add(cyl(-1.4f, 0.34f, -1.2f, 0.18f, 0.85f, 0.84f, 0.74f, 0.52f, 0.1f, 24f, rz = 90f))
            add(cyl(-1.4f, 0.34f, -1.2f, 0.19f, 0.10f, 0.45f, 0.22f, 0.10f, 0.1f, 24f, rz = 90f))
            add(cyl(-1.4f, 0.36f, 0.2f, 0.28f, 0.45f, 0.92f, 0.20f, 0.20f, 0.15f, 64f))
            add(dome(-1.4f, 0.58f, 0.2f, 0.28f, 0.28f, 0.96f, 0.28f, 0.26f, 0.15f, 80f))
            add(box(1.5f, 0.24f, 0.2f, 0.70f, 0.22f, 0.70f, 0.78f, 0.81f, 0.85f, 0.75f, 64f))
            add(cyl(1.5f, 0.44f, 0.2f, 0.18f, 0.20f, 0.14f, 0.16f, 0.20f))
        }

        "storage-box" -> buildList {
            add(box(0f, 1.50f, 0f, 8.2f, 2.80f, 5.4f, 0.84f, 0.88f, 0.94f, 0.1f, 48f))
            add(box(0f, 3.05f, 0f, 8.5f, 0.40f, 5.7f, 0.78f, 0.84f, 0.92f, 0.15f, 64f))
            add(box(-2.1f, 2.85f, 2.85f, 0.85f, 0.70f, 0.22f, 0.18f, 0.50f, 0.92f))
            add(box(2.1f, 2.85f, 2.85f, 0.85f, 0.70f, 0.22f, 0.18f, 0.50f, 0.92f))
        }

        else -> listOf(
            box(0f, 0.14f, 0f, 3.4f, 0.28f, 2.2f, 0.16f, 0.48f, 0.84f),
            cyl(0f, 0.46f, 0f, 0.75f, 0.36f, 0.84f, 0.68f, 0.24f, 0.65f, 64f),
        )
    }
}

private class AurixMsaaConfigChooser : GLSurfaceView.EGLConfigChooser {
    override fun chooseConfig(egl: EGL10, display: EGLDisplay): EGLConfig {
        val msaaSpec = intArrayOf(
            EGL10.EGL_RED_SIZE, 8,
            EGL10.EGL_GREEN_SIZE, 8,
            EGL10.EGL_BLUE_SIZE, 8,
            EGL10.EGL_DEPTH_SIZE, 24,
            EGL10.EGL_RENDERABLE_TYPE, 4,
            EGL10.EGL_SAMPLE_BUFFERS, 1,
            EGL10.EGL_SAMPLES, 4,
            EGL10.EGL_NONE,
        )
        val num = IntArray(1)
        val cfgs = arrayOfNulls<EGLConfig>(1)
        if (egl.eglChooseConfig(display, msaaSpec, cfgs, 1, num) && num[0] > 0 && cfgs[0] != null) {
            return cfgs[0]!!
        }
        val fallbackSpec = intArrayOf(
            EGL10.EGL_RED_SIZE, 8,
            EGL10.EGL_GREEN_SIZE, 8,
            EGL10.EGL_BLUE_SIZE, 8,
            EGL10.EGL_DEPTH_SIZE, 16,
            EGL10.EGL_RENDERABLE_TYPE, 4,
            EGL10.EGL_NONE,
        )
        egl.eglChooseConfig(display, fallbackSpec, cfgs, 1, num)
        return cfgs[0] ?: throw IllegalStateException("No matching EGLConfig found")
    }
}

private class AurixGlRenderer(
    private val onMarkersProjected: (List<ProjectedMarker>) -> Unit,
) : GLSurfaceView.Renderer {
    @Volatile var yaw = 38f
    @Volatile var pitch = 34f
    @Volatile var distance = 9.0f
    @Volatile var targetX = 0f
    @Volatile var targetY = 0.45f
    @Volatile var targetZ = 0f
    @Volatile var wantYaw = 38f
    @Volatile var wantPitch = 34f
    @Volatile var wantDistance = 9.0f
    @Volatile var wantTargetX = 0f
    @Volatile var wantTargetY = 0.45f
    @Volatile var wantTargetZ = 0f
    @Volatile var autoSpin = false
    @Volatile var showBreadboard = false
    @Volatile var showPulses = true
    @Volatile var selectedMarkerId: String? = null
    @Volatile var darkBg = true
    @Volatile var showGrid = true
    @Volatile var showDualEsp32 = false
    @Volatile var singlePartConnections: Map<String, String> = emptyMap()
    @Volatile var singlePartOptions: Map<String, Boolean> = emptyMap()
    @Volatile var singlePartWarnings: Set<String> = emptySet()
    @Volatile var singlePartErrors: Set<String> = emptySet()
    @Volatile var pendingTapSource: String? = null
    @Volatile var partGuidesByPartId: Map<String, PartGuide> = emptyMap()
    @Volatile var pendingSnapshot = false
    var onSnapshotReady: ((Bitmap) -> Unit)? = null

    data class PinHitTarget(val kind: String, val refOrInstId: String, val pinId: String?, val normX: Float, val normY: Float)
    @Volatile var pinHits: List<PinHitTarget> = emptyList()

    @Volatile var benchParts: List<SystemPartInstance> = emptyList()
    @Volatile var benchResult: SystemResult? = null
    @Volatile var singlePartId: String? = null
    @Volatile var singleHotspots: List<PartHotspot> = emptyList()
    @Volatile var moduleCenters: Map<String, Pair<Float, Float>> = emptyMap()

    private val mainHandler = Handler(Looper.getMainLooper())
    private var lastDispatched = emptyList<ProjectedMarker>()

    private var meshProgram = 0
    private var uVp = 0
    private var uRotTrans = 0
    private var uScale = 0
    private var uColor = 0
    private var uMetallic = 0
    private var uShininess = 0
    private var uEyePos = 0
    private var uBgColor = 0
    private var aPos = 0
    private var aNormal = 0

    private var lineProgram = 0
    private var lVp = 0
    private var lColor = 0
    private var lPos = 0

    private lateinit var cubeBuf: FloatBuffer
    private var cubeVerts = 0
    private lateinit var cylBuf: FloatBuffer
    private var cylVerts = 0
    private lateinit var domeBuf: FloatBuffer
    private var domeVerts = 0
    private lateinit var minorGridBuf: FloatBuffer
    private var minorGridVerts = 0
    private lateinit var majorGridBuf: FloatBuffer
    private var majorGridVerts = 0
    private lateinit var minorGridSingleBuf: FloatBuffer
    private var minorGridSingleVerts = 0
    private lateinit var majorGridSingleBuf: FloatBuffer
    private var majorGridSingleVerts = 0

    private var widthPx = 1
    private var heightPx = 1
    private var animTime = 0f

    private val projMatrix = FloatArray(16)
    private val viewMatrix = FloatArray(16)
    private val rotTransMatrix = FloatArray(16)
    private val vpMatrix = FloatArray(16)

    override fun onSurfaceCreated(gl: GL10?, config: EGLConfig?) {
        GLES20.glEnable(GLES20.GL_DEPTH_TEST)
        val vs = """
            uniform mat4 uVp;
            uniform mat4 uRotTrans;
            uniform vec3 uScale;
            attribute vec3 aPos;
            attribute vec3 aNormal;
            varying vec3 vNormal;
            varying vec3 vWorld;
            void main() {
                vec4 world = uRotTrans * vec4(aPos * uScale, 1.0);
                vWorld = world.xyz;
                vNormal = normalize(mat3(uRotTrans) * aNormal);
                gl_Position = uVp * world;
            }
        """.trimIndent()
        val fs = """
            precision mediump float;
            uniform vec3 uColor;
            uniform float uMetallic;
            uniform float uShininess;
            uniform vec3 uEyePos;
            uniform vec3 uBgColor;
            varying vec3 vNormal;
            varying vec3 vWorld;
            void main() {
                vec3 N = normalize(vNormal);
                vec3 V = normalize(uEyePos - vWorld);
                vec3 keyDir = normalize(vec3(0.48, 0.86, 0.54));
                vec3 fillDir = normalize(vec3(-0.62, 0.36, -0.64));
                float keyDiff = max(dot(N, keyDir), 0.0);
                float fillDiff = max(dot(N, fillDir), 0.0);
                float hemi = N.y * 0.5 + 0.5;
                vec3 amb = mix(vec3(0.20, 0.23, 0.29), vec3(0.48, 0.52, 0.60), hemi);
                vec3 H = normalize(keyDir + V);
                float spec = pow(max(dot(N, H), 0.0), max(4.0, uShininess)) * (0.20 + 0.72 * uMetallic);
                float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.0) * (0.12 + 0.25 * uMetallic);
                vec3 lit = uColor * (amb + keyDiff * 0.74 + fillDiff * 0.26) + vec3(spec) + vec3(0.55, 0.72, 1.0) * fresnel;
                float dist = length(uEyePos - vWorld);
                float fog = clamp((dist - 16.0) / 28.0, 0.0, 0.45);
                gl_FragColor = vec4(mix(lit, uBgColor, fog), 1.0);
            }
        """.trimIndent()
        meshProgram = linkProgram(vs, fs)
        aPos = GLES20.glGetAttribLocation(meshProgram, "aPos")
        aNormal = GLES20.glGetAttribLocation(meshProgram, "aNormal")
        uVp = GLES20.glGetUniformLocation(meshProgram, "uVp")
        uRotTrans = GLES20.glGetUniformLocation(meshProgram, "uRotTrans")
        uScale = GLES20.glGetUniformLocation(meshProgram, "uScale")
        uColor = GLES20.glGetUniformLocation(meshProgram, "uColor")
        uMetallic = GLES20.glGetUniformLocation(meshProgram, "uMetallic")
        uShininess = GLES20.glGetUniformLocation(meshProgram, "uShininess")
        uEyePos = GLES20.glGetUniformLocation(meshProgram, "uEyePos")
        uBgColor = GLES20.glGetUniformLocation(meshProgram, "uBgColor")

        val lVs = """
            uniform mat4 uVp;
            attribute vec3 aPos;
            void main() { gl_Position = uVp * vec4(aPos, 1.0); }
        """.trimIndent()
        val lFs = """
            precision mediump float;
            uniform vec3 uColor;
            void main() { gl_FragColor = vec4(uColor, 1.0); }
        """.trimIndent()
        lineProgram = linkProgram(lVs, lFs)
        lPos = GLES20.glGetAttribLocation(lineProgram, "aPos")
        lVp = GLES20.glGetUniformLocation(lineProgram, "uVp")
        lColor = GLES20.glGetUniformLocation(lineProgram, "uColor")

        val c = buildUnitCube()
        cubeVerts = c.size / 6
        cubeBuf = toFloatBuffer(c)

        val cy = buildUnitCylinder(28)
        cylVerts = cy.size / 6
        cylBuf = toFloatBuffer(cy)

        val dm = buildUnitDome(8, 20)
        domeVerts = dm.size / 6
        domeBuf = toFloatBuffer(dm)

        val (minArr, majArr) = buildGridLines(14, 1f)
        minorGridVerts = minArr.size / 3
        minorGridBuf = toFloatBuffer(minArr)
        majorGridVerts = majArr.size / 3
        majorGridBuf = toFloatBuffer(majArr)

        val (minS, majS) = buildGridLines(8, 1f)
        minorGridSingleVerts = minS.size / 3
        minorGridSingleBuf = toFloatBuffer(minS)
        majorGridSingleVerts = majS.size / 3
        majorGridSingleBuf = toFloatBuffer(majS)
    }

    override fun onSurfaceChanged(gl: GL10?, width: Int, height: Int) {
        widthPx = max(1, width)
        heightPx = max(1, height)
        GLES20.glViewport(0, 0, widthPx, heightPx)
        Matrix.perspectiveM(projMatrix, 0, 42f, widthPx.toFloat() / heightPx.toFloat(), 0.2f, 120f)
    }

    override fun onDrawFrame(gl: GL10?) {
        animTime += 0.024f
        if (autoSpin) wantYaw += 0.35f
        val smooth = 0.16f
        yaw += (wantYaw - yaw) * smooth
        pitch += (wantPitch.coerceIn(10f, 84f) - pitch) * smooth
        distance += (wantDistance.coerceIn(3.6f, 28f) - distance) * smooth
        targetX += (wantTargetX - targetX) * smooth
        targetY += (wantTargetY - targetY) * smooth
        targetZ += (wantTargetZ - targetZ) * smooth

        val bgR = if (darkBg) 0.043f else 0.945f
        val bgG = if (darkBg) 0.055f else 0.958f
        val bgB = if (darkBg) 0.082f else 0.980f
        GLES20.glClearColor(bgR, bgG, bgB, 1f)
        GLES20.glClear(GLES20.GL_COLOR_BUFFER_BIT or GLES20.GL_DEPTH_BUFFER_BIT)

        val yr = Math.toRadians(yaw.toDouble())
        val pr = Math.toRadians(pitch.coerceIn(10f, 84f).toDouble())
        val camX = targetX + (distance * cos(pr) * sin(yr)).toFloat()
        val camY = targetY + (distance * sin(pr)).toFloat()
        val camZ = targetZ + (distance * cos(pr) * cos(yr)).toFloat()
        Matrix.setLookAtM(viewMatrix, 0, camX, camY, camZ, targetX, targetY, targetZ, 0f, 1f, 0f)
        Matrix.multiplyMM(vpMatrix, 0, projMatrix, 0, viewMatrix, 0)

        // Draw CAD cutting-mat base & crisp grid lines
        GLES20.glUseProgram(meshProgram)
        GLES20.glUniformMatrix4fv(uVp, 1, false, vpMatrix, 0)
        GLES20.glUniform3f(uEyePos, camX, camY, camZ)
        GLES20.glUniform3f(uBgColor, bgR, bgG, bgB)
        val singleMat = singlePartId != null && !showDualEsp32
        val matSize = if (singleMat) 16f else 28f
        drawPrim(
            box(0f, -0.04f, 0f, matSize, 0.06f, matSize, if (darkBg) 0.075f else 0.88f, if (darkBg) 0.095f else 0.90f, if (darkBg) 0.135f else 0.94f, 0.03f, 8f),
        )

        if (showGrid) {
            GLES20.glUseProgram(lineProgram)
            GLES20.glUniformMatrix4fv(lVp, 1, false, vpMatrix, 0)
            GLES20.glEnableVertexAttribArray(lPos)
            val mBuf = if (singleMat) minorGridSingleBuf else minorGridBuf
            val mCnt = if (singleMat) minorGridSingleVerts else minorGridVerts
            mBuf.position(0)
            GLES20.glVertexAttribPointer(lPos, 3, GLES20.GL_FLOAT, false, 12, mBuf)
            GLES20.glUniform3f(lColor, if (darkBg) 0.12f else 0.80f, if (darkBg) 0.16f else 0.84f, if (darkBg) 0.23f else 0.89f)
            GLES20.glLineWidth(1.0f)
            GLES20.glDrawArrays(GLES20.GL_LINES, 0, mCnt)

            val jBuf = if (singleMat) majorGridSingleBuf else majorGridBuf
            val jCnt = if (singleMat) majorGridSingleVerts else majorGridVerts
            jBuf.position(0)
            GLES20.glVertexAttribPointer(lPos, 3, GLES20.GL_FLOAT, false, 12, jBuf)
            GLES20.glUniform3f(lColor, if (darkBg) 0.18f else 0.70f, if (darkBg) 0.24f else 0.75f, if (darkBg) 0.36f else 0.82f)
            GLES20.glLineWidth(1.5f)
            GLES20.glDrawArrays(GLES20.GL_LINES, 0, jCnt)
            GLES20.glDisableVertexAttribArray(lPos)
        }

        // Draw 3D electronics meshes
        GLES20.glUseProgram(meshProgram)
        GLES20.glUniformMatrix4fv(uVp, 1, false, vpMatrix, 0)
        GLES20.glUniform3f(uEyePos, camX, camY, camZ)
        GLES20.glUniform3f(uBgColor, bgR, bgG, bgB)

        val projected = mutableListOf<ProjectedMarker>()
        val newPinHits = mutableListOf<PinHitTarget>()
        val single = singlePartId
        if (single != null && !showDualEsp32) {
            drawPrim(cyl(0f, -0.005f, 0f, 1.5f, 0.01f, 0.02f, 0.03f, 0.05f, 0.0f, 4f))
            for (prim in HardwareGeometryBuilder.partPrimitives(single)) {
                drawPrim(prim)
            }
            for (hs in singleHotspots) {
                val px = hs.pos.getOrElse(0) { 0.0 }.toFloat()
                val py = hs.pos.getOrElse(1) { 0.4 }.toFloat()
                val pz = hs.pos.getOrElse(2) { 0.0 }.toFloat()
                projectPoint(px, py, pz)?.let { (nx, ny) ->
                    projected += ProjectedMarker(hs.id, hs.label, nx, ny, hs.tone == "warn")
                }
            }
        } else if (single != null && showDualEsp32) {
            val active = singlePartConnections.values.filter { it.isNotBlank() }.toSet()
            drawPrim(cyl(0f, -0.005f, 0f, 1.6f, 0.01f, 0.02f, 0.03f, 0.05f, 0f, 4f))
            for (prim in HardwareGeometryBuilder.esp32Primitives(active, singlePartWarnings, singlePartErrors, pendingTapSource)) {
                drawPrim(prim)
            }
            for ((ref, tx, tz) in HardwareGeometryBuilder.esp32PinTargets()) {
                projectPoint(tx, 0.50f, tz)?.let { (nx, ny) ->
                    newPinHits += PinHitTarget("esp", ref, null, nx, ny)
                }
            }
            if (showBreadboard) {
                drawBreadboardWithFeeders(-5.6f)
            }
            val ox = if (showBreadboard) 6.2f else 5.2f
            drawPrim(cyl(ox, -0.005f, 0f, 1.8f, 0.01f, 0.02f, 0.03f, 0.05f, 0f, 4f))
            for (prim in HardwareGeometryBuilder.partPrimitives(single)) {
                val rotated = rotateY(prim.cx, prim.cz, -90f)
                drawPrim(prim.copy(cx = ox + rotated.first, cz = rotated.second, ry = prim.ry - 90f))
            }
            val pins = partGuidesByPartId[single]?.pins.orEmpty()
            pins.forEachIndexed { pIdx, pin ->
                val pz = (pIdx - (pins.size - 1) * 0.5f) * 0.254f
                val px = ox - 1.25f
                drawPrim(cyl(px, 0.44f, pz, 0.075f, 0.14f, 0.92f, 0.76f, 0.25f, 0.8f, 64f))
                projectPoint(px, 0.48f, pz)?.let { (nx, ny) ->
                    newPinHits += PinHitTarget("partpin", single, pin.id, nx, ny)
                }
            }
            val entries = singlePartConnections.entries.filter { it.value.isNotBlank() }.sortedBy { it.key }
            entries.forEachIndexed { wIdx, (pinId, ref) ->
                val sz = (wIdx - (entries.size - 1) * 0.5f) * 0.254f
                val sx = ox - 1.25f
                val target = routeBenchWireTarget(ref, 1f, showBreadboard)
                val err = pinId in singlePartErrors || ref in singlePartErrors
                val warn = pinId in singlePartWarnings || ref in singlePartWarnings
                val wc = wireColor(ref, warn, err)
                drawCurvedWire(sx, 0.44f, sz, target[0], target[1], target[2], wc.first, wc.second, wc.third, animTime * 0.85f + wIdx * 0.14f)
            }
            val synth = SystemPartInstance(single, single, single, singlePartConnections, singlePartOptions)
            for (div in DividerSpecEngine.activeDividers(listOf(synth))) {
                val target = HardwareGeometryBuilder.esp32PinAnchor(div.esp32Pin, 1f)
                drawDividerResistor(ox - 1.25f, 0.44f, 0f, target[0], target[1], target[2])
            }
            projected += projectMarkerSafe(0f, 1.1f, 0f, "esp32", "ESP32", singlePartErrors.isNotEmpty())
            projected += projectMarkerSafe(ox, 1.1f, 0f, single, single.uppercase(), singlePartErrors.isNotEmpty())
        } else {
            val res = benchResult
            val activeGpios = res?.usedGpios?.toSet().orEmpty()
            val errorGpios = res?.findings?.filter { it.severity == WiringSeverity.ERROR }?.mapNotNull { it.esp32Pin }?.toSet().orEmpty()
            val warnGpios = res?.findings?.filter { it.severity == WiringSeverity.WARNING }?.mapNotNull { it.esp32Pin }?.toSet().orEmpty()
            drawPrim(cyl(0f, -0.005f, 0f, 1.6f, 0.01f, 0.02f, 0.03f, 0.05f, 0f, 4f))
            for (prim in HardwareGeometryBuilder.esp32Primitives(activeGpios, warnGpios, errorGpios, pendingTapSource)) {
                drawPrim(prim)
            }
            for ((ref, tx, tz) in HardwareGeometryBuilder.esp32PinTargets()) {
                projectPoint(tx, 0.50f, tz)?.let { (nx, ny) ->
                    newPinHits += PinHitTarget("esp", ref, null, nx, ny)
                }
            }
            val hasWifi = res?.findings?.any { it.scope.contains("adc2") || it.title.contains("Wi-Fi", true) } == true
            val hasUsbAlert = (res?.power?.usbOverloaded == true) || res?.findings?.any { it.scope.contains("power") || it.title.contains("USB", true) } == true
            if (hasWifi) {
                val pulseR = 0.55f + 0.25f * sin(animTime * 2.8f)
                drawPrim(cyl(0f, 0.72f, -2.1f, pulseR, 0.03f, 0.22f, 0.80f, 0.98f, 0.4f, 32f))
            }
            if (hasUsbAlert) {
                drawPrim(cyl(0f, 0.42f, 2.45f, 0.65f, 0.04f, 0.98f, 0.24f, 0.24f, 0.3f, 24f))
            }

            if (showBreadboard) {
                drawBreadboardWithFeeders(-5.6f)
            }

            val n = benchParts.size
            val zSlots = floatArrayOf(0f, -3.5f, 3.5f, -6.8f, 6.8f)
            val centerMap = mutableMapOf<String, Pair<Float, Float>>()
            benchParts.forEachIndexed { idx, inst ->
                val flankSign = if (idx % 2 == 0) -1f else 1f
                val tier = idx / 2
                val baseX = if (showBreadboard) 6.2f else 5.0f
                val ox = flankSign * (if (n <= 2) baseX else baseX + 0.3f + (tier / zSlots.size) * 4.2f)
                val oz = zSlots[tier % zSlots.size] + (if (flankSign > 0) 0.35f else -0.35f)
                val partYaw = if (flankSign < 0) 90f else -90f
                centerMap[inst.id] = ox to oz

                drawPrim(cyl(ox, -0.005f, oz, 1.85f, 0.01f, 0.02f, 0.03f, 0.05f, 0f, 4f))

                val isSelected = selectedMarkerId == inst.id
                val hasErr = res?.partResults?.get(inst.id)?.verdict?.name == "ERRORS"
                val hasWarn = res?.partResults?.get(inst.id)?.verdict?.name == "WARNINGS"
                if (isSelected || hasErr) {
                    drawPrim(
                        cyl(
                            ox,
                            0.025f,
                            oz,
                            radius = 2.15f,
                            height = 0.03f,
                            r = if (hasErr) 0.92f else 0.24f,
                            g = if (hasErr) 0.24f else 0.58f,
                            b = if (hasErr) 0.24f else 0.98f,
                            metallic = 0.2f,
                            shininess = 16f,
                        ),
                    )
                }

                for (prim in HardwareGeometryBuilder.partPrimitives(inst.partId)) {
                    val rotated = rotateY(prim.cx, prim.cz, partYaw)
                    drawPrim(
                        prim.copy(
                            cx = ox + rotated.first,
                            cz = oz + rotated.second,
                            ry = prim.ry + partYaw,
                        ),
                    )
                }

                val pins = partGuidesByPartId[inst.partId]?.pins.orEmpty()
                pins.forEachIndexed { pIdx, pin ->
                    val pz = oz + (pIdx - (pins.size - 1) * 0.5f) * 0.254f
                    val px = ox + (if (flankSign < 0) 1.35f else -1.35f)
                    projectPoint(px, 0.46f, pz)?.let { (nx, ny) ->
                        newPinHits += PinHitTarget("partpin", inst.id, pin.id, nx, ny)
                    }
                }

                projectPoint(ox, 1.55f, oz)?.let { (nx, ny) ->
                    projected += ProjectedMarker(inst.id, inst.label, nx, ny, hasErr || hasWarn)
                }

                val entries = inst.connections.entries.filter { it.value.isNotBlank() }.sortedBy { it.key }
                entries.forEachIndexed { wIdx, (pinId, ref) ->
                    val pinSpan = (wIdx - (entries.size - 1) * 0.5f) * 0.254f
                    val edgeOffset = if (flankSign < 0) 1.35f else -1.35f
                    val sx = ox + edgeOffset
                    val sz = oz + pinSpan
                    val target = routeBenchWireTarget(ref, flankSign, showBreadboard)
                    val wc = wireColor(ref, ref in warnGpios || res?.partResults?.get(inst.id)?.pinStatus?.get(pinId)?.name == "WARN", ref in errorGpios)
                    drawCurvedWire(
                        sx, 0.42f, sz,
                        target[0], target[1], target[2],
                        wc.first, wc.second, wc.third,
                        animTime * 0.85f + idx * 0.22f + wIdx * 0.14f,
                    )
                }
            }
            for (div in DividerSpecEngine.activeDividers(benchParts)) {
                val ctr = centerMap[div.instanceId] ?: continue
                val flankSign = if (ctr.first < 0f) -1f else 1f
                val target = HardwareGeometryBuilder.esp32PinAnchor(div.esp32Pin, flankSign)
                drawDividerResistor(ctr.first + (if (flankSign < 0) 1.35f else -1.35f), 0.44f, ctr.second, target[0], target[1], target[2])
            }
            moduleCenters = centerMap
        }

        pinHits = newPinHits
        if (markersChanged(projected, lastDispatched)) {
            lastDispatched = projected
            mainHandler.post { onMarkersProjected(projected) }
        }
        if (pendingSnapshot) {
            pendingSnapshot = false
            captureCurrentFrame()?.let { bmp ->
                mainHandler.post { onSnapshotReady?.invoke(bmp) }
            }
        }
    }

    private fun projectMarkerSafe(x: Float, y: Float, z: Float, id: String, label: String, warn: Boolean): List<ProjectedMarker> =
        projectPoint(x, y, z)?.let { (nx, ny) -> listOf(ProjectedMarker(id, label, nx, ny, warn)) } ?: emptyList()

    private fun drawBreadboardWithFeeders(bbCenterZ: Float) {
        for (prim in HardwareGeometryBuilder.partPrimitives("breadboard")) {
            drawPrim(prim.copy(cz = prim.cz + bbCenterZ))
        }
        val vinSrc = HardwareGeometryBuilder.esp32PinAnchor("VIN", -1f)
        drawCurvedWire(vinSrc[0], vinSrc[1], vinSrc[2], -2.4f, 0.40f, bbCenterZ + 1.15f, 0.92f, 0.28f, 0.22f, 0f)
        val v33Src = HardwareGeometryBuilder.esp32PinAnchor("3V3", 1f)
        drawCurvedWire(v33Src[0], v33Src[1], v33Src[2], 2.4f, 0.40f, bbCenterZ - 1.15f, 0.96f, 0.56f, 0.16f, 0f)
        val gndLSrc = HardwareGeometryBuilder.esp32PinAnchor("GND", -1f)
        drawCurvedWire(gndLSrc[0], gndLSrc[1], gndLSrc[2], -2.4f, 0.40f, bbCenterZ + 0.85f, 0.45f, 0.52f, 0.62f, 0f)
        val gndRSrc = HardwareGeometryBuilder.esp32PinAnchor("GND", 1f)
        drawCurvedWire(gndRSrc[0], gndRSrc[1], gndRSrc[2], 2.4f, 0.40f, bbCenterZ - 0.85f, 0.45f, 0.52f, 0.62f, 0f)
    }

    private fun routeBenchWireTarget(ref: String, flankSign: Float, showBreadboard: Boolean): FloatArray {
        val bbCenterZ = -5.6f
        if (showBreadboard) {
            if (ref == "VIN") return floatArrayOf(flankSign * 1.4f, 0.42f, bbCenterZ + 1.15f)
            if (ref == "3V3") return floatArrayOf(flankSign * 1.4f, 0.42f, bbCenterZ - 1.15f)
            if (ref == "GND") return floatArrayOf(flankSign * 1.4f, 0.42f, bbCenterZ + (if (flankSign < 0f) 0.85f else -0.85f))
        }
        return HardwareGeometryBuilder.esp32PinAnchor(ref, flankSign)
    }

    private fun drawDividerResistor(x0: Float, y0: Float, z0: Float, x1: Float, y1: Float, z1: Float) {
        val mx = (x0 + x1) * 0.5f
        val my = max(y0, y1) + 1.05f
        val mz = (z0 + z1) * 0.5f
        drawPrim(box(mx, my, mz, 0.48f, 0.18f, 0.18f, 0.86f, 0.78f, 0.62f, 0.05f, 16f))
        drawPrim(box(mx - 0.14f, my, mz, 0.05f, 0.19f, 0.19f, 0.48f, 0.28f, 0.12f, 0.05f, 16f))
        drawPrim(box(mx - 0.04f, my, mz, 0.05f, 0.19f, 0.19f, 0.12f, 0.12f, 0.14f, 0.05f, 16f))
        drawPrim(box(mx + 0.06f, my, mz, 0.05f, 0.19f, 0.19f, 0.86f, 0.18f, 0.18f, 0.05f, 16f))
        drawPrim(box(mx + 0.16f, my, mz, 0.05f, 0.19f, 0.19f, 0.88f, 0.72f, 0.18f, 0.7f, 64f))
    }

    private fun captureCurrentFrame(): Bitmap? {
        if (widthPx <= 1 || heightPx <= 1) return null
        val size = widthPx * heightPx
        val buf = IntBuffer.allocate(size)
        GLES20.glReadPixels(0, 0, widthPx, heightPx, GLES20.GL_RGBA, GLES20.GL_UNSIGNED_BYTE, buf)
        val raw = buf.array()
        val flipped = IntArray(size)
        for (y in 0 until heightPx) {
            val srcOffset = y * widthPx
            val dstOffset = (heightPx - 1 - y) * widthPx
            for (x in 0 until widthPx) {
                val px = raw[srcOffset + x]
                flipped[dstOffset + x] = (px and -0x100ff00) or ((px and 0x00FF0000) shr 16) or ((px and 0x000000FF) shl 16)
            }
        }
        return Bitmap.createBitmap(flipped, widthPx, heightPx, Bitmap.Config.ARGB_8888)
    }

    private fun markersChanged(a: List<ProjectedMarker>, b: List<ProjectedMarker>): Boolean {
        if (a.size != b.size) return true
        for (i in a.indices) {
            if (a[i].id != b[i].id || a[i].warn != b[i].warn || a[i].label != b[i].label) return true
            if (abs(a[i].normX - b[i].normX) > 0.004f || abs(a[i].normY - b[i].normY) > 0.004f) return true
        }
        return false
    }

    private fun wireColor(ref: String, warn: Boolean, err: Boolean): Triple<Float, Float, Float> = when {
        err -> Triple(0.96f, 0.24f, 0.24f)
        warn -> Triple(0.96f, 0.78f, 0.14f)
        ref == "VIN" -> Triple(0.92f, 0.28f, 0.22f)
        ref == "3V3" -> Triple(0.96f, 0.56f, 0.16f)
        ref == "GND" -> Triple(0.45f, 0.52f, 0.62f)
        ref == "GPIO21" || ref == "GPIO22" -> Triple(0.20f, 0.78f, 0.44f)
        ref == "GPIO18" || ref == "GPIO19" || ref == "GPIO23" || ref == "GPIO5" -> Triple(0.68f, 0.42f, 0.96f)
        else -> Triple(0.24f, 0.62f, 0.98f)
    }

    private fun drawCurvedWire(
        x0: Float,
        y0: Float,
        z0: Float,
        x1: Float,
        y1: Float,
        z1: Float,
        r: Float,
        g: Float,
        b: Float,
        pulseOffset: Float,
    ) {
        val steps = 10
        val dxSpan = x1 - x0
        val dzSpan = z1 - z0
        val spanLen = sqrt(dxSpan * dxSpan + dzSpan * dzSpan)
        val midY = max(y0, y1) + (spanLen * 0.26f).coerceIn(0.9f, 2.2f)
        val midX = (x0 + x1) * 0.5f
        val midZ = (z0 + z1) * 0.5f
        var prevX = x0; var prevY = y0; var prevZ = z0
        for (i in 1..steps) {
            val t = i.toFloat() / steps
            val omt = 1f - t
            val cx = omt * omt * x0 + 2 * omt * t * midX + t * t * x1
            val cy = omt * omt * y0 + 2 * omt * t * midY + t * t * y1
            val cz = omt * omt * z0 + 2 * omt * t * midZ + t * t * z1
            drawCylinderSegment(prevX, prevY, prevZ, cx, cy, cz, 0.036f, r, g, b)
            prevX = cx; prevY = cy; prevZ = cz
        }
        if (showPulses) {
            val pt = (pulseOffset % 1f).let { if (it < 0f) it + 1f else it }
            val omt = 1f - pt
            val bx = omt * omt * x0 + 2 * omt * pt * midX + pt * pt * x1
            val by = omt * omt * y0 + 2 * omt * pt * midY + pt * pt * y1
            val bz = omt * omt * z0 + 2 * omt * pt * midZ + pt * pt * z1
            drawPrim(dome(bx, by - 0.04f, bz, 0.075f, 0.14f, 0.55f, 0.95f, 1.0f, 0.2f, 64f))
        }
    }

    private fun drawCylinderSegment(
        x0: Float,
        y0: Float,
        z0: Float,
        x1: Float,
        y1: Float,
        z1: Float,
        radius: Float,
        r: Float,
        g: Float,
        b: Float,
    ) {
        val dx = x1 - x0
        val dy = y1 - y0
        val dz = z1 - z0
        val len = sqrt(dx * dx + dy * dy + dz * dz).coerceAtLeast(0.02f)
        val ux = dx / len; val uy = dy / len; val uz = dz / len

        Matrix.setIdentityM(rotTransMatrix, 0)
        Matrix.translateM(rotTransMatrix, 0, (x0 + x1) * 0.5f, (y0 + y1) * 0.5f, (z0 + z1) * 0.5f)
        val dot = uy.coerceIn(-1f, 1f)
        if (dot < 0.9999f) {
            if (dot > -0.9999f) {
                val ax = uz
                val az = -ux
                val ang = Math.toDegrees(acos(dot.toDouble())).toFloat()
                Matrix.rotateM(rotTransMatrix, 0, ang, ax, 0f, az)
            } else {
                Matrix.rotateM(rotTransMatrix, 0, 180f, 1f, 0f, 0f)
            }
        }
        bindAndDraw(cylBuf, cylVerts, radius * 2f, len, radius * 2f, r, g, b, 0.18f, 36f)
    }

    private fun drawPrim(p: GlPrim) {
        Matrix.setIdentityM(rotTransMatrix, 0)
        Matrix.translateM(rotTransMatrix, 0, p.cx, p.cy, p.cz)
        if (p.ry != 0f) Matrix.rotateM(rotTransMatrix, 0, p.ry, 0f, 1f, 0f)
        if (p.rx != 0f) Matrix.rotateM(rotTransMatrix, 0, p.rx, 1f, 0f, 0f)
        if (p.rz != 0f) Matrix.rotateM(rotTransMatrix, 0, p.rz, 0f, 0f, 1f)

        val (buf, count) = when (p.shape) {
            PrimShape.BOX -> cubeBuf to cubeVerts
            PrimShape.CYLINDER -> cylBuf to cylVerts
            PrimShape.DOME -> domeBuf to domeVerts
        }
        bindAndDraw(buf, count, p.sx, p.sy, p.sz, p.r, p.g, p.b, p.metallic, p.shininess)
    }

    private fun bindAndDraw(
        buf: FloatBuffer,
        vertCount: Int,
        sx: Float,
        sy: Float,
        sz: Float,
        r: Float,
        g: Float,
        b: Float,
        metallic: Float,
        shininess: Float,
    ) {
        GLES20.glEnableVertexAttribArray(aPos)
        GLES20.glEnableVertexAttribArray(aNormal)
        buf.position(0)
        GLES20.glVertexAttribPointer(aPos, 3, GLES20.GL_FLOAT, false, 24, buf)
        buf.position(3)
        GLES20.glVertexAttribPointer(aNormal, 3, GLES20.GL_FLOAT, false, 24, buf)
        GLES20.glUniformMatrix4fv(uRotTrans, 1, false, rotTransMatrix, 0)
        GLES20.glUniform3f(uScale, sx, sy, sz)
        GLES20.glUniform3f(uColor, r, g, b)
        GLES20.glUniform1f(uMetallic, metallic)
        GLES20.glUniform1f(uShininess, shininess)
        GLES20.glDrawArrays(GLES20.GL_TRIANGLES, 0, vertCount)
        GLES20.glDisableVertexAttribArray(aPos)
        GLES20.glDisableVertexAttribArray(aNormal)
    }

    private fun projectPoint(x: Float, y: Float, z: Float): Pair<Float, Float>? {
        val inVec = floatArrayOf(x, y, z, 1f)
        val out = FloatArray(4)
        Matrix.multiplyMV(out, 0, vpMatrix, 0, inVec, 0)
        if (out[3] <= 0.1f) return null
        val ndcX = out[0] / out[3]
        val ndcY = out[1] / out[3]
        if (ndcX < -0.94f || ndcX > 0.94f || ndcY < -0.94f || ndcY > 0.94f) return null
        return ((ndcX + 1f) * 0.5f) to ((1f - ndcY) * 0.5f)
    }

    private fun rotateY(x: Float, z: Float, deg: Float): Pair<Float, Float> {
        val rad = Math.toRadians(deg.toDouble())
        val c = cos(rad).toFloat(); val s = sin(rad).toFloat()
        return (x * c + z * s) to (-x * s + z * c)
    }

    private fun linkProgram(vsSrc: String, fsSrc: String): Int {
        val vs = GLES20.glCreateShader(GLES20.GL_VERTEX_SHADER).also {
            GLES20.glShaderSource(it, vsSrc)
            GLES20.glCompileShader(it)
        }
        val fs = GLES20.glCreateShader(GLES20.GL_FRAGMENT_SHADER).also {
            GLES20.glShaderSource(it, fsSrc)
            GLES20.glCompileShader(it)
        }
        return GLES20.glCreateProgram().also {
            GLES20.glAttachShader(it, vs)
            GLES20.glAttachShader(it, fs)
            GLES20.glLinkProgram(it)
        }
    }

    private fun toFloatBuffer(arr: FloatArray): FloatBuffer =
        ByteBuffer.allocateDirect(arr.size * 4).order(ByteOrder.nativeOrder()).asFloatBuffer().apply {
            put(arr)
            position(0)
        }

    private fun buildGridLines(halfExtent: Int, step: Float): Pair<FloatArray, FloatArray> {
        val minor = mutableListOf<Float>()
        val major = mutableListOf<Float>()
        val y = 0.005f
        val maxF = halfExtent * step
        for (i in -halfExtent..halfExtent) {
            val c = i * step
            val target = if (i % 5 == 0) major else minor
            target += listOf(-maxF, y, c, maxF, y, c)
            target += listOf(c, y, -maxF, c, y, maxF)
        }
        return minor.toFloatArray() to major.toFloatArray()
    }

    private fun buildUnitCube(): FloatArray {
        val h = 0.5f
        return floatArrayOf(
            -h,-h, h, 0f,0f,1f,  h,-h, h, 0f,0f,1f,  h, h, h, 0f,0f,1f,
            -h,-h, h, 0f,0f,1f,  h, h, h, 0f,0f,1f, -h, h, h, 0f,0f,1f,
             h,-h,-h, 0f,0f,-1f,-h,-h,-h, 0f,0f,-1f,-h, h,-h, 0f,0f,-1f,
             h,-h,-h, 0f,0f,-1f,-h, h,-h, 0f,0f,-1f, h, h,-h, 0f,0f,-1f,
            -h,-h,-h,-1f,0f,0f,-h,-h, h,-1f,0f,0f,-h, h, h,-1f,0f,0f,
            -h,-h,-h,-1f,0f,0f,-h, h, h,-1f,0f,0f,-h, h,-h,-1f,0f,0f,
             h,-h, h, 1f,0f,0f, h,-h,-h, 1f,0f,0f, h, h,-h, 1f,0f,0f,
             h,-h, h, 1f,0f,0f, h, h,-h, 1f,0f,0f, h, h, h, 1f,0f,0f,
            -h, h, h, 0f,1f,0f, h, h, h, 0f,1f,0f, h, h,-h, 0f,1f,0f,
            -h, h, h, 0f,1f,0f, h, h,-h, 0f,1f,0f,-h, h,-h, 0f,1f,0f,
            -h,-h,-h, 0f,-1f,0f, h,-h,-h, 0f,-1f,0f, h,-h, h, 0f,-1f,0f,
            -h,-h,-h, 0f,-1f,0f, h,-h, h, 0f,-1f,0f,-h,-h, h, 0f,-1f,0f,
        )
    }

    private fun buildUnitCylinder(segments: Int): FloatArray {
        val verts = mutableListOf<Float>()
        val r = 0.5f
        val hy = 0.5f
        fun push(x: Float, y: Float, z: Float, nx: Float, ny: Float, nz: Float) {
            verts += x; verts += y; verts += z; verts += nx; verts += ny; verts += nz
        }
        for (i in 0 until segments) {
            val a0 = (2.0 * PI * i / segments)
            val a1 = (2.0 * PI * (i + 1) / segments)
            val c0 = cos(a0).toFloat(); val s0 = sin(a0).toFloat()
            val c1 = cos(a1).toFloat(); val s1 = sin(a1).toFloat()
            // Side quad
            push(r * c0, -hy, r * s0, c0, 0f, s0)
            push(r * c1, -hy, r * s1, c1, 0f, s1)
            push(r * c1, hy, r * s1, c1, 0f, s1)
            push(r * c0, -hy, r * s0, c0, 0f, s0)
            push(r * c1, hy, r * s1, c1, 0f, s1)
            push(r * c0, hy, r * s0, c0, 0f, s0)
            // Top cap
            push(0f, hy, 0f, 0f, 1f, 0f)
            push(r * c1, hy, r * s1, 0f, 1f, 0f)
            push(r * c0, hy, r * s0, 0f, 1f, 0f)
            // Bottom cap
            push(0f, -hy, 0f, 0f, -1f, 0f)
            push(r * c0, -hy, r * s0, 0f, -1f, 0f)
            push(r * c1, -hy, r * s1, 0f, -1f, 0f)
        }
        return verts.toFloatArray()
    }

    private fun buildUnitDome(rings: Int, sectors: Int): FloatArray {
        val verts = mutableListOf<Float>()
        val r = 0.5f
        fun push(x: Float, y: Float, z: Float, nx: Float, ny: Float, nz: Float) {
            verts += x; verts += y; verts += z; verts += nx; verts += ny; verts += nz
        }
        for (i in 0 until rings) {
            val phi0 = (PI * 0.5 * i / rings)
            val phi1 = (PI * 0.5 * (i + 1) / rings)
            val y0 = (sin(phi0) * 1.0f).toFloat(); val rad0 = cos(phi0).toFloat()
            val y1 = (sin(phi1) * 1.0f).toFloat(); val rad1 = cos(phi1).toFloat()
            for (j in 0 until sectors) {
                val th0 = (2.0 * PI * j / sectors)
                val th1 = (2.0 * PI * (j + 1) / sectors)
                val x00 = rad0 * cos(th0).toFloat(); val z00 = rad0 * sin(th0).toFloat()
                val x01 = rad0 * cos(th1).toFloat(); val z01 = rad0 * sin(th1).toFloat()
                val x10 = rad1 * cos(th0).toFloat(); val z10 = rad1 * sin(th0).toFloat()
                val x11 = rad1 * cos(th1).toFloat(); val z11 = rad1 * sin(th1).toFloat()

                push(r * x00, y0, r * z00, x00, y0, z00)
                push(r * x01, y0, r * z01, x01, y0, z01)
                push(r * x11, y1, r * z11, x11, y1, z11)
                push(r * x00, y0, r * z00, x00, y0, z00)
                push(r * x11, y1, r * z11, x11, y1, z11)
                push(r * x10, y1, r * z10, x10, y1, z10)
            }
        }
        return verts.toFloatArray()
    }
}

@SuppressLint("ClickableViewAccessibility")
@Composable
fun Aurix3DViewport(
    modifier: Modifier = Modifier,
    darkTheme: Boolean,
    singlePartId: String? = null,
    singleHotspots: List<PartHotspot> = emptyList(),
    singlePartConnections: Map<String, String> = emptyMap(),
    singlePartOptions: Map<String, Boolean> = emptyMap(),
    singlePartWarnings: Set<String> = emptySet(),
    singlePartErrors: Set<String> = emptySet(),
    showDualEsp32: Boolean = false,
    benchParts: List<SystemPartInstance> = emptyList(),
    benchResult: SystemResult? = null,
    partGuides: Map<String, PartGuide> = emptyMap(),
    selectedMarkerId: String? = null,
    showBreadboard: Boolean = false,
    pendingTapSource: String? = null,
    onToggleBreadboard: (() -> Unit)? = null,
    onSelectMarker: (String) -> Unit = {},
    onTapEsp32Pin: ((String) -> Unit)? = null,
    onTapPartPin: ((String, String) -> Unit)? = null,
    onEmptyTap: (() -> Unit)? = null,
) {
    val context = LocalContext.current
    val density = LocalDensity.current
    var markers by remember { mutableStateOf<List<ProjectedMarker>>(emptyList()) }
    var spinning by remember { mutableStateOf(false) }
    var labelsVisible by remember { mutableStateOf(true) }
    var gridVisible by remember { mutableStateOf(true) }
    var pulseVisible by remember { mutableStateOf(true) }
    var expanded by remember { mutableStateOf(false) }
    val renderer = remember { AurixGlRenderer { projected -> markers = projected } }

    renderer.darkBg = darkTheme
    renderer.singlePartId = singlePartId
    renderer.singleHotspots = singleHotspots
    renderer.singlePartConnections = singlePartConnections
    renderer.singlePartOptions = singlePartOptions
    renderer.singlePartWarnings = singlePartWarnings
    renderer.singlePartErrors = singlePartErrors
    renderer.showDualEsp32 = showDualEsp32
    renderer.benchParts = benchParts
    renderer.benchResult = benchResult
    renderer.partGuidesByPartId = partGuides
    renderer.autoSpin = spinning
    renderer.showBreadboard = showBreadboard
    renderer.showGrid = gridVisible
    renderer.showPulses = pulseVisible
    renderer.selectedMarkerId = selectedMarkerId
    renderer.pendingTapSource = pendingTapSource
    renderer.onSnapshotReady = { bmp ->
        shareBitmapPng(context, "aurix-3d-snapshot.png", bmp)
    }

    fun defaultDistance(): Float = when {
        singlePartId == null || showDualEsp32 -> if (benchParts.size <= 3 && !showBreadboard) 13.5f else 16.5f
        singlePartId in setOf("breadboard", "multimeter", "storage-box") -> 13.8f
        singlePartId in setOf("keypad4x4", "usb-cable", "jumpers") -> 10.6f
        else -> 7.6f
    }

    fun resetCamera() {
        renderer.wantYaw = 38f
        renderer.wantPitch = if (singlePartId == null || showDualEsp32) 38f else 34f
        renderer.wantDistance = defaultDistance()
        renderer.wantTargetX = 0f
        renderer.wantTargetY = 0.45f
        renderer.wantTargetZ = if ((singlePartId == null || showDualEsp32) && showBreadboard) -1.6f else 0f
    }

    fun focusSelected() {
        if (singlePartId != null && !showDualEsp32 && selectedMarkerId != null) {
            val hs = singleHotspots.firstOrNull { it.id == selectedMarkerId } ?: return
            renderer.wantTargetX = hs.pos.getOrElse(0) { 0.0 }.toFloat()
            renderer.wantTargetY = hs.pos.getOrElse(1) { 0.4 }.toFloat()
            renderer.wantTargetZ = hs.pos.getOrElse(2) { 0.0 }.toFloat()
            renderer.wantDistance = (defaultDistance() * 0.65f).coerceAtLeast(4.5f)
        } else if (selectedMarkerId != null) {
            val ctr = renderer.moduleCenters[selectedMarkerId] ?: return
            renderer.wantTargetX = ctr.first
            renderer.wantTargetY = 0.55f
            renderer.wantTargetZ = ctr.second
            renderer.wantDistance = 8.4f
        }
    }

    LaunchedEffect(singlePartId, showDualEsp32) {
        resetCamera()
    }

    val glView = remember {
        object : GLSurfaceView(context) {
            private var prevX = 0f
            private var prevY = 0f
            private var downX = 0f
            private var downY = 0f
            private var prevMidX = 0f
            private var prevMidY = 0f
            private val scaleDetector = ScaleGestureDetector(
                context,
                object : ScaleGestureDetector.SimpleOnScaleGestureListener() {
                    override fun onScale(detector: ScaleGestureDetector): Boolean {
                        renderer.wantDistance = (renderer.wantDistance / detector.scaleFactor).coerceIn(3.6f, 28f)
                        return true
                    }
                },
            )

            init {
                setEGLContextClientVersion(2)
                setEGLConfigChooser(AurixMsaaConfigChooser())
                setRenderer(renderer)
                renderMode = RENDERMODE_CONTINUOUSLY
                resetCamera()
            }

            override fun onTouchEvent(event: MotionEvent): Boolean {
                parent?.requestDisallowInterceptTouchEvent(true)
                scaleDetector.onTouchEvent(event)
                when (event.actionMasked) {
                    MotionEvent.ACTION_DOWN -> {
                        prevX = event.x; prevY = event.y
                        downX = event.x; downY = event.y
                    }
                    MotionEvent.ACTION_POINTER_DOWN -> {
                        if (event.pointerCount >= 2) {
                            prevMidX = (event.getX(0) + event.getX(1)) * 0.5f
                            prevMidY = (event.getY(0) + event.getY(1)) * 0.5f
                        }
                    }
                    MotionEvent.ACTION_MOVE -> {
                        if (event.pointerCount >= 2) {
                            val mx = (event.getX(0) + event.getX(1)) * 0.5f
                            val my = (event.getY(0) + event.getY(1)) * 0.5f
                            val dx = (mx - prevMidX) * 0.015f
                            val dy = (my - prevMidY) * 0.015f
                            val yr = Math.toRadians(renderer.wantYaw.toDouble())
                            renderer.wantTargetX -= (cos(yr) * dx - sin(yr) * dy).toFloat()
                            renderer.wantTargetZ -= (sin(yr) * dx + cos(yr) * dy).toFloat()
                            prevMidX = mx; prevMidY = my
                        } else if (!scaleDetector.isInProgress && event.pointerCount == 1) {
                            renderer.wantYaw += (event.x - prevX) * 0.40f
                            renderer.wantPitch = (renderer.wantPitch + (event.y - prevY) * 0.30f).coerceIn(10f, 84f)
                            prevX = event.x; prevY = event.y
                        }
                    }
                    MotionEvent.ACTION_UP -> {
                        parent?.requestDisallowInterceptTouchEvent(false)
                        if (hypot((event.x - downX).toDouble(), (event.y - downY).toDouble()) < 24.0 && width > 10 && height > 10) {
                            val nx = event.x / width.toFloat()
                            val ny = event.y / height.toFloat()
                            val best = renderer.pinHits.minByOrNull { hypot((it.normX - nx).toDouble(), (it.normY - ny).toDouble()) }
                            val dist = best?.let { hypot((it.normX - nx).toDouble(), (it.normY - ny).toDouble()) } ?: 1.0
                            if (best != null && dist < 0.075) {
                                if (best.kind == "esp") onTapEsp32Pin?.invoke(best.refOrInstId)
                                else if (best.kind == "partpin" && best.pinId != null) onTapPartPin?.invoke(best.refOrInstId, best.pinId)
                            } else {
                                onEmptyTap?.invoke()
                            }
                        }
                    }
                    MotionEvent.ACTION_CANCEL -> {
                        parent?.requestDisallowInterceptTouchEvent(false)
                    }
                }
                return true
            }
        }
    }

    DisposableEffect(glView) {
        onDispose { glView.onPause() }
    }

    @Composable
    fun viewportContent(boxModifier: Modifier) {
        val singlePinOff = with(density) { 12.dp.roundToPx() }
        val benchOffX = with(density) { 26.dp.roundToPx() }
        val benchOffY = with(density) { 11.dp.roundToPx() }
        BoxWithConstraints(
            modifier = boxModifier
                .clip(RoundedCornerShape(14.dp))
                .border(1.dp, if (darkTheme) Color(0xFF283244) else Color(0xFFD0D7E2), RoundedCornerShape(14.dp)),
        ) {
            val wPx = constraints.maxWidth
            val hPx = constraints.maxHeight
            AndroidView(factory = { glView }, modifier = Modifier.fillMaxSize())

            if (labelsVisible) markers.forEach { m ->
                val x = (m.normX * wPx).roundToInt()
                val y = (m.normY * hPx).roundToInt()
                val selected = selectedMarkerId == m.id

                if (singlePartId != null && !showDualEsp32) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        modifier = Modifier
                            .offset { IntOffset(x - singlePinOff, y - singlePinOff) }
                            .clip(RoundedCornerShape(999.dp))
                            .background(
                                when {
                                    m.warn -> Color(0xE6D97706)
                                    selected -> Color(0xF02563EB)
                                    else -> Color(0xDD1D4ED8)
                                },
                            )
                            .border(1.5.dp, Color.White.copy(alpha = if (selected) 0.95f else 0.7f), RoundedCornerShape(999.dp))
                            .clickable { onSelectMarker(m.id) }
                            .padding(horizontal = if (selected) 8.dp else 5.dp, vertical = 4.dp),
                    ) {
                        Icon(
                            if (m.warn) Icons.Default.PriorityHigh else Icons.Default.Add,
                            contentDescription = m.label,
                            tint = Color.White,
                            modifier = Modifier.size(12.dp),
                        )
                        if (selected) {
                            Text(
                                text = " ${m.label}",
                                color = Color.White,
                                fontSize = 10.sp,
                                fontWeight = FontWeight.SemiBold,
                                maxLines = 1,
                            )
                        }
                    }
                } else {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        modifier = Modifier
                            .offset { IntOffset(x - benchOffX, y - benchOffY) }
                            .clip(RoundedCornerShape(999.dp))
                            .background(
                                when {
                                    m.warn -> Color(0xE6DC2626)
                                    selected -> Color(0xF02563EB)
                                    else -> Color(0xD90F172A)
                                },
                            )
                            .border(1.dp, Color.White.copy(alpha = 0.45f), RoundedCornerShape(999.dp))
                            .clickable { onSelectMarker(m.id) }
                            .padding(horizontal = 7.dp, vertical = 3.dp),
                    ) {
                        Box(
                            modifier = Modifier
                                .size(6.dp)
                                .clip(CircleShape)
                                .background(Color.White),
                        )
                        Text(
                            text = " ${m.label}",
                            color = Color.White,
                            fontSize = 10.sp,
                            fontWeight = FontWeight.SemiBold,
                            maxLines = 1,
                        )
                    }
                }
            }

            val pillBg = if (darkTheme) Color(0xBB0B0E14) else Color(0xDDF5F7FA)
            val pillBorder = if (darkTheme) Color(0xFF283244) else Color(0xFFD0D7E2)
            val txtColor = if (darkTheme) Color(0xFFCBD5E1) else Color(0xFF334155)

            // Top-left camera presets + optional breadboard & focus
            Row(
                horizontalArrangement = Arrangement.spacedBy(3.dp),
                verticalAlignment = Alignment.CenterVertically,
                modifier = Modifier
                    .align(Alignment.TopStart)
                    .padding(8.dp)
                    .clip(RoundedCornerShape(10.dp))
                    .background(pillBg)
                    .border(1.dp, pillBorder, RoundedCornerShape(10.dp))
                    .padding(horizontal = 6.dp, vertical = 3.dp),
            ) {
                listOfNotNull(
                    "Iso" to { resetCamera() },
                    "Top" to { renderer.wantYaw = 0f; renderer.wantPitch = 82f },
                    "Side" to { renderer.wantYaw = 6f; renderer.wantPitch = 20f },
                    if (singlePartId == null || showDualEsp32) "ESP32" to {
                        renderer.wantYaw = 4f; renderer.wantPitch = 52f; renderer.wantTargetX = 0f; renderer.wantTargetZ = 0f; renderer.wantDistance = 7.4f
                    } else null,
                ).forEach { (label, act) ->
                    Text(
                        text = label,
                        fontSize = 10.sp,
                        fontWeight = FontWeight.SemiBold,
                        color = txtColor,
                        modifier = Modifier
                            .clip(RoundedCornerShape(6.dp))
                            .clickable { act() }
                            .padding(horizontal = 4.dp, vertical = 2.dp),
                    )
                }
                if (onToggleBreadboard != null) {
                    Text(
                        text = "Rail",
                        fontSize = 10.sp,
                        fontWeight = FontWeight.SemiBold,
                        color = if (showBreadboard) Color(0xFF60A5FA) else txtColor,
                        modifier = Modifier
                            .clip(RoundedCornerShape(6.dp))
                            .clickable { onToggleBreadboard() }
                            .padding(horizontal = 4.dp, vertical = 2.dp),
                    )
                }
                if (selectedMarkerId != null) {
                    Icon(
                        Icons.Default.CenterFocusStrong,
                        contentDescription = "Focus selected",
                        tint = Color(0xFF60A5FA),
                        modifier = Modifier
                            .size(16.dp)
                            .clickable { focusSelected() },
                    )
                }
            }

            // Top-right view tools (Pulse, Grid, Pins, Spin, Shot, Zoom, Expand, Reset)
            Row(
                horizontalArrangement = Arrangement.spacedBy(3.dp),
                verticalAlignment = Alignment.CenterVertically,
                modifier = Modifier
                    .align(Alignment.TopEnd)
                    .padding(8.dp)
                    .clip(RoundedCornerShape(10.dp))
                    .background(pillBg)
                    .border(1.dp, pillBorder, RoundedCornerShape(10.dp))
                    .padding(horizontal = 6.dp, vertical = 3.dp),
            ) {
                if (singlePartId == null || showDualEsp32) {
                    Text(
                        text = "Pulse",
                        fontSize = 10.sp,
                        fontWeight = FontWeight.SemiBold,
                        color = if (pulseVisible) Color(0xFF34D399) else txtColor,
                        modifier = Modifier
                            .clip(RoundedCornerShape(6.dp))
                            .clickable { pulseVisible = !pulseVisible }
                            .padding(horizontal = 4.dp, vertical = 2.dp),
                    )
                }
                Text(
                    text = "Grid",
                    fontSize = 10.sp,
                    fontWeight = FontWeight.SemiBold,
                    color = if (gridVisible) Color(0xFF60A5FA) else txtColor,
                    modifier = Modifier
                        .clip(RoundedCornerShape(6.dp))
                        .clickable { gridVisible = !gridVisible }
                        .padding(horizontal = 4.dp, vertical = 2.dp),
                )
                Text(
                    text = "Pins",
                    fontSize = 10.sp,
                    fontWeight = FontWeight.SemiBold,
                    color = if (labelsVisible) Color(0xFF60A5FA) else txtColor,
                    modifier = Modifier
                        .clip(RoundedCornerShape(6.dp))
                        .clickable { labelsVisible = !labelsVisible }
                        .padding(horizontal = 4.dp, vertical = 2.dp),
                )
                Text(
                    text = "Spin",
                    fontSize = 10.sp,
                    fontWeight = FontWeight.SemiBold,
                    color = if (spinning) Color(0xFF60A5FA) else txtColor,
                    modifier = Modifier
                        .clip(RoundedCornerShape(6.dp))
                        .clickable { spinning = !spinning }
                        .padding(horizontal = 4.dp, vertical = 2.dp),
                )
                Text(
                    text = "Shot",
                    fontSize = 10.sp,
                    fontWeight = FontWeight.SemiBold,
                    color = Color(0xFFFBBF24),
                    modifier = Modifier
                        .clip(RoundedCornerShape(6.dp))
                        .clickable { renderer.pendingSnapshot = true }
                        .padding(horizontal = 4.dp, vertical = 2.dp),
                )
                Icon(
                    Icons.Default.ZoomIn,
                    contentDescription = "Zoom in",
                    tint = txtColor,
                    modifier = Modifier
                        .size(16.dp)
                        .clickable { renderer.wantDistance = (renderer.wantDistance * 0.78f).coerceIn(3.6f, 28f) },
                )
                Icon(
                    Icons.Default.ZoomOut,
                    contentDescription = "Zoom out",
                    tint = txtColor,
                    modifier = Modifier
                        .size(16.dp)
                        .clickable { renderer.wantDistance = (renderer.wantDistance * 1.25f).coerceIn(3.6f, 28f) },
                )
                Icon(
                    if (expanded) Icons.Default.FullscreenExit else Icons.Default.Fullscreen,
                    contentDescription = "Toggle expand",
                    tint = txtColor,
                    modifier = Modifier
                        .size(16.dp)
                        .clickable { expanded = !expanded },
                )
                Icon(
                    Icons.Default.Refresh,
                    contentDescription = "Reset view",
                    tint = txtColor,
                    modifier = Modifier
                        .size(16.dp)
                        .clickable { resetCamera() },
                )
            }

            // Bottom caption + tap-to-wire hint
            Row(
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
                modifier = Modifier
                    .align(Alignment.BottomStart)
                    .padding(8.dp),
            ) {
                Text(
                    text = when {
                        pendingTapSource != null -> "Tap part pin to wire $pendingTapSource"
                        singlePartId == null || showDualEsp32 -> "5V Red • 3V3 Org • Warn Amb • Err Red • 2-finger pan"
                        else -> "3D CAD • Drag orbit • 2-finger pan • Pinch zoom"
                    },
                    fontSize = 9.sp,
                    color = if (pendingTapSource != null) Color.Cyan else if (darkTheme) Color(0xFF94A3B8) else Color(0xFF475569),
                    modifier = Modifier
                        .clip(RoundedCornerShape(6.dp))
                        .background(if (darkTheme) Color(0xAA0B0E14) else Color(0xCCF5F7FA))
                        .padding(horizontal = 8.dp, vertical = 3.dp),
                )
            }
        }
    }

    if (expanded) {
        Dialog(
            onDismissRequest = { expanded = false },
            properties = DialogProperties(usePlatformDefaultWidth = false),
        ) {
            viewportContent(Modifier.fillMaxSize().padding(8.dp))
        }
    } else {
        viewportContent(modifier)
    }
}
